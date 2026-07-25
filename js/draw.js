/* ============================================
   DRAW — Subtle pencil trace on empty space
   No click needed. Strokes fully vanish after ~2.5s.
   ============================================ */
(function () {
  const canvas = document.getElementById('draw-layer');
  if (!canvas) return;

  const ctx = canvas.getContext('2d');
  let lastX = 0;
  let lastY = 0;
  let hasLast = false;
  let segments = []; // { x1, y1, x2, y2, time }
  let raf = null;

  const LIFETIME = 2500; // ms — fully gone after this

  /* --- Resize (retina-aware) --- */
  function resize() {
    const dpr = window.devicePixelRatio || 1;
    canvas.width  = window.innerWidth  * dpr;
    canvas.height = window.innerHeight * dpr;
    canvas.style.width  = window.innerWidth  + 'px';
    canvas.style.height = window.innerHeight + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  resize();
  window.addEventListener('resize', resize);

  /* --- Hit testing --- */
  const BLOCKED = 'a, button, [role="button"], img, video, input, textarea, select, .ed-case, .nav, .header__logo, .contact__email';

  function isEmptyArea(target) {
    return !target.closest(BLOCKED);
  }

  /* --- Render loop --- */
  function tick() {
    var now = performance.now();

    ctx.clearRect(0, 0, canvas.width / (window.devicePixelRatio || 1), canvas.height / (window.devicePixelRatio || 1));

    segments = segments.filter(function (s) {
      var age = now - s.time;
      if (age >= LIFETIME) return false;

      var alpha = 0.25 * (1 - age / LIFETIME);

      ctx.lineWidth = 1;
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(0,0,0,' + alpha + ')';
      ctx.beginPath();
      ctx.moveTo(s.x1, s.y1);
      ctx.lineTo(s.x2, s.y2);
      ctx.stroke();

      return true;
    });

    if (segments.length > 0) {
      raf = requestAnimationFrame(tick);
    } else {
      raf = null;
    }
  }

  /* --- Draw on move --- */
  document.addEventListener('mousemove', function (e) {
    if (!isEmptyArea(e.target)) {
      hasLast = false;
      return;
    }

    var x = e.clientX;
    var y = e.clientY;

    if (hasLast) {
      segments.push({ x1: lastX, y1: lastY, x2: x, y2: y, time: performance.now() });
      if (!raf) raf = requestAnimationFrame(tick);
    }

    lastX = x;
    lastY = y;
    hasLast = true;
  });

  document.addEventListener('mouseleave', function () {
    hasLast = false;
  });
})();
