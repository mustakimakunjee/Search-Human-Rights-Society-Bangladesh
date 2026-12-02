(function () {
  'use strict';
  var doc = document.documentElement;
  var header = document.querySelector('.site-header');
  var toggle = document.querySelector('.nav-toggle');
  var nav = document.getElementById('main-nav');

  /* Header state + reading progress */
  var ticking = false;
  var lastY = 0;
  var toTop = document.querySelector('.to-top');
  var parallax = document.querySelectorAll('[data-parallax]');
  var heroMedia = document.querySelector('.hero-media');
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function onScroll() {
    var y = window.scrollY || 0;
    if (header) {
      header.classList.toggle('is-scrolled', y > 24);
      // hide the header while reading down, show it again when scrolling up
      var hide = y > 480 && y > lastY + 4 && !document.body.classList.contains('nav-open');
      if (y < lastY - 4 || y <= 480) header.classList.remove('is-hidden');
      else if (hide) header.classList.add('is-hidden');
    }
    lastY = y;
    if (toTop) toTop.classList.toggle('is-shown', y > 900);
    if (!reduce) {
      if (heroMedia && y < window.innerHeight) heroMedia.style.transform = 'translate3d(0,' + (y * 0.25) + 'px,0)';
      parallax.forEach(function (el) {
        var r = el.getBoundingClientRect();
        if (r.bottom < 0 || r.top > window.innerHeight) return;
        var p = (r.top + r.height / 2 - window.innerHeight / 2) / window.innerHeight;
        el.style.setProperty('--par', p.toFixed(3));
      });
    }
    var max = doc.scrollHeight - window.innerHeight;
    doc.style.setProperty('--progress', max > 0 ? Math.min(1, y / max) : 0);
    ticking = false;
  }
  window.addEventListener('scroll', function () {
    if (!ticking) { window.requestAnimationFrame(onScroll); ticking = true; }
  }, { passive: true });
  onScroll();

  /* Mobile menu */
  function setMenu(open) {
    document.body.classList.toggle('nav-open', open);
    toggle.setAttribute('aria-expanded', String(open));
    toggle.querySelector('.sr-only').textContent = open ? toggle.dataset.close : toggle.dataset.open;
    if (open) { var first = nav.querySelector('a'); if (first) first.focus(); }
  }
  if (toggle && nav) {
    toggle.addEventListener('click', function () { setMenu(!document.body.classList.contains('nav-open')); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && document.body.classList.contains('nav-open')) { setMenu(false); toggle.focus(); }
    });
    nav.addEventListener('click', function (e) { if (e.target.closest('a')) setMenu(false); });
    window.matchMedia('(min-width: 1081px)').addEventListener('change', function (m) { if (m.matches) setMenu(false); });
  }

  /* Hero headline: reveal word by word */
  document.querySelectorAll('[data-split]').forEach(function (el) {
    var words = el.textContent.trim().split(/\s+/);
    el.setAttribute('aria-label', el.textContent.trim());
    el.textContent = '';
    words.forEach(function (w, i) {
      var outer = document.createElement('span');
      outer.className = 'w';
      outer.setAttribute('aria-hidden', 'true');
      var inner = document.createElement('span');
      inner.textContent = w;
      inner.style.transitionDelay = (150 + i * 70) + 'ms';
      outer.appendChild(inner);
      el.appendChild(outer);
      el.appendChild(document.createTextNode(' '));
    });
    requestAnimationFrame(function () { requestAnimationFrame(function () { el.classList.add('is-split'); }); });
  });

  /* Hero slideshow */
  var slides = document.querySelectorAll('.hero-slide');
  if (slides.length > 1 && !reduce) {
    var cur = 0;
    setInterval(function () {
      slides[cur].classList.remove('is-active');
      cur = (cur + 1) % slides.length;
      slides[cur].classList.add('is-active');
    }, 6500);
  }

  /* Count-up numbers */
  var bn = doc.lang === 'bn';
  function fmt(n) {
    var s = String(n);
    return bn ? s.replace(/[0-9]/g, function (d) { return '০১২৩৪৫৬৭৮৯'[d]; }) : s;
  }
  function countUp(el) {
    var target = parseFloat(el.dataset.count);
    if (isNaN(target) || reduce) return;
    var start = null, dur = 1800;
    function step(ts) {
      if (!start) start = ts;
      var t = Math.min(1, (ts - start) / dur);
      var e = 1 - Math.pow(1 - t, 3);
      el.textContent = fmt(Math.round(target * e));
      if (t < 1) requestAnimationFrame(step);
    }
    el.textContent = fmt(0);
    requestAnimationFrame(step);
  }

  /* Spotlight that follows the pointer on cards */
  document.querySelectorAll('.story, .right-card, .action-tile, .card-link').forEach(function (el) {
    el.addEventListener('pointermove', function (e) {
      var r = el.getBoundingClientRect();
      el.style.setProperty('--mx', (e.clientX - r.left) + 'px');
      el.style.setProperty('--my', (e.clientY - r.top) + 'px');
    });
  });

  /* Scroll reveal */
  var items = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) {
          en.target.classList.add('is-visible');
          en.target.querySelectorAll('[data-count]').forEach(countUp);
          io.unobserve(en.target);
        }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    items.forEach(function (el) { io.observe(el); });
    document.querySelectorAll('[data-steps]').forEach(function (el) { io.observe(el); });
  } else {
    items.forEach(function (el) { el.classList.add('is-visible'); });
  }

  /* Forms: send to the endpoint set in the admin panel, if any */
  document.querySelectorAll('form[data-form]').forEach(function (form) {
    var status = form.querySelector('.form-status');
    function say(msg, isError) {
      status.textContent = msg;
      status.classList.toggle('is-error', !!isError);
    }
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var firstBad = null;
      form.querySelectorAll('[required]').forEach(function (f) {
        var bad = f.type === 'checkbox' ? !f.checked : !f.value.trim();
        f.setAttribute('aria-invalid', String(bad));
        if (bad && !firstBad) firstBad = f;
      });
      if (firstBad) { say(form.dataset.msgRequired, true); firstBad.focus(); return; }

      var endpoint = (form.dataset.endpoint || '').trim();
      if (!endpoint) { say(form.dataset.msgNotConnected, true); return; }

      var btn = form.querySelector('[type="submit"]');
      btn.disabled = true;
      say(form.dataset.msgSending, false);
      fetch(endpoint, { method: 'POST', body: new FormData(form), headers: { Accept: 'application/json' } })
        .then(function (r) {
          if (!r.ok) throw new Error('HTTP ' + r.status);
          form.reset();
          form.querySelectorAll('[aria-invalid]').forEach(function (f) { f.removeAttribute('aria-invalid'); });
          say(form.dataset.msgSuccess, false);
        })
        .catch(function () { say(form.dataset.msgError, true); })
        .then(function () { btn.disabled = false; });
    });
    form.querySelectorAll('[required]').forEach(function (f) {
      f.addEventListener('input', function () { if (f.getAttribute('aria-invalid') === 'true') f.setAttribute('aria-invalid', 'false'); });
      f.addEventListener('change', function () { if (f.getAttribute('aria-invalid') === 'true') f.setAttribute('aria-invalid', 'false'); });
    });
  });
})();
