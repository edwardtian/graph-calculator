# GraphCalc

A local, hackable graphing calculator **inspired by [GeoGebra's Calculator Suite](https://www.geogebra.org/calculator)** — rebuilt from scratch with React, TypeScript, Canvas 2D, mathjs, and KaTeX.

Unlike a wrapper or an iframe around GeoGebra, every pixel and every calculation here is local source code you can edit. The point is not to copy GeoGebra's Java/GWT engine byte-for-byte; it is to preserve the interaction model that makes GeoGebra feel good, while keeping the stack small enough to understand and improve.

![GraphCalc](docs/assets/hero.png)

| Dark mode | Tools |
| --- | --- |
| ![Dark mode](docs/assets/dark.png) | ![Tools panel](docs/assets/tools.png) |

| Analyze | Mobile |
| --- | --- |
| ![Analyze panel](docs/assets/analyze.png) | <img src="docs/assets/mobile.png" width="300" alt="GraphCalc on mobile" /> |

---

## Quick start

Requirements: Node.js 20+ (tested with Node 26), npm 10+.

```bash
npm install
npm run dev
```

Open **http://127.0.0.1:5173/**. The dev server is pinned to port `5173` with `strictPort`, so it will fail loudly rather than silently move.

```bash
npm run build      # type-check + production build into dist/
npm run preview    # serve the production build
npm test           # math engine / parser tests (Vitest)
npm run typecheck  # TypeScript only
```

The app autosaves to `localStorage` under `graphcalc:v1`. To start from a clean slate:

```js
localStorage.removeItem('graphcalc:v1');
location.reload();
```

In development, the Zustand store is exposed as `window.__graphcalc` so you can inspect or script the construction from the browser console:

```js
__graphcalc.getState().addInput('f(x)=a x^2');
__graphcalc.getState().objects.map(o => o.label);
```

---

## What is already here

### Algebra + graphics, linked live

- Functions, implicit equations, inequalities, points, numbers/sliders, lines, segments, rays, vectors, circles, polygons, text, distances, angles, and areas.
- A dependency graph: `a = 1`, then `f(x) = a x²`; dragging the slider updates the curve immediately. Dependencies can appear in any order; cycles are reported instead of hanging.
- Free numbers automatically become sliders. Typed coordinates and commands are evaluated with the current slider values.
- Implicit curves (`x² + y² = 9`) use marching squares; inequalities shade their regions.
- Intersections work across functions, implicit curves, lines, **segments**, rays, vectors, and circles, respecting the bounds of finite objects.
- Pan, wheel zoom, pinch zoom, zoom buttons, reset view, fullscreen, point dragging, slider dragging, coordinate readout, and selection.
- Adaptive grid using a 1-2-5 nice-step algorithm, axes, ticks, labels, and a DPR-aware Canvas renderer.

### Tools

A GeoGebra-style tool panel with categories:

**Basic** Move, Point, Slider, Intersect, Roots, Extremum, Best Fit Line
**Edit** Select Objects, Move Graphics View, Delete, Show/Hide Label, Show/Hide Object
**Construct** Segment, Line, Ray, Vector, Circle, Polygon, Midpoint, Perpendicular Line, Perpendicular Bisector, Parallel Line, Tangent
**Measure** Distance, Angle, Area
**Media** Text

Tool-created objects are commands (`Segment(A, B)`, `Midpoint(A, B)`, …), so they stay dynamic rather than being frozen geometry.

### Analysis, not just plotting

The **Analyze** panel computes numerical insights over the visible x-range:

- domain and range
- roots
- local extrema
- y-intercept
- symmetry (even/odd)
- integral over the current view
- end behaviour
- one-click creation of root points, extrema points, derivative functions, tangent lines, and definite integrals

### Other UX

- **Command palette** (`Ctrl/⌘ K`): search panels, settings, objects, commands, and actions.
- **Math keyboard**: `123`, `f(x)`, `ABC`, and symbol layouts; inserts at the caret; `ans` support; collapsible.
- **Dark mode** and system theme support.
- **Table of values** for any function, with CSV export and “add points”.
- **Undo/redo** with coalesced history for slider and point drags.
- **Share links** that encode the whole construction in the URL.
- **Export/import**: PNG, JSON construction, and JSON import.
- **Responsive layout**: the algebra panel becomes an overlay on smaller screens; the keyboard is usable on touch.
- **Panels**: resizable algebra panel, collapsible side panel, keyboard toggle.

---

## Input syntax

GraphCalc accepts normal maths notation:

```text
2x                    x(x+1)                sin(x)cos(x)
(x+1)(x-1)            √(x^2 + y^2)          |x - 1|
π                     θ                     x² + 3
y = x² - 2             x² + y² = 9           y > x²
A = (2, 1)             a = 1                 f(x) = a x²
c: x² + y² = 4         x = 2                 Segment(A, B)
```

Normalisation handles `π`, `≤/≥/≠`, `×/÷`, `−`, superscripts, `√`, `∛`, degrees (`30°`), percentages, and implicit multiplication.

### Commands

| Command | Example |
| --- | --- |
| `Point` | `Point(1, 2)` |
| `Line`, `Segment`, `Ray`, `Vector` | `Line(A, B)`, `Segment((−2, 1), (3, 4))` |
| `Circle` | `Circle(A, B)` or `Circle((0, 0), 3)` |
| `Polygon` | `Polygon(A, B, C, D)` |
| `Midpoint` | `Midpoint(A, B)` or `Midpoint(segmentLabel)` |
| `PerpendicularLine`, `ParallelLine` | `PerpendicularLine(A, l)` |
| `PerpendicularBisector` | `PerpendicularBisector(A, B)` |
| `Tangent`, `Normal` | `Tangent(f, 1)` |
| `Distance`, `Angle`, `Area` | `Distance(A, B)`, `Angle(A, B, C)`, `Area(poly1)` |
| `Intersect` | `Intersect(f, g)`, `Intersect(segment, f)`, or `Intersect(f, g, 2)` |
| `Root`, `Extremum` | `Root(f, 1)`, `Extremum(f, 1)` |
| `Derivative` | `Derivative(f)`, `Derivative(f, 2)` |
| `Integral` | `Integral(f, 0, 2)` or `Integral(f)` |
| `FitLine` | `FitLine(A, B, C)` |
| `Text` | `Text("Hello")` |

Unknown single-letter lowercase symbols used as values are auto-created as sliders (for example, typing `f(x)=a x²` creates `a = 1`). Uppercase unknown labels produce a clear error instead.

### Keyboard shortcuts

| Shortcut | Action |
| --- | --- |
| `Ctrl/⌘ K` | Command palette |
| `Ctrl/⌘ Z` | Undo |
| `Ctrl/⌘ Shift Z`, `Ctrl Y` | Redo |
| `Ctrl/⌘ S` | Download construction JSON |
| `Enter` | Evaluate input / finish polygon or best-fit |
| `Esc` | Cancel active tool, close overlay, or clear selection |
| `Delete` | Delete selected objects |
| `+` / `-` | Zoom in / out |
| `0` | Reset view |
| `F1` | Help |
| `Shift` + click | Multi-select |

---

## Architecture at a glance

```text
src/
  core/                 pure maths and plotting primitives (no React)
    types.ts            domain types: MathObject, GeoValue, Settings, …
    normalize.ts        unicode + implicit multiplication + syntax helpers
    parse.ts            classify input into a function/point/implicit/command draft
    commandSpecs.ts     command metadata and return kinds
    commands.ts         command evaluation (geometry + analysis)
    engine.ts           dependency resolution, scopes, compiled evaluators
    geometry.ts         lines, intersections, roots, extrema, Simpson, fitting
    sampling.ts         adaptive function sampling + marching squares
    analysis.ts         numeric function insights
    format.ts           LaTeX and number formatting
    tools.ts            tool definitions and examples
  store/
    useAppStore.ts      Zustand store, actions, history, undo/redo
    defaults.ts         defaults and object styles
    persistence.ts      localStorage, URL state, import/export
  render/
    draw.ts             Canvas scene renderer
    hitTest.ts          object picking
    viewport.ts         world ↔ screen transforms, ticks
    theme.ts            canvas palettes for light/dark
    slider.ts           on-canvas slider geometry
  components/
    Header, IconRail, AlgebraPanel, AlgebraInput, AlgebraCard,
    ToolsPanel, TablePanel, AnalyzePanel, GraphicsView, StyleBar,
    MathKeyboard, SettingsSheet, CommandPalette, HelpDialog,
    Dropdown, Math (KaTeX), Toast, KindIcon, ToolIcon
  styles/index.css      design tokens, layout, components, responsive rules
  test/core.test.ts     parser/engine/format/analysis/command tests
```

Read **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)** for the full data flow and extension recipes, and **[docs/GEOGEBRA_ANALYSIS.md](docs/GEOGEBRA_ANALYSIS.md)** for the analysis of the real GeoGebra Calculator Suite.

### Why this shape?

- **Pure core, thin React.** The engine has no DOM or React dependency, so it is easy to test and reuse.
- **Definitions, not snapshots.** Objects store their definition and dependencies; values are resolved from the graph. Dragging a slider does not mutate every dependent object.
- **Canvas, not hundreds of DOM nodes.** Curves, grids, and geometry are drawn imperatively at device-pixel resolution.
- **Commands are first-class.** A tool is usually just a shortcut for adding a command object, which keeps geometry dynamic.
- **Small, explicit store.** Zustand holds serialisable state + resolved runtime values; persistence is a small adapter.

---

## Extending it

### Add a command

1. Add metadata to `src/core/commandSpecs.ts` (argument counts, return kind, example).
2. Add evaluation to `src/core/commands.ts`.
3. If it returns a new kind, teach `src/core/parse.ts` / `engine.ts` how to build it.
4. Add a test in `src/test/core.test.ts`.

### Add a tool

1. Add the id to `ToolId` in `src/core/types.ts`.
2. Add a `ToolDefinition` in `src/core/tools.ts`.
3. Add an icon mapping in `src/components/ToolIcon.tsx`.
4. Add a case in `handleConstructionClick` in `src/components/GraphicsView.tsx`.
5. Prefer creating a command (`addCommand('Circle(A, B)')`) over storing geometry by value.

### Add a panel

1. Add an id to `PanelId` in `src/store/useAppStore.ts`.
2. Add the rail entry in `src/components/IconRail.tsx` and the switch in `src/App.tsx`.
3. Build a `<aside className="side-panel">` with the shared `panel-header`, `panel-scroll`, and `panel-footer` classes.
4. Add the entry to the header perspective menu if it is a primary workflow.

### Add a setting

1. Add the field to `Settings` in `src/core/types.ts`.
2. Add a default in `src/store/defaults.ts`.
3. Add a control in `src/components/SettingsSheet.tsx`.
4. Read it where it matters (`src/render/draw.ts`, panels, etc.).
5. Settings are autosaved automatically.

### Theme it

UI colours live as CSS variables in `src/styles/index.css` (`:root[data-theme="light"]` / `dark`). Canvas colours live in `src/render/theme.ts`. Add a variable in both places when introducing a new visual token.

---

## Testing

```bash
npm test
```

Current tests cover:

- input normalisation and implicit multiplication
- parser classification for functions, points, implicit curves, inequalities, and commands
- dependency resolution and slider-driven functions
- geometry command evaluation, including bounded intersections for segments, rays, vectors, lines, circles, functions, and implicit curves
- root/extremum/derivative/integral/tangent generation
- number/tick formatting (including the integer-trailing-zero edge case)
- numeric analysis (vertex and range of a parabola)

The app was also manually exercised with Playwright/Chrome for: panel switching, tools (segment, circle, polygon, slider, roots, extremum, text), point/slider dragging, inline editing, duplication, dark mode, settings, table, analyze actions, command palette, share-link round-trip, PNG/JSON export and JSON import, and mobile layout.

---

## Known limits / good next steps

This is intentionally a strong foundation, not full GeoGebra parity.

**Math engine**
- No symbolic CAS (factoring, exact solving), sequences, lists/statistics, 3D, complex plane, differential equations, or loci.
- Numerical analysis is view-dependent; far-away roots/extrema are not discoverable without panning.
- Intersections support functions, implicit curves, lines, segments, rays, vectors, and circles. Line/segment/circle cases are analytic; function/implicit cases are numerical and view-bounded. The Intersect tool adds **all** intersection points (one dynamic `Intersect(a, b, n)` command per point); `Intersect(a, b)` by itself returns the first, and `Intersect(a, b, n)` returns the n-th.
- Angle unit affects measurement display; trig functions still evaluate in radians (use `°` in input for degrees).

**Geometry / UX**
- No .ggb import/export; JSON is the native format.
- No object rename, per-object settings dialog, slider animation/play, trace mode, or multi-select rectangle editing beyond deletion.
- Text is plain text, not LaTeX.
- Labels can overlap in dense scenes.
- No exam mode, scripting, or collaborative editing.

**Suggested first improvements**
1. Per-object inspector (slider min/max/step, label text, layer, trace).
2. Slider animation with play/pause and a speed control.
3. Multiple-intersection helper and a list object that renders all intersections.
4. Scientific/CAS panel using a small symbolic library or a local CAS service.
5. A plugin surface: register commands/tools/panels from a module.
6. PWA/offline packaging and a static `serve` script.
7. E2E tests in CI (Playwright) plus accessibility audit.

See **[docs/ROADMAP.md](docs/ROADMAP.md)** for a longer list.

---

## GeoGebra attribution

GraphCalc is an independent reimplementation, not a fork of GeoGebra. It does not ship GeoGebra code, GWT bundles, icons, or fonts. The interaction model (algebra view + graphics view + tools + math keyboard + settings) is inspired by GeoGebra's Calculator Suite. “GeoGebra” is a trademark of GeoGebra GmbH; this project is not affiliated with or endorsed by GeoGebra.

The analysis in `docs/GEOGEBRA_ANALYSIS.md` was produced from public web assets and the public GitHub mirror for research and interoperability purposes. If you reuse any GeoGebra source, check its licence (EUPL 1.2 / GeoGebra's non-commercial terms) first.
