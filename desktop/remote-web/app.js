(function () {
  'use strict';

  const DEMO_AGENTS = [
    { name: 'Lead (CEO)', status: 'running' },
    { name: 'Architect', status: 'running' },
    { name: 'QA', status: 'running' },
    { name: 'Frontend', status: 'idle' },
    { name: 'Security', status: 'idle' },
  ];

  const DEMO_LOGS = [
    '[Natero Demo] Read-only preview active (no VPS required).',
    '[Lead] Checking acme-studio backlog and sprint milestones...',
    '[QA] 49/49 unit checks passed; zero boundary violations.',
    '[Security] Tailscale bridge enforces *.ts.net + step-up write token.',
  ];

  let stepUpToken = '';
  let liveConnected = false;

  const badgeEl = document.getElementById('conn-badge');
  const digestEl = document.getElementById('digest-line');
  const chipsEl = document.getElementById('agent-chips');
  const logEl = document.getElementById('terminal-log');
  const pairPanel = document.getElementById('pair-panel');
  const btnMode = document.getElementById('btn-mode');
  const promptForm = document.getElementById('prompt-form');
  const promptInput = document.getElementById('prompt-input');
  const promptStatus = document.getElementById('prompt-status');
  const pairForm = document.getElementById('pair-form');
  const pairUri = document.getElementById('pair-uri');
  const pairStatus = document.getElementById('pair-status');

  function renderAgents(agents) {
    chipsEl.textContent = '';
    for (const ag of agents) {
      const span = document.createElement('span');
      span.className = 'chip' + (ag.status === 'running' ? ' live' : '');
      span.textContent = `${ag.name} · ${ag.status}`;
      chipsEl.appendChild(span);
    }
  }

  function appendLog(line) {
    logEl.textContent += (logEl.textContent ? '\n' : '') + String(line);
    logEl.scrollTop = logEl.scrollHeight;
  }

  function initDemoMode() {
    badgeEl.textContent = 'Demo Mode (Read-Only)';
    digestEl.textContent = '3/5 live · 0 pending approvals · Demo Mode';
    renderAgents(DEMO_AGENTS);
    logEl.textContent = DEMO_LOGS.join('\n');
  }

  function connectLiveStream() {
    if (typeof EventSource === 'undefined') return;
    const es = new EventSource('/api/stream');
    es.addEventListener('status', (ev) => {
      try {
        const data = JSON.parse(ev.data || '{}');
        liveConnected = true;
        badgeEl.textContent = stepUpToken ? 'Tailscale Live (Write Unlocked)' : 'Tailscale Live (Read-Only)';
        if (Array.isArray(data.agents)) renderAgents(data.agents);
        if (data.headline) digestEl.textContent = data.headline;
      } catch (_err) {
        // Ignore malformed frame
      }
    });
    es.addEventListener('terminal', (ev) => {
      try {
        const data = JSON.parse(ev.data || '{}');
        if (data.line) appendLog(data.line);
      } catch (_err) {
        // Ignore malformed frame
      }
    });
    es.onerror = () => {
      if (!liveConnected) initDemoMode();
      es.close();
    };
  }

  btnMode.addEventListener('click', () => {
    pairPanel.classList.toggle('hidden');
  });

  pairForm.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const raw = pairUri.value.trim();
    try {
      const u = new URL(raw);
      if (u.protocol !== 'natero:') throw new Error('Expected natero://pair URI');
      const host = u.searchParams.get('host') || '';
      const code = u.searchParams.get('code') || '';
      if (!host.endsWith('.ts.net') || !code) throw new Error('Pairing URI must target a *.ts.net host with code.');
      const res = await fetch('/api/pair/redeem', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code }),
      });
      const out = await res.json();
      if (!out.ok) throw new Error(out.error?.message || 'Pairing rejected');
      stepUpToken = out.value.token;
      badgeEl.textContent = `Tailscale Paired (${host})`;
      pairStatus.textContent = 'Step-up write token active (15 min TTL).';
      pairPanel.classList.add('hidden');
    } catch (e) {
      pairStatus.textContent = e.message || 'Invalid pairing URI.';
    }
  });

  promptForm.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const prompt = promptInput.value.trim();
    if (!prompt) return;
    if (!stepUpToken) {
      promptStatus.textContent = 'Read-only mode: pair via Tailscale QR first to unlock CEO write actions.';
      return;
    }
    try {
      const res = await fetch('/api/ceo/prompt', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${stepUpToken}`,
        },
        body: JSON.stringify({ prompt }),
      });
      const out = await res.json();
      if (!out.ok) throw new Error(out.error?.message || 'Prompt rejected');
      appendLog(`[You -> CEO] ${prompt}`);
      promptInput.value = '';
      promptStatus.textContent = 'Prompt delivered to CEO Copilot.';
    } catch (e) {
      promptStatus.textContent = e.message || 'Failed to send prompt.';
    }
  });

  initDemoMode();
  if (location.protocol === 'http:' || location.protocol === 'https:') {
    connectLiveStream();
  }
})();
