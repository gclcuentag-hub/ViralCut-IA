"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Scissors,
  Download,
  Subtitles as SubtitlesIcon,
  Loader2,
  Save,
  RotateCcw,
  Type as TypeIcon,
  Crop,
  AlertCircle,
  ChevronDown,
  Film,
  CheckCircle2,
  Sparkles,
} from "lucide-react";

import { useAppStore } from "@/lib/store";
import { cn } from "@/lib/utils";
import { formatBytes, formatDuration } from "@/lib/format";
import {
  MOMENT_CATEGORIES,
  SUBTITLE_STYLES,
  type Clip,
  type Project,
  type SubtitleCue,
  type SubtitleStyle,
} from "@/lib/types";
import {
  getLocalClips,
  getLocalProject,
  updateLocalClip,
} from "@/lib/local-db";
import {
  getClipBlob,
  getVideoBlob,
  saveClipBlob,
} from "@/lib/idb-storage";
import { loadFFmpeg, renderFullClip } from "@/lib/ffmpeg-wasm";
import { cuesToASS, cuesToSRT, segmentsToCues } from "@/lib/subtitles";
import { downloadBlob, safeFilename } from "@/lib/media";
import { EmptyState, ViralScoreBadge } from "@/components/shared";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { Slider } from "@/components/ui/slider";
import { Progress } from "@/components/ui/progress";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import {
  RadioGroup,
  RadioGroupItem,
} from "@/components/ui/radio-group";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { toast } from "@/components/ui/sonner";

/* ============================================================ */
/* Constantes                                                    */
/* ============================================================ */

type CropMode = "blur" | "center" | "original";
type Quality = "720p" | "1080p";

const CROP_MODES: {
  value: CropMode;
  label: string;
  description: string;
  recommended?: boolean;
}[] = [
  {
    value: "blur",
    label: "Fondo difuminado",
    description:
      "El vídeo se escala al alto del formato 9:16 y se rellena con un fondo difuminado. Estilo OpusClip.",
    recommended: true,
  },
  {
    value: "center",
    label: "Recorte centrado",
    description:
      "Recorta el frame al centro del vídeo. Relleno perfecto pero puede cortar contenido importante.",
  },
  {
    value: "original",
    label: "Original",
    description:
      "Sin transformación: mantiene la relación de aspecto de la fuente. No es vertical.",
  },
];

const QUALITY_OPTIONS: { value: Quality; label: string; sub: string }[] = [
  { value: "1080p", label: "1080p", sub: "1080x1920" },
  { value: "720p", label: "720p", sub: "720x1280" },
];

const STAGE_LABELS: Record<string, string> = {
  loading: "Cargando motor...",
  cutting: "Recortando...",
  thumbnail: "Generando miniatura...",
  subtitles: "Quemando subtítulos...",
  done: "Listo",
};

/* ============================================================ */
/* Helpers                                                       */
/* ============================================================ */

/** Mapa color -> tailwind classes para el badge de categoría. */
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

/** Convierte un color ASS (&H00BBGGRR&) a CSS (#RRGGBB). */
function assColorToCss(ass: string): string {
  const match = ass.match(/&H([0-9A-Fa-f]{8})&/);
  if (!match) return "#FFFFFF";
  const hex = match[1];
  const bb = hex.substring(2, 4);
  const gg = hex.substring(4, 6);
  const rr = hex.substring(6, 8);
  return `#${rr}${gg}${bb}`;
}

/** Parsea clip.subtitles (JSON de SubtitleCue[]) y devuelve el array. */
function parseCues(subtitlesJson: string | null): SubtitleCue[] {
  if (!subtitlesJson) return [];
  try {
    const parsed = JSON.parse(subtitlesJson);
    if (Array.isArray(parsed)) return parsed as SubtitleCue[];
  } catch {
    // no fatal
  }
  return [];
}

/** Reconstruye cues a partir del texto editado en el Textarea.
 *  Si el número de líneas coincide con los cues existentes, conserva los
 *  timestamps; en caso contrario los reparte uniformemente. */
function rebuildCues(
  text: string,
  existing: SubtitleCue[],
  clipDuration: number
): SubtitleCue[] {
  const lines = text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];

  if (existing.length === lines.length) {
    return lines.map((line, i) => ({
      start: existing[i].start,
      end: existing[i].end,
      text: line,
    }));
  }

  const dur = Math.max(0.5, clipDuration);
  const per = dur / lines.length;
  return lines.map((line, i) => ({
    start: i * per,
    end: (i + 1) * per,
    text: line,
  }));
}

/* ============================================================ */
/* Componente principal                                          */
/* ============================================================ */

export function EditorView() {
  const activeClipId = useAppStore((s) => s.activeClipId);
  const navigate = useAppStore((s) => s.navigate);
  const upsertClip = useAppStore((s) => s.upsertClip);

  // Carga inicial
  const [loading, setLoading] = useState(true);
  const [clip, setClip] = useState<Clip | null>(null);
  const [project, setProject] = useState<Project | null>(null);

  // Preview
  const clipURLRef = useRef<string | null>(null);
  const [clipURL, setClipURL] = useState<string | null>(null);
  const [clipSize, setClipSize] = useState(0);
  const [youtubeId, setYoutubeId] = useState<string | null>(null);

  // Re-render
  const [editing, setEditing] = useState(false);
  const [renderStage, setRenderStage] = useState<string>("loading");
  const [renderProgress, setRenderProgress] = useState(0);

  // Edición
  const [trimStart, setTrimStart] = useState(0);
  const [trimEnd, setTrimEnd] = useState(0);
  const [maxDuration, setMaxDuration] = useState(0);
  const [subtitleStyleId, setSubtitleStyleId] = useState("tiktok");
  const [showSubtitles, setShowSubtitles] = useState(true);
  const [subtitleText, setSubtitleText] = useState("");
  const [subtitleCues, setSubtitleCues] = useState<SubtitleCue[]>([]);
  const [cropMode, setCropMode] = useState<CropMode>("blur");
  const [quality, setQuality] = useState<Quality>("1080p");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [viralEffects, setViralEffects] = useState<any>(null);

  // Collapsible de subtítulos
  const [textOpen, setTextOpen] = useState(false);

  // ============ Carga inicial ============
  // Patrón async IIFE dentro de useEffect para evitar el lint
  // "react-hooks/set-state-in-effect" (setState va dentro de callbacks).
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      if (!activeClipId) {
        navigate("clips");
        return;
      }
      // Buscar clip en localStorage (vía getLocalClips filtered by id)
      const found =
        getLocalClips().find((c) => c.id === activeClipId) ?? null;
      if (!found) {
        if (!cancelled) {
          toast.error("No se encontró el clip.");
          navigate("clips");
        }
        return;
      }
      // Buscar proyecto padre
      const proj = getLocalProject(found.projectId);
      // Cargar blob del clip desde IndexedDB
      let blobUrl: string | null = null;
      let size = 0;

      // Detectar si es un clip de YouTube (modo fast)
      let ytId: string | null = null;
      if (proj?.analysisConfig) {
        try {
          const cfg = JSON.parse(proj.analysisConfig);
          ytId = cfg.youtubeId ?? null;
        } catch {
          // ignorar
        }
      }

      if (found.clipBlobId) {
        const clipBlob = await getClipBlob(found.clipBlobId);
        if (clipBlob) {
          size = clipBlob.size;
          blobUrl = URL.createObjectURL(clipBlob);
        }
      }
      if (cancelled) {
        if (blobUrl) URL.revokeObjectURL(blobUrl);
        return;
      }
      // Limpiar URL anterior y guardar la nueva
      if (clipURLRef.current) URL.revokeObjectURL(clipURLRef.current);
      clipURLRef.current = blobUrl;
      setClipURL(blobUrl);
      setClipSize(size);
      setYoutubeId(ytId);
      setClip(found);
      setProject(proj);

      // ---- Inicializar estado de edición ----
      // Subtítulos: si clip.subtitles existe, lo usamos; si no, generamos
      // cues a partir de la transcripción del proyecto con segmentsToCues.
      let cues = parseCues(found.subtitles);
      if (cues.length === 0 && proj?.transcript) {
        try {
          const tr = JSON.parse(proj.transcript);
          if (tr && Array.isArray(tr.segments)) {
            cues = segmentsToCues(
              tr.segments,
              found.startTime,
              found.endTime
            );
          }
        } catch {
          // no fatal: seguimos sin cues
        }
      }
      setSubtitleCues(cues);
      setSubtitleText(
        cues.length > 0
          ? cues.map((c) => c.text).join("\n")
          : found.transcript ?? ""
      );
      setShowSubtitles(cues.length > 0 || (found.transcript ?? "").length > 0);

      // Recorte
      setTrimStart(found.startTime);
      setTrimEnd(found.endTime);
      setMaxDuration(proj?.duration ?? found.endTime);

      // Edit config persistida
      let ec: {
        subtitleStyleId?: string;
        cropMode?: CropMode;
        quality?: Quality;
      } = {};
      try {
        ec = found.editConfig ? JSON.parse(found.editConfig) : {};
      } catch {
        ec = {};
      }
      setSubtitleStyleId(ec.subtitleStyleId ?? "tiktok");
      setCropMode(ec.cropMode ?? "blur");
      setQuality(ec.quality ?? "1080p");

      // Cargar efectos virales si existen
      if (found.editConfig) {
        try {
          const parsed = JSON.parse(found.editConfig);
          if (parsed.effects) {
            setViralEffects(parsed);
          }
        } catch {
          // no fatal
        }
      }

      // Metadatos
      setTitle(found.description || `Clip ${Math.round(found.startTime)}s`);
      setDescription(found.reason ?? "");

      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [activeClipId, navigate]);

  // ============ Cleanup al desmontar ============
  useEffect(() => {
    return () => {
      if (clipURLRef.current) {
        URL.revokeObjectURL(clipURLRef.current);
        clipURLRef.current = null;
      }
    };
  }, []);

  // ============ Derivados ============
  const selectedStyle: SubtitleStyle | undefined = useMemo(
    () => SUBTITLE_STYLES.find((s) => s.id === subtitleStyleId),
    [subtitleStyleId]
  );

  const currentCategory = clip
    ? (MOMENT_CATEGORIES[clip.category] ?? MOMENT_CATEGORIES.general)
    : MOMENT_CATEGORIES.general;

  // ============ Re-render (ffmpeg.wasm) ============
  const doRender = async (opts: {
    srtContent?: string | null;
    cropMode?: CropMode;
    quality?: Quality;
    trimStart?: number;
    trimEnd?: number;
    subtitleStyle?: SubtitleStyle;
    showSubtitles?: boolean;
  }) => {
    if (!clip) return;
    if (!project) {
      toast.error("No se encontró el proyecto original.");
      return;
    }
    if (!project.videoBlobId) {
      toast.error("El vídeo original no está disponible para re-renderizar.");
      return;
    }

    setEditing(true);
    setRenderProgress(0);
    setRenderStage("loading");
    try {
      // 1. Cargar motor ffmpeg.wasm
      setRenderStage("loading");
      await loadFFmpeg();

      // 2. Cargar vídeo fuente desde IndexedDB
      const sourceBlob = await getVideoBlob(project.videoBlobId);
      if (!sourceBlob) {
        throw new Error("No se pudo cargar el vídeo original desde IndexedDB.");
      }

      const start = opts.trimStart ?? trimStart;
      const end = opts.trimEnd ?? trimEnd;
      const wantSubs = opts.showSubtitles ?? showSubtitles;

      // 3. Construir contenido de subtítulos (ASS)
      let subContent: string | null = null;
      if (wantSubs) {
        const style = opts.subtitleStyle ?? selectedStyle;
        if (style) {
          const cues = rebuildCues(
            subtitleText,
            subtitleCues,
            Math.max(1, end - start)
          );
          if (cues.length > 0) {
            // Generamos ASS con el estilo seleccionado (incluye karaoke \k
            // cuando el estilo lo soporta y los cues conservan words[]).
            subContent = cuesToASS(cues, style);
          }
        }
      }

      // 4. Modo de crop (renderFullClip sólo soporta "center" | "blur")
      const cm: "center" | "blur" =
        (opts.cropMode ?? cropMode) === "center" ? "center" : "blur";
      const q = opts.quality ?? quality;

      // 5. Llamada a renderFullClip con callback de progreso
      const result = await renderFullClip(sourceBlob, {
        start,
        end,
        srtContent: subContent,
        subtitleStyle: selectedStyle
          ? {
              fontSize: selectedStyle.fontSize,
              primaryColor: selectedStyle.primaryColor,
              outlineColor: selectedStyle.outlineColor,
              backColor: selectedStyle.backColor,
              fontName: selectedStyle.fontName,
              bold: selectedStyle.bold,
              marginV: selectedStyle.marginV,
              alignment: selectedStyle.alignment,
            }
          : undefined,
        cropMode: cm,
        onProgress: (stage, ratio) => {
          setRenderStage(stage);
          setRenderProgress(Math.max(0, Math.min(100, Math.round(ratio * 100))));
        },
      });

      if (!result) {
        throw new Error("ffmpeg no pudo generar el clip.");
      }

      // 6. Guardar nuevo blob en IndexedDB (mismo clipBlobId)
      const clipBlobId = clip.clipBlobId ?? `clipblob_${clip.id}`;
      await saveClipBlob(clipBlobId, result.clipBlob);

      // 7. Actualizar objectURL de la vista previa (revocar la anterior)
      if (clipURLRef.current) URL.revokeObjectURL(clipURLRef.current);
      const newUrl = URL.createObjectURL(result.clipBlob);
      clipURLRef.current = newUrl;
      setClipURL(newUrl);
      setClipSize(result.clipBlob.size);

      // 8. Actualizar metadatos del clip
      // renderFullClip produce siempre 1080x1920; la resolución final
      // se registra según la calidad seleccionada para futuras versiones.
      const newDuration = Math.max(0.5, end - start);
      const resolutionLabel = q === "1080p" ? "1080x1920" : "720x1280";
      const patch: Partial<Clip> = {
        startTime: start,
        endTime: end,
        duration: newDuration,
        clipBlobId,
        status: "edited",
        aspectRatio: "9:16",
        resolution: resolutionLabel,
        editConfig: JSON.stringify({
          subtitleStyleId,
          cropMode: opts.cropMode ?? cropMode,
          quality: q,
          updatedAt: new Date().toISOString(),
        }),
        updatedAt: new Date().toISOString(),
      };
      updateLocalClip(clip.id, patch);
      const updated: Clip = { ...clip, ...patch } as Clip;
      setClip(updated);
      upsertClip(updated);

      // Sincronizar cues locales con el nuevo rango (si se recortó)
      if (start !== clip.startTime || end !== clip.endTime) {
        const resized = subtitleCues.map((c) => ({
          ...c,
          start: Math.min(c.start, newDuration),
          end: Math.min(c.end, newDuration),
        }));
        setSubtitleCues(resized);
      }

      toast.success("Clip re-renderizado correctamente.");
    } catch (err) {
      console.error("render error:", err);
      toast.error(
        "No se pudo re-renderizar el clip. " +
          (err instanceof Error ? err.message : "")
      );
    } finally {
      setEditing(false);
      setRenderProgress(0);
      setRenderStage("loading");
    }
  };

  // ============ Handlers ============
  const handleApplyTrim = () => {
    if (trimEnd - trimStart < 1) {
      toast.error("El recorte debe durar al menos 1 segundo.");
      return;
    }
    void doRender({ trimStart, trimEnd });
  };

  const handleApplySubtitles = () => {
    if (!selectedStyle) {
      toast.error("Selecciona un estilo de subtítulos.");
      return;
    }
    void doRender({ subtitleStyle: selectedStyle, showSubtitles });
  };

  const handleApplyCrop = () => {
    if (cropMode === "original") {
      toast.error(
        "El modo Original no genera un clip vertical. Elige Fondo difuminado o Recorte centrado."
      );
      return;
    }
    void doRender({ cropMode, quality });
  };

  const handleRerenderFromSource = () => {
    void doRender({});
  };

  const handleDownload = async () => {
    if (!clip || !clip.clipBlobId) return;
    const blob = await getClipBlob(clip.clipBlobId);
    if (!blob) {
      toast.error("No se encontró el archivo del clip.");
      return;
    }
    const filename = safeFilename(title || clip.description || "clip");
    downloadBlob(blob, filename);
    toast.success("Descarga iniciada.");
  };

  const handleSaveMetadata = () => {
    if (!clip) return;
    const patch: Partial<Clip> = {
      description: title,
      reason: description,
      updatedAt: new Date().toISOString(),
    };
    updateLocalClip(clip.id, patch);
    const updated: Clip = { ...clip, ...patch } as Clip;
    setClip(updated);
    upsertClip(updated);
    toast.success("Cambios guardados.");
  };

  /* ============ Render ============ */
  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="h-10 w-10 animate-spin text-violet-400" />
          <p className="text-sm text-muted-foreground">Cargando editor...</p>
        </div>
      </div>
    );
  }

  if (!clip) {
    return (
      <EmptyState
        icon={Scissors}
        title="No hay clip seleccionado"
        description="Vuelve a la lista de clips para elegir uno y editarlo."
        action={
          <Button onClick={() => navigate("clips")} variant="default">
            <ArrowLeft className="h-4 w-4" />
            Volver a clips
          </Button>
        }
      />
    );
  }

  return (
    <div className="space-y-4">
      {/* Top bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => navigate("clips", { projectId: clip.projectId })}
        >
          <ArrowLeft className="h-4 w-4" />
          Volver
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={handleSaveMetadata}
          disabled={editing}
        >
          <Save className="h-4 w-4" />
          Guardar cambios
        </Button>
      </div>

      {/* Layout principal */}
      <div className="grid gap-4 lg:grid-cols-5">
        {/* IZQUIERDA: vista previa vertical */}
        <div className="space-y-4 lg:col-span-3">
          <Card className="border-border bg-card/50 rounded-xl">
            <CardContent className="p-4">
              <div className="relative mx-auto aspect-[9/16] max-h-[80vh] w-full max-w-[420px] overflow-hidden rounded-xl bg-black">
                {/* Contenedor con efectos de zoom/shake para YouTube */}
                {clipURL ? (
                  <video
                    src={clipURL}
                    controls
                    loop
                    playsInline
                    className="h-full w-full object-contain"
                  />
                ) : youtubeId && clip ? (
                  <div
                    className="h-full w-full transition-transform duration-300"
                    style={{
                      transform: viralEffects?.effects?.some((e: any) => e.type === "zoom-punch-in")
                        ? "scale(1.15)"
                        : viralEffects?.effects?.some((e: any) => e.type === "zoom-shake")
                          ? "scale(1.2)"
                          : "scale(1)",
                      animation: viralEffects?.effects?.some((e: any) => e.type === "zoom-shake")
                        ? "shake 0.3s infinite"
                        : "none",
                    }}
                  >
                    <iframe
                      src={`https://www.youtube-nocookie.com/embed/${youtubeId}?start=${Math.floor(clip.startTime)}&end=${Math.ceil(clip.endTime)}&rel=0&modestbranding=1&playsinline=1&autoplay=0&controls=1`}
                      title="Previsualización del clip"
                      className="absolute inset-0 h-full w-full"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                    />
                  </div>
                ) : (
                  <div className="flex h-full w-full items-center justify-center">
                    <div className="text-center text-muted-foreground">
                      <Film className="mx-auto h-10 w-10 opacity-40" />
                      <p className="mt-2 text-sm">Vídeo no disponible</p>
                      <p className="mt-1 text-xs">
                        Re-procesa el clip para generarlo.
                      </p>
                    </div>
                  </div>
                )}
                {/* Overlay superior: puntuación + categoría */}
                <div className="pointer-events-none absolute left-3 top-3 flex items-center gap-2">
                  <ViralScoreBadge score={clip.viralScore} size="md" />
                  <Badge
                    className={cn(
                      "border backdrop-blur",
                      getCategoryBadgeClass(currentCategory.color)
                    )}
                  >
                    {currentCategory.label}
                  </Badge>
                </div>

                {/* Overlay de efectos virales */}
                {viralEffects && viralEffects.effects && (
                  <div className="pointer-events-none absolute inset-0 z-10">
                    {/* Flash de color */}
                    {viralEffects.effects
                      .filter((e: any) => e.type === "color-flash")
                      .map((e: any, idx: number) => (
                        <div
                          key={`flash-${idx}`}
                          className="absolute inset-0 animate-color-flash"
                          style={{ backgroundColor: e.data?.color || "#FF4500" }}
                        />
                      ))}

                    {/* Hook text en la parte superior */}
                    {viralEffects.effects
                      .filter((e: any) => e.type === "hook-text")
                      .map((e: any, idx: number) => (
                        <div
                          key={`hook-${idx}`}
                          className="absolute left-1/2 top-[12%] -translate-x-1/2 animate-pop-in"
                        >
                          <span
                            className="rounded-lg bg-red-600 px-3 py-1.5 text-base font-black uppercase tracking-wide text-white shadow-lg"
                            style={{ textShadow: "2px 2px 4px rgba(0,0,0,0.8)" }}
                          >
                            {e.data?.text}
                          </span>
                        </div>
                      ))}

                    {/* Subtítulos animados (overlay estilo TikTok) */}
                    {viralEffects.effects
                      .filter((e: any) => e.type === "subtitle-highlight")
                      .map((e: any, idx: number) => {
                        const subStyle = viralEffects.subtitleStyle || {};
                        const pos = subStyle.position === "bottom" ? "bottom-[15%]" : subStyle.position === "top" ? "top-[25%]" : "top-[45%]";
                        return (
                          <div
                            key={`sub-${idx}`}
                            className={`absolute left-1/2 -translate-x-1/2 ${pos} w-[90%] text-center`}
                          >
                            <span
                              className="inline-block rounded-md bg-black/70 px-3 py-1.5 font-bold uppercase text-white"
                              style={{
                                fontSize: `${subStyle.fontSize ? subStyle.fontSize / 2 : 22}px`,
                                fontWeight: subStyle.fontWeight || 800,
                                textShadow: "2px 2px 4px rgba(0,0,0,0.9)",
                              }}
                            >
                              {clip?.description || "Momento viral"}
                            </span>
                          </div>
                        );
                      })}

                    {/* Emoji pop */}
                    {viralEffects.effects
                      .filter((e: any) => e.type === "emoji-pop")
                      .map((e: any, idx: number) => (
                        <div
                          key={`emoji-${idx}`}
                          className="absolute bottom-[25%] right-[12%] text-5xl animate-bounce"
                          style={{ filter: "drop-shadow(2px 2px 4px rgba(0,0,0,0.5))" }}
                        >
                          {e.data?.emoji}
                        </div>
                      ))}

                    {/* Bounce text */}
                    {viralEffects.effects
                      .filter((e: any) => e.type === "bounce-text")
                      .map((e: any, idx: number) => (
                        <div
                          key={`bounce-${idx}`}
                          className="absolute left-1/2 top-[35%] -translate-x-1/2 animate-bounce"
                        >
                          <span className="rounded-lg bg-violet-600 px-3 py-1.5 text-sm font-bold text-white shadow-lg">
                            {e.data?.text}
                          </span>
                        </div>
                      ))}

                    {/* Barra de progreso de retención */}
                    {viralEffects.effects
                      .filter((e: any) => e.type === "progress-bar")
                      .map((e: any, idx: number) => (
                        <div
                          key={`prog-${idx}`}
                          className="absolute bottom-0 left-0 right-0 h-1.5 bg-black/50"
                        >
                          <div className="h-full bg-gradient-to-r from-violet-500 to-blue-500" style={{ width: "35%" }} />
                        </div>
                      ))}

                    {/* Indicadores de efectos activos */}
                    <div className="absolute bottom-2 left-2 flex gap-1">
                      {viralEffects.effects.some((e: any) => e.type === "zoom-punch-in") && (
                        <span className="rounded bg-violet-600/90 px-1.5 py-0.5 text-[9px] font-bold text-white">ZOOM</span>
                      )}
                      {viralEffects.effects.some((e: any) => e.type === "zoom-shake") && (
                        <span className="rounded bg-red-600/90 px-1.5 py-0.5 text-[9px] font-bold text-white">SHAKE</span>
                      )}
                      {viralEffects.effects.some((e: any) => e.type === "subtitle-highlight") && (
                        <span className="rounded bg-blue-600/90 px-1.5 py-0.5 text-[9px] font-bold text-white">SUBS</span>
                      )}
                      {viralEffects.effects.some((e: any) => e.type === "color-flash") && (
                        <span className="rounded bg-orange-600/90 px-1.5 py-0.5 text-[9px] font-bold text-white">FLASH</span>
                      )}
                      {viralEffects.effects.some((e: any) => e.type === "speed-ramp") && (
                        <span className="rounded bg-green-600/90 px-1.5 py-0.5 text-[9px] font-bold text-white">SPEED</span>
                      )}
                      {viralEffects.effects.some((e: any) => e.type === "freeze-zoom") && (
                        <span className="rounded bg-cyan-600/90 px-1.5 py-0.5 text-[9px] font-bold text-white">FREEZE</span>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Título / descripción / metadatos */}
          <Card className="border-border bg-card/50 rounded-xl">
            <CardContent className="space-y-3 p-4">
              <div>
                <Label htmlFor="clip-title" className="sr-only">
                  Título
                </Label>
                <Input
                  id="clip-title"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Título del clip"
                  className="border-0 bg-transparent px-0 text-lg font-semibold shadow-none focus-visible:ring-0"
                />
              </div>
              <div>
                <Label htmlFor="clip-description" className="sr-only">
                  Descripción
                </Label>
                <Textarea
                  id="clip-description"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Añade una descripción o nota..."
                  className="min-h-20 resize-none border-0 bg-transparent px-0 text-sm text-muted-foreground shadow-none focus-visible:ring-0"
                />
              </div>
              <Separator />
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  <Film className="h-3.5 w-3.5" />
                  {formatDuration(clip.duration)}
                </span>
                <span>{clip.resolution}</span>
                <span>{clip.aspectRatio}</span>
                <span>{currentCategory.label}</span>
                <span>{formatBytes(clipSize)}</span>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* DERECHA: tabs de edición */}
        <div className="lg:col-span-2">
          <Tabs defaultValue="trim" className="w-full">
            <TabsList className="grid w-full grid-cols-4">
              <TabsTrigger value="trim" className="text-xs">
                <Scissors className="h-4 w-4" />
                <span className="hidden sm:inline">Recorte</span>
              </TabsTrigger>
              <TabsTrigger value="subs" className="text-xs">
                <SubtitlesIcon className="h-4 w-4" />
                <span className="hidden sm:inline">Subtítulos</span>
              </TabsTrigger>
              <TabsTrigger value="crop" className="text-xs">
                <Crop className="h-4 w-4" />
                <span className="hidden sm:inline">Encuadre</span>
              </TabsTrigger>
              <TabsTrigger value="export" className="text-xs">
                <Download className="h-4 w-4" />
                <span className="hidden sm:inline">Exportar</span>
              </TabsTrigger>
            </TabsList>

            {/* ---------- Tab Recorte ---------- */}
            <TabsContent value="trim" className="mt-3">
              <Card className="border-border bg-card/50 rounded-xl">
                <CardContent className="space-y-4 p-4">
                  <div>
                    <Label className="text-sm font-medium">
                      Recorte del clip
                    </Label>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Ajusta el inicio y el fin. Puedes extender el clip hasta
                      la duración total del vídeo original.
                    </p>
                  </div>
                  <div className="space-y-4">
                    <div>
                      <div className="mb-1 flex items-center justify-between text-xs">
                        <span className="text-muted-foreground">Inicio</span>
                        <span className="font-mono text-foreground">
                          {formatDuration(trimStart)}
                        </span>
                      </div>
                      <Slider
                        min={0}
                        max={Math.max(1, maxDuration)}
                        step={0.5}
                        value={[trimStart]}
                        onValueChange={(v) => {
                          const nv = v[0] ?? 0;
                          if (nv < trimEnd - 0.5) setTrimStart(nv);
                        }}
                      />
                    </div>
                    <div>
                      <div className="mb-1 flex items-center justify-between text-xs">
                        <span className="text-muted-foreground">Fin</span>
                        <span className="font-mono text-foreground">
                          {formatDuration(trimEnd)}
                        </span>
                      </div>
                      <Slider
                        min={0}
                        max={Math.max(1, maxDuration)}
                        step={0.5}
                        value={[trimEnd]}
                        onValueChange={(v) => {
                          const nv = v[0] ?? 0;
                          if (nv > trimStart + 0.5) setTrimEnd(nv);
                        }}
                      />
                    </div>
                    <div className="flex items-center justify-between rounded-lg border border-border bg-muted/30 px-3 py-2 text-xs">
                      <span className="text-muted-foreground">
                        Duración resultante
                      </span>
                      <span className="font-mono font-semibold text-foreground">
                        {formatDuration(Math.max(0, trimEnd - trimStart))}
                      </span>
                    </div>
                  </div>
                  <Button
                    onClick={handleApplyTrim}
                    disabled={editing}
                    className="w-full bg-gradient-to-r from-violet-600 to-blue-600 text-white hover:from-violet-500 hover:to-blue-500"
                  >
                    <Scissors className="h-4 w-4" />
                    Aplicar recorte
                  </Button>
                  {!project?.videoBlobId && (
                    <p className="flex items-start gap-1.5 text-xs text-amber-400">
                      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      El vídeo original no está disponible: el recorte necesita
                      la fuente para re-renderizar.
                    </p>
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            {/* ---------- Tab Subtítulos ---------- */}
            <TabsContent value="subs" className="mt-3">
              <Card className="border-border bg-card/50 rounded-xl">
                <CardContent className="space-y-4 p-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <Label className="text-sm font-medium">
                        Mostrar subtítulos
                      </Label>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {subtitleCues.length > 0
                          ? `${subtitleCues.length} cues disponibles`
                          : "Sin cues disponibles"}
                      </p>
                    </div>
                    <Switch
                      checked={showSubtitles}
                      onCheckedChange={setShowSubtitles}
                    />
                  </div>

                  <Separator />

                  <div>
                    <Label className="text-sm font-medium">Estilo</Label>
                    <p className="mt-0.5 mb-2 text-xs text-muted-foreground">
                      Elige cómo se verán los subtítulos quemados.
                    </p>
                    <div className="grid gap-2">
                      {SUBTITLE_STYLES.map((style) => {
                        const active = style.id === subtitleStyleId;
                        const previewColor = assColorToCss(style.primaryColor);
                        const outlineColor = assColorToCss(
                          style.outlineColor
                        );
                        return (
                          <button
                            key={style.id}
                            type="button"
                            onClick={() => setSubtitleStyleId(style.id)}
                            className={cn(
                              "flex items-center justify-between rounded-lg border px-3 py-2 text-left transition-colors",
                              active
                                ? "border-violet-500/50 bg-violet-500/10"
                                : "border-border bg-muted/20 hover:bg-muted/40"
                            )}
                            aria-pressed={active}
                          >
                            <div className="min-w-0">
                              <p className="text-sm font-medium text-foreground">
                                {style.label}
                              </p>
                              <p className="truncate text-xs text-muted-foreground">
                                {style.karaoke ? "Karaoke" : "Estático"} ·{" "}
                                {style.fontName}
                              </p>
                            </div>
                            <span
                              className="ml-2 shrink-0 rounded px-2 py-1 text-xs font-bold"
                              style={{
                                color: previewColor,
                                background: "rgba(0,0,0,0.65)",
                                textShadow: `1px 1px 0 ${outlineColor}, -1px -1px 0 ${outlineColor}`,
                              }}
                            >
                              {style.uppercase ? "Aa EJEMPLO" : "Aa ejemplo"}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <Separator />

                  <Collapsible open={textOpen} onOpenChange={setTextOpen}>
                    <CollapsibleTrigger asChild>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="w-full justify-between"
                      >
                        <span className="flex items-center gap-2">
                          <TypeIcon className="h-4 w-4" />
                          Editar texto
                        </span>
                        <ChevronDown
                          className={cn(
                            "h-4 w-4 transition-transform",
                            textOpen && "rotate-180"
                          )}
                        />
                      </Button>
                    </CollapsibleTrigger>
                    <CollapsibleContent className="mt-2">
                      <Textarea
                        value={subtitleText}
                        onChange={(e) => setSubtitleText(e.target.value)}
                        placeholder="Una línea por subtítulo..."
                        className="min-h-32 resize-y text-sm"
                      />
                      <p className="mt-1 text-xs text-muted-foreground">
                        Si el número de líneas coincide con los cues actuales,
                        se conservarán los tiempos.
                      </p>
                    </CollapsibleContent>
                  </Collapsible>

                  <Button
                    onClick={handleApplySubtitles}
                    disabled={editing || !showSubtitles}
                    className="w-full bg-gradient-to-r from-violet-600 to-blue-600 text-white hover:from-violet-500 hover:to-blue-500"
                  >
                    <SubtitlesIcon className="h-4 w-4" />
                    Aplicar estilo
                  </Button>
                </CardContent>
              </Card>
            </TabsContent>

            {/* ---------- Tab Encuadre ---------- */}
            <TabsContent value="crop" className="mt-3">
              <Card className="border-border bg-card/50 rounded-xl">
                <CardContent className="space-y-4 p-4">
                  <div>
                    <Label className="text-sm font-medium">
                      Modo de encuadre
                    </Label>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Cómo se adapta el vídeo al formato vertical 9:16.
                    </p>
                  </div>
                  <div className="grid gap-2">
                    {CROP_MODES.map((mode) => {
                      const active = mode.value === cropMode;
                      return (
                        <button
                          key={mode.value}
                          type="button"
                          onClick={() => setCropMode(mode.value)}
                          className={cn(
                            "rounded-lg border p-3 text-left transition-colors",
                            active
                              ? "border-violet-500/50 bg-violet-500/10"
                              : "border-border bg-muted/20 hover:bg-muted/40"
                          )}
                          aria-pressed={active}
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-sm font-medium text-foreground">
                              {mode.label}
                            </span>
                            {mode.recommended && (
                              <Badge className="border-emerald-500/30 bg-emerald-500/15 text-emerald-400">
                                Recomendado
                              </Badge>
                            )}
                          </div>
                          <p className="mt-1 text-xs text-muted-foreground">
                            {mode.description}
                          </p>
                        </button>
                      );
                    })}
                  </div>

                  <Separator />

                  <div>
                    <Label className="text-sm font-medium">Calidad</Label>
                    <RadioGroup
                      value={quality}
                      onValueChange={(v) => setQuality(v as Quality)}
                      className="mt-2 grid grid-cols-2 gap-2"
                    >
                      {QUALITY_OPTIONS.map((q) => (
                        <Label
                          key={q.value}
                          className={cn(
                            "flex cursor-pointer items-start gap-2 rounded-lg border p-3 transition-colors",
                            quality === q.value
                              ? "border-violet-500/50 bg-violet-500/10"
                              : "border-border bg-muted/20 hover:bg-muted/40"
                          )}
                        >
                          <RadioGroupItem
                            value={q.value}
                            className="mt-0.5"
                          />
                          <div>
                            <p className="text-sm font-medium text-foreground">
                              {q.label}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {q.sub}
                            </p>
                          </div>
                        </Label>
                      ))}
                    </RadioGroup>
                  </div>

                  <Button
                    onClick={handleApplyCrop}
                    disabled={editing || cropMode === "original"}
                    className="w-full bg-gradient-to-r from-violet-600 to-blue-600 text-white hover:from-violet-500 hover:to-blue-500"
                  >
                    <Crop className="h-4 w-4" />
                    Aplicar encuadre
                  </Button>
                  {cropMode === "original" && (
                    <p className="flex items-start gap-1.5 text-xs text-amber-400">
                      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      El modo Original no produce un clip vertical. Selecciona
                      otro modo para re-renderizar.
                    </p>
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            {/* ---------- Tab Exportar ---------- */}
            <TabsContent value="export" className="mt-3">
              <Card className="border-border bg-card/50 rounded-xl">
                <CardContent className="space-y-4 p-4">
                  <div>
                    <Label className="text-sm font-medium">
                      Archivo actual
                    </Label>
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                      <span className="flex items-center gap-1.5">
                        <Film className="h-3.5 w-3.5" />
                        {clip.resolution}
                      </span>
                      <span>{clip.aspectRatio}</span>
                      <span>{formatBytes(clipSize)}</span>
                    </div>
                  </div>

                  <Button
                    onClick={handleDownload}
                    disabled={editing || !clipURL}
                    size="lg"
                    className="w-full bg-gradient-to-r from-violet-600 to-blue-600 text-white hover:from-violet-500 hover:to-blue-500"
                  >
                    <Download className="h-5 w-5" />
                    Descargar MP4
                  </Button>

                  <Separator />

                  <div>
                    <Label className="text-sm font-medium">
                      Volver a procesar
                    </Label>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Regenera el clip desde el vídeo original con la
                      configuración actual (recorte, subtítulos y encuadre).
                    </p>
                  </div>
                  <Button
                    onClick={handleRerenderFromSource}
                    disabled={editing || !project?.videoBlobId}
                    variant="outline"
                    className="w-full"
                  >
                    <RotateCcw className="h-4 w-4" />
                    Volver a procesar desde el original
                  </Button>
                  {!project?.videoBlobId && (
                    <p className="flex items-start gap-1.5 text-xs text-amber-400">
                      <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      El vídeo original no está disponible. Esta función
                      requiere el archivo fuente importado.
                    </p>
                  )}

                  <Separator />

                  <div className="flex items-start gap-2 rounded-lg border border-border bg-muted/20 px-3 py-2 text-xs text-muted-foreground">
                    <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-violet-400" />
                    <span>
                      Todo el procesamiento se realiza en tu navegador con
                      ffmpeg.wasm. La primera renderización puede tardar unos
                      segundos mientras se carga el motor.
                    </span>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </div>
      </div>

      {/* ============ Overlay de progreso de render ============ */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-xl border border-border bg-card p-6 shadow-xl">
            <div className="flex items-center gap-3">
              <Loader2 className="h-6 w-6 animate-spin text-violet-400" />
              <div className="min-w-0">
                <p className="text-base font-semibold text-foreground">
                  Procesando clip
                </p>
                <p className="truncate text-sm text-muted-foreground">
                  {STAGE_LABELS[renderStage] ?? "Procesando..."}
                </p>
              </div>
            </div>
            <div className="mt-4 space-y-2">
              <Progress value={renderProgress} className="h-2" />
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-violet-400" />
                  ffmpeg.wasm
                </span>
                <span className="font-mono">{renderProgress}%</span>
              </div>
            </div>
            <p className="mt-3 text-center text-xs text-muted-foreground">
              No cierres esta pestaña mientras se procesa.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
