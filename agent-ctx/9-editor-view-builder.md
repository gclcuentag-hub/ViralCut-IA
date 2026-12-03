# Task 9 — EditorView Builder (EDITOR de clips)

**Agent:** editor-view-builder
**File created:** `/home/z/my-project/src/components/views/editor-view.tsx`
**Status:** Completed successfully. ESLint clean (exit 0, no warnings). `tsc --noEmit` only reports 3 pre-existing errors in `examples/` and `skills/` folders (unrelated to this view).

## What was built

A `"use client"` editor view for ViralCut AI: a FUNCTIONAL UI scaffold where every control updates local React state, with clear amber pills/notes marking actions that depend on future phases (FASE 4, FASE 5, FASE 6). All text in Spanish, dark theme, no indigo.

### Imports used (all verified against existing project files)

- Store: `useAppStore` from `@/lib/store` (`activeClipId`, `clips`, `navigate`, `upsertClip`).
- Types: `Clip`, `SubtitleCue`, `MOMENT_CATEGORIES` from `@/lib/types`.
- Format: `formatDuration` from `@/lib/format`.
- Utils: `cn` from `@/lib/utils`.
- Shared: `EmptyState`, `ViralScoreBadge` from `@/components/shared` (barrel at `src/components/shared.tsx`).
- shadcn/ui: `Button`, `Card`/`CardContent`, `Badge`, `Input`, `Label`, `Textarea`, `Separator`, `Switch`, `Slider`, `Progress`, `ScrollArea`, `Tabs`/`TabsList`/`TabsTrigger`/`TabsContent`, `RadioGroup`/`RadioGroupItem`, `Select` (+ parts) — all confirmed against `src/components/ui/*`.
- Toast: `toast` from `@/components/ui/sonner`.
- Icons: lucide-react (`ArrowLeft`, `Scissors`, `Play`, `Pause`, `SkipBack`, `Plus`, `Minus`, `Trash2`, `Type`, `Subtitles`, `Frame`, `AudioLines`, `Download`, `Save`, `Info`).

### Features implemented

1. **Empty guard** — If `activeClipId` is null or the clip is not found in `clips`, renders `EmptyState` with `Scissors` icon, "No hay clip seleccionado", and a button "Ir a mis clips" → `navigate("clips")`.

2. **Layout** — `lg:grid-cols-3` grid. Left column (`lg:col-span-2`) = preview card + timeline card. Right column (`lg:col-span-1`) = sticky tools panel (`lg:sticky lg:top-4`).

3. **Top bar** — `Back` button (ghost) → `navigate("clips")`; inline editable `Input` for the clip title (`clipTitle` state, transparent until focus); `Badge` for clip category (uses `MOMENT_CATEGORIES[clip.category]`); `ViralScoreBadge` (size sm).

4. **LEFT — Preview card**
   - Vertical 9:16 (or 1:1 / 16:9 depending on `aspectRatio` state) preview area with `max-h-[70vh]`, `max-w-[360px]`, `mx-auto`, `bg-black`, rounded-xl border. Placeholder gradient `from-violet-600/20 to-blue-600/20`. Big center play/pause button (circular translucent). Overlay text "Vista previa del clip" + clip title at bottom. Top playhead line in violet.
   - Amber pill "Vista previa simulada (FASE 5)" below the preview.
   - Transport bar: `Progress` (0–100) bound to `playhead`; `SkipBack` button (skip to start, stops playing); circular play/pause toggle button; current time / total duration via `formatDuration`.
   - Simulation: `setInterval` (50ms tick) advances `playhead` 0→100 over `clip.duration` seconds when `playing` is true. Uses `useRef(playheadRef)` + a sync `useEffect` to read the latest value inside the interval callback without restarting the interval. Interval clears itself when reaching 100 and sets `playing=false`. Cleanup on unmount.

5. **LEFT — Timeline strip**
   - Visualization bar (h-10): 10 tick marks, selected region (violet/30) between `trimStart`% and `trimEnd`%, two violet handle markers, and an emerald playhead line.
   - Two `TrimRow` subcomponents (Inicio / Fin), each with: label + formatted value, a `-1s` button, a `Slider` (0..duration, step 0.1), and a `+1s` button. State setters clamp values so `start < end` (0.5s gap).
   - Header shows the recorte range and the resulting duration.

6. **RIGHT — Tools panel (Tabs)**
   - **Subtítulos**: `Switch` "Mostrar subtítulos" (default on). `ScrollArea max-h-64` with editable cue rows (time range, Input for text, delete button — cues are local state initialized from `clip.transcript` via `generateMockCues`; delete actually removes from state). `Select` for style (5 options). Color swatches row (white, yellow, violet, emerald, sky, rose) with `aria-pressed`. `Slider` tamaño 12–48px. `RadioGroup` posición (Superior/Centro/Inferior, default Inferior).
   - **Encuadre**: `RadioGroup` formato (9:16 / 1:1 / 16:9, default from `clip.aspectRatio`). `Select` modo de seguimiento (4 options). Amber info note about OpenCV FASE 4. Sliders posX (0–100), posY (0–100), Zoom (100–200%).
   - **Texto y título**: `Input` "Título del clip" (synced with top-bar input). `Textarea` "Texto adicional". `RadioGroup` posición (Superior/Inferior). `Select` estilo.
   - **Audio**: `Slider` volumen (0–100%). Three `AudioToggle` rows: "Subir volumen de voz (FASE 4)", "Música de fondo (FASE 4)", "Reducir ruido (FASE 4)" — each a `Switch` + label + description.
   - **Exportación**: `Select` resolución (3 options). `Select` formato (MP4 H.264, disabled). `Slider` calidad CRF 18–30. Two buttons: "Exportar clip" (primary gradient) → `toast.info("La exportación real se implementará en la FASE 6. Se ha guardado tu configuración de edición.")`; "Guardar configuración" (outline) → builds a JSON `editConfig` object containing ALL settings (trim, subtitles, framing, title, audio, export, updatedAt) and calls `upsertClip({...clip, description: clipTitle, aspectRatio, editConfig: JSON.stringify(config), status: "edited", updatedAt})`, then `toast.success("Configuración guardada")`.

7. **TabsList horizontal scroll** — Wrapped in a `div.overflow-x-auto` so on mobile the 5 tab triggers scroll horizontally instead of wrapping/clipping.

### State management
- `useState`: `playing`, `playhead`, `trimStart`, `trimEnd`, `showSubtitles`, `subtitleStyle`, `subtitleColor`, `subtitleSize`, `subtitlePosition`, `aspectRatio`, `trackingMode`, `posX`, `posY`, `zoom`, `clipTitle`, `overlayText`, `titlePosition`, `titleStyle`, `volume`, `boostVoice`, `bgMusic`, `reduceNoise`, `exportResolution`, `exportQuality`, `cues`, `lastClipId`.
- `useRef`: `playheadRef` (mirror of `playhead` so the interval callback can read the latest value without re-subscribing).
- `useMemo`: derives the active `clip` from `clips + activeClipId`.
- `useEffect`: (a) sync `playheadRef` when `playhead` changes; (b) playhead interval simulation; both with proper cleanup.
- The init-from-clip reset uses the official React "adjust state during render" pattern (comparing `clip.id` against `lastClipId`) instead of `setState` inside `useEffect` — this avoids the `react-hooks/set-state-in-effect` lint error.
- `generateMockCues(clip)` splits `clip.transcript` into sentences; if fewer than 3, fills with placeholder phrases. Caps to 5 cues. Distributes them evenly across `clip.duration`.

### Subcomponents (kept in same file)
- `Field({ label, children })` — Label + content wrapper.
- `RadioOption({ value, label })` — `<Label>` wrapping `RadioGroupItem` + text, with `has-[[data-state=checked]]:` styling for selected state.
- `TrimRow({ label, value, max, onChange, onNudge })` — Slider + −1s/+1s buttons for a trim handle.
- `SubtitleRow({ cue, onChange, onDelete })` — Time range + Input + delete button for a single subtitle cue.
- `AudioToggle({ label, description, checked, onChange })` — Switch + label/description for audio options.
- `categoryColorClass(color)` — tailwind classes for the category badge (mirrors clips-view helper).

### Lint / Type results
- `bunx eslint src/components/views/editor-view.tsx` → exit 0, no warnings.
- `bunx tsc --noEmit` → only 3 pre-existing errors in `examples/` (socket.io) and `skills/` (z-ai-web-dev-sdk image-edit), unrelated to this file.

### Notes for next agents
- The new React 19 lint rules in this project (`react-hooks/set-state-in-effect`, `react-hooks/refs`) are strict. Avoid calling `setState` directly inside `useEffect` bodies — use either the "adjust state during render" pattern (compare a prop/derived value to a stored previous value and call setState during render) or call setState inside an interval/timeout callback. Don't mutate `ref.current` during render either — only inside effects or event handlers.
- `ScrollArea` from shadcn here is used with `max-h-64` for the cues list; it works because Radix ScrollArea constrains its viewport to the root's max-height.
- The `@/components/shared` barrel exports `ViralScoreBadge`, `ViralScoreBar`, `StatCard`, `EmptyState`, `FeaturePill`. NOT `@/components/shared/index`.
- `MOMENT_CATEGORIES` keys: `humor`, `sorpresa`, `emocion`, `accion`, `frase`, `reaccion`, `tensión`, `general`.
- `clip.aspectRatio` may be `"9:16"`, `"1:1"`, `"16:9"`, or something else — `normalizeAspect()` defaults unknown values to `"9:16"`.
- The editor is opened by `clips-view.tsx` via `navigate("editor", { clipId, projectId })`.
