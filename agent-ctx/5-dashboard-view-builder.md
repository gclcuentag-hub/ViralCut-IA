# Task 5 — DashboardView (ViralCut AI)

**Agente:** view-builder
**Archivo creado:** `/home/z/my-project/src/components/views/dashboard-view.tsx`
**Estado:** Completado · ESLint limpio (exit 0) · TypeScript OK

## Qué se construyó

Vista DASHBOARD / INICIO (`DashboardView`) como client component para el shell de ViralCut AI. Todo el texto en español, tema oscuro por defecto, paleta violeta/azul/esmeralda (sin índigo).

### Secciones implementadas

1. **Hero** — panel con `.bg-glow` (wrapper relativo), badge "FASE 1 · Importación", título "Bienvenido a ViralCut AI", subtítulo descriptivo y botón primario "Analizar vídeo" con icono `Wand2` que llama a `navigate("new-project")`.

2. **Stats grid** (`grid-cols-2 lg:grid-cols-4`) — 4 `StatCard`:
   - Proyectos totales (FolderOpen, violeta)
   - Procesados (CheckCircle2, esmeralda)
   - Clips generados (Film, azul)
   - Mejor puntuación (TrendingUp, ámbar) — muestra "—" cuando no hay clips.
   
   Métricas calculadas en cliente vía `useMemo` desde `projects` del store. Muestra `Skeleton` mientras `isLoading` es true.

3. **Grid de 3 columnas**:
   - **IZQ (col-span-2)**: Card "Proyectos recientes" con lista de máx. 5 proyectos ordenados por `updatedAt`. Cada fila (`ProjectRow`): icono de plataforma (mapa `PLATFORM_ICON`), título truncado, badge de estado con `getProjectStatusLabel` + `getProjectStatusColor`, fecha relativa (`formatRelativeDate`) y chevron. Click → `navigate("processing", { projectId })`. `EmptyState` (icono FolderOpen) con botón "Crear primer proyecto" cuando no hay proyectos.
   - **DER (col-span-1)**: Card "Cómo funciona" con guía numerada de 4 pasos, círculos con gradiente violeta.

4. **Capacidades** — Card "Estado del desarrollo (FASE 1)" con 4 `FeaturePill`: Importación (disponible), Análisis con IA (FASE 3), Editor de clips (FASE 5), Exportación (FASE 6).

### Detalles técnicos

- `"use client"` en la parte superior.
- Importa `useProjects` de `@/hooks/use-projects` para cargar proyectos.
- Usa `useAppStore` para `navigate`.
- `cn` de `@/lib/utils` para clases condicionales.
- Mapa de iconos de plataforma: youtube→Youtube, twitch→Twitch, kick→Gamepad2, local→FileVideo, other→Link.
- Badge de estado: clase combinando `getProjectStatusColor(status)` + `"border px-2 py-0.5 rounded-full text-[11px] font-medium"`.
- Skeleton en stats grid y en lista de proyectos mientras carga.
- Wrapper `<div className="space-y-6">`, secciones semánticas con `<section aria-label=...>`.
- Componente `ProjectRow` extraído para mantener legibilidad.
- Export con nombre `DashboardView` y export default.

## Validación

- `bunx eslint src/components/views/dashboard-view.tsx` → exit 0, sin output.
- `bunx tsc --noEmit` → mi archivo sin errores (errores TS solo en `examples/websocket` y `skills/image-edit`, no relacionados).
