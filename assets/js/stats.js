/* מונה כניסות (GoatCounter): בלי עוגיות ובלי פרטים מזהים. הנתונים: https://<CODE>.goatcounter.com
   count.js הוא הסקריפט הרשמי של GoatCounter (רישיון ISC), שמור כאן כמו שהוא. */
(function () {
  const CODE = 'shulchan-barur';
  if (!CODE || location.hostname !== 'shulchan-barur.github.io') return;

  // One path per page: /, /lesson.html?id=..., /accessibility.html (search and share parameters are dropped)
  const id = new URLSearchParams(location.search).get('id');
  const isLesson = location.pathname.endsWith('/lesson.html');
  const path = isLesson && id ? '/lesson.html?id=' + encodeURIComponent(id) : location.pathname.replace(/index\.html$/, '');

  window.goatcounter = { no_onload: true, no_events: true, endpoint: 'https://' + CODE + '.goatcounter.com/count' };
  const s = document.createElement('script');
  s.async = true;
  s.src = 'assets/js/count.js';
  s.onload = () => {
    // The lesson's name is set only after its data loads; wait for it, up to 5 seconds
    const first = Date.now();
    (function send() {
      if (isLesson && !/ · .* · /.test(document.title) && Date.now() - first < 5000) return setTimeout(send, 200);
      window.goatcounter.count({ path, title: document.title });
    })();
  };
  document.head.append(s);
})();
