(function () {
  'use strict';
  var card = document.querySelector('.tool-demo');
  if (!card) return;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    card.querySelectorAll('.td-sem i').forEach(function (c) { c.classList.add('on'); });
    return;
  }
  var g = card.querySelector('.td-g'), e = card.querySelector('.td-e'), chips = card.querySelectorAll('.td-sem i');
  function fmt(v) {
    var p = v.toFixed(2).split('.');
    return p[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ',' + p[1] + ' €';
  }
  function giro() {
    var t0 = performance.now(), dur = 2200;
    (function step(t) {
      var k = Math.min(1, (t - t0) / dur), q = 1 - Math.pow(1 - k, 3);
      g.textContent = String(Math.round(628 * q));
      e.textContent = fmt(2214.83 * q);
      for (var i = 0; i < chips.length; i++) chips[i].classList.toggle('on', i < Math.round(q * chips.length));
      if (k < 1) requestAnimationFrame(step);
    })(t0);
  }
  if (!('IntersectionObserver' in window)) return;
  var io = new IntersectionObserver(function (en) {
    en.forEach(function (x) {
      if (x.isIntersecting) { giro(); clearInterval(card._t); card._t = setInterval(giro, 9000); }
      else clearInterval(card._t);
    });
  }, { threshold: 0.5 });
  io.observe(card);
})();
