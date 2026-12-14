# What GeoGebra's Calculator Suite actually is

*Analysis performed December 2026 against the live page at [geogebra.org/calculator](https://www.geogebra.org/calculator) and the public [geogebra/geogebra](https://github.com/geogebra/geogebra) mirror.*

![GeoGebra Calculator Suite, 1440×900, math keyboard open](assets/geogebra-reference.png)

This document is the “read the source before building” half of the project. It explains what the real page loads, how its Java/GWT code is organised, how the algebra and graphics views talk to the kernel, and which parts of that experience GraphCalc deliberately keeps, changes, or leaves out.

---

## 1. The page is a thin shell around a very large app

`https://www.geogebra.org/calculator` returns a roughly 345 KB HTML document. Most of it is the *website* header, consent manager, metadata, and the bootstrap for the actual calculator. The calculator is not an iframe: the page creates a `web3d` GWT application inside the applet container and the website header sits above it.

Key observations from the delivered page and network trace:

| Fact | Evidence |
| --- | --- |
| Page title | “Calculator Suite - GeoGebra” |
| App identity | `window.appID = "suite"`; header says “Calculator Suite” |
| GWT module | `module = "web3d"`; loader injected from `https://www.geogebra.org/apps/latest/web3d/web3d.nocache.js` |
| Compiled app permutation | `DCAA2934BCF2C5A9052528CDBE2A3573.cache.js`, plus deferred `3.cache.js` / `14.cache.js` chunks |
| Applet parameters | `data-param-appname`, `data-param-perspective`, `data-param-rounding`, `data-param-filename`, `data-param-ggbbase64`, … |
| CSS / translations | GeoGebra app CSS `5.4.938.0`; `properties_keys_en.js` from `5.0.580.0`; localised key scripts |
| Top-level layout | website header 64 px; calculator fills the rest (836 px at 1440×900) |
| App shell | left icon rail 72 px; algebra panel 320 px; canvas fills the remainder; math keyboard roughly 220 px tall |
| Default visible views | Algebra, Tools, Table, Spreadsheet in the rail; Algebra + Graphics in the workspace; math keyboard open |
| Settings | right-hand “Settings” side sheet with General / Algebra / Graphics tabs and accordions (Grid, Axes, Dimensions, xAxis, yAxis, Advanced) |

`insertScript()` in the page appends `web3d/web3d.nocache.js`. The GWT loader selects a permutation and loads the matching `.cache.js`; there is also a `deployggb.js` path used by embeds (`data-param-*` attributes, `appName`, `perspective`, `tubeid`, etc.). The calculator page is therefore an *application suite*, not a single dedicated calculator build: the suite can switch between graphing, geometry, CAS, 3D, probability, scientific, and spreadsheet sub-apps.

The page’s own menu logic maps perspectives:

```js
var names = {
  geometry: 2, spreadsheet: 3, cas: 4, '3d': 5,
  probability: 6, graphing: 1, whiteboard: 7, calculator: 8
};
```

On the live page, the visible perspective is **Graphing**, with the suite header retained. That is why you see Calculator Suite + Algebra/Tools/Table/Spreadsheet + a graph view rather than a stripped-down standalone graphing app.

---

## 2. Repository shape and scale

The public mirror is a Java-first monorepo. At the time of analysis the GitHub API reported:

- repository size ≈ **2.1 GB**
- **11,959** tracked paths in the recursive tree
- **7,348** files under `source/shared`
- **1,609** under `source/web`
- **1,485** under `source/desktop`
- plus `build-logic` and `openrewrite` support code
- Kotlin/Gradle build, Java/GWT application code

The important split is:

```text
source/
  shared/                 shared Java engine + platform pieces
    common/               kernel, parser, commands, euclidian model, UI models
    common-jre/           headless/JVM tests and desktop glue
    canvas-base/          platform-independent canvas primitives
    renderer-base/        renderer abstractions
    editor-base/          text editing abstractions
    keyboard-base/        keyboard abstractions
    ...
  web/                    browser front end (GWT)
    web/                  full web app: AppWFull, UI widgets, dialogs, activities
    web-common/           AppW shared browser shell
    canvas-web/           browser Canvas implementation
    renderer-web/         browser renderer
    keyboard-web/         web keyboards
    ...
  desktop/                Swing/Java2D desktop applications
```

The biggest and most important package is `source/shared/common/src/main/java/org/geogebra/common/kernel`:

- **1,641** files
- **322** algorithm classes under `algos`
- **156** command-related files
- **139** geometry types under `geos`
- **64** CAS files
- **10** parser files

The renderer/model side in `common/euclidian` contains **309** files, split into `plot`, `draw`, controllers, background, measurement, clipping, etc.

Representative class sizes (current `main`):

| Class | Lines | Role |
| --- | ---: | --- |
| `common/kernel/Kernel.java` | 5,511 | central kernel: construction, algebra processor, parser, animation, 3D manager |
| `common/euclidian/EuclidianView.java` | 6,684 | 2D view: coordinate transforms, bounds, hit testing, drawable repaint |
| `web/full/gui/view/algebra/AlgebraViewW.java` | 2,386 | browser algebra tree, item updates, slider ordering, tree modes |
| `web/full/gui/inputbar/AlgebraInputW.java` | 451 | algebra input field, Enter handling, error/preview handling |
| `common/gui/view/algebra/AlgebraItem.java` | 683 | algebra-row content: definitions, values, LaTeX, compact forms |
| `common/kernel/commands/Commands.java` | 1,406 | command registry / dispatch table |

This is not a codebase you can meaningfully port line-by-line into a weekend clone. The right strategy is to understand the *boundaries* and reproduce the interaction model with a modern stack.

---

## 3. Application composition

### 3.1 The suite chooses an app config

`SuiteActivity` selects one of several `AppConfig` objects based on `SuiteSubApp`:

- `GRAPHING` → `AppConfigUnrestrictedGraphing` (or `AppConfigGraphing` if CAS is disabled)
- `GEOMETRY` → `AppConfigGeometry`
- `CAS` → `AppConfigCas`
- `G3D` → `AppConfigGraphing3D`
- `PROBABILITY` → `AppConfigProbability`
- `SCIENTIFIC` → `AppConfigScientific`

The standalone graphing activity is thin:

```java
public final class GraphingActivity extends BaseActivity {
    public GraphingActivity() { super(new AppConfigGraphing()); }
    ...
}
```

The actual behaviour lives in configuration. `AppConfigGraphing` declares, among other things:

- app title/name “Graphing Calculator”
- forced perspective `GRAPHING`
- grid and axes shown on file new
- table view available
- sliders in the algebra view
- automatic sliders enabled
- default algebra style `DEFINITION_AND_VALUE`
- automatic labels `AlwaysOn`
- degree as the default angle unit
- tools panel enabled
- graphing keyboard type
- CAS disabled in the standalone config
- command filters and argument filters specific to graphing

That configuration-driven design is the key idea worth copying: a sub-app is mostly a set of capabilities, layout defaults, and filters, not a separate engine.

### 3.2 `AppWFull` is the browser application root

`AppWFull` is the large browser `AppW` implementation. It brings together:

- kernel and construction
- Euclidian views and controllers
- algebra/table/spreadsheet/CAS/probability view classes
- perspectives and dock panels
- toolbar/tool categories
- style bars and object properties
- file loading/saving, export, undo/redo, exam mode
- the suite header, app picker, and shared UI
- GWT input/test/scripting APIs

If you want to understand the browser app’s lifecycle, start at `AppWFull`, then follow the activity (`SuiteActivity` / `GraphingActivity`), then the view classes.

---

## 4. The runtime pipeline

### 4.1 Input → kernel

The algebra input looks like a normal text field, but it is a math field:

- a `canvas` renders the maths,
- a hidden textarea handles IME/clipboard/accessibility events,
- `AlgebraInputW.onEnterPressed()` collects the input and calls the kernel’s `AlgebraProcessor`,
- `processAlgebraCommandNoExceptionHandling(..., EvalInfo, callback)` parses and evaluates on the command queue,
- the callback labels auto-created objects, informs the views, clears the input, and adds history.

`AlgebraInputW` also handles:

- preview/warning handlers,
- undefined-variable callbacks,
- two-way sync with the math editor,
- sliders (`withSliders(true)`),
- degree-aware parsing (`addDegree(...)`).

This is the same conceptual pipeline GraphCalc uses:

```text
input text → parse/classify → evaluate → new construction object → repaint views
```

### 4.2 Kernel → algebra view

`AlgebraViewW` observes the kernel construction and maintains a GWT tree of `RadioTreeItem`s. Notable behaviour in the source:

- `add(GeoElement)`, `remove(GeoElement)`, `update(GeoElement)`
- tree modes: dependency order, construction order, type order, layer
- separate ordering for sliders
- `repaintSliders()`, deferred repaint, batch additions
- item editors and inline editing
- settings-driven show/hide of auxiliary objects
- keyboard event handling and screen-reader integration
- `AlgebraItem` builds the textual/LaTeX representation, deciding between definition and value, compact forms, and previews.

Algebra is therefore a *projection* of the construction, not a separate data store. That is the property GraphCalc keeps: the algebra panel renders objects from the same store the canvas uses.

### 4.3 Kernel → graphics view

`EuclidianView` owns:

- coordinate transforms (`toScreenCoordX/Y`, `toRealWorldCoordX/Y`)
- visible bounds and settings
- background/grid/axes state
- drawable list and repaint
- hit testing and controller mode
- point capturing, zoom, pan, axes ratio

Browser rendering is split across `renderer-base` and `renderer-web`; the desktop app uses Swing/Java2D. The 2D view model is shared. Drawables are selected by object type and view (2D/3D/spreadsheet), and the renderer is given a graphics context abstraction.

### 4.4 Commands and algorithms

GeoGebra’s commands are not just text macros. They are registered command classes that produce `AlgoElement`s, and those algorithms own the dependency graph between `GeoElement`s. The kernel’s `Construction` tracks the dependency order and updates downstream objects when inputs change. `Commands.java` is the dispatch table; the actual implementations live in `kernel/algos` and command packages.

This is the biggest architectural difference from GraphCalc. GeoGebra has hundreds of algorithms with exact geometry, symbolic behaviour, and CAS integration. GraphCalc intentionally implements a compact set of commands numerically/analytically in `core/geometry.ts` and `core/commands.ts`.

### 4.5 Settings

The settings side sheet is a projection of `Settings`/`EuclidianSettings` objects. Changes propagate to the active view, algebra settings, keyboard, and object properties. The app config supplies defaults and determines which controls exist. This is why a “graphing” app can show grid/axes/rounding/angle controls but not every classic-app setting.

---

## 5. UI anatomy of the live calculator

Measured from the 1440×900 reference:

```text
┌──────────────────────────────────────────────────────────────────────┐
│ GeoGebra header 64 px: logo, Calculator Suite, Graphing picker, …   │
├──────┬───────────────────┬───────────────────────────────────────────┤
│ rail │ Algebra  320 px   │ Graphics view                             │
│ 72px │ input row         │  grid + axes + curves                     │
│      │ tree items        │  style bar (when selected)                │
│      │                   │  zoom controls bottom-right               │
│      │                   │  settings gear top-right                  │
├──────┴───────────────────┴───────────────────────────────────────────┤
│ Math keyboard ~220 px: 123 / f(x) / ABC / #&¬   + numeric pad        │
└──────────────────────────────────────────────────────────────────────┘
```

### Algebra view

- A “+” add button and a math input row at the top.
- A tree grouped by object type or dependency; group headers in the live app are not as prominent as GraphCalc’s.
- Each item shows a coloured marble, definition, and optional value; selection drives the graphics style bar.
- Sliders are rendered inline and can be reordered.
- Errors appear as warning icons/rows, and previews are handled by the input subsystem.

### Graphics view

- Grid and axes are on by default. The grid is adaptive, with minor lines and major labelled lines.
- Objects are drawn with per-object colours; function labels sit near the curve.
- The style bar appears only with a selection: colour, line thickness, line style, label, delete, and property access.
- Floating controls: undo/redo at top-left, settings gear at top-right, and zoom controls at bottom-right.
- Points can be dragged; dependent objects update.

### Tools

The Tools perspective is a categorized panel, not a toolbar ribbon:

- **Basic Tools**: Move, Point, Slider, Intersect, Extremum, Roots, Best Fit Line
- **Edit**: Select Objects, Move Graphics View, Delete, Show/Hide Label, Show/Hide Object
- **Media**: Image, Text
- **Measure**: Angle, Distance or Length, Area
- **Transform**: Reflect about Line, Reflect about Point, Translate by Vector
- **Construct**: Midpoint, Perpendicular Line, Perpendicular Bisector, Parallel Line, Angle Bisector, Tangents, Segment, Line, Ray, Vector, Circle with Centre through Point, Compass, Semicircle, Polygon, …

The active tool stays selected; a hint explains the next click. Construction tools build commands/dependencies rather than static drawing.

### Math keyboard

Tabs: `123`, `f(x)`, `ABC`, `#&¬`; a numeric/operator pad on the right; `ans`, comma, brackets, comparison keys; backspace/arrows/Enter; a “more” menu and a close button. The reference leaves it open by default on a desktop viewport.

### Settings and object properties

The reference settings panel is a floating right side sheet with tabs and an accordion list. Object properties open a separate larger dialog with tabs for basics/colour/style/position/scripting. GraphCalc’s settings sheet is intentionally smaller and focuses on app/view defaults; per-object styling is in the floating style bar.

---

## 6. What GraphCalc kept, changed, and omitted

### Kept

- Three-column shell: rail, algebra panel, graphics.
- Algebra objects project the same model the canvas renders.
- Live dependencies and automatic sliders.
- Per-object colours, visibility, labels, line widths/styles.
- Construction tools that create dynamic command objects.
- Math keyboard with the same four-tab idea.
- A settings sheet with general/algebra/graphics concerns.
- Grid + axes + adaptive coordinate system.
- Selection → floating style bar.
- Tool hints and a “Move” default.

### Changed for a local, hackable app

| GeoGebra | GraphCalc |
| --- | --- |
| Website header with Sign in / Assign / app picker | Lightweight local header with perspective menu, share, export, theme, help |
| GWT Java app, no source maps by default | React + TypeScript source, Vite, readable modules |
| Math keyboard always visible | Collapsible, optional, remembers state; auto-opens the input on mobile |
| No first-class dark mode | Full light/dark/system canvas + UI themes |
| Many dialogs and menus | Command palette, compact side sheets, inline editing |
| Analysis is spread across commands and CAS | Dedicated numerical **Analyze** panel |
| Table is one of many perspectives | Dedicated table panel with CSV export |
| Settings are extensive but modal | Focused settings with live preview |
| Local file / GeoGebra account workflow | Local autosave + URL share link + JSON + PNG |

### Omitted (deliberately, for now)

- the Java kernel, GWT compilation, and 2.1 GB repository
- symbolic CAS (Giac), exact geometry, loci, scripting
- 3D, spreadsheet, probability, notes, whiteboard
- exam mode, accounts, LTI, cloud material sharing
- `.ggb` file format, image embedding, video
- GeoGebra’s icon/font assets and trademarked branding

---

## 7. Fidelity matrix

| Capability | GeoGebra reference | GraphCalc today |
| --- | --- | --- |
| Algebra input + function plotting | Yes | Yes |
| Implicit curves | Yes | Yes (marching squares) |
| Inequalities | Yes | Yes (shaded regions) |
| Points/sliders/dependencies | Yes | Yes |
| Lines/segments/rays/vectors/circles/polygons | Yes | Yes |
| Geometry construction tools | Extensive | Meaningful subset (27 tools) |
| Midpoint/perp/parallel/bisector | Yes | Yes |
| Roots/extrema | Yes | Yes (numeric, view-based) |
| Intersections | Yes | Yes for functions, implicit curves, lines, segments, rays, vectors, circles (tool adds all points; n-th via command) |
| Derivative/integral/tangent | Yes | Yes (numeric) |
| Table of values | Yes | Yes (+ CSV, add points) |
| Math keyboard | Yes | Yes (4 layouts, collapsible) |
| Style bar | Yes | Yes |
| Settings | Extensive | Focused app/view settings |
| Dark mode | Not built-in | Yes |
| Command palette | No | Yes |
| Share links | GeoGebra materials/cloud | Self-contained URL state |
| Undo/redo | Yes | Yes |
| CAS | Yes | No |
| 3D/probability/spreadsheet | Yes | No |
| .ggb import/export | Yes | No (JSON) |
| Exam mode | Yes | No |
| Accounts/cloud | Yes | Local only |

---

## 8. UX takeaways from the reference

What GeoGebra does well, and what GraphCalc tries to preserve:

1. **One obvious place to type.** The algebra input is always at the top of the left panel. GraphCalc keeps this and adds live parse feedback/autocomplete.
2. **Everything is an object.** Points, functions, and sliders all appear in the same list and can be selected/styled/deleted. GraphCalc uses the same mental model.
3. **Direct manipulation.** Dragging a point or slider updates the construction immediately. GraphCalc uses pointer capture + coalesced history.
4. **Tools explain themselves.** The active tool has a short instruction. GraphCalc shows a hint bar under the style bar.
5. **The keyboard is part of the product.** On touch, the symbol keyboard is essential. GraphCalc makes it collapsible and auto-opens the input panel on mobile.
6. **Settings are layered.** Users rarely need every option; defaults should be good. GraphCalc keeps a focused General/Algebra/Graphics sheet and moves object styling to the style bar.

Where the reference is less pleasant, and GraphCalc improves:

- No dark mode → system-aware dark canvas/UI.
- The default math keyboard consumes a lot of canvas on desktop → collapsible and remembered.
- Dense command vocabulary is hard to discover → command palette, input previews, autocomplete.
- Numerical analysis requires knowing which command to type → Analyze panel with one-click insertion.
- Long share URLs / account dependency → local URL state and JSON export.
- Settings panels can be intimidating → smaller, grouped, live.
- Mobile experience is cramped → overlay panel, compact keyboard, responsive header.

---

## 9. If you want to go deeper into GeoGebra

Read these in order:

1. `source/web/web/src/main/java/org/geogebra/web/full/main/AppWFull.java`
2. `source/web/web/src/main/java/org/geogebra/web/full/main/activity/SuiteActivity.java` and `GraphingActivity.java`
3. `source/shared/common/src/main/java/org/geogebra/common/main/settings/config/AppConfigGraphing.java`
4. `source/web/web/src/main/java/org/geogebra/web/full/gui/inputbar/AlgebraInputW.java`
5. `source/web/web/src/main/java/org/geogebra/web/full/gui/view/algebra/AlgebraViewW.java`
6. `source/shared/common/src/main/java/org/geogebra/common/kernel/Kernel.java`
7. `source/shared/common/src/main/java/org/geogebra/common/euclidian/EuclidianView.java`
8. `source/shared/common/src/main/java/org/geogebra/common/kernel/commands/Commands.java`
9. `source/shared/renderer-base` + `source/web/renderer-web`
10. The tool collection factories under `common/gui/toolcategorization/impl` and the app config.

Useful public links:

- Live page: https://www.geogebra.org/calculator
- Repository: https://github.com/geogebra/geogebra
- App bootstrap loader: https://www.geogebra.org/apps/latest/web3d/web3d.nocache.js
- Embed loader: https://www.geogebra.org/apps/deployggb.js
- Licence: https://www.geogebra.org/license

---

## 10. Licensing and independence

GeoGebra’s source is EUPL 1.2 (with additional licence terms for the overall package); the name and visual identity are GeoGebra GmbH’s. GraphCalc contains **no GeoGebra source, GWT output, icons, or fonts**. It is an independent React/TypeScript reimplementation of the interaction model, built to be edited, extended, and learned from.

If you port or copy any GeoGebra code in the future, read the licence and keep the required notices. If you only take inspiration from observable behaviour (as this project does), keep the branding distinct — as GraphCalc does here.
