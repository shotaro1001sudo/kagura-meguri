// Failed creatives stay hidden; recheck their parent when the consent controller
// changes other banners. Never mount VC tags or override its consent decision.
(function () {
  var failed = new WeakSet();
  function check(band) {
    var shown = [].some.call(band.querySelectorAll('.stay-banner'), function (b) {
      if (failed.has(b)) b.hidden = true;
      return !b.hidden;
    });
    // 画像の成否と、検索リンク・公演案内が使えるかは別に判定する。
    var hint = band.querySelector('.trip-hint');
    if (hint) hint.hidden = !shown;
    var alternatives = band.querySelector('.trip-option > a, .trip-option > [data-vc-ad]:not([hidden]) > a, .hotel-card, .afflist a');
    band.hidden = !shown && !alternatives && !band.querySelector('.stay-events a');
    if (band.querySelector('#stay-h')) {
      document.querySelectorAll('[data-trip-jump]').forEach(function (jump) {
        jump.hidden = !shown && !alternatives;
      });
    }
  }
  function sync() {
    document.querySelectorAll('.trip-band, .aff, .stay').forEach(function (band) {
      if (band.querySelector('.stay-banner, .trip-option')) check(band);
    });
  }
  function creative(img, success) {
    // 画像だけの広告は欠けた状態で出さない。品名が読めるリンクは文字を残す。
    var part = img.closest('.nearby-banner, .rail-banner, .strip-banner, .pick.has-img');
    if (part) {
      var caption = part.matches('.strip-card, .pick.has-img') && part.textContent.trim();
      if (caption) {
        part.classList.toggle('missing-art', !success);
      } else {
        part.classList.toggle('missing-banner', !success);
      }
      return;
    }
    var banner = img.closest('.stay-banner');
    var band = banner && banner.closest('.trip-band, .aff, .stay');
    if (!band) return;
    if (success) {
      failed.delete(banner);
      // A late load after rejection must not reveal a VC slot.
      if (!banner.hasAttribute('data-vc-ad') ||
          window.kaguraVcConsent?.state === 'allowed') banner.hidden = false;
    } else {
      failed.add(banner);
      banner.hidden = true;
    }
    check(band);
  }
  document.addEventListener('error', function (e) { if (e.target?.tagName === 'IMG') creative(e.target, false); }, true);
  document.addEventListener('load', function (e) { if (e.target?.tagName === 'IMG') creative(e.target, true); }, true);
  window.addEventListener('kagura:ads-ready', sync);
  document.querySelectorAll('.stay-banner img, .nearby-banner img, .rail-banner img, .strip-banner img, .pick.has-img img').forEach(function (img) {
    if (img.complete && !img.naturalWidth) creative(img, false);
  });
  sync();
})();
