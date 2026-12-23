/* 客席で開くページ: 言葉の切り替え・画面を暗くする・端末への保存。どれも、このページの中だけで動く */
(function () {
  var root = document.documentElement, pg = document.querySelector('.pg'), tools = pg && pg.querySelector('.pg-tools');
  if (!tools) return;
  var langBtn = tools.querySelector('[data-pg-lang]'), darkBtn = tools.querySelector('[data-pg-dark]');
  function setLang(l) {
    pg.querySelectorAll('[data-l]').forEach(function (n) { n.hidden = n.getAttribute('data-l') !== l; });
    pg.lang = l;
    langBtn.textContent = l === 'en' ? '日本語' : 'English';
    langBtn.lang = l === 'en' ? 'ja' : 'en';
  }
  langBtn.addEventListener('click', function () {
    var l = pg.lang === 'en' ? 'ja' : 'en';
    setLang(l);
    // 英語で開いた状態のまま、読み込み直したり人に送ったりできるように、アドレスに #en を付ける
    history.replaceState(null, '', location.pathname + location.search + (l === 'en' ? '#en' : ''));
  });
  if (location.hash === '#en') setLang('en'); else langBtn.lang = 'en';
  // もともと暗い配色の端末では、暗くするボタンは要らない
  if (window.matchMedia('(prefers-color-scheme: dark)').matches) darkBtn.hidden = true;
  darkBtn.addEventListener('click', function () {
    var on = root.classList.toggle('pg-dark');
    darkBtn.setAttribute('aria-pressed', on);
    darkBtn.querySelector('[data-l=ja]').textContent = on ? '画面を明るくする' : '画面を暗くする';
    darkBtn.querySelector('[data-l=en]').textContent = on ? 'Brighten the screen' : 'Dim the screen';
    document.querySelectorAll('meta[name=theme-color]').forEach(function (m) { if (/light/.test(m.media)) m.content = on ? '#171513' : '#f3eee4'; });
  });
  tools.hidden = false;
  // 保存: このページと、見た目に要るファイルだけ。使えない環境では何も出さない
  if (!('serviceWorker' in navigator) || !window.caches) return;
  navigator.serviceWorker.register('/program/sw.js').then(function () { return caches.open('kagura-program-v1'); }).then(function (c) {
    var files = [location.pathname, '/washi.svg', '/washi-dark.svg', '/symbol-96.png'];
    document.querySelectorAll('link[rel=stylesheet]').forEach(function (l) { var u = new URL(l.href); if (u.origin === location.origin) files.push(u.pathname); });
    return c.addAll(files);
  }).then(function () { return navigator.serviceWorker.ready; }).then(function () { pg.querySelector('.pg-saved').hidden = false; }).catch(function () {});
})();
