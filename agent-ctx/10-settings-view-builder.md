# Task 10 — SettingsView Builder (CONFIGURACIÓN)

**Agent:** settings-view-builder
**File created:** `/home/z/my-project/src/components/views/settings-view.tsx`
**Status:** Completed successfully. `bunx eslint` exit 0 (no errors, no warnings). `bunx tsc --noEmit` reports zero errors for this file.

## What was built

A `"use client"` configuration view for ViralCut AI. Loads/saves preferences via the existing `GET/PUT /api/settings` endpoints, holds all values in a single `settings` state object (`Record<string,string>`), and exposes a 4-tab UI with a sticky save bar. All text in Spanish, dark theme, violet/blue/emerald/amber accents, no indigo.

### Imports used (all verified against existing project files)

- React: `useCallback`, `useEffect`, `useState`.
- `useTheme` from `next-themes` (applies the theme when the `ui.theme` radio changes).
- Utils: `cn` from `@/lib/utils`.
- Toast: `toast` from `@/components/ui/sonner`.
- shadcn/ui: `Button`, `Card`/`CardContent`/`CardHeader`/`CardTitle`/`CardDescription`, `Input`, `Label`, `Separator`, `Skeleton`, `Slider`, `Switch`, `Progress`, `Badge`, `Tabs`/`TabsList`/`TabsTrigger`/`TabsContent`, `RadioGroup`/`RadioGroupItem`, `Select` (+ parts) — all confirmed against `src/components/ui/*`.
- Icons (lucide-react): `BrainCircuit`, `Cpu`, `Eye`, `Film`, `FolderOpen`, `Globe`, `HardDrive`, `Info`, `Languages`, `Lightbulb`, `Loader2`, `Monitor`, `Moon`, `Plug`, `RotateCcw`, `Save`, `ScanFace`, `Settings` (aliased `SettingsIcon`), `ShieldCheck`, `Sun`, `Trash2`, `Zap`.

### Features implemented

1. **Load on mount** — `useEffect` calls a `useCallback` `load()` that fetches `GET /api/settings` (`cache: "no-store"`), merges the result over a `DEFAULTS` map, and populates `settings`. A `SettingsSkeleton` is shown while `isLoading` is true. On error → `toast.error("No se pudieron cargar las preferencias")`. (Pattern mirrors `src/hooks/use-projects.ts` to stay compatible with the `react-hooks/set-state-in-effect` rule.)

2. **Layout** — `Tabs` with 4 triggers. The `TabsList` is wrapped in an `overflow-x-auto` container on mobile (horizontal scroll) and switches to a vertical `lg:flex-col lg:w-60` column on desktop. Each `TabsContent` renders a `Card` with sections separated by `Separator`.

3. **Tab "General"** (`general`):
   - "Idioma de la interfaz" `Select`: Español (`es`, default), English (`en`).
   - "Tema" `RadioGroup` (custom `ThemeOption` cards with icon): Oscuro (default), Claro, Sistema. On change → `update("ui.theme", v)` + `applyTheme(v)`. `applyTheme` resolves "system" via `window.matchMedia("(prefers-color-scheme: dark)")` because the `ThemeProvider` has `enableSystem={false}`; "dark"/"light" are passed straight to `setTheme`.
   - "Mostrar consejos" `Switch` (default on) → `ui.tips`.
   - "Confirmar antes de eliminar" `Switch` (default on) → `ui.confirmDelete`.

4. **Tab "Calidad de exportación"** (`export`):
   - "Resolución por defecto" `Select`: 1080p·1080×1920 (default), 720p·720×1280, 480p·480×854.
   - "Formato" `Select`: MP4 · H.264 (single option).
   - "Calidad (CRF)" `Slider` 18–30, value shown in a `Badge` (`CRF {n}`), default 23. Helper "Menor valor = mejor calidad y archivo más grande." plus min/max captions.
   - "Fps" `Select`: 30 fps (default), 60 fps.
   - "Bitrate de audio" `Select`: 128 / 192 (default) / 256 kbps.

5. **Tab "Almacenamiento"** (`storage`):
   - "Ubicación de almacenamiento": read-only `Input` (font-mono) with `./storage` + helper "Los vídeos y clips se guardan en tu equipo."
   - "Limpieza automática" `Switch` (default off) + helper "Eliminar archivos temporales al cerrar."
   - "Espacio máximo de almacenamiento" `Slider` 1–50 GB, default 10, value in a `Badge` (`{n} GB`).
   - "Limpiar ahora" button — amber outline variant → `toast.info("La limpieza de archivos se implementará en la FASE 6")`.
   - "Uso de disco" row: `Progress` bar + `{used} GB / {max} GB` label. `used` is the constant `SIMULATED_DISK_USED_GB = 2.3`; `max` comes from `storage.maxGb`. Progress percentage is clamped to 100. Caption notes the value is simulated (FASE 6).

6. **Tab "Modelos de IA"** (`models`):
   - **Transcripción (Whisper)** card:
     - "Modelo" `Select`: tiny / base (default) / small / medium / large-v3. Helper "Modelos más grandes = mejor precisión pero más lento."
     - "Idioma por defecto" `Select`: Español (default) / Inglés / Auto-detectar.
     - "Usar GPU si está disponible" `Switch` (default on).
   - **Análisis semántico (LLM local)** card:
     - "Proveedor" `Select`: Ollama (local) (default) / Sin LLM (solo heurísticas).
     - "Modelo Ollama" `Input` (default `llama3.1`, font-mono). Helper "Descarga el modelo con `ollama pull llama3.1`."
     - "URL de Ollama" `Input` (default `http://localhost:11434`, font-mono).
     - "Probar conexión" button → `toast.loading("Probando conexión con Ollama…")`, after 1s `toast.dismiss(id)` + `toast.info("La prueba de conexión estará disponible en la FASE 3.")` (the safer option per the task).
   - **Detección visual** card:
     - "Detección de escenas (PySceneDetect)" `Switch` (default on).
     - "Detección de rostros (OpenCV)" `Switch` (default on).
     - "Sensibilidad de detección" `Slider` 10–90, default 50, value in a `Badge`.

7. **Phase banner** — Top of the view: amber-tinted note with `Info` icon: "Algunas opciones se aplicarán a partir de la **FASE 3 (IA)** y **FASE 6 (exportación)**."

8. **Save bar** — Sticky bottom bar (`sticky bottom-0 z-20`, `-mx-4 md:-mx-6`, `bg-background/80 backdrop-blur-md`, `border-t`). Two buttons:
   - "Restablecer" (outline, `RotateCcw`) → `await load()` + `toast.info("Preferencias restauradas")`. Disabled while saving/loading.
   - "Guardar cambios" (violet gradient, `Save` / `Loader2` spinner when saving) → `PUT /api/settings` with `JSON.stringify(settings)`, on success `toast.success("Preferencias guardadas")`, on error `toast.error("No se pudieron guardar las preferencias")`. Disabled while saving/loading.

### State management

- `settings: Record<string,string>` — single source of truth, initialized from `DEFAULTS`.
- `isLoading`, `isSaving` — booleans.
- Helpers (closures, not memoized — only used in event handlers):
  - `get(key)` → `settings[key] ?? DEFAULTS[key] ?? ""`.
  - `getBool(key)` → `get(key) === "true"`.
  - `getNum(key)` → `Number(get(key))` with `Number.isFinite` guard.
  - `update(key, value)` → `setSettings(prev => ({ ...prev, [key]: value }))` (functional update, no stale closures).
  - `applyTheme(value)` → resolves "system" via `matchMedia` then calls `setTheme`.
- `load` is `useCallback` with `[]` deps; the effect calls `void load()`.

### Settings keys (exact mapping)

`ui.language`, `ui.theme`, `ui.tips`, `ui.confirmDelete`, `export.resolution`, `export.format`, `export.crf`, `export.fps`, `export.audioBitrate`, `storage.path`, `storage.autoClean`, `storage.maxGb`, `whisper.model`, `whisper.language`, `whisper.useGpu`, `llm.provider`, `llm.model`, `llm.url`, `vision.scenes`, `vision.faces`, `vision.sensitivity`. All defaults are encoded in the `DEFAULTS` map.

### Subcomponents (kept in same file)

- `SettingRow({ icon, label, desc, children })` — icon tile + label/description on the left, control on the right; stacks vertically below `sm`.
- `ThemeOption({ value, label, icon })` — `Label` wrapping a `sr-only` `RadioGroupItem` + icon + text; uses `has-[[data-state=checked]]:` to highlight the selected card in violet.
- `SettingsSkeleton()` — loading placeholder mirroring the tabs + cards layout.

### Lint / Type results

- `bunx eslint src/components/views/settings-view.tsx` → exit 0, no warnings.
- `bunx tsc --noEmit` → no errors in this file.

### Notes for next agents

- The view is **not yet wired into the app shell** — `src/app/page.tsx` still renders the default logo placeholder. A future task should mount `<SettingsView />` (along with the other views built in tasks 5–9) inside the main content area when `currentView === "settings"`. The view assumes it lives inside a scrollable main column with horizontal padding `px-4 md:px-6` (the save bar uses `-mx-4 md:-mx-6` to bleed to the edges).
- `ThemeProvider` in `layout.tsx` has `enableSystem={false}`, so `applyTheme` resolves the "system" option client-side via `window.matchMedia` instead of relying on next-themes. If a later task enables `enableSystem`, the `applyTheme` helper can be simplified to a direct `setTheme(v)`.
- The `react-hooks/set-state-in-effect` rule is active in this project. The fetch+setState pattern works only because `setSettings` runs after an `await` (async boundary) and the synchronous `setIsLoading(true)` lives inside a `useCallback` (not directly in the effect body) — same shape as `use-projects.ts`. Keep this pattern if you refactor.
- Disk usage is a placeholder constant (`2.3 GB`). Replace with a real computation (e.g. sum of project source sizes) in FASE 6.
- "Probar conexión" intentionally shows only an info toast deferred to FASE 3 — no real network call is made.
