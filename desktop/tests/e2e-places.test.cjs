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

  await t.test('closing and opening again lands in the CEO room', async () => {
    await go('Settings');
    await app.close();
    await open();
    assert.equal(await page.locator('h1').first().textContent(), 'CEO room');
  });

  assert.deepEqual(errors, []);
});
