// Browser-tab icon + sidebar/login logo.
// The icon comes from Settings -> Logo 1 (so you control it there). It is remembered in this
// browser, so the tab icon and the login logo show immediately on the next visit.
// Before the first login the default medical-cross icon (favicon.svg) is used.
(function () {
  var KEY = 'medcert.brand';

  function setIcon(href) {
    var links = document.querySelectorAll('link[rel="icon"], link[rel="shortcut icon"], link[rel="apple-touch-icon"]');
    links.forEach(function (l) { l.parentNode.removeChild(l); });
    ['icon', 'apple-touch-icon'].forEach(function (rel) {
      var l = document.createElement('link');
      l.rel = rel; l.type = 'image/png'; l.href = href;
      document.head.appendChild(l);
    });
  }

  function setLogos(src) {
    document.querySelectorAll('img.brand-logo').forEach(function (img) {
      if (src) { img.src = src; img.hidden = false; } else { img.removeAttribute('src'); img.hidden = true; }
    });
    document.querySelectorAll('.brand-glyph').forEach(function (g) { g.style.display = src ? 'none' : ''; });
  }

  function apply(b) {
    if (!b) return;
    setIcon(b.icon);
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setLogos(b.logo); });
    else setLogos(b.logo);
  }

  // Draw the logo, shrunk to fit (never stretched), onto a transparent square.
  function square(img, size) {
    var c = document.createElement('canvas'); c.width = c.height = size;
    var ctx = c.getContext('2d');
    var k = Math.min(size / img.width, size / img.height);
    var w = img.width * k, h = img.height * k;
    ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
    return c.toDataURL('image/png');
  }

  function set(dataUrl) {
    if (!dataUrl) {
      try { localStorage.removeItem(KEY); } catch (e) {}
      var d = document.querySelector('link[rel="icon"]');
      document.querySelectorAll('link[rel="icon"], link[rel="apple-touch-icon"]').forEach(function (l) { l.parentNode.removeChild(l); });
      var def = document.createElement('link'); def.rel = 'icon'; def.type = 'image/svg+xml'; def.href = 'favicon.svg'; document.head.appendChild(def);
      setLogos(null);
      return;
    }
    var img = new Image();
    img.onload = function () {
      var b = { icon: square(img, 64), logo: square(img, 160) };
      try { localStorage.setItem(KEY, JSON.stringify(b)); } catch (e) {}
      apply(b);
    };
    img.src = dataUrl;
  }

  window.MedcertBrand = { set: set };

  try { apply(JSON.parse(localStorage.getItem(KEY) || 'null')); } catch (e) {}
})();
