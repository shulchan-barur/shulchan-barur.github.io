(async function () {
  const { PARTS, PART_ORDER, el, icon, rangeText, rangeShort, fmtDur, totalDur, lessonUrl, lessonCard, toHeb } = SB;
  const $ = (id) => document.getElementById(id);
  const SPOTIFY = 'https://open.spotify.com/show/7yI4ZFXzVXXzbGgMYFyiuz';

  // Sefaria commentaries per part (Hebrew label, Sefaria index title)
  const COMMENTARIES = {
    oc: [['משנה ברורה', 'Mishnah Berurah'], ['מגן אברהם', 'Magen Avraham'], ['ט״ז', 'Turei Zahav on Shulchan Arukh, Orach Chayim'], ['באר היטב', "Ba'er Hetev on Shulchan Arukh, Orach Chayim"]],
    yd: [['ש״ך', "Siftei Kohen on Shulchan Arukh, Yoreh De'ah"], ['ט״ז', "Turei Zahav on Shulchan Arukh, Yoreh De'ah"], ['באר היטב', "Ba'er Hetev on Shulchan Arukh, Yoreh De'ah"]],
    eh: [['חלקת מחוקק', 'Chelkat Mechokek'], ['בית שמואל', 'Beit Shmuel'], ['באר היטב', "Ba'er Hetev on Shulchan Arukh, Even HaEzer"]],
    hm: [['סמ״ע', "Me'irat Einayim on Shulchan Arukh, Choshen Mishpat"], ['ש״ך', 'Siftei Kohen on Shulchan Arukh, Choshen Mishpat'], ['קצות החושן', 'Ketzot HaChoshen on Shulchan Arukh, Choshen Mishpat'], ['באר היטב', "Ba'er Hetev on Shulchan Arukh, Choshen Mishpat"]]
  };
  const SA_TITLE = { oc: 'Shulchan Arukh, Orach Chayim', yd: "Shulchan Arukh, Yoreh De'ah", eh: 'Shulchan Arukh, Even HaEzer', hm: 'Shulchan Arukh, Choshen Mishpat' };

  let data;
  try { data = await SB.loadData(); }
  catch (e) { $('ltitle').textContent = 'לא הצלחנו לטעון את השיעור. נסו לרענן את הדף.'; return; }
  const lessons = data.lessons;
  for (const l of lessons) {
    if (l.topic) continue;
    const host = lessons.find((o) => o.topic && o.part === l.part && l.from >= o.from && l.from <= o.to);
    l.topic = host ? host.topic : '';
  }

  const id = new URLSearchParams(location.search).get('id');
  const lesson = lessons.find((l) => l.id === id);
  if (!lesson) {
    $('ltitle').textContent = 'השיעור לא נמצא';
    $('lmain').append(el('div', { class: 'empty' }, 'ייתכן שהקישור השתנה. ', el('a', { href: './#archive' }, 'לכל השיעורים')));
    document.querySelector('.lesson__side').remove();
    return;
  }
  const part = PARTS[lesson.part];
  document.title = part.name + ' · ' + rangeText(lesson) + ' · שולחן ברור';

  /* ---------- header ---------- */
  $('ltitle').innerHTML = '';
  $('ltitle').append(part.name + ' · ', el('span', null, rangeText(lesson)));
  $('lmeta').textContent = [lesson.topic, fmtDur(totalDur(lesson))].filter(Boolean).join(' · ');
  $('crumbs').append(el('span', { 'aria-hidden': 'true' }, '›'), el('a', { href: './?part=' + lesson.part + '#archive' }, part.name),
    el('span', { 'aria-hidden': 'true' }, '›'), el('span', null, rangeText(lesson)));

  const same = lessons.filter((l) => l.part === lesson.part);
  const idx = same.indexOf(lesson);
  const prev = same[idx - 1], next = same[idx + 1];
  if (prev) $('lnav').append(el('a', { class: 'btn btn--ghost-light', href: lessonUrl(prev) }, '→ השיעור הקודם'));
  if (next) $('lnav').append(el('a', { class: 'btn btn--gold', href: lessonUrl(next) }, 'השיעור הבא ←'));

  /* ---------- media ---------- */
  const main = $('lmain');
  const hasVideo = lesson.video.length > 0, hasAudio = lesson.audio.length > 0;
  const audioCard = () => el('div', { class: 'audiocard' },
    el('div', { class: 'audiocard__head' },
      el('div', { class: 'audiocard__icon' }, icon('headphones')),
      el('div', null, el('div', { class: 'serif', style: 'font-size:22px;font-weight:700' }, 'שיעור שמע'),
        el('small', null, (lesson.topic ? lesson.topic + ' · ' : '') + fmtDur(lesson.audio[0].dur)))),
    el('audio', { controls: true, preload: 'metadata', src: lesson.audio[0].url }));

  const stage = el('div');
  main.append(stage);
  if (hasVideo && hasAudio) {
    // Video and audio of the same lesson. Some phones (content filters / VPN) can't play
    // YouTube embeds, so offer a one-tap switch to audio and remember the choice.
    let mode = SB.prefersAudio() ? 'audio' : 'video';
    const seg = el('div', { class: 'seg', role: 'group', 'aria-label': 'אופן הצפייה' });
    const bV = el('button', { type: 'button', class: 'seg__btn', onclick: () => setMode('video') }, icon('video'), 'וידאו');
    const bA = el('button', { type: 'button', class: 'seg__btn', onclick: () => setMode('audio') }, icon('headphones'), 'שמע בלבד');
    seg.append(bV, bA);
    const hint = el('div', { class: 'hint' }, 'הווידאו לא נטען או מבקש להתחבר ליוטיוב? זה קורה לפעמים עם סינון תוכן או VPN. ',
      el('button', { type: 'button', class: 'linkbtn', onclick: () => setMode('audio', true) }, 'לעבור להאזנה'));
    function setMode(m, remember) {
      mode = m;
      if (remember || m === 'audio') SB.setPrefersAudio(m === 'audio');
      if (m === 'video') SB.setPrefersAudio(false);
      bV.setAttribute('aria-pressed', String(m === 'video'));
      bA.setAttribute('aria-pressed', String(m === 'audio'));
      stage.innerHTML = '';
      if (m === 'video') stage.append(videoPlayer(lesson.video[0].yt, rangeText(lesson)), hint);
      else stage.append(audioCard());
    }
    main.insertBefore(seg, stage);
    setMode(mode);
  } else if (hasVideo) {
    stage.append(videoPlayer(lesson.video[0].yt, rangeText(lesson)));
  } else if (hasAudio) {
    stage.append(audioCard());
  }

  // companion videos: an intro / illustration that is part of the lesson, shown permanently next to the audio
  (lesson.companion || []).forEach((c) => {
    const label = c.title || 'סרטון מלווה';
    main.append(el('section', { class: 'companion', 'aria-label': 'סרטון מלווה: ' + label },
      el('div', { class: 'companion__head' },
        el('div', { class: 'extra__icon' }, icon('video')),
        el('div', null,
          el('div', { class: 'companion__kicker' }, 'סרטון מלווה לשיעור'),
          el('div', { class: 'companion__title serif' }, label),
          el('div', { class: 'extra__sub' }, 'הקדמה והמחשה חשובות להבנת שיעור השמע' + (c.dur ? ' · ' + fmtDur(c.dur) : '')))),
      videoPlayer(c.yt, label),
      el('a', { class: 'companion__link', href: 'https://www.youtube.com/watch?v=' + c.yt, target: '_blank', rel: 'noopener' }, 'לא נטען? פתיחה ביוטיוב')));
  });

  const btns = el('div', { class: 'btns' });
  if (hasVideo) btns.append(el('a', { class: 'btn btn--dark', href: 'https://www.youtube.com/watch?v=' + lesson.video[0].yt, target: '_blank', rel: 'noopener' }, icon('video'), 'פתיחה ביוטיוב'));
  main.append(btns);
  btns.append(el('a', { class: 'btn btn--ghost', href: lesson.link || SPOTIFY, target: '_blank', rel: 'noopener' }, icon('podcast'), lesson.link ? 'הפרק בספוטיפיי' : 'הפודקאסט בספוטיפיי'));
  btns.append(el('button', { class: 'btn btn--ghost', type: 'button', onclick: share }, icon('share'), el('span', null, 'שיתוף')));

  async function share(e) {
    const btn = e.currentTarget, url = location.href, title = document.title;
    try {
      if (navigator.share) await navigator.share({ title, url });
      else { await navigator.clipboard.writeText(url); const t = btn && btn.querySelector('span'); if (t) t.textContent = 'הקישור הועתק'; }
    } catch (_) { /* cancelled */ }
  }

  // continuation clips (video) and extra audio parts
  lesson.extra.forEach((x, i) => {
    const title = lesson.extra.length > 1 ? 'המשך השיעור (' + (i + 1) + ')' : 'המשך השיעור';
    const slot = el('div', { class: 'extra__player', hidden: true });
    const toggle = el('button', { class: 'extra__btn', type: 'button', 'aria-expanded': 'false' }, 'לצפייה כאן');
    toggle.addEventListener('click', () => {
      const opening = slot.hidden;
      slot.hidden = !opening;
      toggle.setAttribute('aria-expanded', String(opening));
      toggle.textContent = opening ? 'סגירה' : 'לצפייה כאן';
      if (opening && !slot.firstChild) {
        slot.append(el('div', { class: 'player' }, el('iframe', {
          src: 'https://www.youtube-nocookie.com/embed/' + x.yt + '?autoplay=1&rel=0&modestbranding=1&hl=he',
          title: title, allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen', allowfullscreen: true })));
      }
      if (!opening) slot.innerHTML = '';
    });
    main.append(el('div', { class: 'extra extra--video' },
      el('div', { class: 'extra__row' },
        el('div', { class: 'extra__icon' }, icon('play')),
        el('div', { class: 'extra__body' }, el('div', { class: 'extra__title' }, title),
          el('div', { class: 'extra__sub' }, 'קטע השלמה' + (x.dur ? ' · ' + fmtDur(x.dur) : ''))),
        toggle),
      slot));
  });
  lesson.audio.slice(1).forEach((a, i) => {
    main.append(el('div', { class: 'extra' },
      el('div', { class: 'extra__icon' }, icon('headphones')),
      el('div', { class: 'extra__body' }, el('div', { class: 'extra__title' }, 'המשך השיעור בשמע' + (lesson.audio.length > 2 ? ' (' + (i + 1) + ')' : '')),
        el('audio', { controls: true, preload: 'none', src: a.url, style: 'width:100%;margin-top:6px' }))));
  });

  // more in this topic
  const near = same.filter((l) => l !== lesson && (l.topic === lesson.topic)).slice(0, 60);
  const around = near.length ? near : same.filter((l) => l !== lesson);
  const pos = Math.max(0, around.findIndex((l) => l.from > lesson.from) - 3);
  const pick = around.slice(pos, pos + 6);
  if (pick.length) main.append(el('div', { class: 'side-list' },
    el('div', { style: 'font-size:14px;font-weight:700;color:#5A6378;margin:8px 0 10px' }, 'עוד ב' + (lesson.topic || part.name)),
    el('div', { class: 'grid' }, pick.map(lessonCard))));

  function videoPlayer(yt, label) {
    const box = el('div', { class: 'player' });
    const poster = el('img', { class: 'player__poster', src: 'https://i.ytimg.com/vi/' + yt + '/hqdefault.jpg', alt: '' });
    const b = el('button', { class: 'player__play', type: 'button', 'aria-label': 'ניגון ' + label });
    b.innerHTML = '<svg aria-hidden="true" width="30" height="30" viewBox="0 0 24 24" fill="currentColor" style="transform:scaleX(-1)"><path d="M6 3v18l15-9z"/></svg>';
    b.addEventListener('click', () => {
      box.innerHTML = '';
      box.append(el('iframe', { src: 'https://www.youtube-nocookie.com/embed/' + yt + '?autoplay=1&rel=0&modestbranding=1&hl=he', title: label, allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen', allowfullscreen: true }));
    });
    box.append(poster, b);
    return box;
  }

  /* ---------- text panel ---------- */
  const total = data.parts[lesson.part] ? data.parts[lesson.part].total : 9999;
  const simList = [];
  for (let n = lesson.from; n <= Math.min(lesson.to, total); n++) simList.push(n);
  let cur = simList[0], tab = 'text', commIdx = 0;
  const simBox = $('simanim');
  if (simList.length < 2) simBox.hidden = true;
  for (const n of simList)
    simBox.append(el('button', { class: 'sim', type: 'button', 'data-n': n, 'aria-pressed': String(n === cur), onclick: () => { cur = n; syncSim(); load(); } }, toHeb(n)));
  function syncSim() { for (const b of simBox.children) b.setAttribute('aria-pressed', String(+b.dataset.n === cur)); }

  $('tabText').addEventListener('click', () => { tab = 'text'; syncTabs(); load(); });
  $('tabComm').addEventListener('click', () => { tab = 'comm'; syncTabs(); load(); });
  function syncTabs() { $('tabText').setAttribute('aria-selected', String(tab === 'text')); $('tabComm').setAttribute('aria-selected', String(tab === 'comm')); }

  const textCache = new Map();
  async function sefaria(ref) {
    if (textCache.has(ref)) return textCache.get(ref);
    const p = fetch('https://www.sefaria.org/api/v3/texts/' + encodeURIComponent(ref) + '?version=hebrew')
      .then((r) => r.ok ? r.json() : null).catch(() => null);
    textCache.set(ref, p);
    return p;
  }
  function cleanHtml(html) {
    const doc = new DOMParser().parseFromString('<div>' + String(html) + '</div>', 'text/html');
    doc.querySelectorAll('sup, i.footnote').forEach((n) => n.remove());
    return (doc.body.textContent || '').replace(/\s+/g, ' ').trim();
  }
  function flat(x) { return Array.isArray(x) ? x.flat(4) : [x]; }

  async function load() {
    const pane = $('textPane');
    pane.innerHTML = '';
    pane.append(el('div', { class: 'loading' }, 'טוען…'));
    const n = cur;
    if (tab === 'text') {
      const j = await sefaria(SA_TITLE[lesson.part] + '.' + n);
      if (n !== cur || tab !== 'text') return;
      pane.innerHTML = '';
      const v = j && j.versions && j.versions[0];
      if (!v) { pane.append(el('div', { class: 'loading' }, 'לא הצלחנו לטעון את הטקסט כרגע. ', el('a', { href: 'https://www.sefaria.org/' + encodeURIComponent(SA_TITLE[lesson.part] + '.' + n), target: '_blank', rel: 'noopener' }, 'לפתיחה בספריא'))); return; }
      const seifim = flat(v.text).map(cleanHtml).filter(Boolean);
      let sub = '';
      if (seifim.length) {
        const m = seifim[0].match(/^(.{3,160}?ובו\s+\S+\s+סעיפי?ם?)\s*:?\s*/);
        if (m) { sub = m[1].replace(/\.\s*ובו/, ' · ובו'); seifim[0] = seifim[0].slice(m[0].length); }
      }
      pane.append(el('div', { class: 'text__h' }, 'סימן ' + toHeb(n)));
      if (sub) pane.append(el('div', { class: 'text__sub' }, sub));
      seifim.forEach((s, i) => {
        const p = el('p', { class: 'seif' }, el('span', { class: 'seif__n' }, toHeb(i + 1)));
        const k = s.search(/(^|\s)הגה(\s|:)/);
        if (k >= 0) {
          p.append(s.slice(0, k).trim(), ' ');
          const rest = s.slice(k).trim().replace(/^הגה:?\s*/, '');
          p.append(el('span', { class: 'rema' }, el('b', null, 'הגה: '), rest));
        } else p.append(s);
        pane.append(p);
      });
      setCredit(v);
    } else {
      const list = COMMENTARIES[lesson.part];
      const chips = el('div', { class: 'comms', role: 'group', 'aria-label': 'בחירת מפרש' });
      list.forEach(([he], i) => chips.append(el('button', { class: 'comm', type: 'button', 'aria-pressed': String(i === commIdx), onclick: () => { commIdx = i; load(); } }, he)));
      const [he, title] = list[commIdx];
      const j = await sefaria(title + '.' + n);
      if (n !== cur || tab !== 'comm') return;
      pane.innerHTML = '';
      pane.append(chips);
      const v = j && j.versions && j.versions[0];
      const items = v ? flat(v.text).map(cleanHtml).filter(Boolean) : [];
      if (!items.length) { pane.append(el('div', { class: 'loading' }, 'אין ל' + he + ' דברים על סימן זה, או שהטקסט לא נטען.')); return; }
      for (const t of items) {
        const m = t.match(/^(\(\S{1,4}\)\s*)?(.{1,60}?)\s[-–]\s(.*)$/);
        const p = el('p', { class: 'cpara' });
        if (m) p.append(el('b', null, (m[1] || '') + m[2] + ' – '), m[3]);
        else p.append(t);
        pane.append(p);
      }
      setCredit(v, he);
    }
    pane.scrollTop = 0;
  }
  function setCredit(v, who) {
    const c = $('credit');
    c.innerHTML = '';
    const lic = v.license && /public domain/i.test(v.license) ? 'נחלת הכלל' : (v.license || '');
    c.append((who ? who + ': ' : 'הטקסט: ') + (v.versionTitle || ''), lic ? ' (' + lic + ')' : '', ' · דרך ', el('a', { href: 'https://www.sefaria.org', target: '_blank', rel: 'noopener' }, 'ספריא'));
  }
  load();
})();
