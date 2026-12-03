"use client";

import { useMemo, useRef, useState, type MouseEvent } from "react";
import {
  Search,
  Film,
  SearchX,
  Play,
  Pause,
  MoreVertical,
  Pencil,
  Download,
  Copy,
  Trash2,
  Scissors,
  CheckSquare,
  Square,
  Archive,
  ArrowUpDown,
  Filter as FilterIcon,
  X,
} from "lucide-react";

import { useAppStore } from "@/lib/store";
import { useAllClips, useProjects } from "@/hooks/use-projects";
import { cn } from "@/lib/utils";
import { formatDuration, formatRelativeDate } from "@/lib/format";
import { MOMENT_CATEGORIES, type Clip } from "@/lib/types";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { EmptyState, ViralScoreBadge } from "@/components/shared";
import { toast } from "@/components/ui/sonner";

/**
 * Mapea el nombre de color de MOMENT_CATEGORIES a clases de tailwind
 * (border / bg / text) para usar en el badge de categoría del clip.
 */
function getCategoryBadgeClass(color: string): string {
  const map: Record<string, string> = {
    amber: "bg-amber-500/15 text-amber-400 border-amber-500/30",
    violet: "bg-violet-500/15 text-violet-400 border-violet-500/30",
    rose: "bg-rose-500/15 text-rose-400 border-rose-500/30",
    orange: "bg-orange-500/15 text-orange-400 border-orange-500/30",
    sky: "bg-sky-500/15 text-sky-400 border-sky-500/30",
    emerald: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
    red: "bg-red-500/15 text-red-400 border-red-500/30",
    slate: "bg-slate-500/15 text-slate-300 border-slate-500/30",
  };
  return map[color] ?? map.slate;
}

/** Color sólido para el toggle de categoría activo. */
function getCategoryActiveClass(color: string): string {
  const map: Record<string, string> = {
    amber: "bg-amber-500/20 text-amber-300 border-amber-500/50",
    violet: "bg-violet-500/20 text-violet-300 border-violet-500/50",
    rose: "bg-rose-500/20 text-rose-300 border-rose-500/50",
    orange: "bg-orange-500/20 text-orange-300 border-orange-500/50",
    sky: "bg-sky-500/20 text-sky-300 border-sky-500/50",
    emerald: "bg-emerald-500/20 text-emerald-300 border-emerald-500/50",
    red: "bg-red-500/20 text-red-300 border-red-500/50",
    slate: "bg-slate-500/20 text-slate-200 border-slate-500/50",
  };
  return map[color] ?? map.slate;
}

type SortOption = "score" | "recent" | "duration";

const SORT_OPTIONS: { value: SortOption; label: string }[] = [
  { value: "score", label: "Puntuación (mayor a menor)" },
  { value: "recent", label: "Más recientes" },
  { value: "duration", label: "Duración (mayor a menor)" },
];

export function ClipsView() {
  // --- Store ---
  const clips = useAppStore((s) => s.clips);
  const projects = useAppStore((s) => s.projects);
  const navigate = useAppStore((s) => s.navigate);
  const setClips = useAppStore((s) => s.setClips);

  // Carga de datos: proyectos y todos los clips globales
  useProjects();
  useAllClips();

  // --- Estado local de filtros / selección ---
  const [selectedProjectId, setSelectedProjectId] = useState<string>("all");
  const [sortBy, setSortBy] = useState<SortOption>("score");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [activeCategory, setActiveCategory] = useState<string>("all");
  const [selectedClipIds, setSelectedClipIds] = useState<Set<string>>(
    new Set()
  );
  const [exportingZip, setExportingZip] = useState(false);

  // --- Exportar selección a ZIP ---
  const handleExportZip = async () => {
    const ids = Array.from(selectedClipIds);
    if (ids.length === 0) return;
    setExportingZip(true);
    const toastId = toast.loading("Generando ZIP...", {
      description: `${ids.length} clip(s) seleccionado(s)`,
    });
    try {
      const res = await fetch("/api/clips/export-zip", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clipIds: ids }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Error");
      // Descargar el ZIP
      const a = document.createElement("a");
      a.href = data.url;
      a.download = data.zipName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      toast.success("ZIP descargado", {
        id: toastId,
        description: `${data.clipCount} clip(s) en el archivo`,
      });
    } catch (err) {
      toast.error("Error al generar ZIP", {
        id: toastId,
        description: err instanceof Error ? err.message : "Error desconocido",
      });
    } finally {
      setExportingZip(false);
    }
  };

  // --- Lista filtrada + ordenada ---
  const filteredClips = useMemo(() => {
    let list = [...clips];

    // Filtro por proyecto
    if (selectedProjectId !== "all") {
      list = list.filter((c) => c.projectId === selectedProjectId);
    }

    // Filtro por categoría
    if (activeCategory !== "all") {
      list = list.filter((c) => c.category === activeCategory);
    }

    // Filtro por búsqueda (descripción)
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      list = list.filter((c) => c.description?.toLowerCase().includes(q));
    }

    // Ordenación
    list.sort((a, b) => {
      if (sortBy === "score") return b.viralScore - a.viralScore;
      if (sortBy === "duration") return b.duration - a.duration;
      // recent
      return (
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
    });

    return list;
  }, [clips, selectedProjectId, activeCategory, searchQuery, sortBy]);

  // --- Helpers de selección ---
  const toggleClip = (id: string) => {
    setSelectedClipIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAll = () => {
    setSelectedClipIds(new Set(filteredClips.map((c) => c.id)));
  };

  const clearSelection = () => {
    setSelectedClipIds(new Set());
  };

  const deleteSelected = () => {
    const count = selectedClipIds.size;
    setClips(clips.filter((c) => !selectedClipIds.has(c.id)));
    clearSelection();
    toast.success(`${count} clip(s) eliminado(s) de la biblioteca.`);
  };

  const deleteClip = (clip: Clip) => {
    setClips(clips.filter((c) => c.id !== clip.id));
    setSelectedClipIds((prev) => {
      const next = new Set(prev);
      next.delete(clip.id);
      return next;
    });
    toast.success("Clip eliminado.");
  };

  const openEditor = (clip: Clip) => {
    navigate("editor", { clipId: clip.id, projectId: clip.projectId });
  };

  // --- Helpers de UI ---
  const hasAnyFilters =
    selectedProjectId !== "all" ||
    activeCategory !== "all" ||
    searchQuery.trim() !== "";

  const clearFilters = () => {
    setSelectedProjectId("all");
    setActiveCategory("all");
    setSearchQuery("");
    setSortBy("score");
  };

  const categoryEntries = Object.entries(MOMENT_CATEGORIES);

  // --- Render ---
  // 1) Estado: no hay clips en absoluto
  if (clips.length === 0) {
    return (
      <div className="space-y-6">
        <EmptyState
          icon={Film}
          title="Aún no hay clips"
          description="Importa un vídeo y ejecuta el análisis para generar clips con potencial viral."
          action={
            <Button
              onClick={() => navigate("new-project")}
              className="gap-2 bg-gradient-to-r from-violet-600 to-violet-500 text-white hover:from-violet-500 hover:to-violet-400"
            >
              <Film className="h-4 w-4" />
              Analizar vídeo
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* ===== Toolbar ===== */}
      <div className="space-y-3">
        {/* Fila de filtros principales */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:gap-3">
          {/* Proyecto */}
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-medium text-muted-foreground">
              Proyecto
            </label>
            <Select
              value={selectedProjectId}
              onValueChange={(v) => setSelectedProjectId(v)}
            >
              <SelectTrigger className="w-full sm:w-[220px]" aria-label="Filtrar por proyecto">
                <SelectValue placeholder="Todos los proyectos" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos los proyectos</SelectItem>
                {projects.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Ordenar */}
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-medium text-muted-foreground">
              Ordenar
            </label>
            <Select
              value={sortBy}
              onValueChange={(v) => setSortBy(v as SortOption)}
            >
              <SelectTrigger className="w-full sm:w-[240px]" aria-label="Ordenar clips">
                <span className="flex items-center gap-2">
                  <ArrowUpDown className="h-3.5 w-3.5 opacity-60" />
                  <SelectValue />
                </span>
              </SelectTrigger>
              <SelectContent>
                {SORT_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Búsqueda */}
          <div className="flex flex-1 flex-col gap-1.5">
            <label className="text-xs font-medium text-muted-foreground">
              Buscar
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar por descripción..."
                className="pl-8 pr-8"
                aria-label="Buscar clips por descripción"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Limpiar búsqueda"
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground transition-colors hover:text-foreground"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Fila de categorías (horizontal scroll en móvil) */}
        <div className="flex items-center gap-2">
          <span className="hidden shrink-0 items-center gap-1.5 text-xs font-medium text-muted-foreground sm:inline-flex">
            <FilterIcon className="h-3.5 w-3.5" />
            Categoría:
          </span>
          <div className="-mx-1 flex items-center gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:thin]">
            {/* "Todos" toggle */}
            <CategoryToggle
              label="Todos"
              active={activeCategory === "all"}
              onClick={() => setActiveCategory("all")}
            />
            {categoryEntries.map(([key, def]) => (
              <CategoryToggle
                key={key}
                label={def.label}
                color={def.color}
                active={activeCategory === key}
                onClick={() => setActiveCategory(key)}
              />
            ))}
          </div>
        </div>
      </div>

      {/* ===== Barra de selección ===== */}
      {selectedClipIds.size > 0 && (
        <div className="sticky top-2 z-30 flex flex-wrap items-center gap-2 rounded-xl border border-violet-500/30 bg-violet-500/10 px-3 py-2.5 backdrop-blur supports-[backdrop-filter]:bg-violet-500/15">
          <span className="flex items-center gap-2 text-sm font-medium text-foreground">
            <CheckSquare className="h-4 w-4 text-violet-300" />
            {selectedClipIds.size} clip(s) seleccionado(s)
          </span>

          <Separator orientation="vertical" className="mx-1 h-5" />

          <Button
            size="sm"
            variant="ghost"
            className="h-8 gap-1.5 text-xs"
            onClick={selectAll}
          >
            <CheckSquare className="h-3.5 w-3.5" />
            Seleccionar todos
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="h-8 gap-1.5 text-xs"
            onClick={clearSelection}
          >
            <Square className="h-3.5 w-3.5" />
            Limpiar selección
          </Button>

          <div className="ml-auto flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              className="h-8 gap-1.5 border-violet-500/40 bg-violet-500/10 text-violet-300 hover:bg-violet-500/20 hover:text-violet-200"
              onClick={handleExportZip}
              disabled={exportingZip}
            >
              <Archive className="h-3.5 w-3.5" />
              {exportingZip ? "Generando..." : "Descargar ZIP"}
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-8 gap-1.5 border-red-500/40 bg-red-500/5 text-red-400 hover:bg-red-500/15 hover:text-red-300"
              onClick={deleteSelected}
            >
              <Trash2 className="h-3.5 w-3.5" />
              Eliminar
            </Button>
          </div>
        </div>
      )}

      {/* ===== Grid de clips o estado vacío ===== */}
      {filteredClips.length === 0 ? (
        <EmptyState
          icon={SearchX}
          title="Sin resultados"
          description="No hay clips que coincidan con los filtros seleccionados. Prueba a ajustar la búsqueda, el proyecto o la categoría."
          action={
            <Button
              variant="outline"
              size="sm"
              onClick={clearFilters}
              className="gap-2"
            >
              <X className="h-4 w-4" />
              Limpiar filtros
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filteredClips.map((clip) => (
            <ClipCard
              key={clip.id}
              clip={clip}
              projectSourceFile={projects.find((p) => p.id === clip.projectId)?.sourceFile ?? null}
              projectYoutubeId={(() => {
                const p = projects.find((p) => p.id === clip.projectId);
                if (!p?.analysisConfig) return null;
                try {
                  return JSON.parse(p.analysisConfig).youtubeId ?? null;
                } catch {
                  return null;
                }
              })()}
              isSelected={selectedClipIds.has(clip.id)}
              onToggleSelect={() => toggleClip(clip.id)}
              onOpenEditor={() => openEditor(clip)}
              onDelete={() => deleteClip(clip)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

/* ============================================================
 * Componentes internos
 * ========================================================== */

/** Toggle de categoría: pequeño badge clickeable. */
function CategoryToggle({
  label,
  color,
  active,
  onClick,
}: {
  label: string;
  color?: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "inline-flex shrink-0 items-center rounded-full border px-3 py-1 text-xs font-medium transition-colors",
        active
          ? color
            ? getCategoryActiveClass(color)
            : "border-violet-500/50 bg-violet-500/20 text-violet-200"
          : "border-border bg-card/60 text-muted-foreground hover:bg-accent hover:text-foreground"
      )}
    >
      {label}
    </button>
  );
}

/** Tarjeta individual de clip. */
function ClipCard({
  clip,
  projectSourceFile,
  projectYoutubeId,
  isSelected,
  onToggleSelect,
  onOpenEditor,
  onDelete,
}: {
  clip: Clip;
  projectSourceFile: string | null;
  projectYoutubeId: string | null;
  isSelected: boolean;
  onToggleSelect: () => void;
  onOpenEditor: () => void;
  onDelete: () => void;
}) {
  const category = MOMENT_CATEGORIES[clip.category] ?? MOMENT_CATEGORIES.general;
  const [isPlayingInline, setIsPlayingInline] = useState(false);
  const [showYouTubeInline, setShowYouTubeInline] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);

  // Fuente de vídeo para reproducción inline:
  // 1) clip.outputFile (clip recortado real)
  // 2) vídeo fuente del proyecto (con offset del clip)
  // 3) YouTube embed (si el proyecto es de YouTube)
  const inlineVideoSrc = clip.outputFile
    ? `/api/files/${encodeURIComponent(clip.outputFile)}?type=video&clips=1`
    : projectSourceFile
      ? `/api/files/${encodeURIComponent(projectSourceFile)}?type=video`
      : null;

  // Poster fallback: miniatura del clip, miniatura de YouTube, o placeholder
  const posterSrc = clip.thumbnailUrl
    ? `/api/files/${encodeURIComponent(clip.thumbnailUrl)}?type=thumb`
    : projectYoutubeId
      ? `https://img.youtube.com/vi/${projectYoutubeId}/hqdefault.jpg`
      : null;

  // Detener la propagación del checkbox dentro del overlay.
  const handleCheckboxClick = (e: MouseEvent) => {
    e.stopPropagation();
    onToggleSelect();
  };

  // Reproducción inline: alterna play/pausa del vídeo en la miniatura
  const handleInlinePlay = (e: MouseEvent) => {
    e.stopPropagation();
    // Si es YouTube, mostrar el embed inline
    if (projectYoutubeId && !inlineVideoSrc) {
      setShowYouTubeInline(true);
      setIsPlayingInline(true);
      return;
    }
    const v = videoRef.current;
    if (!v || !inlineVideoSrc) {
      onOpenEditor();
      return;
    }
    if (v.paused) {
      // Si es vídeo fuente (no recortado), situar en el inicio del clip
      if (!clip.outputFile && projectSourceFile) {
        v.currentTime = clip.startTime;
      }
      void v.play();
      setIsPlayingInline(true);
    } else {
      v.pause();
      setIsPlayingInline(false);
    }
  };

  // Detener propagación del menú dropdown para que no abra el editor.
  const handleMenuClick = (e: MouseEvent) => {
    e.stopPropagation();
  };

  const handleDownload = (e: MouseEvent) => {
    e.stopPropagation();
    if (clip.outputFile) {
      const a = document.createElement("a");
      a.href = `/api/files/${encodeURIComponent(clip.outputFile)}?type=video&clips=1`;
      a.download = `${clip.description.replace(/[^a-zA-Z0-9-_]/g, "_").slice(0, 50)}.mp4`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      toast.success("Descargando clip en MP4 (9:16)");
    } else {
      toast.info("Este clip no tiene archivo recortado todavía.");
    }
  };

  const handleDuplicate = (e: MouseEvent) => {
    e.stopPropagation();
    toast.info("La duplicación de clips estará disponible en la FASE 4.");
  };

  const handleDelete = (e: MouseEvent) => {
    e.stopPropagation();
    onDelete();
  };

  return (
    <Card
      className={cn(
        "group gap-0 overflow-hidden p-0 transition-all hover:border-violet-500/40 hover:shadow-lg hover:shadow-violet-900/10",
        isSelected && "border-violet-500/60 ring-2 ring-violet-500/30"
      )}
    >
      {/* ===== Thumbnail ===== */}
      <div
        role="button"
        tabIndex={0}
        aria-label={`Abrir editor del clip: ${clip.description}`}
        onClick={onOpenEditor}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onOpenEditor();
          }
        }}
        className="relative aspect-video cursor-pointer overflow-hidden bg-gradient-to-br from-violet-600/30 via-violet-700/20 to-blue-600/30 outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
      >
        {/* Embed de YouTube inline (cuando se pulsa play en un clip de YouTube) */}
        {showYouTubeInline && projectYoutubeId ? (
          <iframe
            src={`https://www.youtube-nocookie.com/embed/${projectYoutubeId}?start=${Math.floor(clip.startTime)}&end=${Math.ceil(clip.endTime)}&autoplay=1&rel=0&modestbranding=1&playsinline=1`}
            title={`Clip: ${clip.description}`}
            className="absolute inset-0 h-full w-full"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowFullScreen
          />
        ) : inlineVideoSrc ? (
          <video
            ref={videoRef}
            src={inlineVideoSrc}
            poster={posterSrc ?? undefined}
            preload="metadata"
            playsInline
            controls
            className="absolute inset-0 h-full w-full object-cover"
            onPlay={() => setIsPlayingInline(true)}
            onPause={() => setIsPlayingInline(false)}
            onEnded={() => setIsPlayingInline(false)}
            onClick={(e) => {
              e.stopPropagation();
              handleInlinePlay(e);
            }}
          />
        ) : posterSrc ? (
          <img
            src={posterSrc}
            alt={`Miniatura de ${clip.description}`}
            loading="lazy"
            className="absolute inset-0 h-full w-full object-cover"
          />
        ) : (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <Scissors className="h-12 w-12 text-white/20" aria-hidden="true" />
          </div>
        )}

        {/* Overlay oscuro para legibilidad de los badges (se oculta al reproducir) */}
        {!isPlayingInline && (
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-black/20" />
        )}

        {/* Indicador de reproducción en curso */}
        {isPlayingInline && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-black/60 backdrop-blur-sm">
              <Pause className="h-5 w-5 fill-white text-white" />
            </span>
          </div>
        )}

        {/* Checkbox top-left */}
        <div className="absolute left-2 top-2 z-10">
          <label className="flex cursor-pointer items-center justify-center rounded-md bg-black/40 p-1 backdrop-blur-sm transition-colors hover:bg-black/60">
            <Checkbox
              checked={isSelected}
              onCheckedChange={onToggleSelect}
              onClick={handleCheckboxClick}
              aria-label={`Seleccionar clip: ${clip.description}`}
              className="border-white/60 data-[state=checked]:border-violet-500 data-[state=checked]:bg-violet-500"
            />
          </label>
        </div>

        {/* Categoría top-right */}
        <div className="absolute right-2 top-2 z-10">
          <Badge
            variant="outline"
            className={cn(
              "border backdrop-blur-sm",
              getCategoryBadgeClass(category.color)
            )}
          >
            {category.label}
          </Badge>
        </div>

        {/* Duración bottom-left */}
        <div className="absolute bottom-2 left-2 z-10">
          <span className="rounded-md bg-black/60 px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-white backdrop-blur-sm">
            {formatDuration(clip.duration)}
          </span>
        </div>

        {/* Play button bottom-right — reproduce inline si hay vídeo, si no abre editor */}
        <div className="absolute bottom-2 right-2 z-10">
          <button
            type="button"
            onClick={handleInlinePlay}
            aria-label={isPlayingInline ? "Pausar clip" : "Reproducir clip"}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-violet-700 shadow-md transition-all hover:scale-105 hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            {isPlayingInline ? (
              <Pause className="h-4 w-4 fill-current" />
            ) : (
              <Play className="h-4 w-4 translate-x-px fill-current" />
            )}
          </button>
        </div>
      </div>

      {/* ===== Body ===== */}
      <div className="space-y-2 p-3">
        {/* Top: puntuación + descripción */}
        <div className="flex items-start gap-2.5">
          <ViralScoreBadge score={clip.viralScore} size="sm" />
          <div className="min-w-0 flex-1">
            <p className="line-clamp-2 text-sm font-medium leading-snug text-foreground">
              {clip.description}
            </p>
          </div>
        </div>

        {/* Snippet de transcripción */}
        {clip.transcript && (
          <p className="line-clamp-1 truncate text-xs italic text-muted-foreground">
            &ldquo;{clip.transcript}&rdquo;
          </p>
        )}

        <Separator className="my-1" />

        {/* Bottom: fecha + menú */}
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] text-muted-foreground">
            {formatRelativeDate(clip.createdAt)}
          </span>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7 text-muted-foreground hover:text-foreground"
                aria-label="Acciones del clip"
                onClick={handleMenuClick}
              >
                <MoreVertical className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" onClick={handleMenuClick}>
              <DropdownMenuItem
                onClick={(e) => {
                  e.stopPropagation();
                  onOpenEditor();
                }}
              >
                <Pencil className="h-3.5 w-3.5" />
                Editar
              </DropdownMenuItem>
              <DropdownMenuItem onClick={handleDownload}>
                <Download className="h-3.5 w-3.5" />
                Descargar MP4
              </DropdownMenuItem>
              <DropdownMenuItem onClick={handleDuplicate}>
                <Copy className="h-3.5 w-3.5" />
                Duplicar
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                onClick={handleDelete}
                className="text-red-400 focus:text-red-300 focus:bg-red-500/10"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Eliminar
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
    </Card>
  );
}

export default ClipsView;
