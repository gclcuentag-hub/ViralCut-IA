"use client";

import { useCallback, useMemo, useState } from "react";
import JSZip from "jszip";
import {
  ArrowLeft,
  ArrowUpDown,
  Clock,
  Download,
  Film,
  Filter,
  Loader2,
  Package,
  Play,
  Scissors,
  Sparkles,
  X,
} from "lucide-react";

import { useAppStore } from "@/lib/store";
import { useAllClips, useProjects } from "@/hooks/use-projects";
import { getClipBlob, getManyClipBlobs } from "@/lib/idb-storage";
import { downloadBlob, safeFilename } from "@/lib/media";
import { formatDuration } from "@/lib/format";
import { MOMENT_CATEGORIES, type Clip } from "@/lib/types";
import { cn } from "@/lib/utils";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Progress } from "@/components/ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { EmptyState, ViralScoreBadge } from "@/components/shared";
import { toast } from "@/components/ui/sonner";

/* ---------- Constantes de UI ---------- */

type SortBy = "score" | "recent" | "shortest" | "longest";

const SORT_OPTIONS: { value: SortBy; label: string }[] = [
  { value: "score", label: "Mayor puntuación" },
  { value: "recent", label: "Más recientes" },
  { value: "shortest", label: "Más cortos" },
  { value: "longest", label: "Más largos" },
];

// Opciones del filtro por categoría.
// "all" representa "Todas". El resto son claves de MOMENT_CATEGORIES.
const CATEGORY_FILTER_OPTIONS: { value: string; label: string }[] = [
  { value: "all", label: "Todas" },
  { value: "humor", label: "Humor" },
  { value: "sorpresa", label: "Sorpresa" },
  { value: "emocion", label: "Emoción" },
  { value: "accion", label: "Acción" },
  { value: "frase", label: "Frase" },
  { value: "reaccion", label: "Reacción" },
  { value: "tension", label: "Tensión" },
  { value: "general", label: "General" },
];

/** Estados de clip que se muestran en la galería (ya renderizados). */
const VISIBLE_STATUSES = new Set(["ready", "edited", "exported"]);

/* ---------- Helpers ---------- */

/** Mapea el color de MOMENT_CATEGORIES a clases tailwind para el badge. */
function categoryBadgeClass(color: string | undefined): string {
  switch (color) {
    case "amber":
      return "bg-amber-500/15 text-amber-400 border-amber-500/30";
    case "violet":
      return "bg-violet-500/15 text-violet-300 border-violet-500/30";
    case "rose":
      return "bg-rose-500/15 text-rose-300 border-rose-500/30";
    case "orange":
      return "bg-orange-500/15 text-orange-300 border-orange-500/30";
    case "sky":
      return "bg-sky-500/15 text-sky-300 border-sky-500/30";
    case "emerald":
      return "bg-emerald-500/15 text-emerald-300 border-emerald-500/30";
    case "red":
      return "bg-red-500/15 text-red-300 border-red-500/30";
    default:
      return "bg-muted/40 text-muted-foreground border-border";
  }
}

/* ---------- Componente principal ---------- */

export function ClipsView() {
  const { clips } = useAllClips();
  const { projects } = useProjects();

  const activeProjectId = useAppStore((s) => s.activeProjectId);
  const navigate = useAppStore((s) => s.navigate);

  const [sortBy, setSortBy] = useState<SortBy>("score");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");

  // Selección múltiple para exportación por lotes.
  const [selected, setSelected] = useState<Set<string>>(new Set());

  // Estado de descarga individual.
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  // Estado de exportación por lotes.
  const [batchDownloading, setBatchDownloading] = useState(false);
  const [batchProgress, setBatchProgress] = useState(0);
  const [batchPhase, setBatchPhase] = useState<"fetching" | "zipping" | null>(
    null
  );

  const activeProject = useMemo(() => {
    if (!activeProjectId) return null;
    return projects.find((p) => p.id === activeProjectId) ?? null;
  }, [activeProjectId, projects]);

  // Clips filtrados (solo los ya renderizados) y ordenados.
  const visibleClips = useMemo(() => {
    const filtered = clips
      .filter((c) => VISIBLE_STATUSES.has(c.status))
      .filter((c) => (activeProjectId ? c.projectId === activeProjectId : true))
      .filter((c) => (categoryFilter === "all" ? true : c.category === categoryFilter));

    const sorted = [...filtered].sort((a, b) => {
      switch (sortBy) {
        case "score":
          return b.viralScore - a.viralScore;
        case "recent":
          return (
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
          );
        case "shortest":
          return a.duration - b.duration;
        case "longest":
          return b.duration - a.duration;
        default:
          return 0;
      }
    });
    return sorted;
  }, [clips, activeProjectId, categoryFilter, sortBy]);

  const toggleSelected = useCallback((id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const clearSelection = useCallback(() => {
    setSelected(new Set());
  }, []);

  /* ---------- Descarga individual ---------- */
  const handleDownload = useCallback(
    async (clip: Clip) => {
      if (!clip.clipBlobId) {
        toast.warning("Clip no renderizado", {
          description:
            "Este clip aún no ha sido renderizado. Genéralo desde el editor.",
        });
        return;
      }
      setDownloadingId(clip.id);
      try {
        const blob = await getClipBlob(clip.clipBlobId);
        if (!blob) {
          toast.error("Clip no encontrado", {
            description:
              "No se ha podido encontrar el archivo del clip en el almacenamiento.",
          });
          return;
        }
        const filename = safeFilename(clip.description || "clip");
        downloadBlob(blob, filename);
        toast.success("Clip descargado", {
          description: filename,
        });
      } catch (err) {
        console.error("Error al descargar clip:", err);
        toast.error("Error al descargar", {
          description:
            err instanceof Error ? err.message : "Error desconocido.",
        });
      } finally {
        setDownloadingId(null);
      }
    },
    []
  );

  /* ---------- Exportación por lotes (ZIP) ---------- */
  const handleBatchExport = useCallback(async () => {
    if (selected.size === 0) return;
    setBatchDownloading(true);
    setBatchProgress(0);
    setBatchPhase("fetching");
    try {
      const targetClips = visibleClips.filter(
        (c) => selected.has(c.id) && c.clipBlobId
      );

      if (targetClips.length === 0) {
        toast.warning("Nada que exportar", {
          description:
            "Los clips seleccionados aún no han sido renderizados.",
        });
        setBatchDownloading(false);
        setBatchPhase(null);
        return;
      }

      const ids = targetClips.map((c) => c.clipBlobId as string);
      const blobs = await getManyClipBlobs(ids);

      const zip = new JSZip();
      let added = 0;
      targetClips.forEach((clip, i) => {
        const blob = blobs[i];
        if (!blob) return;
        const entry = `clip_${i + 1}_${clip.viralScore}.mp4`;
        zip.file(entry, blob);
        added += 1;
      });

      if (added === 0) {
        toast.error("Error al cargar clips", {
          description: "No se han podido leer los blobs de los clips.",
        });
        return;
      }

      setBatchPhase("zipping");
      setBatchProgress(0);
      const zipBlob = await zip.generateAsync(
        { type: "blob", compression: "DEFLATE" },
        (meta) => {
          setBatchProgress(Math.round(meta.percent));
        }
      );

      const ts = new Date()
        .toISOString()
        .replace(/[:.]/g, "-")
        .slice(0, 19);
      const zipName = `viralcut_clips_${ts}.zip`;
      downloadBlob(zipBlob, zipName);

      toast.success("ZIP exportado", {
        description: `${added} clips exportados correctamente.`,
      });
      clearSelection();
    } catch (err) {
      console.error("Error al exportar ZIP:", err);
      toast.error("Error al exportar ZIP", {
        description:
          err instanceof Error ? err.message : "Error desconocido.",
      });
    } finally {
      setBatchDownloading(false);
      setBatchProgress(0);
      setBatchPhase(null);
    }
  }, [selected, visibleClips, clearSelection]);

  /* ---------- Render ---------- */
  return (
    <div className="flex min-h-screen flex-col pb-28">
      {/* Cabecera */}
      <header className="mb-6">
        {activeProjectId && (
          <div className="mb-3">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => navigate("dashboard")}
              className="-ml-2 gap-1 text-muted-foreground hover:text-foreground"
            >
              <ArrowLeft className="h-4 w-4" />
              Volver al panel
            </Button>
          </div>
        )}

        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              Mis clips
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {activeProject
                ? `Proyecto: ${activeProject.title}`
                : "Galería de clips verticales generados por la IA"}
            </p>
          </div>

          {/* Controles: orden + filtro por categoría */}
          <div className="flex flex-wrap items-center gap-2">
            <Select value={sortBy} onValueChange={(v) => setSortBy(v as SortBy)}>
              <SelectTrigger className="w-[180px]" aria-label="Ordenar clips">
                <ArrowUpDown className="h-4 w-4 text-muted-foreground" />
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {SORT_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={categoryFilter}
              onValueChange={(v) => setCategoryFilter(v)}
            >
              <SelectTrigger className="w-[160px]" aria-label="Filtrar por categoría">
                <Filter className="h-4 w-4 text-muted-foreground" />
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CATEGORY_FILTER_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Conteo de resultados */}
        {visibleClips.length > 0 && (
          <p className="mt-3 text-xs text-muted-foreground">
            {visibleClips.length} clip{visibleClips.length !== 1 ? "s" : ""}{" "}
            {activeProjectId ? "en este proyecto" : "en total"}
          </p>
        )}
      </header>

      {/* Grid de clips o estado vacío */}
      {visibleClips.length === 0 ? (
        <EmptyState
          icon={Scissors}
          title="Aún no hay clips"
          description="Importa un vídeo y la IA generará clips verticales automáticamente."
          action={
            <Button
              onClick={() => navigate("new-project")}
              className="bg-gradient-to-r from-violet-600 to-blue-600 text-white hover:opacity-90"
            >
              <Sparkles className="h-4 w-4" />
              Nuevo proyecto
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
          {visibleClips.map((clip) => {
            const catMeta = MOMENT_CATEGORIES[clip.category];
            const catLabel = catMeta?.label ?? clip.category;
            const catColor = catMeta?.color;
            const isSelected = selected.has(clip.id);
            const isDownloading = downloadingId === clip.id;

            return (
              <Card
                key={clip.id}
                className={cn(
                  "gap-0 overflow-hidden rounded-xl border p-0 transition-all",
                  isSelected
                    ? "border-violet-500/60 ring-2 ring-violet-500/30"
                    : "border-border bg-card/50 hover:border-violet-500/40"
                )}
              >
                {/* Miniatura vertical 9:16 */}
                <div className="group relative aspect-[9/16] overflow-hidden bg-muted/30">
                  {clip.thumbnailUrl ? (
                    <img
                      src={clip.thumbnailUrl}
                      alt={clip.description || "Clip"}
                      className="absolute inset-0 h-full w-full object-cover"
                      loading="lazy"
                    />
                  ) : (
                    <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-b from-violet-600/30 to-blue-600/30">
                      <Film className="h-10 w-10 text-violet-200/70" />
                    </div>
                  )}

                  {/* Badge de puntuación (arriba-izquierda) */}
                  <div className="pointer-events-none absolute left-2 top-2 z-20">
                    <ViralScoreBadge
                      score={clip.viralScore}
                      size="sm"
                      className="bg-black/75 ring-1 ring-white/20 shadow-lg backdrop-blur"
                    />
                  </div>

                  {/* Checkbox de selección (arriba-derecha) */}
                  <div
                    className="absolute right-2 top-2 z-30"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <Checkbox
                      checked={isSelected}
                      onCheckedChange={() => toggleSelected(clip.id)}
                      aria-label={`Seleccionar clip ${clip.id}`}
                      className="h-5 w-5 border-white/60 bg-black/40 backdrop-blur data-[state=checked]:border-violet-500 data-[state=checked]:bg-violet-600"
                    />
                  </div>

                  {/* Badge de duración (abajo-izquierda) */}
                  <div className="pointer-events-none absolute bottom-2 left-2 z-20 flex items-center gap-1 rounded-md bg-black/70 px-1.5 py-0.5 text-[10px] font-medium text-white backdrop-blur">
                    <Clock className="h-3 w-3" />
                    {formatDuration(clip.duration)}
                  </div>

                  {/* Botón Play (centro, aparece en hover) */}
                  <button
                    type="button"
                    onClick={() => navigate("editor", { clipId: clip.id })}
                    aria-label="Abrir clip en el editor"
                    className="absolute inset-0 z-10 flex items-center justify-center bg-black/40 opacity-0 transition-opacity duration-200 group-hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500/60"
                  >
                    <span className="flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-r from-violet-600 to-blue-600 text-white shadow-lg shadow-violet-900/40">
                      <Play className="h-5 w-5 fill-current" />
                    </span>
                  </button>
                </div>

                {/* Cuerpo de la tarjeta */}
                <div className="flex flex-col gap-2 p-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge
                      variant="outline"
                      className={cn(
                        "border text-[10px] font-medium",
                        categoryBadgeClass(catColor)
                      )}
                    >
                      {catLabel}
                    </Badge>
                    {clip.emotion && (
                      <Badge
                        variant="outline"
                        className="border-border bg-muted/40 text-[10px] font-medium text-muted-foreground"
                      >
                        {clip.emotion}
                      </Badge>
                    )}
                  </div>

                  <p
                    className="line-clamp-2 min-h-[2rem] text-xs leading-snug text-muted-foreground"
                    title={clip.description}
                  >
                    {clip.description || "Sin descripción"}
                  </p>

                  <div className="mt-1 flex items-center gap-1.5">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-7 flex-1 gap-1 px-2 text-xs"
                      onClick={() =>
                        navigate("editor", { clipId: clip.id })
                      }
                    >
                      <Scissors className="h-3.5 w-3.5" />
                      Editar
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      className="h-7 shrink-0 gap-1 px-2 text-xs"
                      onClick={() => handleDownload(clip)}
                      disabled={isDownloading}
                      aria-label="Descargar MP4"
                    >
                      {isDownloading ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Download className="h-3.5 w-3.5" />
                      )}
                      MP4
                    </Button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Barra fija de exportación por lotes */}
      {selected.size > 0 && (
        <div className="fixed bottom-0 left-0 right-0 z-50 border-t border-border bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/80">
          <div className="mx-auto max-w-7xl px-4 py-3">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-violet-500/15 text-violet-300">
                  <Package className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-foreground">
                    {selected.size} clip{selected.size !== 1 ? "s" : ""}{" "}
                    seleccionado{selected.size !== 1 ? "s" : ""}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Exporta los clips seleccionados como un archivo ZIP
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={clearSelection}
                  disabled={batchDownloading}
                >
                  <X className="h-4 w-4" />
                  Limpiar
                </Button>
                <Button
                  size="sm"
                  onClick={handleBatchExport}
                  disabled={batchDownloading}
                  className="bg-gradient-to-r from-violet-600 to-blue-600 text-white hover:opacity-90"
                >
                  {batchDownloading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Package className="h-4 w-4" />
                  )}
                  Exportar ZIP ({selected.size})
                </Button>
              </div>
            </div>

            {batchDownloading && (
              <div className="mt-3 flex items-center gap-3">
                <Progress
                  value={batchProgress}
                  className="h-1.5 flex-1 bg-muted"
                />
                <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                  {batchPhase === "fetching"
                    ? `Cargando clips ${batchProgress}%`
                    : `Comprimiendo ZIP ${batchProgress}%`}
                </span>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default ClipsView;
