# GraphCalc architecture

This document explains how the app is put together and how to extend it without breaking the dependency model.

---

## 1. One-screen overview

```text
                    ┌──────────────────────────────┐
                    │  components/ (React + DOM)   │
                    │  Header, Algebra, Graphics,  │
                    │  Tools, Table, Analyze, …    │
                    └──────────────┬───────────────┘
                                   │ zustand actions / selectors
                    ┌──────────────▼───────────────┐
                    │  store/useAppStore.ts        │
                    │  objects, settings, viewport │
                    │  selection, history, UI      │
                    └───────┬──────────────┬───────┘
                            │              │
          parse + resolve   │              │  draw / hit test
                    ┌───────▼───────┐  ┌───▼────────────────┐
                    │  core/        │  │  render/           │
                    │  parse.ts     │  │  draw.ts           │
                    │  engine.ts    │  │  hitTest.ts        │
                    │  commands.ts  │  │  viewport.ts       │
                    │  geometry.ts  │  │  theme.ts          │
                    │  sampling.ts  │  │  slider.ts         │
                    └───────────────┘  └────────────────────┘
```

The UI never computes geometry. It asks the store to add/change *definitions*; the store asks the engine to resolve the construction; the renderer reads the resolved values.

---

## 2. Module responsibilities

| Path | Responsibility |
| --- | --- |
| `src/core/types.ts` | Domain types. No React, no DOM. |
| `src/core/normalize.ts` | Unicode normalisation, implicit multiplication, bracket checks, symbol collection, friendly errors. |
| `src/core/parse.ts` | Turns an input line into an `ObjectDraft`: function, point, implicit relation, inequality, number, text, command, or list. Also assigns automatic labels. |
| `src/core/commandSpecs.ts` | Command metadata: argument range, return kind, description, example. Used by the parser, autocomplete, help, and palette. |
| `src/core/commands.ts` | Evaluates commands (`Segment`, `Root`, `Intersect`, `Derivative`, …). Uses `geometry.ts`. |
| `src/core/geometry.ts` | Pure geometry and numerics: lines, intersections, roots, extrema, Simpson integration, regression, clipping. |
| `src/core/engine.ts` | Resolves a list of `MathObject`s into `ResolvedObject`s. Owns compiled evaluators and the per-construction scope. |
| `src/core/sampling.ts` | Function sampling with pole/domain-gap breaking, marching squares, table values, grid step selection. |
| `src/core/analysis.ts` | Numerical insights used by the Analyze panel. |
| `src/core/format.ts` | LaTeX for definitions, number formatting, value formatting. |
| `src/core/tools.ts` | Tool metadata + example inputs. |
| `src/core/labels.ts` | Human labels and algebra groups by object kind. |
| `src/core/palette.ts` | Object colour palette. |
| `src/core/keyboardBus.ts` | Tiny event bus between the on-screen keyboard and the algebra input. |
| `src/store/defaults.ts` | Default settings/viewport/style and theme resolution. |
| `src/store/persistence.ts` | localStorage, URL state, JSON import/export, file download helpers. |
| `src/store/useAppStore.ts` | The single application store: construction, resolution, viewport, settings, selection, tools, history, overlays, toasts. |
| `src/render/draw.ts` | Canvas scene: background, grid, axes, all object kinds, labels, selection, tool preview. |
| `src/render/hitTest.ts` | Picking objects under the pointer. |
| `src/render/viewport.ts` | World ↔ screen conversions, zoom %, tick formatting. |
| `src/render/theme.ts` | Canvas colour tokens for light/dark. |
| `src/render/slider.ts` | On-canvas slider geometry and pointer-to-value mapping. |
| `src/components/*` | React UI. Most components are presentational or thin controllers. |
| `src/styles/index.css` | Design tokens, layout, component styles, responsive rules. |
| `src/App.tsx` | Shell, layout, hotkeys, autosave, theme side effects, panel switching. |

---

## 3. Object model

A construction is a flat array of `MathObject`s. Each object stores only serialisable data:

```ts
interface MathObject {
  id: string;
  label: string;
  kind: ObjectKind;          // function, point, line, number, …
  definition: string;        // canonical user-facing text, e.g. "f(x) = a x^2"
  expression: string;        // normalised expression used by the engine
  param?: string;            // f(x) => "x"
  comparator?: Comparator;   // inequality direction
  command?: { name: string; args: string[] };
  sides?: { left, right, comparator };  // implicit/inequality source
  pointExpr?: { x: string; y: string };
  color: string;
  visible: boolean;
  labelVisible: boolean;
  style: ObjectStyle;
  slider?: SliderConfig;
  deps: string[];            // labels this object depends on
  free: boolean;             // can be dragged directly
  createdAt: number;
}
```

Computed values live separately in `resolved: Record<string, ResolvedObject>`:

```ts
interface ResolvedObject {
  label: string;
  kind: ObjectKind;
  value?: GeoValue;        // number, point, line, function closure, …
  error?: string;
  latex: string;           // renderable definition
  output?: string;         // evaluated value for the algebra row
  deps: string[];
  description?: string;
}
```

This separation is deliberate:

- state stays JSON-serialisable for autosave/share/export;
- compiled evaluators, closures, and geometry never enter persistence;
- the renderer and panels both read the same resolved map;
- a bad object cannot corrupt the construction, it just carries an error.

---

## 4. Parsing

`parseDefinition(input, existing)` returns either an `ObjectDraft` or an error. The pipeline is:

1. Trim; validate brackets; split a leading `label:` prefix if present.
2. Normalise Unicode (`π`, `≤`, superscripts, roots, degrees, `×`, …).
3. Detect a top-level command call (`Segment(A, B)`, `Root(f, 1)`).
4. Find a top-level relation (`=`, `<`, `>`, `<=`, `>=`).
5. Classify:
   - `f(x) = expr` → function
   - `y = expr` → function (unless `y` appears on the right)
   - `x = 2` → implicit vertical curve
   - `lhs = rhs` with `x`/`y` → implicit
   - `y > f(x)` → signed inequality with a fast y-comparison path
   - other `lhs < rhs` → implicit inequality
   - `A = (x, y)` → point
   - `a = 1` → free number + slider
   - quoted string → text
   - bare command → command
   - bare expression in `x` → auto-named function
   - bare expression in `x,y` → implicit curve
   - bare numeric expression → number
6. Normalise the expression with implicit multiplication (`2x`, `x(x+1)`, `xy`, …).
7. Validate with mathjs and collect dependencies (excluding bound variables/constants/built-ins).
8. Choose an automatic label if the user did not provide one.

Auto-label sequences: functions `f,g,h,k,w,z`, points `A..Z`, numbers `a,b,c,d,m,n,…`, lines `l,m,n`, segments `s`, circles `c`, polygons `poly`, implicit `eq`, inequalities `ineq`, text `text`, measurements `m`.

Redefinition is intentional: if the input contains an explicit label that already exists, the store replaces that object while keeping its id and colour. This matches the “type `A = …` again” workflow.

---

## 5. Dependency resolution

`resolveConstruction(objects, { viewport, settings, lastAnswer })` builds a scope and resolves objects lazily via DFS.

```text
resolve(label)
  if already resolved → return
  if currently resolving → circular dependency error
  resolve every dependency in obj.deps
  build obj:
     number      → slider value or evaluate(expression)
     function    → compile(expression); closure over scope + parameter
     implicit    → compile(expression); closure over x, y
     inequality  → signed eval (+ fast fn path for y > f(x))
     point       → evaluate coordinate pair / command
     command     → evaluateCommand(...)
     text/list   → string / numeric items
  store resolved value + add to scope
```

Details:

- **Scope** contains constants (`pi`, `e`, `tau`), `ans`, helper functions (`If`, `deg`, `rad`), resolved numbers, point arrays, and function wrappers. mathjs supplies the rest of its function library.
- **Compilation cache**: `compile(expr)` is cached by normalised expression string. A construction only pays parsing time once per unique expression.
- **Function closures** copy the scope once and mutate the parameter per sample, keeping millions of evaluations cheap.
- **Cycle handling** is a hard error on the dependent object; the rest of the construction still resolves.
- **Errors** are stored on `ResolvedObject`, not thrown to React. The algebra card shows the error, and the canvas skips the object.
- **Viewport changes** re-resolve the construction because commands such as `Root`, `Extremum`, and `Intersect` use the visible bounds. Pure functions are unaffected, but re-resolution is cheap for typical constructions.
- **Auto sliders** are created in the store before the first resolution: unknown single lowercase letters used as values become `a = 1` sliders. A dependency used as a function call is not converted.

### Commands returning each other

Commands can reference other objects by label. Example:

```text
a = 1
f(x) = a x^2
d = Derivative(f)
I = Integral(f, -2, 2)
```

Resolution order is discovered from `deps`; no declaration order is required. `Derivative(f)` returns a function closure; `Integral(f, -2, 2)` is evaluated with Simpson's rule and becomes a number.

---

## 6. Command layer

`commandSpecs.ts` is the single source of truth for:

- command name and argument limits,
- return kind (fixed or based on argument count),
- description/example shown in help/autocomplete,
- parser classification and auto-labelling.

`commands.ts` evaluates commands with a small context:

```ts
interface CommandContext {
  object: MathObject;
  args: string[];
  resolveObject(label): ResolvedObject | undefined;
  evaluate(expr): number;
  viewport: Viewport;
  settings: Settings;
}
```

Helpers coerce values:

- `valueOf` — label, coordinate pair, or numeric expression
- `pointOf` / `numberArg` / `functionOf` / `lineOf` / `circleOf` / `polygonOf`
- `nth(items, index, what)` — 1-based indexing used by `Root(f, 2)`, `Intersect(f, g, 2)`

Supported commands are listed in the README and in the in-app Help → Commands tab. The general categories are:

- construction: `Point`, `Line`, `Segment`, `Ray`, `Vector`, `Circle`, `Polygon`, `Midpoint`, perpendicular/parallel/bisector, `Tangent`, `Normal`
- measurement: `Distance`, `Angle`, `Area`
- analysis: `Intersect`, `Root`, `Extremum`, `Derivative`, `Integral`, `FitLine`

`Intersect` treats lines, segments, rays, and vectors uniformly: a supporting line is computed for all of them, then candidates are filtered by the bounded-object predicate (segment/vector parameter `0..1`, ray direction test). Functions and implicit curves are intersected numerically along the supporting line or along `y = f(x)`; all results are sorted for stable `n`-th indexing. The shared `intersectGeoValues` helper powers both the command and the Intersect tool; the tool creates one `Intersect(a, b, n)` command per point, so two circles or a circle and a line/segment add both points.
- utility: `Text`, `If`

Adding a command is intentionally three small edits. See §9.

---

## 7. Rendering

### Canvas setup

`GraphicsView`:

- observes its container with `ResizeObserver`;
- syncs the viewport aspect through the store;
- sets the canvas backing store to `CSS size × DPR` (capped at 2);
- applies a DPR transform;
- draws in a `requestAnimationFrame` whenever the scene dependencies change.

### Scene order

`drawScene` paints in this order:

1. background
2. grid (minor then major) using a 1-2-5 nice step
3. axes, ticks, labels, arrows
4. inequality fills and boundaries
5. implicit curves
6. polygons (fill + stroke)
7. circles
8. functions
9. lines, segments, rays, vectors
10. angles, distances, areas
11. points
12. text
13. on-canvas sliders
14. tool preview
15. React overlays (style bar, hints, status, zoom controls) drawn on top

Grouping by kind means fills are behind strokes and points/labels are on top, independent of creation order.

### Function curves

`sampleFunction`:

- samples ~1.35× the pixel width (500–2,600 samples),
- breaks on non-finite values, huge values, and pole-like sign flips,
- keeps polylines separate across domain gaps,
- the canvas clips naturally to the viewport.

The algorithm is deliberately simple and fast. It handles `sin`, polynomials, `1/x`, `tan`, `sqrt`, and moderate oscillation well. Very high-frequency functions (e.g. `sin(1/x)` near zero) are under-sampled; that is a known trade-off.

### Implicit curves and inequalities

`sampleImplicit` is a marching-squares sampler over a grid sized from the canvas (≈5–6 px cells, capped). It returns:

- `segments` for the zero contour,
- row-run `cells` for shading (`sampleImplicit(..., { shade: true })`).

The engine normalises inequality evaluations so that “inside the region” is always `>= 0`:

```text
y > f(x)      → y - f(x)
y < f(x)      → f(x) - y
lhs <= rhs    → rhs - lhs
lhs >= rhs    → lhs - rhs
```

This keeps the renderer's shading predicate uniform.

### Hit testing

`hitTest` walks objects in reverse draw order and tests in world coordinates:

- points: distance
- lines/segments/rays/vectors: distance-to-line/segment, ray direction check
- circles: `|distance(center, p) - r|`
- polygons: inside or near an edge
- functions: `|f(p.x) - p.y|` with nearby x probes
- implicit: `|f(p.x, p.y)|` tolerance
- inequalities: inside region
- sliders: on-canvas rect
- measurements/text: representative anchor

Tolerance is derived from 10 screen pixels, so picking feels consistent at every zoom.

### Theme

UI colours are CSS variables; canvas colours are in `render/theme.ts`. Keep them in sync when adding a token. The canvas repaints when `resolvedTheme` changes.

---

## 8. Store, history, persistence

`useAppStore` is a zustand store. It holds all app state and actions:

- construction (`objects`, `resolved`), selection/hover
- viewport, canvas size
- settings + resolved theme
- active panel/tool, keyboard, overlays
- panel width, last answer
- undo/redo stacks + coalescing metadata
- toast, autosave timestamp, canvas export callback

### Mutations

`commitObjects(nextObjects, label, options)`:

1. pushes a deep-cloned snapshot of the previous objects/selection onto `past` unless coalescing an active drag;
2. resolves the new construction with the current settings/viewport/last answer;
3. updates `objects`, `resolved`, `selected`, clears `future`, and updates coalescing metadata.

Coalescing (`coalesce: 'slider-<id>'` or `'point-<id>'`) merges rapid drag updates into one undo step (700 ms window). Style changes and adds/edits get their own steps. History is capped at 80 snapshots.

### Persistence

`App.tsx` subscribes to the store and debounces a save when the persisted signature changes:

```ts
{ objects, settings, viewport, panelWidth, keyboardOpen }
```

`markSaved()` updates the header/status timestamp. Because the signature excludes UI-only state, the save loop is finite.

`persistence.ts` supports:

- `localStorage` autosave (`graphcalc:v1`)
- URL share state (`?state=<base64url JSON>`)
- JSON import/export (objects + settings + viewport)
- file download helpers for PNG/JSON/CSV

`normalizeSnapshot` validates imported objects and fills defaults. Invalid files are rejected with a toast.

### Viewport

The store keeps `xMin/xMax/yMin/yMax`. `syncViewportToCanvas` preserves the current aspect by expanding one axis. Zooming keeps the world point under the cursor fixed. Resize does not create history entries.

---

## 9. Extension recipes

### 9.1 Add a math command

Example: `Sector(circle, angle)`.

1. **Metadata** — `src/core/commandSpecs.ts`

```ts
{
  name: 'Sector',
  minArgs: 2,
  maxArgs: 2,
  returns: 'area',
  category: 'Construct',
  description: 'Circular sector area.',
  example: 'Sector(c, 1.2)',
}
```

2. **Evaluation** — `src/core/commands.ts`

```ts
case 'Sector': {
  const circle = circleOf(ctx, args[0]);
  const angle = Math.abs(numberArg(ctx, args[1]));
  return { value: { type: 'area', value: 0.5 * circle.radius ** 2 * angle, centroid: circle.center, circle } };
}
```

3. **Parser** automatically recognises the new command via `lookupCommand`.
4. **Rendering** — `area` already renders via `drawArea`; if you introduce a new value type, add a case to `drawScene`, `hitTest`, `formatValue`, `scopeValue`, and `labels.ts`.
5. **Test** — add a case to `src/test/core.test.ts`.

### 9.2 Add a tool

1. Add the id to `ToolId` (`src/core/types.ts`).
2. Add metadata in `src/core/tools.ts` (label, category, hint, icon name).
3. Map an icon in `src/components/ToolIcon.tsx`.
4. Handle clicks in `handleConstructionClick` (`src/components/GraphicsView.tsx`).
5. Prefer command creation:

```ts
const result = addCommand(`Sector(${circleLabel}, ${angle})`);
```

That keeps the object dynamic. Only store raw geometry as a fallback.

### 9.3 Add a panel

1. Add a `PanelId` union member and an `IconRail` item.
2. Add a component under `src/components/` using the shared panel skeleton:

```tsx
<aside className="side-panel">
  <div className="panel-header">…</div>
  <div className="panel-scroll">…</div>
  <div className="panel-footer">…</div>
</aside>
```

3. Add it to the `renderPanel` switch in `App.tsx`.
4. Add a header perspective entry if it deserves top-level billing.

### 9.4 Add a setting

1. Extend `Settings` in `core/types.ts`.
2. Add the default in `store/defaults.ts`.
3. Add a control in `SettingsSheet.tsx`.
4. Consume it in the renderer/store/panel.
5. No persistence code needed; the snapshot signature will pick it up.

### 9.5 Add a new object kind

This is the largest change; touch all of:

- `ObjectKind` and `GeoValue` in `core/types.ts`
- parser classification in `core/parse.ts`
- construction in `core/engine.ts`
- command return kind in `core/commandSpecs.ts` (if command-created)
- format/labels/grouping in `core/format.ts`, `core/labels.ts`
- drawing + label + hit testing in `render/draw.ts`, `render/hitTest.ts`
- icon mapping in `components/KindIcon.tsx`
- style defaults in `store/defaults.ts`
- tests

### 9.6 Change the look

- UI: edit CSS variables at the top of `src/styles/index.css`.
- Canvas: `src/render/theme.ts`.
- Fonts: `src/main.tsx` imports Inter + KaTeX CSS. Swap the UI font there and in `--font-ui`.
- Icons: `lucide-react` components; `ToolIcon`/`KindIcon` centralise mappings.

---

## 10. Performance notes

- Function evaluation is compiled once per expression and cached. Sampling is O(pixels), not O(objects²).
- Implicit sampling is the most expensive path (≈40–50k evaluations per object per draw). Keep an eye on it if adding more implicit curves or shading; cache by viewport/object revision if needed.
- The canvas backing store is DPR-aware but capped at 2× to avoid 4× pixel costs on high-DPI screens.
- Resize/zoom use `ResizeObserver` and a rAF draw; there is no React re-render for pointer movement of the pointer readout beyond local component state.
- Viewport changes re-resolve commands. If constructions grow large, split pure evaluation from view-dependent commands or memoize resolved values by viewport.
- The production bundle is split into React, mathjs, KaTeX, icons, and app chunks. mathjs is the largest; a future custom evaluator could remove it if bundle size becomes critical.

---

## 11. Testing and debugging

- `npm test` runs Vitest over the core.
- The dev hook `window.__graphcalc` exposes the store in development:

```js
const store = window.__graphcalc.getState();
store.addInput('f(x)=a x^2');
store.addInput('Root(f, 1)');
store.objects.map(o => [o.label, o.kind]);
store.resolved.f;
```

- Canvas screenshots are deterministic enough for visual regression with Playwright; the final captures used in this documentation live in `docs/assets/`.
- When a maths object fails, inspect `resolved[label].error` first; it usually contains a friendly engine error.

---

## 12. Known architectural constraints

- mathjs does not have a full CAS. Symbolic simplification/factoring would require another engine.
- The dependency graph is resolved in one pass per change. Very large constructions (thousands of objects) would benefit from incremental invalidation.
- Implicit curves are drawn from screen-space sampling, so exported PNGs at different resolutions sample differently (as expected for a raster plot).
- Share links embed the full construction in the URL. Large scenes can exceed practical URL limits; JSON export is the robust path.
- Undo/redo stores whole constructions, not diffs. This is simple and predictable, but memory grows with scene size × history depth.
- The UI is English-only; labels and messages are centralised enough to be extracted later, but no i18n framework is installed.
- The app is a client-only SPA. There is no backend, auth, or cloud storage; all data is local unless the user shares/export it.

---

## 13. File map for new contributors

Start here:

1. `src/core/parse.ts` — what can be typed
2. `src/core/engine.ts` — how it becomes values
3. `src/render/draw.ts` — how it appears
4. `src/store/useAppStore.ts` — how state changes
5. `src/components/GraphicsView.tsx` — how interactions become construction changes
6. `src/components/AlgebraPanel.tsx` / `AlgebraCard.tsx` — how the construction is presented

Then read the analysis in `docs/GEOGEBRA_ANALYSIS.md` to understand which behaviours are intentional and which are still open.
