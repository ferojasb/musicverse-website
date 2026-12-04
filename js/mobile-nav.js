// Mobile menu toggle (added Dec 2026)
document.addEventListener('DOMContentLoaded', function () {
  var sidebar = document.querySelector('.sidebar');
  if (!sidebar || sidebar.querySelector('.nav-toggle')) return;
  var btn = document.createElement('button');
  btn.className = 'nav-toggle';
  btn.type = 'button';
  btn.setAttribute('aria-label', 'Open menu');
  btn.setAttribute('aria-expanded', 'false');
  btn.innerHTML = '<i class="fas fa-bars"></i>';
  btn.addEventListener('click', function () {
    var open = sidebar.classList.toggle('open');
    btn.setAttribute('aria-expanded', String(open));
    btn.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    btn.innerHTML = open ? '<i class="fas fa-xmark"></i>' : '<i class="fas fa-bars"></i>';
  });
  sidebar.appendChild(btn);
});

// Carousel dots for the featured albums row on small screens (added Dec 2026)
document.addEventListener('DOMContentLoaded', function () {
  var track = document.getElementById('featured-albums');
  if (!track) return;
  var dots = document.createElement('div');
  dots.className = 'carousel-dots';
  dots.setAttribute('aria-hidden', 'true');
  track.insertAdjacentElement('afterend', dots);

  function cards() { return track.querySelectorAll('.album'); }
  function isCarousel() { return getComputedStyle(track).display === 'flex'; }

  function build() {
    var n = isCarousel() ? cards().length : 0;
    if (dots.childElementCount !== n) {
      dots.innerHTML = '';
      for (var i = 0; i < n; i++) dots.appendChild(document.createElement('span'));
    }
    update();
  }
  function update() {
    var list = cards();
    if (!list.length || !dots.childElementCount) return;
    var center = track.scrollLeft + track.clientWidth / 2, best = 0, bestDist = Infinity;
    list.forEach(function (card, i) {
      var d = Math.abs(card.offsetLeft + card.offsetWidth / 2 - center);
      if (d < bestDist) { bestDist = d; best = i; }
    });
    Array.prototype.forEach.call(dots.children, function (dot, i) { dot.classList.toggle('active', i === best); });
  }

  new MutationObserver(build).observe(track, { childList: true });
  track.addEventListener('scroll', update, { passive: true });
  window.addEventListener('resize', build);
  build();
});
