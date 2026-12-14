# Roadmap

GraphCalc is a foundation, not a finished GeoGebra replacement. This is the order I would tackle improvements in; each item is intentionally scoped to be implementable without a backend.

## 1. Object inspector (highest UX payoff)

A right-side sheet or popover for the selected object:

- slider min/max/step, value, animation play/pause/speed
- label text, label position, visibility
- line width/style, point style/size, fill opacity
- colour and layer (draw order)
- lock object
- trace on/off

Most styling exists already in the store; this is mostly UI plus a few `Settings` fields.

## 2. Slider animation + trace

- A play button on slider cards and the on-canvas slider.
- `requestAnimationFrame` update loop with a speed control.
- Point trace mode: record a moving point's positions in the viewport and draw a fading polyline.
- This makes the “a slider changes a curve” demo dramatically better for teaching.

## 3. Better intersections

Segments, rays, vectors, functions, implicit curves, lines, and circles are now
supported by `Intersect`, with bounded-object filtering and stable `n`-th indexing.
The remaining work is about presentation and coverage:

- Return a list object from `Intersect(a, b)` for use in expressions and tables.
- Add a “first only” toggle to the tool for dense graphs.
- Add polygon-edge intersections and circle/implicit-curve intersections.
- Preserve dynamic behaviour (`Intersect(a, b, n)` commands) for each point.
- Add an on-canvas marker for overlapping collinear segments, where the
  intersection is a segment rather than a single point.

## 4. Geometry transforms

- Reflect about line/point, translate by vector, rotate around point, dilate.
- These are command implementations plus tool click flows; the renderer already knows how to draw the resulting geometry.
- Add `Vector` arithmetic helpers (`x(A)`, `y(A)`, `Length`, `UnitVector`) for use in expressions.

## 5. Accessibility & internationalisation

- Keyboard-only object selection (Tab into the canvas, arrow-select).
- ARIA live region for algebra errors and object creation.
- Focus trap for dialogs (settings, help, palette already have Escape).
- Extract user-facing strings into a dictionary; add `Intl` number formatting tied to locale.
- Respect `prefers-reduced-motion` more thoroughly (already partially done).

## 6. Testing and quality

- Playwright E2E for: add/remove/undo, all tools, keyboard, settings, share round-trip, export/import, mobile.
- Property-based tests for the parser and dependency resolver.
- Visual regression screenshots at 1440×900 and 390×844.
- A `test:ui` script and CI workflow.
- Accessibility audit with axe.

## 7. Math engine depth

- Piecewise functions with an efficient `If`/`when` representation.
- Lists and list operations, sequences, statistics, regression types (quadratic/exponential).
- Complex numbers and a complex-plane mode.
- Polar/parametric curves.
- Symbolic differentiation for nicer derivative definitions (mathjs `derivative` already available) and a small symbolic simplifier.
- Numerical solving (`Solve`, `NSolve`), equation systems in 2D.
- Differential equations / slope fields later.

## 8. Data & files

- `.ggb` import/export compatibility (at least construction XML + view settings).
- PNG/SVG/PDF export with custom bounds/transparent background.
- CSV/JSON data import for tables and regression.
- A simple “material” URL format that is compatible with the share link but versioned.
- Local file open/save via the File System Access API where supported.

## 9. Perspectives

- **Geometry** perspective: hide algebra, emphasize tools and measurements.
- **CAS** perspective: a symbolic input/output panel.
- **Scientific** mode: one-line evaluator with history.
- **Table/Spreadsheet** perspective: editable cells driving points and lists.
- **3D** perspective: a separate renderer and object family; a large project, not a small add-on.

## 10. Platform

- PWA install + offline caching.
- Optional plugin API: modules register commands, tools, panels, and settings with a typed registry.
- A small static-server script for hosting `dist/` on a LAN.
- Versioned saved-state migration.
- Optional embedding mode with a minimal chrome (`?embed=1`).

## 11. Visual polish

- Dark-mode tuning per object palette.
- Animated zoom transitions.
- Smooth curve labels that avoid overlaps.
- Better inequality shading (anti-aliased region edges).
- Onboarding overlay on first launch (three steps: type, drag, share).
- A “What’s new” toast after upgrades.

---

## Non-goals (for now)

- Reimplementing the full GeoGebra Java kernel or GWT UI.
- Accounts, cloud sync, exam mode, LTI, or material marketplaces.
- Copying GeoGebra branding, icons, fonts, or proprietary content.
- A server-side CAS; the app should remain local-first.

If you want to pick one item, start with **the object inspector** and **slider animation** — they unlock the most classroom/demo value for the least architectural risk.
