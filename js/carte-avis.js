/* =====================================================================
   Oxalis — carte de France des avis clients (« Pourquoi choisir Oxalis »)
   - Le fond de carte (départements, Grand Est et Marne en vert) est un SVG
     écrit dans index.html. Sa projection est dans l'attribut data-geo :
     « lng0,lat0,cos,k » → x = (lng - lng0) × cos × k ; y = (lat0 - lat) × k.
   - Les avis viennent de /avis.json, rempli à la main avec les vrais avis
     Google d'Adrien (nom, ville, lat, lng, texte). Chaque avis devient un point
     avec les initiales du client, posé sur sa ville. La carte de l'avis
     s'affiche sous la France ; défilement automatique toutes les ~5 s.
   - Sans avis : seulement Reims et la zone en vert.
   Aucun service extérieur, aucun cookie. Immobile si « réduire les animations ».
   ===================================================================== */
(function () {
  'use strict';
  var wrap = document.querySelector('[data-avis-carte]');
  if (!wrap) return;

  var AUTO_MS = 5200, HOLD_MS = 9000;
  var reduce = false;
  try { reduce = matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) {}
  var svg = wrap.querySelector('svg[data-geo]');
  var pinsBox = wrap.querySelector('.fr-map__pins');
  var cardBox = wrap.querySelector('[data-avis-card]');
  var lgAvis = wrap.querySelector('.fr-map__lg-avis');
  var geo = svg.getAttribute('data-geo').split(',').map(Number);
  var vb = svg.viewBox.baseVal;

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function initials(n) { return String(n || '?').trim().split(/\s+/).slice(0, 2).map(function (p) { return p[0] || ''; }).join('').toUpperCase(); }
  function pos(lat, lng) {
    return { x: (lng - geo[0]) * geo[2] * geo[3] / vb.width * 100, y: (geo[1] - lat) * geo[3] / vb.height * 100 };
  }

  // Apparition des points quand la carte arrive à l'écran.
  new IntersectionObserver(function (en, obs) {
    if (en[0] && en[0].isIntersecting) { wrap.classList.add('is-in'); obs.disconnect(); }
  }, { threshold: 0.25 }).observe(wrap);

  fetch('/avis.json', { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }).then(function (data) {
    data = data || { lienGoogle: '', avis: [] };
    var items = (Array.isArray(data.avis) ? data.avis : []).filter(function (a) {
      return a && a.texte && a.nom && isFinite(a.lat) && isFinite(a.lng) && a.lat > 41 && a.lat < 51.5 && a.lng > -5.5 && a.lng < 10;
    });
    if (!items.length) return;
    if (lgAvis) lgAvis.hidden = false;

    // Plusieurs clients dans la même ville : les points sont répartis en petit cercle autour.
    var groups = {};
    items.forEach(function (a, i) { var k = (+a.lat).toFixed(2) + ',' + (+a.lng).toFixed(2); (groups[k] = groups[k] || []).push(i); });
    var feat = 0, hold = 0, hover = false, lastAuto = performance.now();

    var pins = items.map(function (a, i) {
      var p = pos(+a.lat, +a.lng), k = (+a.lat).toFixed(2) + ',' + (+a.lng).toFixed(2), g = groups[k], j = g.indexOf(i);
      // Un client à Reims même : le point se pose un peu au-dessus du point de Reims.
      var near = Math.hypot(+a.lat - 49.26, +a.lng - 4.03) < 0.08;
      if (g.length > 1 || near) {
        var ang = (j / Math.max(g.length, 1)) * Math.PI * 2 - Math.PI / 2 + (near ? -0.6 : 0), r = near ? 5.6 : 3.6;
        p.x += Math.cos(ang) * r; p.y += Math.sin(ang) * r * 1.04;
      }
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'gl-pin';
      b.style.left = p.x.toFixed(2) + '%'; b.style.top = p.y.toFixed(2) + '%'; b.style.setProperty('--i', i);
      b.setAttribute('aria-label', 'Voir l\'avis de ' + a.nom + (a.ville ? ', ' + a.ville : ''));
      b.innerHTML = '<span class="gl-pin__ping" aria-hidden="true"></span><span class="gl-pin__face" aria-hidden="true">' + esc(initials(a.nom)) + '</span>';
      b.addEventListener('pointerenter', function (e) { if (e.pointerType === 'touch') return; hover = true; show(i); });
      b.addEventListener('pointerleave', function () { hover = false; lastAuto = performance.now(); });
      b.addEventListener('click', function () { show(i); hold = performance.now() + HOLD_MS; });
      pinsBox.appendChild(b);
      return b;
    });

    var stars = function (n) { var h = ''; for (var k = 0; k < 5; k++) h += '<svg viewBox="0 0 20 20" class="' + (k < n ? 'on' : '') + '" aria-hidden="true"><path d="m10 2.2 2.4 4.9 5.4.8-3.9 3.8.9 5.4L10 14.6l-4.8 2.5.9-5.4-3.9-3.8 5.4-.8Z"/></svg>'; return h; };
    function render() {
      var a = items[feat], note = Math.max(0, Math.min(5, Math.round(+a.note || 0)));
      var meta = [a.ville, a.pays && a.pays !== 'FR' ? a.pays : ''].filter(Boolean).join(' · ');
      cardBox.innerHTML =
        '<div class="avis-card__top"><span class="avis-card__src"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M21.6 12.2c0-.7-.1-1.4-.2-2H12v3.8h5.4a4.6 4.6 0 0 1-2 3v2.5h3.2c1.9-1.7 3-4.3 3-7.3Z"/><path fill="currentColor" opacity=".75" d="M12 22c2.7 0 5-.9 6.6-2.5l-3.2-2.5c-.9.6-2 1-3.4 1-2.6 0-4.8-1.8-5.6-4.1H3.1v2.6A10 10 0 0 0 12 22Z"/><path fill="currentColor" opacity=".55" d="M6.4 13.9a6 6 0 0 1 0-3.8V7.5H3.1a10 10 0 0 0 0 9Z"/><path fill="currentColor" opacity=".4" d="M12 6c1.5 0 2.8.5 3.8 1.5l2.9-2.9A10 10 0 0 0 3.1 7.5l3.3 2.6C7.2 7.8 9.4 6 12 6Z"/></svg>Avis Google</span>' +
        (note ? '<span class="avis-card__stars" role="img" aria-label="Noté ' + note + ' sur 5">' + stars(note) + '</span>' : '') +
        (items.length > 1 ? '<span class="avis-card__nav"><button type="button" data-avis-prev aria-label="Avis précédent">‹</button><span>' + (feat + 1) + ' / ' + items.length + '</span><button type="button" data-avis-next aria-label="Avis suivant">›</button></span>' : '') +
        '</div><blockquote class="avis-card__q"><p>' + esc(a.texte) + '</p></blockquote>' +
        '<figcaption class="avis-card__who"><span class="avis-card__av" aria-hidden="true">' + esc(initials(a.nom)) + '</span><span class="avis-card__name"><b>' + esc(a.nom) + '</b>' + (meta ? '<span>' + esc(meta) + '</span>' : '') + '</span>' +
        (a.lien ? '<a class="avis-card__link" href="' + esc(a.lien) + '" target="_blank" rel="noopener">Voir sur Google<span class="sr-only"> (nouvel onglet)</span></a>' : '') + '</figcaption>' +
        (data.lienGoogle ? '<a class="avis-card__all" href="' + esc(data.lienGoogle) + '" target="_blank" rel="noopener">Donner votre avis sur Google →<span class="sr-only"> (nouvel onglet)</span></a>' : '');
      var prev = cardBox.querySelector('[data-avis-prev]'), next = cardBox.querySelector('[data-avis-next]');
      if (prev) prev.addEventListener('click', function () { show((feat - 1 + items.length) % items.length); hold = performance.now() + HOLD_MS; });
      if (next) next.addEventListener('click', function () { show((feat + 1) % items.length); hold = performance.now() + HOLD_MS; });
      if (!reduce && cardBox.animate) cardBox.animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2,.8,.2,1)' });
    }
    function show(i) {
      var changed = i !== feat || cardBox.hidden;
      feat = i;
      pins.forEach(function (p, k) { p.toggleAttribute('data-on', k === i); p.setAttribute('aria-current', k === i ? 'true' : 'false'); });
      cardBox.hidden = false;
      if (changed) render();
      lastAuto = performance.now();
    }
    show(0);

    // Avis suivant toutes les ~5 s, si personne n'interagit et que la carte est visible.
    if (!reduce && items.length > 1) {
      var visible = false;
      new IntersectionObserver(function (en) { visible = !!(en[0] && en[0].isIntersecting); }).observe(wrap);
      setInterval(function () {
        var now = performance.now();
        if (visible && !hover && !document.hidden && now > hold && now - lastAuto > AUTO_MS) show((feat + 1) % items.length);
      }, 500);
    }
  });
})();
