/* Shared helpers for שולחן ברור */
(function () {
  const HEB = { 'א':1,'ב':2,'ג':3,'ד':4,'ה':5,'ו':6,'ז':7,'ח':8,'ט':9,'י':10,'כ':20,'ך':20,'ל':30,'מ':40,'ם':40,'נ':50,'ן':50,'ס':60,'ע':70,'פ':80,'ף':80,'צ':90,'ץ':90,'ק':100,'ר':200,'ש':300,'ת':400 };

  function toHeb(n) {
    let out = '';
    for (const [v, l] of [[400,'ת'],[300,'ש'],[200,'ר'],[100,'ק']]) while (n >= v) { out += l; n -= v; }
    if (n === 15) return out + 'טו';
    if (n === 16) return out + 'טז';
    for (const [v, l] of [[90,'צ'],[80,'פ'],[70,'ע'],[60,'ס'],[50,'נ'],[40,'מ'],[30,'ל'],[20,'כ'],[10,'י']]) if (n >= v) { out += l; n -= v; break; }
    for (const [v, l] of [[9,'ט'],[8,'ח'],[7,'ז'],[6,'ו'],[5,'ה'],[4,'ד'],[3,'ג'],[2,'ב'],[1,'א']]) if (n >= v) { out += l; break; }
    return out;
  }

  function hebToInt(word) {
    const w = String(word).replace(/["'״׳]/g, '').trim();
    if (!w) return null;
    if (/^\d+$/.test(w)) return parseInt(w, 10);
    let sum = 0;
    for (const ch of w) { if (!(ch in HEB)) return null; sum += HEB[ch]; }
    return sum;
  }

  const PARTS = {
    oc: { name: 'אורח חיים', letter: 'א', num: 'חלק ראשון', desc: 'סדר היום, תפילה, ברכות, שבת ומועדים', sefaria: 'Orach_Chayim' },
    yd: { name: 'יורה דעה', letter: 'ב', num: 'חלק שני', desc: 'איסור והיתר, כשרות ושאר מצוות', sefaria: "Yoreh_De'ah" },
    eh: { name: 'אבן העזר', letter: 'ג', num: 'חלק שלישי', desc: 'הלכות המשפחה והבית', sefaria: 'Even_HaEzer' },
    hm: { name: 'חושן משפט', letter: 'ד', num: 'חלק רביעי', desc: 'דיינים, ממונות ומשא ומתן', sefaria: 'Choshen_Mishpat' }
  };
  const PART_ORDER = ['oc', 'yd', 'eh', 'hm'];

  function rangeText(l) {
    if (l.from === l.to) return 'סימן ' + toHeb(l.from) + (l.piece ? ' (חלק ' + l.piece + ')' : '');
    return 'סימנים ' + toHeb(l.from) + '–' + toHeb(l.to);
  }
  function rangeShort(l) {
    return l.from === l.to ? toHeb(l.from) + (l.piece ? ' · ' + l.piece : '') : toHeb(l.from) + '–' + toHeb(l.to);
  }
  function fmtDur(sec) {
    if (!sec) return '';
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s).padStart(2, '0');
  }
  function totalDur(l) {
    const v = (l.video || []).reduce((a, x) => a + (x.dur || 0), 0);
    const a = (l.audio || []).reduce((s, x) => s + (x.dur || 0), 0);
    return v || a;
  }

  let cache = null;
  async function loadData() {
    if (cache) return cache;
    const res = await fetch('data/lessons.json', { cache: 'no-cache' });
    if (!res.ok) throw new Error('lessons.json ' + res.status);
    cache = await res.json();
    return cache;
  }

  function el(tag, attrs, ...children) {
    const node = document.createElement(tag);
    if (attrs) for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === 'class') node.className = v;
      else if (k === 'text') node.textContent = v;
      else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
      else node.setAttribute(k, v === true ? '' : v);
    }
    for (const c of children.flat()) if (c != null) node.append(c instanceof Node ? c : document.createTextNode(c));
    return node;
  }

  const ICON = {
    play: '<svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="currentColor" style="transform:scaleX(-1)"><path d="M6 3v18l15-9z"/></svg>',
    video: '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2.5" y="5" width="19" height="14" rx="3.5"/><path d="M10 9.2v5.6l4.8-2.8z" fill="currentColor" stroke="none"/></svg>',
    podcast: '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9.5"/><path d="M7.5 10.2c3-1 6.3-.8 9 .6M8.2 13.2c2.4-.7 5-.5 7.2.5M9 16c1.8-.4 3.7-.3 5.3.4"/></svg>',
    book: '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M12 6.5C10 5 7 4.5 3 4.5v14c4 0 7 .5 9 2 2-1.5 5-2 9-2v-14c-4 0-7 .5-9 2z"/><path d="M12 6.5v14"/></svg>',
    share: '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="18" cy="5" r="2.6"/><circle cx="6" cy="12" r="2.6"/><circle cx="18" cy="19" r="2.6"/><path d="M8.3 10.8l7.4-4.4M8.3 13.2l7.4 4.4"/></svg>',
    headphones: '<svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M3 18v-6a9 9 0 0 1 18 0v6"/><path d="M21 19a2 2 0 0 1-2 2h-1v-6h3zM3 19a2 2 0 0 0 2 2h1v-6H3z"/></svg>'
  };
  function icon(name) { const s = document.createElement('span'); s.innerHTML = ICON[name]; return s.firstChild; }

  function lessonUrl(l) { return 'lesson.html?id=' + encodeURIComponent(l.id); }

  /** search: Hebrew numeral / digits -> by siman; otherwise text in topic/label/part */
  function matchLesson(l, q) {
    q = q.trim();
    if (!q) return true;
    const hay = [PARTS[l.part].name, l.topic, l.label, rangeText(l)].join(' ');
    const textHit = q.split(/\s+/).every((w) => hay.includes(w));
    // a single word may also be a siman number ("קכח", "128"); words like "פסח" match both ways
    const cleaned = q.replace(/^סימ(ן|נים)\s*/, '');
    const n = /\s/.test(cleaned) ? null : hebToInt(cleaned);
    const numHit = !!n && n <= 697 && n >= l.from && n <= l.to;
    return textHit || numHit;
  }

  function lessonCard(l) {
    const tags = el('span', { class: 'tags' },
      (l.video && l.video.length) ? el('span', { class: 'tag', title: 'וידאו' }, icon('play'), 'וידאו') : null,
      (l.audio && l.audio.length) ? el('span', { class: 'tag', title: 'שמע' }, icon('headphones'), 'שמע') : null);
    return el('a', { class: 'card', href: lessonUrl(l) },
      el('div', { class: 'card__top' }, el('span', { class: 'card__range' }, rangeShort(l))),
      el('div', { class: 'card__body' },
        el('span', null, el('span', { class: 'card__part' }, PARTS[l.part].name), ' · ', fmtDur(totalDur(l))),
        tags));
  }

  function prefersAudio() { try { return localStorage.getItem('sb-mode') === 'audio'; } catch (_) { return false; } }
  function setPrefersAudio(v) { try { v ? localStorage.setItem('sb-mode', 'audio') : localStorage.removeItem('sb-mode'); } catch (_) {} }

  window.SB = { prefersAudio, setPrefersAudio, toHeb, hebToInt, PARTS, PART_ORDER, rangeText, rangeShort, fmtDur, totalDur, loadData, el, icon, lessonUrl, matchLesson, lessonCard };
})();
