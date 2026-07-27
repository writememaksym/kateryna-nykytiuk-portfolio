/* ============================================
   MAIN JS — Editorial Portfolio (SPA)
   ============================================ */

document.addEventListener('DOMContentLoaded', () => {
  initNav();
  initScrollReveal();
  initProjectHover();
  // initCaseHoverPreview(); // disabled per request — cursor-following case preview, may bring back later
  initPageRouter();
  initContactOverlay();
  initLightbox();
  initSliderArrows();
  initHorizontalScroll();
  initRelatedNav();
  initStickerScatter();
  initCollapsible();
  initImageSwap();
  initHeaderScroll();
  initFitHeroName();
});

/* --- Stretch the hero name so its letters span the full grid width ---
   Fonts have built-in left/right side bearing (invisible space around the
   ink), which throws off edge-to-edge alignment at display sizes. Measuring
   the CSS box width (as scaleX alone would) stretches the bearing along
   with the glyphs, leaving uneven margins. Instead we render the string to
   an offscreen canvas, scan for the actual ink bounds, and scale + shift
   based on that — so the visible letter edges (not the invisible box) land
   flush with the grid on both sides. */
function initFitHeroName() {
  const wrap = document.querySelector('.hero__name');
  const text = document.querySelector('.hero__name-text');
  if (!wrap || !text) return;

  const measureInkBounds = (str, font, letterSpacing) => {
    // CanvasRenderingContext2D.letterSpacing isn't reliably supported in
    // Safari — when it's missing, the negative tracking below got silently
    // dropped from the measurement, so the ink bounds came out wider than
    // the text actually renders and the fit scale undershot, leaving the
    // name short of the full grid width in Safari specifically. Position
    // each glyph by hand instead so the spacing is applied identically
    // everywhere, independent of that API's support.
    const probe = document.createElement('canvas').getContext('2d');
    probe.font = font;
    const chars = [...str];
    let x = 0;
    const positions = chars.map((ch) => {
      const pos = x;
      x += probe.measureText(ch).width + letterSpacing;
      return pos;
    });
    const advanceWidth = x - letterSpacing; // no trailing gap after the last glyph

    const fontSize = parseFloat(font);
    const padding = fontSize;
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(advanceWidth + padding * 2);
    canvas.height = Math.ceil(fontSize * 2);
    const ctx = canvas.getContext('2d');
    ctx.font = font;
    ctx.fillStyle = '#000';
    ctx.textBaseline = 'alphabetic';
    chars.forEach((ch, i) => ctx.fillText(ch, padding + positions[i], fontSize));

    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    let minX = canvas.width, maxX = 0;
    for (let x = 0; x < canvas.width; x++) {
      for (let y = 0; y < canvas.height; y++) {
        if (data[(y * canvas.width + x) * 4 + 3] > 10) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          break;
        }
      }
    }
    if (minX >= maxX) return null;
    return { left: minX - padding, right: maxX - padding };
  };

  const fit = () => {
    text.style.transform = 'none';
    const cs = getComputedStyle(text);
    const fontSize = parseFloat(cs.fontSize);
    const letterSpacing = parseFloat(cs.letterSpacing) || 0;
    const font = `${cs.fontWeight} ${fontSize}px ${cs.fontFamily}`;
    const wrapWidth = wrap.clientWidth;

    const ink = measureInkBounds(text.textContent.toUpperCase(), font, letterSpacing);
    if (!ink || wrapWidth <= 0) return;

    const inkWidth = ink.right - ink.left;
    if (inkWidth <= 0) return;

    const scale = wrapWidth / inkWidth;
    text.style.transformOrigin = 'left top';
    text.style.transform = `scaleX(${scale}) translateX(${-ink.left}px)`;
  };

  fit();
  window.addEventListener('resize', fit);
  window.addEventListener('load', fit);
  document.fonts?.ready.then(fit);

  // Anything that changes the wrap's width after the checks above (a
  // scrollbar appearing once the page's full height is known, a late
  // layout shift from the hero photo loading, etc.) needs a re-fit too —
  // ResizeObserver catches all of that, not just window resizes.
  if ('ResizeObserver' in window) {
    let first = true;
    new ResizeObserver(() => {
      if (first) { first = false; return; } // avoid re-triggering on our own initial layout
      fit();
    }).observe(wrap);
  }
}

/* --- Show the header divider only after the user starts scrolling --- */
/* --- Header scroll state (home page only) ---
   At the top of the home page, "Works" sits in the logo's slot and the
   header logo is invisible. As the user scrolls through MORPH_DISTANCE, the
   logo fades in, Works slides right to its normal nav slot, and the giant
   hero name shrinks + fades toward the logo's position to sell the "it
   became the logo" illusion. This is driven directly by scroll position
   (via --scroll-progress, read by CSS calc()) rather than a threshold that
   kicks off a fixed-duration transition — a fixed transition plays out on
   its own clock once triggered, so it visibly lags/snaps relative to
   whatever the user's scroll gesture is doing at that moment. Tracking
   scroll continuously keeps the motion locked to the gesture, which is what
   reads as "smooth" here. Works' slide distance and the hero name's shrink
   target are measured (not hardcoded) so they stay correct across viewport
   sizes and font-loading timing; both are recomputed on resize/font-load. */
function initHeaderScroll() {
  const header = document.querySelector('.header');
  if (!header) return;
  const root = document.documentElement;
  const logo = header.querySelector('.header__logo');
  const works = header.querySelector('.nav__center a[data-home]');
  const sketchbook = header.querySelector('.nav__center a[data-project="handdraw"]');
  const heroName = document.querySelector('.hero__name');
  const MORPH_DISTANCE = 320; // px of scroll over which the morph completes

  function measure() {
    if (!logo || !works) return;
    // Logo, Works and Sketchbook stay in flow at all times (only
    // opacity/transform track scroll progress), so their natural rects
    // always reflect the 4-item (logo, Works, Sketchbook, Contact)
    // space-between layout — even at the top of the page, where the logo
    // is invisible and Works visually stands in for it. Neutralize any
    // in-flight transform before reading positions.
    works.style.transform = 'none';
    if (sketchbook) sketchbook.style.transform = 'none';
    const logoRect = logo.getBoundingClientRect();
    const worksRect = works.getBoundingClientRect();
    const sketchbookRect = sketchbook ? sketchbook.getBoundingClientRect() : null;
    works.style.transform = '';
    if (sketchbook) sketchbook.style.transform = '';
    root.style.setProperty('--works-shift-x', `${logoRect.left - worksRect.left}px`);

    if (sketchbookRect) {
      // At the top of the page only 3 items are meant to read as present
      // (Works, Sketchbook, Contact) — Sketchbook should sit at the true
      // center of that 3-item space-between distribution. Its natural rect
      // reflects the real 4-item distribution instead, so derive the
      // 3-item gap from the measured 4-item gap and the logo's width
      // (removing one item from a space-between row removes exactly its
      // width plus one shared gap), then shift Sketchbook by the delta.
      const gap4 = sketchbookRect.left - worksRect.right;
      const gap3 = (logoRect.width + 3 * gap4) / 2;
      const sketchbookLeft3 = logoRect.left + worksRect.width + gap3;
      root.style.setProperty('--sketchbook-shift-x', `${sketchbookLeft3 - sketchbookRect.left}px`);
    }

    if (heroName) {
      const prevTransform = heroName.style.transform;
      heroName.style.transform = 'none';
      const heroRect = heroName.getBoundingClientRect();
      heroName.style.transform = prevTransform;
      if (heroRect.height) {
        const scale = logoRect.height / heroRect.height;
        root.style.setProperty('--hero-shrink-x', `${logoRect.left - heroRect.left}px`);
        root.style.setProperty('--hero-shrink-y', `${logoRect.top - heroRect.top}px`);
        root.style.setProperty('--hero-shrink-scale', scale);
      }
    }
  }

  let ticking = false;
  function applyProgress() {
    const raw = Math.max(0, Math.min(1, window.scrollY / MORPH_DISTANCE));
    // Ease the raw scroll ratio (ease-out cubic) instead of feeding it to
    // the CSS calc()s 1:1 — a linear ratio makes the shrink/fade read as a
    // mechanical snap, easing keeps it locked to the scroll gesture (per
    // the note above) while making the motion itself feel gradual.
    const progress = 1 - Math.pow(1 - raw, 3);
    root.style.setProperty('--scroll-progress', progress);
    ticking = false;
  }
  const onScroll = () => {
    if (!ticking) {
      ticking = true;
      requestAnimationFrame(applyProgress);
    }
  };

  measure();
  applyProgress();
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', measure);
  document.fonts && document.fonts.ready.then(measure);
}

/* --- Click-through image swap on .proj-imgswap --- */
function initImageSwap() {
  document.querySelectorAll('.proj-imgswap[data-imgswap]').forEach(el => {
    let list;
    try { list = JSON.parse(el.dataset.imgswap); } catch (e) { return; }
    if (!Array.isArray(list) || list.length < 2) return;
    const base = el.querySelector('img');
    if (!base) return;
    list.forEach(src => { const pre = new Image(); pre.src = src; });

    base.classList.add('proj-imgswap__layer');

    const top = document.createElement('img');
    top.className = 'proj-imgswap__layer proj-imgswap__layer--top';
    top.loading = 'lazy';
    top.decoding = 'async';
    top.alt = base.alt || '';
    el.appendChild(top);

    const cursor = document.createElement('div');
    cursor.className = 'proj-imgswap__cursor';
    cursor.innerHTML = "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'><path d='M5 12h14m-5-5l5 5-5 5' stroke='white' stroke-width='2' fill='none' stroke-linecap='round' stroke-linejoin='round'/></svg>";
    el.appendChild(cursor);

    el.addEventListener('mouseenter', () => cursor.classList.add('is-visible'));
    el.addEventListener('mouseleave', () => cursor.classList.remove('is-visible'));
    el.addEventListener('mousemove', (e) => {
      const rect = el.getBoundingClientRect();
      cursor.style.left = (e.clientX - rect.left) + 'px';
      cursor.style.top = (e.clientY - rect.top) + 'px';
    });

    let i = 0;
    let busy = false;
    const FADE_MS = 700;
    el.addEventListener('click', () => {
      if (busy) return;
      busy = true;
      i = (i + 1) % list.length;
      const next = list[i];
      const reveal = () => {
        requestAnimationFrame(() => top.classList.add('is-active'));
        setTimeout(() => {
          base.src = next;
          top.style.transition = 'none';
          top.classList.remove('is-active');
          // force reflow to flush the transition reset
          void top.offsetWidth;
          top.style.transition = '';
          busy = false;
        }, FADE_MS);
      };
      top.src = next;
      if (top.complete && top.naturalWidth > 0) reveal();
      else top.onload = reveal;
    });
  });
}

/* --- Auto-cycling images (GIF-like) on .proj-imgcycle ---
   Scoped to `root` so project pages only build (and start fetching) their
   own cycle frames once the router actually shows that page, instead of
   every project's frames loading up front for a page that's still hidden. */
function initImageCycle(root = document) {
  root.querySelectorAll('.proj-imgcycle[data-imgcycle]').forEach(el => {
    if (el.dataset.cycleInit) return;
    el.dataset.cycleInit = '1';
    let list;
    try { list = JSON.parse(el.dataset.imgcycle); } catch (e) { return; }
    if (!Array.isArray(list) || list.length < 2) return;

    const N = list.length;
    const stepMs = parseInt(el.dataset.imgcycleStep, 10) || 1300;

    const base = el.querySelector('img');
    const alt = (base && base.alt) || '';
    el.innerHTML = '';

    const sizer = document.createElement('img');
    sizer.src = list[0];
    sizer.alt = '';
    sizer.loading = 'lazy';
    sizer.decoding = 'async';
    sizer.className = 'proj-imgcycle__sizer';
    el.appendChild(sizer);

    const layers = list.map((src, idx) => {
      const layer = document.createElement('img');
      layer.src = src;
      layer.alt = idx === 0 ? alt : '';
      layer.loading = 'lazy';
      layer.decoding = 'async';
      layer.className = 'proj-imgcycle__layer';
      el.appendChild(layer);
      return layer;
    });

    // Show the first frame plainly while the rest load, so there's never a
    // blank/white gap, then drive the cycle from a single index instead of
    // independent looping CSS animations — two animations kept in sync only
    // by computed negative delays can drift a frame apart over time (each
    // browser repaint is scheduled per-element), and when both layers are
    // between keyframes at once, the page background shows through as a
    // white flash. A single active index has nothing to fall out of sync
    // with — exactly one layer is ever the "on" one.
    layers[0].classList.add('is-active');

    let i = 0;
    let timer = null;

    function tick() {
      layers[i].classList.remove('is-active');
      i = (i + 1) % N;
      layers[i].classList.add('is-active');
    }

    function play() { if (!timer) timer = setInterval(tick, stepMs); }
    function pause() { if (timer) { clearInterval(timer); timer = null; } }

    Promise.all(layers.map(layer => new Promise(resolve => {
      if (layer.complete) resolve();
      else { layer.addEventListener('load', resolve); layer.addEventListener('error', resolve); }
    }))).then(() => {
      const io = new IntersectionObserver(entries => {
        entries.forEach(entry => {
          if (entry.isIntersecting) play(); else pause();
        });
      }, { threshold: 0 });
      io.observe(el);
    });
  });
}

// Safety net: once everything (including images) finishes loading,
// force any reveal element that's already in the viewport to be visible.
// Prevents images from staying hidden if the observer raced image decoding.
window.addEventListener('load', () => {
  document.querySelectorAll('.reveal, .reveal-image, .reveal-line').forEach(el => {
    const rect = el.getBoundingClientRect();
    if (rect.top < window.innerHeight && rect.bottom > 0) {
      el.classList.add('is-visible');
    }
  });
});

/* --- Collapsible excerpt blocks with Read more toggle --- */
function initCollapsible() {
  document.querySelectorAll('[data-collapsible-toggle]').forEach(btn => {
    const target = btn.previousElementSibling;
    if (!target || !target.matches('[data-collapsible]')) return;

    btn.addEventListener('click', () => {
      const isExpanded = target.classList.toggle('is-expanded');
      if (isExpanded) {
        target.style.setProperty('--collapse-height', target.scrollHeight + 'px');
      }
      btn.textContent = isExpanded ? 'Read less' : 'Read more';
    });
  });
}

/* --- Mobile nav --- */
function initNav() {
  const toggle = document.querySelector('.nav__toggle');
  const list = document.querySelector('.nav__list');
  if (!toggle || !list) return;

  toggle.addEventListener('click', () => {
    const isOpen = list.classList.toggle('open');
    toggle.setAttribute('aria-expanded', String(isOpen));
    toggle.textContent = isOpen ? 'Close' : 'Menu';
  });

  list.querySelectorAll('.nav__link').forEach(link => {
    link.addEventListener('click', () => {
      list.classList.remove('open');
      toggle.setAttribute('aria-expanded', 'false');
      toggle.textContent = 'Menu';
    });
  });
}

/* --- Scroll-triggered reveals --- */
function initScrollReveal() {
  const els = document.querySelectorAll('.reveal, .reveal-image, .reveal-line');
  if (!els.length) return;

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.01, rootMargin: '0px 0px -40px 0px' }
  );

  els.forEach(el => {
    if (el.classList.contains('is-visible')) return;

    // Elements already in viewport on load — reveal immediately
    const rect = el.getBoundingClientRect();
    if (rect.top < window.innerHeight && rect.bottom > 0) {
      el.classList.add('is-visible');
    } else {
      observer.observe(el);
    }

    // Failsafe for image-bearing reveals: if the inner <img> finishes
    // loading (or is already complete), force the element visible.
    // This guarantees images appear even if the observer never fired.
    const img = el.tagName === 'IMG' ? el : el.querySelector('img');
    if (img) {
      const reveal = () => {
        el.classList.add('is-visible');
        observer.unobserve(el);
      };
      if (img.complete && img.naturalWidth > 0) {
        reveal();
      } else {
        img.addEventListener('load', reveal, { once: true });
        img.addEventListener('error', reveal, { once: true });
      }
    }
  });
}

/* --- Project list hover (show thumbnail) --- */
function initProjectHover() {
  const items = document.querySelectorAll('.project-list-item[data-image]');
  if (!items.length) return;

  const cursor = document.createElement('div');
  cursor.className = 'project-cursor';
  cursor.innerHTML = '<img src="" alt="">';
  document.body.appendChild(cursor);

  const img = cursor.querySelector('img');

  items.forEach(item => {
    item.addEventListener('mouseenter', () => {
      img.src = item.dataset.image;
      cursor.classList.add('active');
    });
    item.addEventListener('mouseleave', () => {
      cursor.classList.remove('active');
    });
    item.addEventListener('mousemove', (e) => {
      cursor.style.left = e.clientX + 'px';
      cursor.style.top = e.clientY + 'px';
    });
  });
}


/* --- Contact Overlay --- */
function initContactOverlay() {
  const overlay = document.getElementById('contact-overlay');
  if (!overlay) return;

  const openers = document.querySelectorAll('[data-contact-open]');
  const closers = document.querySelectorAll('[data-contact-close]');
  let lastFocused = null;

  function getFocusable() {
    return overlay.querySelectorAll(
      'a[href], button, input, textarea, select, [tabindex]:not([tabindex="-1"])'
    );
  }

  function trapFocus(e) {
    if (e.key !== 'Tab') return;
    const focusable = getFocusable();
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }

  function open() {
    lastFocused = document.activeElement;
    activateDeferredMedia(overlay);
    overlay.classList.add('is-open');
    overlay.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    const focusable = getFocusable();
    if (focusable.length) focusable[0].focus();
    overlay.addEventListener('keydown', trapFocus);
  }

  function close() {
    overlay.classList.remove('is-open');
    overlay.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
    overlay.removeEventListener('keydown', trapFocus);
    if (lastFocused) lastFocused.focus();
  }

  openers.forEach(btn => btn.addEventListener('click', open));
  closers.forEach(btn => btn.addEventListener('click', close));

  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) close();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && overlay.classList.contains('is-open')) close();
  });
}

/* --- Case hover preview: cursor-following thumbnail that rapidly cycles
       through a few images from the project's page --- */
function initCaseHoverPreview() {
  const cards = document.querySelectorAll('.ed-case[data-hover-images]');
  if (!cards.length) return;

  const preview = document.createElement('div');
  preview.className = 'case-preview';
  preview.innerHTML = '<img src="" alt="">';
  document.body.appendChild(preview);
  const pImg = preview.querySelector('img');

  let timer = null;
  let activeFrame = null; // the .ed-case__media currently hovered

  // Keep the preview centred on the cover frame, re-measuring on scroll/resize
  function positionToFrame() {
    if (!activeFrame) return;
    const r = activeFrame.getBoundingClientRect();
    preview.style.left = (r.left + r.width / 2) + 'px';
    preview.style.top = (r.top + r.height / 2) + 'px';
  }
  window.addEventListener('scroll', positionToFrame, { passive: true });
  window.addEventListener('resize', positionToFrame);

  cards.forEach(card => {
    let images = [];
    try { images = JSON.parse(card.dataset.hoverImages); } catch (e) { return; }
    if (!images.length) return;
    const frame = card.querySelector('.ed-case__media') || card;

    card.addEventListener('mouseenter', () => {
      activeFrame = frame;
      positionToFrame();

      let i = 0;
      pImg.src = encodeURI(images[0]);
      preview.classList.add('is-active');
      clearInterval(timer);
      timer = setInterval(() => {
        i = (i + 1) % images.length;
        pImg.src = encodeURI(images[i]);
      }, 260);
    });

    card.addEventListener('mouseleave', () => {
      clearInterval(timer);
      timer = null;
      activeFrame = null;
      preview.classList.remove('is-active');
    });
  });
}

/* --- Media lightbox (click the hero video or statement photo to open it full screen) --- */
function initLightbox() {
  const lightbox = document.getElementById('lightbox');
  if (!lightbox) return;

  const stage = lightbox.querySelector('.lightbox__stage');
  const closeBtn = lightbox.querySelector('.lightbox__close');
  const TRIGGER_SELECTOR = '#page-main .hero__image video, #page-main .ed-statement__photo img';
  let lastFocused = null;

  function openImage(src, alt) {
    const img = document.createElement('img');
    img.className = 'lightbox__img';
    img.src = src;
    img.alt = alt || '';
    stage.appendChild(img);
  }

  function openVideo(source) {
    const video = document.createElement('video');
    video.className = 'lightbox__video';
    video.controls = true;
    video.autoplay = true;
    video.playsInline = true;
    if (source.poster) video.poster = source.poster;
    source.querySelectorAll('source').forEach(src => {
      video.appendChild(src.cloneNode(true));
    });
    stage.appendChild(video);
  }

  function open(target) {
    lastFocused = document.activeElement;
    stage.innerHTML = '';
    if (target.tagName === 'VIDEO') {
      openVideo(target);
    } else {
      openImage(target.currentSrc || target.src, target.alt);
    }
    lightbox.classList.add('is-open');
    lightbox.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    lightbox.focus();
  }

  function close() {
    lightbox.classList.remove('is-open');
    lightbox.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
    stage.innerHTML = '';
    if (lastFocused) lastFocused.focus();
  }

  document.addEventListener('click', (e) => {
    const target = e.target.closest(TRIGGER_SELECTOR);
    if (!target) return;
    open(target);
  });

  // Click on the dark backdrop (not the media) closes it
  lightbox.addEventListener('click', (e) => {
    if (e.target === lightbox) close();
  });

  if (closeBtn) closeBtn.addEventListener('click', close);

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && lightbox.classList.contains('is-open')) close();
  });
}

/* --- Activate deferred media the first time a hidden view is shown ---
   Project pages (and the contact overlay) are hidden siblings in the same
   document, but a browser's preload scanner fetches <img src>/<source src>
   the moment they appear in markup regardless of a `hidden`/`visibility:
   hidden` ancestor or loading="lazy" — so their real paths are held in
   data-src/data-poster until this runs, copied over exactly once per root. */
function activateDeferredMedia(root) {
  if (root.dataset.mediaActivated) return;
  root.dataset.mediaActivated = '1';

  root.querySelectorAll('img[data-src]').forEach(img => {
    img.src = img.dataset.src;
    delete img.dataset.src;
  });

  root.querySelectorAll('video[data-poster]').forEach(video => {
    video.poster = video.dataset.poster;
    delete video.dataset.poster;
  });

  const videosWithNewSources = new Set();
  root.querySelectorAll('source[data-src]').forEach(source => {
    source.src = source.dataset.src;
    delete source.dataset.src;
    if (source.parentElement) videosWithNewSources.add(source.parentElement);
  });
  videosWithNewSources.forEach(video => video.load());

  initImageCycle(root);
}

/* --- SPA Page Router --- */
function initPageRouter() {
  const mainPage = document.getElementById('page-main');
  const allViews = document.querySelectorAll('.page-view');

  function updateNavActive(id) {
    document.querySelectorAll('.nav__center .nav__link').forEach(link => {
      const isHandDraw = link.dataset.project === 'handdraw';
      const active = isHandDraw ? id === 'project-handdraw' : id !== 'project-handdraw';
      link.classList.toggle('nav__link--active', active);
    });
  }

  function showView(id) {
    allViews.forEach(v => v.hidden = true);
    const target = document.getElementById(id);
    if (target) {
      target.hidden = false;
      window.scrollTo({ top: 0, behavior: 'instant' });
      activateDeferredMedia(target);
      // Re-run reveal for newly visible elements
      initScrollReveal();
    }
    updateNavActive(id);
    document.documentElement.classList.toggle('is-home', id === 'page-main');
    document.documentElement.style.setProperty('--scroll-progress', 0);
  }

  function showMain(hash) {
    showView('page-main');
    if (hash) {
      requestAnimationFrame(() => {
        const el = document.querySelector(hash);
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }
  }

  // Click on [data-project] -> open project page
  document.addEventListener('click', (e) => {
    const projectTrigger = e.target.closest('[data-project]');
    if (projectTrigger) {
      e.preventDefault();
      const slug = projectTrigger.dataset.project;
      const viewId = 'project-' + slug;
      history.pushState({ view: viewId }, '', '#project/' + slug);
      showView(viewId);
      return;
    }

    // Click on [data-back] -> go back to main
    const backBtn = e.target.closest('[data-back]');
    if (backBtn) {
      e.preventDefault();
      history.pushState({ view: 'page-main' }, '', '#');
      showMain();
      return;
    }

    // Click on [data-home] (logo) -> go home
    const homeLink = e.target.closest('[data-home]');
    if (homeLink) {
      e.preventDefault();
      history.pushState({ view: 'page-main' }, '', '#');
      showMain();
      return;
    }

    // Click on [data-nav] -> go to main page section
    const navLink = e.target.closest('[data-nav]');
    if (navLink) {
      e.preventDefault();
      const hash = navLink.getAttribute('href');
      history.pushState({ view: 'page-main', hash: hash }, '', hash);
      showMain(hash);
      return;
    }
  });

  // Handle browser back/forward
  window.addEventListener('popstate', (e) => {
    if (e.state && e.state.view) {
      if (e.state.view === 'page-main') {
        showMain(e.state.hash);
      } else {
        showView(e.state.view);
      }
    } else {
      // Default: parse URL hash
      const hash = window.location.hash;
      if (hash.startsWith('#project/')) {
        const slug = hash.replace('#project/', '');
        showView('project-' + slug);
      } else {
        showMain(hash || null);
      }
    }
  });

  // On initial load, check if URL has a project hash
  const hash = window.location.hash;
  if (hash.startsWith('#project/')) {
    const slug = hash.replace('#project/', '');
    showView('project-' + slug);
  }
}

/* --- Slider arrows --- */
function initSliderArrows() {
  document.querySelectorAll('.proj-slider--arrows').forEach(slider => {
    const track = slider.querySelector('.proj-slider__track');
    const prev = slider.querySelector('.proj-slider__arrow--prev');
    const next = slider.querySelector('.proj-slider__arrow--next');
    if (!track || !prev || !next) return;

    function getScrollAmount() {
      const firstImg = track.querySelector('img');
      if (!firstImg) return 320;
      return firstImg.offsetWidth + 16;
    }

    function updateArrows() {
      prev.disabled = track.scrollLeft <= 1;
      next.disabled = track.scrollLeft + track.offsetWidth >= track.scrollWidth - 1;
    }

    prev.addEventListener('click', () => {
      track.scrollBy({ left: -getScrollAmount(), behavior: 'smooth' });
    });

    next.addEventListener('click', () => {
      track.scrollBy({ left: getScrollAmount(), behavior: 'smooth' });
    });

    track.addEventListener('scroll', updateArrows, { passive: true });
    updateArrows();

    // Re-check after images load
    track.querySelectorAll('img').forEach(img => {
      img.addEventListener('load', updateArrows, { once: true });
    });
  });
}

/* --- Related work slider (show 2 at a time) --- */
function initRelatedNav() {
  document.querySelectorAll('.proj-other').forEach(section => {
    const grid = section.querySelector('.proj-other__grid');
    const prev = section.querySelector('.proj-other__arrow--prev');
    const next = section.querySelector('.proj-other__arrow--next');
    if (!grid || !prev || !next) return;

    const cards = Array.from(grid.querySelectorAll('.ed-case'));
    if (cards.length <= 2) {
      prev.style.display = 'none';
      next.style.display = 'none';
      return;
    }

    let page = 0;
    const perPage = 2;
    const totalPages = Math.ceil(cards.length / perPage);

    function showPage(p) {
      page = ((p % totalPages) + totalPages) % totalPages;
      const start = page * perPage;
      cards.forEach((card, i) => {
        card.style.display = (i >= start && i < start + perPage) ? '' : 'none';
      });
    }

    prev.addEventListener('click', (e) => {
      e.stopPropagation();
      showPage(page - 1);
    });

    next.addEventListener('click', (e) => {
      e.stopPropagation();
      showPage(page + 1);
    });

    showPage(0);
  });
}

/* --- Horizontal scroll on vertical scroll (ew.studio style) --- */
function initHorizontalScroll() {
  // Shared "Drag" cursor, shown while hovering a draggable carousel
  let dragCursor = null;
  function ensureDragCursor() {
    if (dragCursor) return dragCursor;
    dragCursor = document.createElement('div');
    dragCursor.className = 'hscroll-cursor';
    dragCursor.textContent = 'Drag';
    document.body.appendChild(dragCursor);
    return dragCursor;
  }

  document.querySelectorAll('.proj-hscroll').forEach(section => {
    const track = section.querySelector('.proj-hscroll__track');
    if (!track) return;

    // Duplicate slides for seamless loop
    const slides = track.innerHTML;
    track.innerHTML = slides + slides;

    let position = 0;
    let animId = null;
    let dragging = false;
    const speed = 0.55; // px per frame (10% faster)
    const draggable = section.classList.contains('proj-hscroll--drag');

    function halfWidth() { return track.scrollWidth / 2; }
    function apply() { track.style.transform = 'translate3d(' + position + 'px, 0, 0)'; }
    function normalize() {
      const h = halfWidth();
      if (h > 0) {
        position = position % h;
        if (position > 0) position -= h;
      }
    }

    function animate() {
      if (!dragging) {
        position -= speed;
        normalize();
        apply();
      }
      animId = requestAnimationFrame(animate);
    }
    function play() { if (!animId) animId = requestAnimationFrame(animate); }
    function pause() { if (animId) { cancelAnimationFrame(animId); animId = null; } }

    // Start/stop when visible
    const observer = new IntersectionObserver((entries) => {
      entries.forEach(entry => { entry.isIntersecting ? play() : pause(); });
    }, { threshold: 0.1 });
    observer.observe(section);

    // Prevent native image/video drag
    track.querySelectorAll('img, video').forEach(el => {
      el.addEventListener('dragstart', e => e.preventDefault());
    });

    if (!draggable) return;

    // --- Manual drag-to-scroll with a "Drag" cursor ---
    const cursor = ensureDragCursor();
    let startX = 0, startPos = 0, hovering = false;

    function moveCursor(x, y) {
      cursor.style.left = x + 'px';
      cursor.style.top = y + 'px';
    }

    section.addEventListener('mouseenter', (e) => {
      hovering = true;
      cursor.classList.add('is-active');
      moveCursor(e.clientX, e.clientY);
    });
    section.addEventListener('mouseleave', () => {
      hovering = false;
      if (!dragging) cursor.classList.remove('is-active');
    });
    section.addEventListener('mousemove', (e) => moveCursor(e.clientX, e.clientY));

    section.addEventListener('mousedown', (e) => {
      dragging = true;
      startX = e.clientX;
      startPos = position;
      cursor.classList.add('is-dragging');
      e.preventDefault();
    });
    document.addEventListener('mousemove', (e) => {
      if (!dragging) return;
      position = startPos + (e.clientX - startX);
      normalize();
      apply();
      moveCursor(e.clientX, e.clientY);
    });
    document.addEventListener('mouseup', () => {
      if (!dragging) return;
      dragging = false;
      cursor.classList.remove('is-dragging');
      if (!hovering) cursor.classList.remove('is-active');
    });

    // Touch support
    section.addEventListener('touchstart', (e) => {
      dragging = true;
      startX = e.touches[0].clientX;
      startPos = position;
    }, { passive: true });
    section.addEventListener('touchmove', (e) => {
      if (!dragging) return;
      position = startPos + (e.touches[0].clientX - startX);
      normalize();
      apply();
    }, { passive: true });
    section.addEventListener('touchend', () => { dragging = false; });
  });
}

/* --- Sticker scatter (cascade reveal: stickers fly from center to scattered positions) --- */
function initStickerScatter() {
  const sections = document.querySelectorAll('.proj-sticker-scatter');
  if (!sections.length) return;

  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-active');
      } else {
        entry.target.classList.remove('is-active');
      }
    });
  }, { threshold: 0.2 });

  sections.forEach(s => observer.observe(s));
}
