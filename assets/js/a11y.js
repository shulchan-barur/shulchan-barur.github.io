/* Accessibility helpers: skip link + a small accessibility menu (no third-party service). */
(function () {
  const KEY = 'sb-a11y';
  const root = document.documentElement;
  let state = {};
  try { state = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (_) { state = {}; }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (_) {} };

  function apply() {
    root.style.setProperty('--zoom', String(state.zoom || 1));
    root.classList.toggle('a11y-zoom', (state.zoom || 1) !== 1);
    root.classList.toggle('a11y-contrast', !!state.contrast);
    root.classList.toggle('a11y-links', !!state.links);
    root.classList.toggle('a11y-font', !!state.font);
    root.classList.toggle('a11y-still', !!state.still);
  }
  apply();

  function build() {
    // skip link
    const main = document.querySelector('main');
    if (main) {
      if (!main.id) main.id = 'main';
      main.setAttribute('tabindex', '-1');
      const skip = document.createElement('a');
      skip.className = 'skip-link';
      skip.href = '#' + main.id;
      skip.textContent = 'דילוג לתוכן הראשי';
      document.body.prepend(skip);
    }

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'a11y-btn';
    btn.setAttribute('aria-label', 'תפריט נגישות');
    btn.setAttribute('aria-expanded', 'false');
    btn.setAttribute('aria-controls', 'a11yPanel');
    btn.innerHTML = '<svg aria-hidden="true" width="28" height="28" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="4" r="2.2"/><path d="M20 8.2c-2.6.7-5.2 1-8 1s-5.4-.3-8-1l-.5 1.9c2.1.6 4.3.9 6.5 1.1V14l-2.3 7.4 1.9.6L12 15.6l2.4 6.4 1.9-.6L14 14v-2.8c2.2-.2 4.4-.5 6.5-1.1z"/></svg>';

    const panel = document.createElement('div');
    panel.className = 'a11y-panel';
    panel.id = 'a11yPanel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', 'הגדרות נגישות');
    panel.hidden = true;

    const title = document.createElement('div');
    title.className = 'a11y-title';
    title.textContent = 'נגישות';
    panel.append(title);

    const zoomRow = document.createElement('div');
    zoomRow.className = 'a11y-row';
    const zoomLabel = document.createElement('span');
    const showZoom = () => { zoomLabel.textContent = 'גודל טקסט: ' + Math.round((state.zoom || 1) * 100) + '%'; };
    const mk = (text, label, fn) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'a11y-step'; b.textContent = text; b.setAttribute('aria-label', label); b.addEventListener('click', fn); return b; };
    zoomRow.append(
      mk('א−', 'הקטנת טקסט', () => { state.zoom = Math.max(1, +((state.zoom || 1) - 0.15).toFixed(2)); save(); apply(); showZoom(); }),
      zoomLabel,
      mk('א+', 'הגדלת טקסט', () => { state.zoom = Math.min(1.6, +((state.zoom || 1) + 0.15).toFixed(2)); save(); apply(); showZoom(); }));
    showZoom();
    panel.append(zoomRow);

    const toggles = [['contrast', 'ניגודיות גבוהה'], ['links', 'הדגשת קישורים'], ['font', 'גופן פשוט וקריא'], ['still', 'עצירת אנימציות']];
    const toggleBtns = [];
    for (const [k, label] of toggles) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'a11y-toggle';
      b.textContent = label;
      b.setAttribute('aria-pressed', String(!!state[k]));
      b.addEventListener('click', () => { state[k] = !state[k]; b.setAttribute('aria-pressed', String(!!state[k])); save(); apply(); });
      toggleBtns.push([k, b]);
      panel.append(b);
    }
    const reset = document.createElement('button');
    reset.type = 'button';
    reset.className = 'a11y-reset';
    reset.textContent = 'איפוס הגדרות';
    reset.addEventListener('click', () => { state = {}; save(); apply(); showZoom(); for (const [, b] of toggleBtns) b.setAttribute('aria-pressed', 'false'); });
    const link = document.createElement('a');
    link.href = 'accessibility.html';
    link.className = 'a11y-link';
    link.textContent = 'הצהרת נגישות';
    panel.append(reset, link);

    function close(focusBtn) { panel.hidden = true; btn.setAttribute('aria-expanded', 'false'); if (focusBtn) btn.focus(); }
    btn.addEventListener('click', () => {
      const open = panel.hidden;
      panel.hidden = !open;
      btn.setAttribute('aria-expanded', String(open));
      if (open) panel.querySelector('button').focus();
    });
    panel.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(true); });
    document.addEventListener('click', (e) => { if (!panel.hidden && !panel.contains(e.target) && e.target !== btn && !btn.contains(e.target)) close(false); });

    document.body.append(btn, panel);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build); else build();
})();
