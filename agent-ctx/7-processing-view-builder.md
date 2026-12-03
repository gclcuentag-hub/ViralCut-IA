# Task 7 — ProcessingView (ViralCut AI)

**Agente:** view-builder
**Archivo creado:** `/home/z/my-project/src/components/views/processing-view.tsx`
**Estado:** Completado · ESLint limpio (exit 0, sin output) · TypeScript OK (sin errores en el archivo)

## Qué se construyó

Vista PROCESAMIENTO (`ProcessingView`) como client component para el shell de ViralCut AI. Texto en español, tema oscuro, paleta violeta/azul/esmeralda (sin índigo). Renderizada dentro del área de contenido principal (sin sidebar/header/footer).

### Estructura general

1. **Guards de vacío / no encontrado** (al final del componente, tras todos los hooks):
   - Sin `activeProjectId`: `EmptyState` con `AlertCircle`, título "No hay proyecto en procesamiento" y botón "Ir a nuevo proyecto" (gradiente violeta, icono `Sparkles`) que llama `navigate("new-project")`.
   - `project` no encontrado en `projects`: `EmptyState` con `AlertCircle`, título "Proyecto no encontrado" y botón "Volver al inicio" que llama `navigate("dashboard")`.

2. **Cabecera del proyecto** (`Card` con `py-0` + `CardContent p-4 sm:p-6`):
   - Badges: plataforma (con icono + color por plataforma), tipo de origen (URL/Archivo subido), estado (`getProjectStatusLabel` + `getProjectStatusColor`).
   - Título truncado (`text-xl sm:text-2xl font-bold`).
   - Botón "Volver" (ghost, `navigate("dashboard")`).
   - A la derecha: duración original (`formatDuration`) y fecha de creación (`formatRelativeDate`) con iconos `Clock` y `Calendar`. Layout `flex-col sm:flex-row` para responsividad.

3. **Estado de error** (`project.status === "error"`): `Card` con borde rojo (`border-red-500/30 bg-red-500/5`), icono `AlertTriangle` en círculo rojo, mensaje (`project.errorMessage` o fallback), botón "Reintentar" que lanza `toast.info("El reintento estará disponible en FASE 3")`.

4. **Estado completado** (`status === "analyzed" || "done"`): `Card` con borde esmeralda, icono grande `CheckCircle2`, título "¡Análisis completado!", grid de 2 stats (momentos detectados = `project.momentsCount`, clips generados = `clips.filter(c => c.projectId === project.id).length`), y dos botones: "Ver mis clips" (`navigate("clips")`) y "Volver al inicio" (`navigate("dashboard")`).

5. **Panel de procesamiento** (en curso, ni completado ni error): `Card` grande con:
   - **Banner ámbar FASE 1** (`role="status"`): "Modo demostración (FASE 1): el análisis real con IA se implementará en la FASE 3. Ahora se simula el progreso y se generan clips de ejemplo."
   - **Progreso circular SVG**: anillo de fondo `text-muted/30` + anillo de progreso con `linearGradient` violeta→azul (`oklch(0.62 0.26 295)` → `oklch(0.65 0.2 250)`), `strokeDasharray`/`strokeDashoffset` calculados con `2 * Math.PI * 52`. Texto central grande con `%`.
   - **Etiqueta actual**: `stageLabel(project.currentStage)` mapea vía `PROCESSING_STAGES`; si no encuentra, muestra el id crudo; si es null, "Iniciando".
   - **Onda de audio animada** (solo cuando `status === "analyzing" || "rendering"`): 5 barras verticales con clase `.audio-bar` y `animationDelay` escalonado `[0, 150, 300, 450, 600]ms`.
   - **Timeline vertical de etapas**: cada fila de `PROCESSING_STAGES` con:
     - Icono mapeado (`STAGE_ICONS`: download→Download, audio→AudioLines, mic→Mic, film→Film, brain→Brain, trending→TrendingUp, scissors→Scissors, video→Video).
     - Estado: completadas (`idx < currentStageIndex`) → `CheckCircle2` esmeralda; actual (`idx === currentStageIndex`) → `Loader2` con `animate-spin` violeta y fila con `animate-pulse-glow bg-violet-500/10`; futuras → `Circle` en `text-muted-foreground/40`.

### Simulación FASE 1 (`useEffect`)

- **Disparador**: cuando `project.status` es `"queued"` o `"analyzing"` y `progress < 100`.
- **Guard con ref** (`simulationStartedRef`): clave por `activeProjectId`, se resetea en cleanup para soportar StrictMode y cambios de estado.
- **Intervalo de 400ms**: lee el estado más reciente vía `useAppStore.getState().projects.find(...)` (evita closures stale y problemas de deps).
- **Incremento**: `progress += 2` (max 100) vía `updateProject`.
- **Avance de etapa**: `stageForProgress(progress)` mapea a los umbrales 0–12/12–25/25–45/45–60/60–80/80–88/88–95/95–100.
- **Completado (progress ≥ 100)**: genera 5–8 clips mock, `momentsCount` aleatorio 12–28, actualiza proyecto a `status: "analyzed"`, `progress: 100`, `currentStage: "rendering"`, `clipsCount`, y llama `setClips(mockClips)`.
- **Deps del efecto**: `[activeProjectId, projectStatus, updateProject, setClips]` — re-corre solo cuando cambia el proyecto activo o su estado, no en cada tick de progreso.

### Generación de clips mock (`generateMockClips`)

- Cantidad: 5–8 clips.
- `id`: `mock-{i}-{random36}`.
- `startTime`: aleatorio en `0..max(1, duration - clipDuration)` (fallback 3600s si `duration === 0`).
- `duration`: 15–90s; `endTime = startTime + duration`.
- `viralScore`: 45–98.
- `description`: del pool `MOCK_DESCRIPTIONS` (10 frases en español).
- `category`: aleatorio de `Object.keys(MOMENT_CATEGORIES)`.
- `transcript`: del pool `MOCK_TRANSCRIPTS` (8 frases cortas en español).
- `aspectRatio`: parseado de `project.analysisConfig` (JSON `outputFormat`); fallback `"9:16"`.
- `resolution`: mapeado desde `aspectRatio` (`1080x1920` / `1080x1080` / `1920x1080`).
- `status`: `"ready"`; `selected: false`; `outputFile/thumbnailUrl/subtitles/editConfig: null`.
- `createdAt/updatedAt`: `new Date().toISOString()`.
- Ordenados por `viralScore` desc.
- Solo en store cliente (`setClips`), no persisten a BD.

### Detalles técnicos

- `"use client"` al inicio.
- Hooks: `useEffect`, `useRef` (no se necesita `useState` — todo el estado vive en el store Zustand).
- `useAppStore.getState()` dentro del intervalo para leer el estado más fresco sin re-disparar el efecto.
- Imports: `toast` de `@/components/ui/sonner`; `cn` de `@/lib/utils`; tipos y constantes de `@/lib/types`; helpers de `@/lib/format`; `EmptyState` de `@/components/shared`; `Button`, `Badge`, `Card`, `CardContent`, `Separator` de shadcn/ui; iconos de `lucide-react` (incluido `type LucideIcon` para los mapas de iconos).
- `Card` con `className="py-0"` para anular el `py-6` por defecto y delegar padding a `CardContent className="p-4 sm:p-6"`.
- Layout responsivo: `flex-col sm:flex-row`, `flex-col sm:flex-col` en cabecera, grids `grid-cols-2` en stats.
- Accesibilidad: `role="list"/"listitem"` en timeline, `role="status"` en banner FASE 1, `aria-live="polite"` en etiqueta de etapa actual, `aria-hidden="true"` en SVG y onda de audio decorativos.
- Export con nombre `ProcessingView` y `export default`.

## Validación

- `bunx eslint src/components/views/processing-view.tsx` → exit 0, sin output.
- `bunx tsc --noEmit --skipLibCheck` → mi archivo sin errores (los únicos errores son en `examples/` y `skills/`, que están fuera del scope).
- Dev server sigue sirviendo `/` con 200 OK; compilación exitosa (`✓ Compiled in 152ms`).

## Notas

- La simulación es un placeholder explícito de FASE 1; el análisis IA real llegará en FASE 3.
- Los clips mock viven solo en el store cliente; al refrescar la página se pierden (esperado en FASE 1).
- `projectClipsCount` se filtra por `projectId` para evitar contar clips de otros proyectos que pudieran estar en el store.
- `currentStageIndex` usa `findIndex` que devuelve `-1` si `currentStage` es null → todas las etapas se muestran como "futuras" (puntos muted), lo cual es razonable antes del primer tick.
