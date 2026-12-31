'use strict';

/** The five places in the real window: what opens first, how much is on screen, and small widths. */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { _electron } = require('playwright-core');
const { tempDir } = require('./fixtures/temp-dir.cjs');

const PLACES = ['CEO room', 'Work', 'Agents', 'Results', 'Settings'];
const at = '2026-12-01T10:00:00.000Z';
const ticket = (n, status, extra = {}) => ({ id: `t${n}`, ticket_id: `KS-0${n}`, title: `A ticket with a fairly long title, number ${n}`, description: '', status, assigned_agent_id: null, notes: [], created_at: at, updated_at: at, ...extra });
const agent = (name, role, i) => ({ id: `a${i}`, name, role, provider: 'shell', group: null, custom_system_prompt: '', minimal_system_prompt: false, memory_mode: 'read-write', always_memorize: false, memory_notes: [], capacities: {}, cli_options: [], env_vars: {}, coordinator: i === 0, created_at: at, updated_at: at });

function seed(dir) {
  const project = path.join(dir, 'kopi-senja');
  const data = path.join(dir, 'data');
  fs.mkdirSync(project, { recursive: true });
  fs.mkdirSync(data, { recursive: true, mode: 0o700 });
  const room = {
    id: 'r1', name: 'Kopi Senja', workspace_path: project, shared_memory: [], mail: [], created_at: at, updated_at: at,
    agents: [agent('CEO Lead', 'ceo', 0), agent('Dewi', 'Backend Engineer', 1), agent('Rani', 'Growth Marketer', 2), agent('Sinta', 'Legal and privacy', 3)],
    milestones: [{ id: 'm1', code: 'M1', title: 'January promo', objective: 'Sell the January promo', status: 'proposed', proposed_tasks: [{ key: 'a', title: 'Write the promo text', description: '', owner_role: 'Growth Marketer', acceptance_criteria: [], depends_on: [], max_cycles: 3, requires_human_gate: false }], created_at: at, updated_at: at }],
    tasks: [
      ticket(1, 'done'),
      ticket(2, 'review'),
      ticket(3, 'in-progress', { assigned_agent_id: 'a1' }),
      ticket(4, 'todo', { needs_decision: true, decision_prompt: 'How long do we keep the addresses?' }),
      ticket(5, 'review', { checks: [{ id: 'claims', status: 'failed', note: 'The price claim has no source.', evidence: [], at, by: 'Sinta' }] }),
    ],
  };
  fs.writeFileSync(path.join(data, 'state.json'), JSON.stringify({ active_room_id: 'r1', rooms: [room] }), { mode: 0o600 });
  return data;
}

/** What a person can reach by click or Tab in the first screenful. */
const controls = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('button, a[href], input, textarea, select')].filter((el) => {
      const box = el.getBoundingClientRect();
      return box.width > 0 && box.height > 0 && box.top < innerHeight && getComputedStyle(el).visibility !== 'hidden';
    }).length
  );

/** Elements that stick out on the right and cannot be scrolled to inside a box of their own. */
const cutOff = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll('.app-shell button, .app-shell input, .app-shell select, .app-shell textarea, .app-shell h1, .app-shell h2')]
      .filter((el) => {
        if (el.getBoundingClientRect().right <= innerWidth + 1 || !el.getBoundingClientRect().width) return false;
        for (let p = el.parentElement; p && !p.classList.contains('app-shell'); p = p.parentElement) {
          if (/(auto|scroll)/.test(getComputedStyle(p).overflowX) && p.scrollWidth > p.clientWidth) return false;
        }
        return true;
      })
      .map((el) => `${el.tagName}.${el.className} ${el.textContent.trim().slice(0, 30)}`)
  );

test('five places in the real window', { timeout: 150_000 }, async (t) => {
  const dir = tempDir(t, 'natero-places-');
  const data = seed(dir);
  const errors = [];
  let app;
  let page;
  const open = async () => {
    app = await _electron.launch({
      executablePath: require('electron'),
      args: [path.join(__dirname, '..'), `--user-data-dir=${path.join(dir, 'udd')}`, '--no-sandbox'],
      env: { ...process.env, NATERO_DATA_DIR: data },
    });
    page = await app.firstWindow();
    page.on('pageerror', (e) => errors.push(e.message));
    await page.waitForFunction(() => window.nateroAPI);
    await resize(1280);
    const launcher = page.getByRole('button', { name: 'Open', exact: true }).first();
    await launcher.or(page.locator('.place-nav')).first().waitFor();
    if (await launcher.isVisible()) await launcher.click();
    await page.locator('.place-nav').waitFor();
  };
  const resize = (width) => app.evaluate(({ BrowserWindow }, w) => BrowserWindow.getAllWindows()[0].setContentSize(w, 900), width);
  const go = (name) => page.locator('.place-link', { hasText: name }).click();
  t.after(() => app?.close().catch(() => {}));

  await open();

  await t.test('opens in the CEO room with one list, and the sidebar shows its number', async () => {
    assert.equal(await page.locator('h1').first().textContent(), 'CEO room');
    await page.locator('.decision').first().waitFor();
    const more = page.getByRole('button', { name: /Show all/ });
    if (await more.count()) await more.click();
    assert.equal(await page.locator('.place-count').textContent(), String(await page.locator('.decision').count()));
    assert.equal(await page.locator('.division-list li').count(), 8, 'eight divisions without a click');
    assert.equal(await page.getByText('did not pass the claims check').count() > 0, true);
    assert.equal(await page.locator('.report-line.done', { hasText: 'KS-05' }).count(), 0, 'a failed check is never reported as done');
  });

  await t.test('a text that was not sent is still there after a visit elsewhere', async () => {
    await page.locator('.msgbox textarea').fill('Prepare the January poster');
    await go('Work');
    await go('CEO room');
    assert.equal(await page.locator('.msgbox textarea').inputValue(), 'Prepare the January poster');
    await page.getByRole('tab', { name: 'Chat' }).click();
    assert.equal(await page.locator('.msgbox textarea').inputValue(), 'Prepare the January poster');
    await page.getByRole('tab', { name: 'Summary' }).click();
  });

  await t.test('at most 30 controls per place at 1280 x 900', async () => {
    for (const name of PLACES) {
      await go(name);
      await page.waitForTimeout(600);
      const n = await controls(page);
      assert.ok(n <= 30, `${name} shows ${n} controls`);
    }
  });

  await t.test('nothing is cut off from 900 to 1440 pixels wide', async () => {
    for (const width of [900, 1024, 1180, 1440]) {
      await resize(width);
      for (const name of PLACES) {
        await go(name);
        await page.waitForTimeout(400);
        assert.deepEqual(await cutOff(page), [], `${name} at ${width}`);
      }
    }
    await resize(1280);
  });

  await t.test('every place can be reached with the keyboard', async () => {
    await go('CEO room');
    await page.locator('.place-link', { hasText: 'Work' }).focus();
    await page.keyboard.press('Enter');
    assert.equal(await page.locator('h1').first().textContent(), 'Work');
    await page.keyboard.press('Control+1');
    assert.equal(await page.locator('h1').first().textContent(), 'CEO room');
  });

  await t.test('eight division rooms, each with only its own work', async () => {
    await go('CEO room');
    await page.getByRole('button', { name: 'Open the division rooms' }).click();
    const tabs = page.locator('.division-tabs button');
    await tabs.first().waitFor();
    assert.equal(await tabs.count(), 8);
    for (let i = 0; i < 8; i += 1) {
      await tabs.nth(i).click();
      assert.equal(await page.locator('.division-room h2').textContent(), await tabs.nth(i).textContent());
      assert.ok((await controls(page)) <= 30, `${await tabs.nth(i).textContent()} shows too many controls`);
    }
    await tabs.filter({ hasText: /Engineering|Software/ }).first().click();
    const people = page.locator('.division-room section[aria-label="Agents"]');
    assert.match(await people.textContent(), /Dewi/);
    assert.doesNotMatch(await people.textContent(), /Rani|Sinta/);
    assert.match(await page.locator('.division-room section[aria-label="Open tickets"]').textContent(), /KS-03/);
  });

  await t.test('asking the CEO takes the subject along, and it can be removed', async () => {
    await page.getByRole('button', { name: 'Ask the CEO about this' }).click();
    assert.match(await page.locator('.msgbox__about').textContent(), /About the .+ division/);
    await page.getByRole('button', { name: 'Remove what this message is about' }).click();
    assert.equal(await page.locator('.msgbox__about').count(), 0);
  });

  await t.test('a ticket shows the goal it serves and leads to terminal, CEO and knowledge', async () => {
    await go('Work');
    await page.getByRole('tab', { name: 'Divisions' }).click();
    await page.locator('.division-tabs button').filter({ hasText: /Engineering|Software/ }).first().click();
    await page.locator('.division-room .link', { hasText: 'KS-03' }).click();
    await page.getByText('No goal set').waitFor();
    for (const name of ['Open terminal', 'Ask the CEO', 'Knowledge']) assert.equal(await page.getByRole('button', { name, exact: true }).count(), 1, name);
    await page.getByRole('button', { name: 'Ask the CEO', exact: true }).click();
    assert.match(await page.locator('.msgbox__about').textContent(), /About ticket KS-03/);
  });

  await t.test('the window cannot read a folder outside the project, and a title with HTML stays text', async () => {
    const outside = await page.evaluate(() => window.nateroAPI.preview.readFile({ workspaceRoot: '/etc', relPath: 'hostname' }));
    assert.equal(outside.ok, false);
    assert.match(outside.error, /not part of a project/);
    await go('Work');
    await page.evaluate(async () => {
      const room = (await window.nateroAPI.loadState()).rooms[0];
      await window.nateroAPI.milestones.create({ roomId: room.id, title: '<img src=x onerror="window.broken=1">', objective: 'x' });
    });
    await page.getByText('<img src=x', { exact: false }).first().waitFor();
    assert.equal(await page.evaluate(() => window.broken), undefined);
  });

  await t.test('approving a plan in the CEO room puts its tickets on the board', async () => {
    await go('CEO room');
    await page.getByRole('tab', { name: 'Summary' }).click();
    const more = page.getByRole('button', { name: /Show all/ });
    if (await more.count()) await more.click();
    await page.getByRole('button', { name: 'Approve plan' }).click();
    await page.waitForFunction(async () => (await window.nateroAPI.loadState()).rooms[0].tasks.some((t) => t.title === 'Write the promo text'));
    const room = await page.evaluate(async () => (await window.nateroAPI.loadState()).rooms[0]);
    assert.equal(room.milestones.find((m) => m.id === 'm1').status, 'active');
    assert.equal(await page.getByRole('button', { name: 'Approve plan' }).count(), 0);
  });

  await t.test('closing and opening again lands in the CEO room', async () => {
    await go('Settings');
    await app.close();
    await open();
    assert.equal(await page.locator('h1').first().textContent(), 'CEO room');
  });

  assert.deepEqual(errors, []);
});
