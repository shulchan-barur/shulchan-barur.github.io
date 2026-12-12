(async function () {
  const { PARTS, PART_ORDER, el, icon, rangeText, fmtDur, totalDur, lessonUrl, matchLesson, lessonCard, toHeb } = SB;
  let data;
  try { data = await SB.loadData(); }
  catch (e) {
    document.getElementById('latestTitle').textContent = 'לא הצלחנו לטעון את רשימת השיעורים. נסו לרענן את הדף.';
    return;
  }
  const lessons = data.lessons;

  // fill missing topics (video-only lessons) from an overlapping lesson
  for (const l of lessons) {
    if (l.topic) continue;
    const host = lessons.find((o) => o.topic && o.part === l.part && l.from >= o.from && l.from <= o.to);
    l.topic = host ? host.topic : '';
  }

  /* ---------- latest ---------- */
  const latest = lessons.find((l) => l.id === data.latest) || lessons[lessons.length - 1];
  if (latest) {
    document.getElementById('latestTitle').innerHTML = '';
    document.getElementById('latestTitle').append(PARTS[latest.part].name, el('br'), rangeText(latest));
    document.getElementById('latestTopic').textContent = [latest.topic, fmtDur(totalDur(latest))].filter(Boolean).join(' · ');
    const media = document.getElementById('latestMedia');
    media.innerHTML = '';
    const useVideo = latest.video && latest.video.length && !(SB.prefersAudio() && latest.audio && latest.audio.length);
    if (useVideo) media.append(videoPlayer(latest.video[0].yt, rangeText(latest)));
    else if (latest.audio && latest.audio.length) {
      media.append(el('div', { class: 'audiocard' },
        el('div', { class: 'audiocard__head' },
          el('div', { class: 'audiocard__icon' }, icon('headphones')),
          el('div', null, el('div', { class: 'serif', style: 'font-size:22px;font-weight:700' }, PARTS[latest.part].name + ' · ' + rangeText(latest)),
            el('small', null, latest.topic || 'שיעור שמע'))),
        el('audio', { controls: true, preload: 'none', src: latest.audio[0].url })));
    }
    const btns = document.getElementById('latestBtns');
    btns.append(el('a', { class: 'btn btn--dark', href: lessonUrl(latest) }, icon('book'), 'לדף השיעור עם הטקסט'));
    if (latest.video && latest.video.length)
      btns.append(el('a', { class: 'btn btn--ghost', href: 'https://www.youtube.com/watch?v=' + latest.video[0].yt, target: '_blank', rel: 'noopener' }, icon('video'), 'צפייה ביוטיוב'));
    else
      btns.append(el('a', { class: 'btn btn--ghost', href: latest.link || 'https://open.spotify.com/show/7yI4ZFXzVXXzbGgMYFyiuz', target: '_blank', rel: 'noopener' }, icon('podcast'), 'האזנה בספוטיפיי'));
  }

  function videoPlayer(yt, label) {
    const box = el('div', { class: 'player' });
    const poster = el('img', { class: 'player__poster', src: 'https://i.ytimg.com/vi/' + yt + '/hqdefault.jpg', alt: '' });
    const btn = el('button', { class: 'player__play', type: 'button', 'aria-label': 'ניגון ' + label });
    btn.innerHTML = '<svg aria-hidden="true" width="30" height="30" viewBox="0 0 24 24" fill="currentColor" style="transform:scaleX(-1)"><path d="M6 3v18l15-9z"/></svg>';
    btn.addEventListener('click', () => {
      box.innerHTML = '';
      box.append(el('iframe', {
        src: 'https://www.youtube-nocookie.com/embed/' + yt + '?autoplay=1&rel=0&modestbranding=1&hl=he',
        title: label, allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen', allowfullscreen: true
      }));
    });
    box.append(poster, btn);
    return box;
  }

  /* ---------- progress ---------- */
  const parts = data.parts;
  let learned = 0, total = 0;
  const bars = document.getElementById('bars');
  for (const p of PART_ORDER) {
    const info = parts[p];
    learned += info.learned; total += info.total;
    const pct = info.total ? info.learned / info.total : 0;
    const status = info.learned === 0 ? 'טרם החל' : info.learned >= info.total ? 'נלמד במלואו' : 'בלימוד';
    bars.append(el('div', null,
      el('div', { class: 'bar__top' }, el('strong', null, info.name),
        el('span', null, info.learned + ' מתוך ' + info.total + ' · ' + status)),
      el('div', { class: 'bar__track', role: 'progressbar', 'aria-label': info.name, 'aria-valuemin': '0', 'aria-valuemax': String(info.total), 'aria-valuenow': String(info.learned) },
        el('div', { class: 'bar__fill', style: 'width:' + (pct * 100).toFixed(1) + '%' }))));
  }
  const pctAll = total ? learned / total : 0;
  const C = 2 * Math.PI * 92;
  document.getElementById('ringFill').setAttribute('stroke-dasharray', (C * pctAll).toFixed(1) + ' ' + C.toFixed(1));
  document.getElementById('ringPct').textContent = Math.round(pctAll * 100) + '%';
  document.getElementById('ring').setAttribute('aria-label', learned + ' מתוך ' + total + ' סימנים נלמדו');
  const done = PART_ORDER.filter((p) => parts[p].learned >= parts[p].total).map((p) => parts[p].name);
  const active = PART_ORDER.filter((p) => parts[p].learned > 0 && parts[p].learned < parts[p].total).map((p) => parts[p].name);
  document.getElementById('progressText').textContent =
    learned.toLocaleString('he-IL') + ' מתוך ' + total.toLocaleString('he-IL') + ' סימנים כבר נלמדו ועלו לאתר.' +
    (done.length ? ' ' + done.join(' ו') + ' נלמד במלואו.' : '') +
    (active.length ? ' הלימוד נמשך ב' + active.join(' וב') + '.' : '');

  /* ---------- part cards ---------- */
  const cards = document.getElementById('partCards');
  for (const p of PART_ORDER) {
    const info = PARTS[p];
    const count = lessons.filter((l) => l.part === p).length;
    cards.append(el('button', { class: 'part part--' + p, type: 'button', onclick: () => { setPart(p); document.getElementById('archive').scrollIntoView({ behavior: 'smooth' }); } },
      el('span', { class: 'part__letter', 'aria-hidden': 'true' }, info.letter),
      el('div', { class: 'part__num' }, info.num),
      el('div', { class: 'part__name' }, info.name),
      el('div', { class: 'part__desc' }, info.desc),
      el('div', { class: 'part__count' }, count ? count + ' שיעורים' : 'בקרוב')));
  }

  /* ---------- archive ---------- */
  const params = new URLSearchParams(location.search);
  let part = params.get('part') && PARTS[params.get('part')] ? params.get('part') : 'all';
  const qInput = document.getElementById('q');
  qInput.value = params.get('q') || '';
  const chips = document.getElementById('partChips');
  const chipDefs = [['all', 'הכל']].concat(PART_ORDER.map((p) => [p, PARTS[p].name]));
  for (const [id, name] of chipDefs)
    chips.append(el('button', { class: 'chip', type: 'button', 'data-part': id, 'aria-pressed': String(id === part), onclick: () => setPart(id) }, name));

  function setPart(p) {
    part = p;
    for (const c of chips.children) c.setAttribute('aria-pressed', String(c.dataset.part === p));
    render();
  }
  document.getElementById('searchForm').addEventListener('submit', (e) => { e.preventDefault(); render(); });
  qInput.addEventListener('input', () => render());

  function render() {
    const q = qInput.value;
    const list = lessons.filter((l) => (part === 'all' || l.part === part) && matchLesson(l, q));
    const results = document.getElementById('results');
    results.innerHTML = '';
    if (!list.length) {
      results.append(el('div', { class: 'empty' }, part !== 'all' && !lessons.some((l) => l.part === part)
        ? 'השיעורים ב' + PARTS[part].name + ' עוד לא התחילו. הם יופיעו כאן כשיעלו.'
        : 'לא נמצאו שיעורים. נסו סימן אחר, למשל "קכח", או מילה מנושא.'));
      return;
    }
    // group by part + topic, keeping order
    const groups = [];
    for (const l of list) {
      const key = l.part + '|' + (l.topic || '');
      let g = groups[groups.length - 1];
      if (!g || g.key !== key) { g = { key, part: l.part, topic: l.topic, items: [] }; groups.push(g); }
      g.items.push(l);
    }
    for (const g of groups) {
      const first = g.items[0], last = g.items[g.items.length - 1];
      const span = first.from === last.to ? 'סימן ' + toHeb(first.from) : 'סימנים ' + toHeb(first.from) + '–' + toHeb(last.to);
      const open = !!q.trim() || groups.length <= 3;
      results.append(el('details', { class: 'topic', open },
        el('summary', { class: 'topic__title' }, el('span', null, g.topic || PARTS[g.part].name), el('small', null, PARTS[g.part].name + ' · ' + span + ' · ' + g.items.length + ' שיעורים'), mediaBadges(g.items)),
        el('div', { class: 'grid' }, g.items.map(lessonCard))));
    }
  }
  function mediaBadges(items) {
    const v = items.filter((l) => l.video && l.video.length).length;
    const a = items.filter((l) => l.audio && l.audio.length).length;
    const box = el('span', { class: 'media-badges' });
    if (v) box.append(el('span', { class: 'mb mb--video', title: v + ' שיעורים בווידאו' }, icon('video'), 'וידאו' + (v < items.length ? ' ' + v : '')));
    if (a) box.append(el('span', { class: 'mb mb--audio', title: a + ' שיעורים בשמע' }, icon('headphones'), 'שמע' + (a < items.length ? ' ' + a : '')));
    return box;
  }
  render();
  if (params.get('q') || params.get('part')) document.getElementById('archive').scrollIntoView();
})();
