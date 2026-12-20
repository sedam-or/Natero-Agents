(() => {
  'use strict';

  const RELEASES_URL = 'https://github.com/sedam-or/Natero-Agents/releases';

  // Theme toggle (Daylight Ceramic Glass default)
  const root = document.documentElement;
  const savedTheme = (() => {
    try {
      return localStorage.getItem('natero-theme');
    } catch {
      return null;
    }
  })();

  if (savedTheme === 'dark' || savedTheme === 'light') {
    root.setAttribute('data-theme', savedTheme);
  }

  const themeBtn = document.getElementById('theme-toggle');
  if (themeBtn) {
    const syncThemeLabel = () => {
      const dark = root.getAttribute('data-theme') === 'dark';
      themeBtn.setAttribute('aria-label', dark ? 'Switch to Daylight Ceramic Glass theme' : 'Switch to Carbon Obsidian Dark theme');
      themeBtn.setAttribute('aria-pressed', String(dark));
    };
    syncThemeLabel();
    themeBtn.addEventListener('click', () => {
      const next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      root.setAttribute('data-theme', next);
      try {
        localStorage.setItem('natero-theme', next);
      } catch {
        // Ignore storage errors in private contexts
      }
      syncThemeLabel();
    });
  }

  // Mobile nav drawer
  const navToggle = document.getElementById('nav-toggle');
  const mobileDrawer = document.getElementById('mobile-drawer');
  if (navToggle && mobileDrawer) {
    navToggle.addEventListener('click', () => {
      const expanded = navToggle.getAttribute('aria-expanded') === 'true';
      navToggle.setAttribute('aria-expanded', String(!expanded));
      mobileDrawer.hidden = expanded;
    });
    mobileDrawer.querySelectorAll('a').forEach((link) => {
      link.addEventListener('click', () => {
        navToggle.setAttribute('aria-expanded', 'false');
        mobileDrawer.hidden = true;
      });
    });
  }

  // OS auto-detect for Download CTA
  const detectOs = () => {
    const uaData = navigator.userAgentData && navigator.userAgentData.platform;
    const raw = (uaData || navigator.platform || navigator.userAgent || '').toLowerCase();
    if (raw.includes('mac')) return { id: 'mac', label: 'Download for macOS (.dmg)', note: 'macOS build · Apache-2.0' };
    if (raw.includes('win')) return { id: 'win', label: 'Download for Windows (.exe)', note: 'Windows 10/11 installer · Apache-2.0' };
    if (raw.includes('linux')) return { id: 'linux', label: 'Download for Linux (.AppImage)', note: 'x86_64 AppImage & .deb · Apache-2.0' };
    return { id: 'all', label: 'Download Natero (Free)', note: 'Linux / macOS / Windows · Apache-2.0' };
  };

  const osInfo = detectOs();
  document.querySelectorAll('[data-os-download]').forEach((el) => {
    el.setAttribute('href', RELEASES_URL);
    if (el.dataset.osDownload === 'primary') {
      el.textContent = osInfo.label;
    }
  });
  const osNote = document.getElementById('os-download-note');
  if (osNote) {
    osNote.textContent = osInfo.note;
  }

  // Interactive preview tabs
  const tabBtns = Array.from(document.querySelectorAll('[role="tab"][data-tab-target]'));
  const tabPanels = Array.from(document.querySelectorAll('[role="tabpanel"]'));
  const selectTab = (btn) => {
    const targetId = btn.getAttribute('data-tab-target');
    tabBtns.forEach((b) => b.setAttribute('aria-selected', String(b === btn)));
    tabPanels.forEach((p) => {
      p.hidden = p.id !== targetId;
    });
  };
  tabBtns.forEach((btn, idx) => {
    btn.addEventListener('click', () => selectTab(btn));
    btn.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        const dir = e.key === 'ArrowRight' ? 1 : -1;
        const next = tabBtns[(idx + dir + tabBtns.length) % tabBtns.length];
        next.focus();
        selectTab(next);
      }
    });
  });

  // Interactive Natero Bot v2.0 (6 standardized moods + Quiet Focus Mode)
  const MOODS = {
    greeting: {
      quote: 'Ready to ship. Pick a project or launch a crew.',
      mouth: 'M54 50 Q60 54.5 66 50',
      leftEye: 'M43 44 Q48 37 53 44',
      rightEye: 'M67 44 Q72 37 77 44',
      eyeMode: 'arc',
    },
    thinking: {
      quote: 'Mapping context, dissent, and trade-offs...',
      mouth: 'M58 51 L63 51',
      leftEye: 'M44 41 A4 4 0 1 0 52 41 A4 4 0 1 0 44 41',
      rightEye: 'M67 43 L77 43',
      eyeMode: 'think',
    },
    working: {
      quote: 'CLIs live. Checkpoints & zero-read broker synced.',
      mouth: 'M56 51 L64 51',
      leftEye: 'M43 38 H53 V47 H43 Z',
      rightEye: 'M67 38 H77 V47 H67 Z',
      eyeMode: 'focus',
    },
    happy: {
      quote: 'Shipped cleanly. Session history saved.',
      mouth: 'M53 49 Q60 55 67 49',
      leftEye: 'M43 44 Q48 36 53 44',
      rightEye: 'M67 44 Q72 36 77 44',
      eyeMode: 'arc',
    },
    excited: {
      quote: 'Full crew live — let us ship this.',
      mouth: 'M53 49 Q60 56 67 49',
      leftEye: 'M48 36 L50 41 L55 41 L51 44 L52 49 L48 46 L44 49 L45 44 L41 41 L46 41 Z',
      rightEye: 'M72 36 L74 41 L79 41 L75 44 L76 49 L72 46 L68 49 L69 44 L65 41 L70 41 Z',
      eyeMode: 'star',
    },
    sleepy: {
      quote: 'Standing by — click anytime to wake.',
      mouth: 'M57 51 L63 51',
      leftEye: 'M43 43 Q48 47 53 43',
      rightEye: 'M67 43 Q72 47 77 43',
      eyeMode: 'arc',
    },
  };

  const botSvg = document.getElementById('natero-bot-svg');
  const botQuote = document.getElementById('natero-bot-quote');
  const eyeL = document.getElementById('bot-eye-left');
  const eyeR = document.getElementById('bot-eye-right');
  const botMouth = document.getElementById('bot-mouth');
  const moodBtns = Array.from(document.querySelectorAll('.mood-chip[data-mood]'));

  const setMood = (moodId) => {
    const spec = MOODS[moodId];
    if (!spec || !botSvg || !botQuote || !eyeL || !eyeR || !botMouth) return;
    botSvg.setAttribute('class', `mascot-svg mood-${moodId}`);
    botQuote.textContent = spec.quote;
    eyeL.setAttribute('d', spec.leftEye);
    eyeR.setAttribute('d', spec.rightEye);
    botMouth.setAttribute('d', spec.mouth);

    const isFilled = spec.eyeMode === 'star' || spec.eyeMode === 'focus' || spec.eyeMode === 'think';
    const eyeColor = spec.eyeMode === 'star' ? '#ff4d2a' : '#22d3ee';
    eyeL.setAttribute('fill', isFilled ? eyeColor : 'none');
    eyeL.setAttribute('stroke', spec.eyeMode === 'star' ? 'none' : eyeColor);
    eyeR.setAttribute('fill', spec.eyeMode === 'star' || spec.eyeMode === 'focus' ? eyeColor : 'none');
    eyeR.setAttribute('stroke', spec.eyeMode === 'star' ? 'none' : eyeColor);

    moodBtns.forEach((b) => {
      b.setAttribute('aria-pressed', String(b.dataset.mood === moodId));
    });
  };

  moodBtns.forEach((btn) => {
    btn.addEventListener('click', () => setMood(btn.dataset.mood));
  });

  // Quiet Focus Mode toggle (hides mascot completely)
  const mascotCard = document.getElementById('mascot-card');
  const hideMascotBtn = document.getElementById('hide-mascot-btn');
  const restoreMascotBtn = document.getElementById('restore-mascot-btn');
  if (mascotCard && hideMascotBtn && restoreMascotBtn) {
    hideMascotBtn.addEventListener('click', () => {
      mascotCard.hidden = true;
      restoreMascotBtn.hidden = false;
      restoreMascotBtn.focus();
    });
    restoreMascotBtn.addEventListener('click', () => {
      mascotCard.hidden = false;
      restoreMascotBtn.hidden = true;
      hideMascotBtn.focus();
    });
  }
})();
