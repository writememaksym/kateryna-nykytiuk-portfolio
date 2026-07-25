# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Single-page portfolio site for illustrator Kateryna Nykytiuk. No build tooling, no package manager, no tests — plain static HTML/CSS/JS served directly.

## Running locally

Any static server works. From the project root:

```
python3 -m http.server 8000
```

Then open `http://localhost:8000`. Opening `index.html` directly via `file://` will break hash-based routing and image paths, so always use a server.

## Architecture

**Everything lives in one `index.html` (~1570 lines).** The main page and every project page are sibling `<div class="page-view">` blocks in the same document. Only one is visible at a time; the rest have the `hidden` attribute. There are no separate HTML files per project.

**Client-side routing is hash-based** and implemented in `js/main.js` → `initPageRouter()`:

- Clicking `[data-project="<slug>"]` pushes `#project/<slug>` and unhides `#project-<slug>`.
- `[data-back]` and `[data-home]` return to `#page-main`.
- `popstate` and the initial `window.location.hash` are both handled, so deep links and browser back/forward work.
- When switching views, `initScrollReveal()` is re-run so newly visible elements animate in.

**Adding a new project** means: (1) add an `<article data-project="<slug>">` card in the featured-work grid, (2) add a matching `<div id="project-<slug>" class="page-view" hidden>` block lower in `index.html`, (3) drop assets in `projects/<name>/<subfolder>/`. Existing project IDs: `project-dovidka`, `project-nda`, `project-la-farine`, `project-pine-software`, `project-origami`, `project-stickers`, `project-other-1`, `project-other-2`.

**CSS is layered and loaded in a fixed order** (see `<head>` of `index.html`): `tokens.css` → `reset.css` → `components.css` → `layout.css` → `animations.css` → `project-page.css`. All design values (color, type scale, spacing, easing, z-index) are CSS custom properties in `tokens.css` — prefer those over hard-coded values. `project-page.css` (~50KB) holds all project-detail styles; new project sections usually extend it.

**JS is organized as an init-per-feature pattern.** `js/main.js` runs a list of `init*` functions on `DOMContentLoaded`. Each is independent and scoped to specific DOM hooks:

- `initScrollReveal` — `IntersectionObserver` toggling `.is-visible` on `.reveal`, `.reveal-image`, `.reveal-line`. Has image-load and window-load failsafes so reveals don't get stuck hidden.
- `initProjectHover` — thumbnail-follows-cursor on `.project-list-item[data-image]`.
- `initSliderArrows` / `initRelatedNav` — arrow controls for `.proj-slider--arrows` and paged navigation on `.proj-other`.
- `initHorizontalScroll` — auto-looping marquee on `.proj-hscroll` (duplicates its track for seamless wrap).
- `initPineCascade`, `initIconCycle`, `initStickerScatter` — animation loops tied to viewport visibility.
- `initContactOverlay` — modal with focus trap on `#contact-overlay`.

`js/draw.js` is a self-contained IIFE drawing short pencil traces on mousemove over "empty" areas (its `BLOCKED` selector list defines what counts as non-empty — update it when adding new interactive regions).

**Reveal gotcha:** the `<head>` sets `document.documentElement.classList.add('js-ready')` inline. Hidden-until-revealed styles are gated on `.js-ready`, so elements stay visible if JS fails to load. Keep this script first in `<head>`.
