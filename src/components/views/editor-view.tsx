"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  ArrowLeft,
  Scissors,
  Play,
  Pause,
  SkipBack,
  Plus,
  Minus,
  Trash2,
  Type as TypeIcon,
  Subtitles,
  Frame,
  AudioLines,
  Download,
  Save,
  Info,
} from "lucide-react";

import { useAppStore } from "@/lib/store";
import { useAllClips, useProjects } from "@/hooks/use-projects";
import { cn } from "@/lib/utils";
import { formatDuration } from "@/lib/format";
import { MOMENT_CATEGORIES, type Clip, type SubtitleCue } from "@/lib/types";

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
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { EmptyState, ViralScoreBadge } from "@/components/shared";
import { toast } from "@/components/ui/sonner";

/* ============================================================ */
/* Constantes                                                   */
/* ============================================================ */

const SUBTITLE_STYLES = [
  { value: "tiktok", label: "TikTok (negrita, resaltado)" },
  { value: "minimal", label: "Minimalista" },
  { value: "italic", label: "Cursiva elegante" },
  { value: "neon", label: "Neón" },
  { value: "solid", label: "Caja sólida" },
];

const SUBTITLE_COLORS = [
  { value: "white", className: "bg-white", ring: "ring-white" },
  { value: "yellow", className: "bg-yellow-400", ring: "ring-yellow-400" },
  { value: "violet", className: "bg-violet-500", ring: "ring-violet-500" },
  { value: "emerald", className: "bg-emerald-500", ring: "ring-emerald-500" },
  { value: "sky", className: "bg-sky-500", ring: "ring-sky-500" },
  { value: "rose", className: "bg-rose-500", ring: "ring-rose-500" },
];

const TRACKING_MODES = [
  { value: "auto-face", label: "Automático (rostro)" },
  { value: "center", label: "Centrado" },
  { value: "action", label: "Seguir acción" },
  { value: "manual", label: "Manual" },
];

const TITLE_STYLES = [
  { value: "bold", label: "Negrita grande" },
  { value: "outline", label: "Contorno" },
  { value: "neon", label: "Neón" },
  { value: "minimal", label: "Minimalista" },
];

const EXPORT_RESOLUTIONS = [
  { value: "1080x1920", label: "1080x1920 (Full HD vertical)" },
  { value: "720x1280", label: "720x1280 (HD vertical)" },
  { value: "480x854", label: "480x854 (SD vertical)" },
];

const EXPORT_FORMATS = [{ value: "mp4-h264", label: "MP4 (H.264)" }];

/* ============================================================ */
/* Helpers                                                      */
/* ============================================================ */

/** Genera cues de subtítulos simulados a partir del transcript del clip. */
function generateMockCues(clip: Clip): SubtitleCue[] {
  const transcript = (clip.transcript ?? "").trim();
  let sentences: string[] = [];
  if (transcript) {
    sentences = transcript
      .split(/(?<=[.!?…])\s+|\n+/u)
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
  }
  // Si no hay suficientes frases, generamos textos de relleno.
  if (sentences.length < 3) {
    const filler = [
      "Esto es un momento clave del clip.",
      "Aquí la conversación se vuelve interesante.",
      "La audiencia reaccionará a esta parte.",
      "Buena oportunidad para resaltar el subtítulo.",
      "Cierre con gancho para compartir.",
    ];
    while (sentences.length < 4) {
      sentences.push(filler[sentences.length % filler.length]);
    }
  }
  const cues = sentences.slice(0, 5);
  const total = clip.duration > 0 ? clip.duration : 10;
  const segment = total / cues.length;
  return cues.map((text, i) => ({
    start: +(i * segment).toFixed(2),
    end: +((i + 1) * segment).toFixed(2),
    text,
  }));
}

/** Normaliza el aspect ratio del clip a uno de los valores del RadioGroup. */
function normalizeAspect(aspect: string): "9:16" | "1:1" | "16:9" {
  if (aspect === "1:1") return "1:1";
  if (aspect === "16:9") return "16:9";
  return "9:16";
}

/** Clases tailwind para el badge de categoría del clip. */
function categoryColorClass(color: string): string {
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

function clamp(n: number, min: number, max: number): number {
  return Math.min(Math.max(n, min), max);
}

/* ============================================================ */
/* Componente principal                                         */
/* ============================================================ */

export function EditorView() {
  // --- Store ---
  const activeClipId = useAppStore((s) => s.activeClipId);
  const clips = useAppStore((s) => s.clips);
  const projects = useAppStore((s) => s.projects);
  const navigate = useAppStore((s) => s.navigate);
  const upsertClip = useAppStore((s) => s.upsertClip);

  // Cargar datos siempre (por si se accede directamente al editor)
  useAllClips();
  useProjects();

  const clip = useMemo(
    () => clips.find((c) => c.id === activeClipId) ?? null,
    [clips, activeClipId]
  );

  // Proyecto asociado al clip (para acceder al vídeo fuente)
  const project = useMemo(
    () => (clip ? projects.find((p) => p.id === clip.projectId) ?? null : null),
    [clip, projects]
  );
  // Detectar si el proyecto es de YouTube (modo embed)
  const youtubeId = useMemo(() => {
    if (!project?.analysisConfig) return null;
    try {
      return JSON.parse(project.analysisConfig).youtubeId ?? null;
    } catch {
      return null;
    }
  }, [project?.analysisConfig]);

  // Prioridad 1: clip ya recortado (outputFile en storage/clips).
  // Prioridad 2: vídeo fuente del proyecto.
  // Prioridad 3: YouTube embed (si el proyecto es de YouTube)
  const videoSrc = clip?.outputFile
    ? `/api/files/${encodeURIComponent(clip.outputFile)}?type=video&clips=1`
    : project?.sourceFile
      ? `/api/files/${encodeURIComponent(project.sourceFile)}?type=video`
      : null;
  // Si usamos el clip recortado, no hay offset de startTime
  const useCutClip = Boolean(clip?.outputFile);
  // Si es YouTube, usar embed en lugar de vídeo local
  const useYouTube = !videoSrc && Boolean(youtubeId);

  // --- Estado local del editor ---
  const [playing, setPlaying] = useState(false);
  const [playhead, setPlayhead] = useState(0); // 0..100
  const [trimStart, setTrimStart] = useState(0);
  const [trimEnd, setTrimEnd] = useState(0);

  const [showSubtitles, setShowSubtitles] = useState(true);
  const [subtitleStyle, setSubtitleStyle] = useState("tiktok");
  const [subtitleColor, setSubtitleColor] = useState("white");
  const [subtitleSize, setSubtitleSize] = useState(28);
  const [subtitlePosition, setSubtitlePosition] = useState("inferior");

  const [aspectRatio, setAspectRatio] = useState<"9:16" | "1:1" | "16:9">(
    "9:16"
  );
  const [trackingMode, setTrackingMode] = useState("auto-face");
  const [posX, setPosX] = useState(50);
  const [posY, setPosY] = useState(50);
  const [zoom, setZoom] = useState(100);

  const [clipTitle, setClipTitle] = useState("");
  const [overlayText, setOverlayText] = useState("");
  const [titlePosition, setTitlePosition] = useState("inferior");
  const [titleStyle, setTitleStyle] = useState("bold");

  const [volume, setVolume] = useState(80);
  const [boostVoice, setBoostVoice] = useState(false);
  const [bgMusic, setBgMusic] = useState(false);
  const [reduceNoise, setReduceNoise] = useState(false);

  const [exportResolution, setExportResolution] = useState("1080x1920");
  const [exportFormat] = useState("mp4-h264");
  const [exportQuality, setExportQuality] = useState(23);
  // FASE 4/5: estado de renderizado con subtítulos
  const [rendering, setRendering] = useState(false);

  // Cues editables localmente
  const [cues, setCues] = useState<SubtitleCue[]>([]);

  // Ref para leer el playhead actual dentro del intervalo sin reiniciarlo.
  const playheadRef = useRef(0);
  useEffect(() => {
    playheadRef.current = playhead;
  }, [playhead]);

  // Ref al elemento de vídeo real (si existe)
  const videoRef = useRef<HTMLVideoElement>(null);

  // Callback ref: se ejecuta cuando el <video> se monta en el DOM
  // Forzamos muted=false aquí porque React no maneja bien el atributo muted vía JSX
  const videoCallbackRef = useCallback((v: HTMLVideoElement | null) => {
    videoRef.current = v;
    if (v) {
      v.muted = false;
      // Doble verificación tras un tick (algunos navegadores resetean muted)
      setTimeout(() => { v.muted = false; }, 0);
    }
  }, []);

  // --- Sincroniza el estado local cuando cambia el clip activo ---
  // Patrón "ajustar estado durante el render" (recomendado por React)
  // en lugar de setState dentro de useEffect.
  const [lastClipId, setLastClipId] = useState<string | null>(null);
  if (clip && clip.id !== lastClipId) {
    setLastClipId(clip.id);
    setTrimStart(0);
    setTrimEnd(clip.duration);
    setClipTitle(clip.description || "");
    setAspectRatio(normalizeAspect(clip.aspectRatio));
    setPlayhead(0);
    setPlaying(false);
    setCues(generateMockCues(clip));
  }

  // --- Simulación de playhead: avanza 0..100 durante clip.duration ---
  useEffect(() => {
    if (!playing || !clip) return;
    const totalMs = Math.max(1, clip.duration) * 1000;
    const stepMs = 50;
    const inc = (stepMs / totalMs) * 100;
    const id = window.setInterval(() => {
      const next = Math.min(100, playheadRef.current + inc);
      playheadRef.current = next;
      setPlayhead(next);
      if (next >= 100) {
        setPlaying(false);
        window.clearInterval(id);
      }
    }, stepMs);
    return () => window.clearInterval(id);
  }, [playing, clip]);

  // --- Empty guard ---
  if (!clip) {
    return (
      <EmptyState
        icon={Scissors}
        title="No hay clip seleccionado"
        description="Selecciona un clip desde la biblioteca para abrir el editor y comenzar a retocarlo."
        action={
          <Button
            onClick={() => navigate("clips")}
            className="gap-2 bg-gradient-to-r from-violet-600 to-violet-500 text-white hover:from-violet-500 hover:to-violet-400"
          >
            <Scissors className="h-4 w-4" />
            Ir a mis clips
          </Button>
        }
      />
    );
  }

  // --- Valores derivados ---
  const currentSeconds = (playhead / 100) * clip.duration;
  const category = MOMENT_CATEGORIES[clip.category] ?? MOMENT_CATEGORIES.general;
  const trimStartPct = (trimStart / clip.duration) * 100;
  const trimEndPct = (trimEnd / clip.duration) * 100;

  // --- Handlers ---
  const togglePlay = () => {
    if (videoRef.current && videoSrc) {
      // Modo vídeo real
      const v = videoRef.current;
      v.muted = false; // Asegurar que el audio esté activado
      // Offset: si es clip recortado, el tiempo empieza en 0; si es vídeo fuente, en clip.startTime
      const offset = useCutClip ? 0 : clip.startTime;
      const clipStart = offset + trimStart;
      const clipEnd = offset + trimEnd;
      if (v.paused) {
        if (v.currentTime < clipStart || v.currentTime >= clipEnd - 0.1) {
          v.currentTime = clipStart;
        }
        void v.play();
        setPlaying(true);
      } else {
        v.pause();
        setPlaying(false);
      }
    } else {
      // Modo simulado
      if (playhead >= 100) setPlayhead(0);
      setPlaying((p) => !p);
    }
  };
  const skipToStart = () => {
    if (videoRef.current && videoSrc) {
      const offset = useCutClip ? 0 : clip.startTime;
      videoRef.current.currentTime = offset + trimStart;
    }
    setPlayhead(0);
    setPlaying(false);
  };

  const setTrimStartClamped = (v: number) =>
    setTrimStart(clamp(v, 0, trimEnd - 0.5));
  const setTrimEndClamped = (v: number) =>
    setTrimEnd(clamp(v, trimStart + 0.5, clip.duration));

  const updateCueText = (i: number, text: string) => {
    setCues((prev) => prev.map((c, idx) => (idx === i ? { ...c, text } : c)));
  };
  const removeCue = (i: number) => {
    setCues((prev) => prev.filter((_, idx) => idx !== i));
  };

  const handleExport = () => {
    if (clip?.outputFile) {
      // Descargar el clip real recortado
      const a = document.createElement("a");
      a.href = `/api/files/${encodeURIComponent(clip.outputFile)}?type=video&clips=1`;
      a.download = `${(clipTitle || clip.description || "clip").replace(/[^a-zA-Z0-9-_]/g, "_").slice(0, 50)}.mp4`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      toast.success("Descargando clip en MP4 (9:16)");
    } else if (videoSrc) {
      toast.info("Este clip no tiene archivo recortado. Genera clips desde el análisis.");
    } else {
      toast.info("La exportación real se implementará en la FASE 6.");
    }
  };

  // FASE 4/5: Renderizar con subtítulos quemados
  const handleRenderWithSubtitles = async () => {
    if (!clip) return;
    setRendering(true);
    const toastId = toast.loading("Renderizando clip con subtítulos...", {
      description: "FFmpeg está quemando los subtítulos",
    });
    try {
      const res = await fetch(`/api/clips/${clip.id}/render`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Error");
      toast.success("Clip renderizado con subtítulos", {
        id: toastId,
        description: "Ahora puedes descargarlo con subtítulos quemados",
      });
      // Descargar el clip renderizado
      const a = document.createElement("a");
      a.href = `/api/files/${encodeURIComponent(data.outputFile)}?type=video&clips=1`;
      a.download = `${(clipTitle || "clip").replace(/[^a-zA-Z0-9-_]/g, "_").slice(0, 50)}_subs.mp4`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } catch (err) {
      toast.error("Error al renderizar", {
        id: toastId,
        description: err instanceof Error ? err.message : "Error desconocido",
      });
    } finally {
      setRendering(false);
    }
  };

  const handleSaveConfig = () => {
    const config = {
      trim: { start: trimStart, end: trimEnd },
      subtitles: {
        enabled: showSubtitles,
        style: subtitleStyle,
        color: subtitleColor,
        size: subtitleSize,
        position: subtitlePosition,
        cues,
      },
      framing: { aspectRatio, trackingMode, posX, posY, zoom },
      title: {
        text: clipTitle,
        overlay: overlayText,
        position: titlePosition,
        style: titleStyle,
      },
      audio: { volume, boostVoice, bgMusic, reduceNoise },
      export: {
        resolution: exportResolution,
        format: exportFormat,
        quality: exportQuality,
      },
      updatedAt: new Date().toISOString(),
    };
    upsertClip({
      ...clip,
      description: clipTitle,
      aspectRatio,
      editConfig: JSON.stringify(config),
      status: "edited",
      updatedAt: new Date().toISOString(),
    });
    toast.success("Configuración guardada");
  };

  // --- Aspect ratio class for preview area ---
  const previewAspectClass =
    aspectRatio === "1:1"
      ? "aspect-square"
      : aspectRatio === "16:9"
        ? "aspect-video"
        : "aspect-[9/16]";

  return (
    <div className="space-y-5">
      {/* ===== Top bar ===== */}
      <div className="flex flex-wrap items-center gap-3">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => navigate("clips")}
          className="gap-1.5 text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
          Volver a clips
        </Button>
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-3">
          <Input
            value={clipTitle}
            onChange={(e) => setClipTitle(e.target.value)}
            aria-label="Título del clip"
            className="h-9 min-w-0 flex-1 border-transparent bg-transparent text-base font-semibold shadow-none transition-colors focus-visible:border-ring focus-visible:bg-input/30"
          />
          <Badge
            variant="outline"
            className={cn("border", categoryColorClass(category.color))}
          >
            {category.label}
          </Badge>
          <ViralScoreBadge score={clip.viralScore} size="sm" />
        </div>
      </div>

      {/* ===== Grid principal ===== */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-5">
        {/* ----- LEFT: Preview + Timeline ----- */}
        <div className="min-w-0 space-y-4 lg:col-span-3">
          {/* Preview card */}
          <Card className="gap-0 py-0">
            <CardContent className="p-4">
              <div className="flex flex-col items-center gap-3">
                {/* Preview area */}
                <div
                  className={cn(
                    "relative mx-auto w-full max-w-[360px] overflow-hidden rounded-xl border border-border bg-black",
                    previewAspectClass
                  )}
                  style={{ maxHeight: "70vh" }}
                >
                  {useYouTube && youtubeId ? (
                    <iframe
                      src={`https://www.youtube-nocookie.com/embed/${youtubeId}?start=${Math.floor(clip?.startTime ?? 0)}&end=${Math.ceil(clip?.endTime ?? 0)}&rel=0&modestbranding=1&playsinline=1&autoplay=0`}
                      title="Previsualización del clip"
                      className="absolute inset-0 h-full w-full"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                    />
                  ) : videoSrc ? (
                    <>
                      {/* Vídeo real del proyecto */}
                      <video
                        ref={videoCallbackRef}
                        src={videoSrc}
                        className="absolute inset-0 h-full w-full object-contain"
                        playsInline
                        controls
                        onLoadedMetadata={(e) => {
                          // Situar el vídeo en el inicio del clip y asegurar audio
                          const v = e.currentTarget;
                          v.muted = false;
                          if (clip) {
                            const offset = useCutClip ? 0 : clip.startTime;
                            v.currentTime = offset + trimStart;
                          }
                        }}
                        onTimeUpdate={(e) => {
                          const v = e.currentTarget;
                          if (!clip) return;
                          const offset = useCutClip ? 0 : clip.startTime;
                          const clipStart = offset + trimStart;
                          const clipEnd = offset + trimEnd;
                          // Si llegamos al final del clip, pausar
                          if (v.currentTime >= clipEnd) {
                            v.pause();
                            setPlaying(false);
                            setPlayhead(100);
                          } else if (v.currentTime >= clipStart) {
                            const pct =
                              ((v.currentTime - clipStart) /
                                (clipEnd - clipStart)) *
                              100;
                            setPlayhead(Math.min(100, Math.max(0, pct)));
                          }
                        }}
                        onPlay={() => setPlaying(true)}
                        onPause={() => setPlaying(false)}
                      />
                      {/* Overlay de título en la parte inferior */}
                      {showSubtitles && (
                        <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center px-3">
                          <span
                            className="rounded bg-black/70 px-2 py-0.5 text-center font-bold"
                            style={{
                              color: subtitleColor,
                              fontSize: `${subtitleSize * 0.6}px`,
                            }}
                          >
                            {clipTitle || clip.description}
                          </span>
                        </div>
                      )}
                      {/* Botón play/pause centrado */}
                      <button
                        type="button"
                        onClick={togglePlay}
                        aria-label={playing ? "Pausar" : "Reproducir"}
                        className="absolute inset-0 flex items-center justify-center text-white/90 transition-opacity hover:bg-black/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/60"
                      >
                        {!playing && (
                          <span className="flex h-16 w-16 items-center justify-center rounded-full bg-black/50 backdrop-blur-sm">
                            <Play className="h-7 w-7 translate-x-0.5 fill-current" />
                          </span>
                        )}
                      </button>
                      {/* Playhead overlay line */}
                      <div
                        className="absolute left-0 top-0 h-0.5 bg-violet-400"
                        style={{ width: `${playhead}%` }}
                      />
                    </>
                  ) : (
                    <>
                      {/* Gradient placeholder bg (sin vídeo fuente) */}
                      <div className="absolute inset-0 bg-gradient-to-br from-violet-600/20 to-blue-600/20" />
                      {/* Center play/pause button */}
                      <button
                        type="button"
                        onClick={togglePlay}
                        aria-label={playing ? "Pausar" : "Reproducir"}
                        className="absolute inset-0 flex items-center justify-center text-white/90 transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/60"
                      >
                        <span className="flex h-16 w-16 items-center justify-center rounded-full bg-black/40 backdrop-blur-sm">
                          {playing ? (
                            <Pause className="h-7 w-7" />
                          ) : (
                            <Play className="h-7 w-7 translate-x-0.5 fill-current" />
                          )}
                        </span>
                      </button>
                      {/* Overlay text */}
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 p-3 text-center">
                        <p className="text-[11px] uppercase tracking-wider text-white/60">
                          Vista previa del clip
                        </p>
                        <p className="mt-0.5 line-clamp-2 text-sm font-semibold text-white">
                          {clipTitle || clip.description}
                        </p>
                      </div>
                      {/* Playhead overlay line */}
                      <div
                        className="absolute left-0 top-0 h-0.5 bg-violet-400"
                        style={{ width: `${playhead}%` }}
                      />
                    </>
                  )}
                </div>

                {/* Simulation pill */}
                <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-medium text-amber-400">
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
                  {useYouTube
                    ? "YouTube embed · Vídeo con audio"
                    : videoSrc
                      ? useCutClip
                        ? "Clip recortado real (9:16) · FFmpeg"
                        : "Vídeo fuente real · Recorte real en FASE 5"
                      : "Vista previa simulada (FASE 5)"}
                </span>
              </div>

              {/* Transport bar */}
              <div className="mt-4 space-y-2">
                <Progress value={playhead} className="h-1.5" />
                <div className="flex items-center gap-3">
                  <Button
                    size="icon"
                    variant="ghost"
                    className="h-8 w-8"
                    onClick={skipToStart}
                    aria-label="Saltar al inicio"
                  >
                    <SkipBack className="h-4 w-4" />
                  </Button>
                  <Button
                    size="icon"
                    variant="outline"
                    className="h-9 w-9 rounded-full"
                    onClick={togglePlay}
                    aria-label={playing ? "Pausar" : "Reproducir"}
                  >
                    {playing ? (
                      <Pause className="h-4 w-4" />
                    ) : (
                      <Play className="h-4 w-4 translate-x-0.5 fill-current" />
                    )}
                  </Button>
                  <div className="ml-auto text-xs tabular-nums text-muted-foreground">
                    {formatDuration(currentSeconds)} /{" "}
                    {formatDuration(clip.duration)}
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Timeline strip */}
          <Card className="gap-0 py-0">
            <CardContent className="space-y-3 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-foreground">
                  Línea de tiempo
                </h3>
                <span className="text-[11px] tabular-nums text-muted-foreground">
                  Recorte: {formatDuration(trimStart)} -{" "}
                  {formatDuration(trimEnd)} (
                  {formatDuration(Math.max(0, trimEnd - trimStart))})
                </span>
              </div>

              {/* Visualization strip */}
              <div className="relative h-10 w-full overflow-hidden rounded-lg border border-border bg-muted/30">
                {/* Tick marks */}
                <div className="absolute inset-0 flex items-center">
                  {Array.from({ length: 10 }).map((_, i) => (
                    <div
                      key={i}
                      className="h-full flex-1 border-r border-border/40 last:border-r-0"
                    />
                  ))}
                </div>
                {/* Selected region */}
                <div
                  className="absolute top-0 h-full bg-violet-500/30"
                  style={{
                    left: `${trimStartPct}%`,
                    width: `${Math.max(0, trimEndPct - trimStartPct)}%`,
                  }}
                />
                {/* Trim handle markers */}
                <div
                  className="absolute top-0 h-full w-0.5 bg-violet-400"
                  style={{ left: `${trimStartPct}%` }}
                />
                <div
                  className="absolute top-0 h-full w-0.5 bg-violet-400"
                  style={{ left: `${trimEndPct}%` }}
                />
                {/* Playhead */}
                <div
                  className="absolute top-0 h-full w-0.5 bg-emerald-400"
                  style={{ left: `${playhead}%` }}
                />
              </div>

              {/* Inicio handle */}
              <TrimRow
                label="Inicio"
                value={trimStart}
                max={clip.duration}
                onChange={setTrimStartClamped}
                onNudge={(delta) => setTrimStartClamped(trimStart + delta)}
              />

              {/* Fin handle */}
              <TrimRow
                label="Fin"
                value={trimEnd}
                max={clip.duration}
                onChange={setTrimEndClamped}
                onNudge={(delta) => setTrimEndClamped(trimEnd + delta)}
              />
            </CardContent>
          </Card>
        </div>

        {/* ----- RIGHT: Tools panel ----- */}
        <div className="min-w-0 lg:col-span-2">
          <Card className="gap-0 py-0">
            <CardContent className="p-4">
              <Tabs defaultValue="subtitles" className="w-full">
                {/* TabsList en grid responsive: todas las pestañas visibles */}
                <TabsList className="grid w-full grid-cols-5 gap-1">
                  <TabsTrigger value="subtitles" className="flex flex-col gap-0.5 px-1 py-1.5 text-[10px] sm:flex-row sm:gap-1.5 sm:text-xs">
                    <Subtitles className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Subtítulos</span>
                    <span className="sm:hidden">Subt.</span>
                  </TabsTrigger>
                  <TabsTrigger value="framing" className="flex flex-col gap-0.5 px-1 py-1.5 text-[10px] sm:flex-row sm:gap-1.5 sm:text-xs">
                    <Frame className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Encuadre</span>
                    <span className="sm:hidden">Encuad.</span>
                  </TabsTrigger>
                  <TabsTrigger value="title" className="flex flex-col gap-0.5 px-1 py-1.5 text-[10px] sm:flex-row sm:gap-1.5 sm:text-xs">
                    <TypeIcon className="h-3.5 w-3.5" />
                    <span>Texto</span>
                  </TabsTrigger>
                  <TabsTrigger value="audio" className="flex flex-col gap-0.5 px-1 py-1.5 text-[10px] sm:flex-row sm:gap-1.5 sm:text-xs">
                    <AudioLines className="h-3.5 w-3.5" />
                    <span>Audio</span>
                  </TabsTrigger>
                  <TabsTrigger value="export" className="flex flex-col gap-0.5 px-1 py-1.5 text-[10px] sm:flex-row sm:gap-1.5 sm:text-xs">
                    <Download className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Exportar</span>
                    <span className="sm:hidden">Export.</span>
                  </TabsTrigger>
                </TabsList>

                {/* === Subtítulos === */}
                <TabsContent value="subtitles" className="mt-4 space-y-4">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="show-subs" className="text-sm">
                      Mostrar subtítulos
                    </Label>
                    <Switch
                      id="show-subs"
                      checked={showSubtitles}
                      onCheckedChange={setShowSubtitles}
                    />
                  </div>

                  <Separator />

                  <div className="space-y-2">
                    <Label className="text-xs font-medium text-muted-foreground">
                      Cues ({cues.length})
                    </Label>
                    <div className="max-h-72 w-full space-y-2 overflow-y-auto rounded-md border border-border p-2">
                      {cues.length === 0 && (
                        <p className="px-1 py-3 text-center text-xs text-muted-foreground">
                          No hay cues. Añade texto para crear subtítulos.
                        </p>
                      )}
                      {cues.map((cue, i) => (
                        <SubtitleRow
                          key={i}
                          cue={cue}
                          onChange={(text) => updateCueText(i, text)}
                          onDelete={() => removeCue(i)}
                        />
                      ))}
                    </div>
                  </div>

                  <Separator />

                  <Field label="Estilo de subtítulos">
                    <Select
                      value={subtitleStyle}
                      onValueChange={setSubtitleStyle}
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {SUBTITLE_STYLES.map((s) => (
                          <SelectItem key={s.value} value={s.value}>
                            {s.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>

                  <Field label="Color del texto">
                    <div className="flex flex-wrap items-center gap-2">
                      {SUBTITLE_COLORS.map((c) => (
                        <button
                          key={c.value}
                          type="button"
                          onClick={() => setSubtitleColor(c.value)}
                          aria-label={`Color ${c.value}`}
                          aria-pressed={subtitleColor === c.value}
                          className={cn(
                            "h-7 w-7 rounded-full border-2 transition-all",
                            c.className,
                            subtitleColor === c.value
                              ? cn("border-foreground ring-2 ring-offset-2 ring-offset-background", c.ring)
                              : "border-white/20"
                          )}
                        />
                      ))}
                    </div>
                  </Field>

                  <Field label={`Tamaño (${subtitleSize}px)`}>
                    <Slider
                      value={[subtitleSize]}
                      min={12}
                      max={48}
                      step={1}
                      onValueChange={(v) => setSubtitleSize(v[0])}
                    />
                  </Field>

                  <Field label="Posición">
                    <RadioGroup
                      value={subtitlePosition}
                      onValueChange={setSubtitlePosition}
                      className="grid grid-cols-3 gap-2"
                    >
                      <RadioOption value="superior" label="Superior" />
                      <RadioOption value="centro" label="Centro" />
                      <RadioOption value="inferior" label="Inferior" />
                    </RadioGroup>
                  </Field>
                </TabsContent>

                {/* === Encuadre === */}
                <TabsContent value="framing" className="mt-4 space-y-4">
                  <Field label="Formato">
                    <RadioGroup
                      value={aspectRatio}
                      onValueChange={(v) =>
                        setAspectRatio(v as "9:16" | "1:1" | "16:9")
                      }
                      className="grid grid-cols-3 gap-2"
                    >
                      <RadioOption value="9:16" label="9:16" />
                      <RadioOption value="1:1" label="1:1" />
                      <RadioOption value="16:9" label="16:9" />
                    </RadioGroup>
                  </Field>

                  <Field label="Modo de seguimiento">
                    <Select value={trackingMode} onValueChange={setTrackingMode}>
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {TRACKING_MODES.map((m) => (
                          <SelectItem key={m.value} value={m.value}>
                            {m.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>

                  <div className="flex items-start gap-2 rounded-md border border-amber-500/30 bg-amber-500/5 p-2.5 text-[11px] text-amber-300">
                    <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>
                      El seguimiento automático de rostros se implementará con
                      OpenCV en la FASE 4.
                    </span>
                  </div>

                  <Field label={`Posición X (${posX})`}>
                    <Slider
                      value={[posX]}
                      min={0}
                      max={100}
                      onValueChange={(v) => setPosX(v[0])}
                    />
                  </Field>
                  <Field label={`Posición Y (${posY})`}>
                    <Slider
                      value={[posY]}
                      min={0}
                      max={100}
                      onValueChange={(v) => setPosY(v[0])}
                    />
                  </Field>
                  <Field label={`Zoom (${zoom}%)`}>
                    <Slider
                      value={[zoom]}
                      min={100}
                      max={200}
                      onValueChange={(v) => setZoom(v[0])}
                    />
                  </Field>
                </TabsContent>

                {/* === Texto y título === */}
                <TabsContent value="title" className="mt-4 space-y-4">
                  <Field label="Título del clip">
                    <Input
                      value={clipTitle}
                      onChange={(e) => setClipTitle(e.target.value)}
                      placeholder="Título visible sobre el clip"
                    />
                  </Field>
                  <Field label="Texto adicional">
                    <Textarea
                      value={overlayText}
                      onChange={(e) => setOverlayText(e.target.value)}
                      placeholder="Texto opcional superpuesto..."
                      rows={3}
                    />
                  </Field>
                  <Field label="Posición del título">
                    <RadioGroup
                      value={titlePosition}
                      onValueChange={setTitlePosition}
                      className="grid grid-cols-2 gap-2"
                    >
                      <RadioOption value="superior" label="Superior" />
                      <RadioOption value="inferior" label="Inferior" />
                    </RadioGroup>
                  </Field>
                  <Field label="Estilo">
                    <Select value={titleStyle} onValueChange={setTitleStyle}>
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {TITLE_STYLES.map((s) => (
                          <SelectItem key={s.value} value={s.value}>
                            {s.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                </TabsContent>

                {/* === Audio === */}
                <TabsContent value="audio" className="mt-4 space-y-4">
                  <Field label={`Volumen (${volume}%)`}>
                    <Slider
                      value={[volume]}
                      min={0}
                      max={100}
                      onValueChange={(v) => setVolume(v[0])}
                    />
                  </Field>
                  <Separator />
                  <AudioToggle
                    label="Subir volumen de voz (FASE 4)"
                    description="Realza las frecuencias vocales con ecualización adaptativa."
                    checked={boostVoice}
                    onChange={setBoostVoice}
                  />
                  <AudioToggle
                    label="Música de fondo (FASE 4)"
                    description="Añade una pista de música libre de derechos ajustada al clip."
                    checked={bgMusic}
                    onChange={setBgMusic}
                  />
                  <AudioToggle
                    label="Reducir ruido (FASE 4)"
                    description="Filtra el ruido de fondo con RNNoise."
                    checked={reduceNoise}
                    onChange={setReduceNoise}
                  />
                </TabsContent>

                {/* === Exportación === */}
                <TabsContent value="export" className="mt-4 space-y-4">
                  <Field label="Resolución">
                    <Select
                      value={exportResolution}
                      onValueChange={setExportResolution}
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {EXPORT_RESOLUTIONS.map((r) => (
                          <SelectItem key={r.value} value={r.value}>
                            {r.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>

                  <Field label="Formato">
                    <Select value={exportFormat} disabled>
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {EXPORT_FORMATS.map((f) => (
                          <SelectItem key={f.value} value={f.value}>
                            {f.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>

                  <Field label={`Calidad (CRF ${exportQuality})`}>
                    <Slider
                      value={[exportQuality]}
                      min={18}
                      max={30}
                      step={1}
                      onValueChange={(v) => setExportQuality(v[0])}
                    />
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      Menor CRF = mejor calidad y mayor tamaño de archivo.
                    </p>
                  </Field>

                  <div className="flex flex-col gap-2 pt-2">
                    <Button
                      onClick={handleExport}
                      className="gap-2 bg-gradient-to-r from-violet-600 to-violet-500 text-white hover:from-violet-500 hover:to-violet-400"
                    >
                      <Download className="h-4 w-4" />
                      Exportar clip (MP4)
                    </Button>
                    <Button
                      onClick={handleRenderWithSubtitles}
                      disabled={rendering}
                      variant="outline"
                      className="gap-2 border-violet-500/40 bg-violet-500/10 text-violet-300 hover:bg-violet-500/20 hover:text-violet-200"
                    >
                      <Subtitles className="h-4 w-4" />
                      {rendering ? "Renderizando..." : "Exportar con subtítulos quemados"}
                    </Button>
                    <Button
                      variant="outline"
                      onClick={handleSaveConfig}
                      className="gap-2"
                    >
                      <Save className="h-4 w-4" />
                      Guardar configuración
                    </Button>
                  </div>
                </TabsContent>
              </Tabs>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

/* ============================================================ */
/* Subcomponentes internos                                       */
/* ============================================================ */

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs font-medium text-muted-foreground">
        {label}
      </Label>
      {children}
    </div>
  );
}

function RadioOption({ value, label }: { value: string; label: string }) {
  return (
    <Label className="flex cursor-pointer items-center gap-2 rounded-md border border-border bg-card/50 px-2.5 py-1.5 text-xs font-medium text-foreground transition-colors hover:bg-accent has-[[data-state=checked]]:border-violet-500/50 has-[[data-state=checked]]:bg-violet-500/10">
      <RadioGroupItem value={value} />
      {label}
    </Label>
  );
}

function TrimRow({
  label,
  value,
  max,
  onChange,
  onNudge,
}: {
  label: string;
  value: number;
  max: number;
  onChange: (v: number) => void;
  onNudge: (delta: number) => void;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-muted-foreground">
          {label}
        </span>
        <span className="text-xs tabular-nums text-foreground">
          {formatDuration(value)}
        </span>
      </div>
      <div className="flex items-center gap-2">
        <Button
          size="icon"
          variant="outline"
          className="h-7 w-7 shrink-0"
          onClick={() => onNudge(-1)}
          aria-label={`Retroceder 1s ${label}`}
        >
          <Minus className="h-3.5 w-3.5" />
        </Button>
        <Slider
          value={[value]}
          min={0}
          max={max}
          step={0.1}
          onValueChange={(v) => onChange(v[0])}
          className="flex-1"
        />
        <Button
          size="icon"
          variant="outline"
          className="h-7 w-7 shrink-0"
          onClick={() => onNudge(1)}
          aria-label={`Avanzar 1s ${label}`}
        >
          <Plus className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  );
}

function SubtitleRow({
  cue,
  onChange,
  onDelete,
}: {
  cue: SubtitleCue;
  onChange: (text: string) => void;
  onDelete: () => void;
}) {
  return (
    <div className="space-y-1 rounded-md border border-border bg-card/50 p-2">
      <div className="flex items-center justify-between">
        <span className="text-[10px] tabular-nums text-muted-foreground">
          {formatDuration(cue.start)} - {formatDuration(cue.end)}
        </span>
        <Button
          size="icon"
          variant="ghost"
          className="h-6 w-6 text-muted-foreground hover:text-red-400"
          aria-label="Eliminar cue"
          onClick={onDelete}
        >
          <Trash2 className="h-3 w-3" />
        </Button>
      </div>
      <Input
        value={cue.text}
        onChange={(e) => onChange(e.target.value)}
        className="h-8 text-xs"
      />
    </div>
  );
}

function AudioToggle({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="space-y-0.5">
        <Label className="text-xs font-medium text-foreground">{label}</Label>
        <p className="text-[11px] text-muted-foreground">{description}</p>
      </div>
      <Switch checked={checked} onCheckedChange={onChange} />
    </div>
  );
}

export default EditorView;
