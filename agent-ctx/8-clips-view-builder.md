# Task 8 — ClipsView Builder (MIS CLIPS gallery)

**Agent:** clips-view-builder
**File created:** `/home/z/my-project/src/components/views/clips-view.tsx`
**Status:** Completed successfully. ESLint clean (exit 0). No TS errors introduced by this file (3 pre-existing errors in `examples/` and `skills/` folders are unrelated).

## What was built

A `"use client"` view for the **MIS CLIPS** gallery of ViralCut AI, fully in Spanish, dark theme, no indigo.

### Imports used (all verified against existing project files)
- Store: `useAppStore` from `@/lib/store` (clips, projects, navigate, setClips).
- Types: `Clip`, `MOMENT_CATEGORIES` from `@/lib/types`.
- Format: `formatDuration`, `formatRelativeDate` from `@/lib/format`.
- Utils: `cn` from `@/lib/utils`.
- Shared: `EmptyState`, `ViralScoreBadge` from `@/components/shared` (note: real export file is `@/components/shared`, not `@/components/shared/index`).
- shadcn/ui: `Button`, `Card`, `Badge`, `Checkbox`, `Input`, `Separator`, `Select` (+ parts), `DropdownMenu` (+ parts) — all confirmed against `src/components/ui/*`.
- Toast: `toast` from `@/components/ui/sonner` (re-exports sonner's toast).
- Icons: lucide-react (Search, Film, SearchX, Play, MoreVertical, Pencil, Download, Copy, Trash2, Scissors, CheckSquare, Square, Archive, ArrowUpDown, Filter, X).

### Features implemented

1. **Toolbar**
   - Project filter `Select` labeled "Proyecto" with "Todos los proyectos" + each project title.
   - Sort `Select` labeled "Ordenar" with 3 options (score default, recent, duration).
   - Search `Input` with Search icon and clear (X) button, filters by description text.
   - Category filter row: "Todos" + every `MOMENT_CATEGORIES` entry as small toggle badges. Horizontally scrollable on mobile (`overflow-x-auto`). Each toggle uses `aria-pressed`.

2. **Selection bar** (sticky, only when ≥1 clip selected)
   - Shows "{n} clip(s) seleccionado(s)" with CheckSquare icon.
   - Buttons: "Seleccionar todos", "Limpiar selección".
   - "Descargar ZIP (FASE 6)" amber-styled outline → `toast.info("La exportación a ZIP se implementará en la FASE 6.")`.
   - "Eliminar" red-styled outline → removes selected clips via `setClips` and toasts success.

3. **Clip grid** (`grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4`)
   Each `Card` contains:
   - Thumbnail area (`aspect-video`, gradient `from-violet-600/30 via-violet-700/20 to-blue-600/30`).
     - Center watermark: `Scissors` icon at `text-white/20`.
     - Top-left: `Checkbox` (stops propagation) wrapped in a label with dark backdrop.
     - Top-right: category `Badge` with tailwind classes from `getCategoryBadgeClass(color)`.
     - Bottom-left: duration badge (`formatDuration`, `bg-black/60`).
     - Bottom-right: circular Play button → `navigate("editor", { clipId, projectId })`.
     - The whole thumbnail is keyboard-accessible (`role="button"`, `tabIndex=0`, Enter/Space handlers).
   - Body (`p-3`):
     - Top: `ViralScoreBadge` (size sm) + description truncated to 2 lines (`line-clamp-2`).
     - Transcript snippet: 1 line, italic, muted, with quotes, only if exists.
     - Separator.
     - Bottom: `formatRelativeDate(clip.createdAt)` left, `DropdownMenu` (three-dots) right with "Editar", "Descargar MP4 (FASE 6)" (toast.info), "Duplicar" (toast.info FASE 4), "Eliminar" (removes via setClips).

4. **Empty states**
   - No clips at all in store → `EmptyState` with `Film` icon, "Aún no hay clips", description, and "Analizar vídeo" button → `navigate("new-project")`.
   - Filters produce zero results → `EmptyState` with `SearchX` icon, "Sin resultados", "Limpiar filtros" button.

5. **Color mapping helpers**
   - `getCategoryBadgeClass(color)` returns tailwind border/bg/text for badge (amber, violet, rose, orange, sky, emerald, red, slate).
   - `getCategoryActiveClass(color)` returns stronger styling for active category toggle.

### State management
- `useState`: `selectedProjectId` ("all"), `sortBy` ("score"), `searchQuery` (""), `activeCategory` ("all"), `selectedClipIds` (`Set<string>`).
- `useMemo` derives `filteredClips` (project + category + search filters, then sorted).
- Helpers: `toggleClip(id)`, `selectAll()`, `clearSelection()`, `deleteSelected()`, `deleteClip(clip)`, `clearFilters()`.

### Notes for next agents
- The `@/components/shared` path is the barrel file at `src/components/shared.tsx` (NOT `@/components/shared/...`). It exports `ViralScoreBadge`, `ViralScoreBar`, `StatCard`, `EmptyState`, `FeaturePill`.
- `MOMENT_CATEGORIES` keys include a non-ASCII one: `tensión`. Order in toggle row: Todos, humor, sorpresa, emocion, accion, frase, reaccion, tensión, general.
- `toast` is exported from `@/components/ui/sonner` (re-export of sonner's `toast`).
- `Checkbox` uses `onCheckedChange` (Radix). I also pass `onClick` to stop propagation when nested inside the clickable thumbnail.
- The category row uses `overflow-x-auto` with `[scrollbar-width:thin]` for nicer mobile UX.

### Lint / Type results
- `bunx eslint src/components/views/clips-view.tsx` → exit 0, no warnings.
- `bunx tsc --noEmit` → only 3 pre-existing errors in `examples/` and `skills/` (unrelated to this view).
