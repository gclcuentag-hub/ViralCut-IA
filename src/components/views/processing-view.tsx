"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Brain,
  Calendar,
  CheckCircle2,
  Circle,
  Clock,
  Download,
  AudioLines,
  Mic,
  Film,
  TrendingUp,
  Scissors,
  Video,
  Loader2,
  Youtube,
  Twitch,
  Gamepad2,
  FileVideo,
  Link as LinkIcon,
  RotateCcw,
  Sparkles,
  Upload,
  type LucideIcon,
} from "lucide-react";

import { useAppStore } from "@/lib/store";
import { updateLocalProject } from "@/lib/local-db";
import { cn } from "@/lib/utils";
import { toast } from "@/components/ui/sonner";
import {
  formatDuration,
  formatRelativeDate,
  getProjectStatusLabel,
  getProjectStatusColor,
} from "@/lib/format";
import {
  PROCESSING_STAGES,
  MOMENT_CATEGORIES,
  type AnalysisConfig,
  type Clip,
  type Platform,
  type Project,
} from "@/lib/types";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { EmptyState } from "@/components/shared";
import { YouTubePlayer } from "@/components/youtube-player";

/* ============================================================ */
/* Constantes                                                   */
/* ============================================================ */

/** Mapa de icono lucide por clave de icono de etapa. */
const STAGE_ICONS: Record<string, LucideIcon> = {
  download: Download,
  audio: AudioLines,
  mic: Mic,
  film: Film,
  brain: Brain,
  trending: TrendingUp,
  scissors: Scissors,
  video: Video,
};

/** Mapa de icono por plataforma. */
const PLATFORM_ICON: Record<Platform, LucideIcon> = {
  youtube: Youtube,
  twitch: Twitch,
  kick: Gamepad2,
  local: FileVideo,
  other: LinkIcon,
};

/** Etiqueta legible por plataforma. */
const PLATFORM_LABEL: Record<Platform, string> = {
  youtube: "YouTube",
  twitch: "Twitch",
  kick: "Kick",
  local: "Archivo local",
  other: "Archivo de vídeo",
};

/** Color de badge por plataforma. */
const PLATFORM_BADGE_COLOR: Record<Platform, string> = {
  youtube: "border-red-500/30 bg-red-500/10 text-red-400",
  twitch: "border-violet-500/30 bg-violet-500/10 text-violet-400",
  kick: "border-emerald-500/30 bg-emerald-500/10 text-emerald-400",
  local: "border-blue-500/30 bg-blue-500/10 text-blue-400",
  other: "border-blue-500/30 bg-blue-500/10 text-blue-400",
};

/** Etiqueta de tipo de origen. */
const SOURCE_TYPE_LABEL: Record<string, string> = {
  url: "URL",
  upload: "Archivo subido",
};

/**
 * Umbrales de progreso por etapa (FASE 1 — simulación).
 * 0–12 downloading, 12–25 extracting-audio, 25–45 transcribing,
 * 45–60 detecting-scenes, 60–80 analyzing, 80–88 scoring,
 * 88–95 selecting, 95–100 rendering.
 */
const STAGE_THRESHOLDS: { stage: string; max: number }[] = [
  { stage: "downloading", max: 12 },
  { stage: "extracting-audio", max: 25 },
  { stage: "transcribing", max: 45 },
  { stage: "detecting-scenes", max: 60 },
  { stage: "analyzing", max: 80 },
  { stage: "scoring", max: 88 },
  { stage: "selecting", max: 95 },
  { stage: "rendering", max: 100 },
];

/** Retrasos escalonados para las barras de la onda de audio. */
const AUDIO_BAR_DELAYS = [0, 150, 300, 450, 600];

/** Pool de descripciones para los clips de ejemplo. */
const MOCK_DESCRIPTIONS = [
  "Reacción inesperada del streamer",
  "Frase polémica durante la conversación",
  "Momento especialmente divertido",
  "Clímax emocional del podcast",
  "Jugada espectacular",
  "Confesión sorprendente",
  "Risa incontrolable",
  "Debate tenso",
  "Anécdota memorable",
  "Golpe de efecto",
];

/** Pool de transcripciones cortas para los clips de ejemplo. */
const MOCK_TRANSCRIPTS = [
  "Esto es lo más increíble que he visto en mucho tiempo.",
  "No me lo puedo creer, ¡mira esto!",
  "Aquí es donde la conversación se pone realmente interesante.",
  "Ese momento lo recordaré para siempre.",
  "Esta parte tiene todo lo que necesita para ser viral.",
  "La reacción del público lo dice todo.",
  "Justo aquí es donde cambia todo el debate.",
  "Esta frase se va a compartir en redes todo el día.",
];

/** Resolución por defecto según relación de aspecto. */
const RESOLUTION_BY_RATIO: Record<string, string> = {
  "9:16": "1080x1920",
  "1:1": "1080x1080",
  "16:9": "1920x1080",
};

/* ============================================================ */
/* Helpers                                                      */
/* ============================================================ */

/** Devuelve el id de etapa correspondiente a un valor de progreso. */
function stageForProgress(progress: number): string {
  for (const t of STAGE_THRESHOLDS) {
    if (progress < t.max) return t.stage;
  }
  return "rendering";
}

/** Devuelve la etiqueta legible de una etapa. */
function stageLabel(stageId: string | null): string {
  if (!stageId) return "Iniciando";
  const found = PROCESSING_STAGES.find((s) => s.id === stageId);
  return found ? found.label : stageId;
}

/** Parsea el JSON de analysisConfig de forma segura. */
function parseAnalysisConfig(raw: string | null): AnalysisConfig | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as AnalysisConfig;
  } catch {
    return null;
  }
}

/** Genera clips de ejemplo (FASE 1) para un proyecto completado. */
function generateMockClips(project: Project, count: number): Clip[] {
  const maxStart = project.duration > 0 ? project.duration : 3600;
  const cfg = parseAnalysisConfig(project.analysisConfig);
  const aspectRatio = cfg?.outputFormat ?? "9:16";
  const resolution = RESOLUTION_BY_RATIO[aspectRatio] ?? "1080x1920";
  const categories = Object.keys(MOMENT_CATEGORIES);
  const now = new Date().toISOString();

  const clips: Clip[] = [];
  for (let i = 0; i < count; i++) {
    const duration = 15 + Math.floor(Math.random() * 76); // 15..90
    const safeMax = Math.max(1, maxStart - duration);
    const startTime = Math.floor(Math.random() * safeMax);
    const endTime = startTime + duration;
    const viralScore = 45 + Math.floor(Math.random() * 54); // 45..98
    const description =
      MOCK_DESCRIPTIONS[Math.floor(Math.random() * MOCK_DESCRIPTIONS.length)];
    const category = categories[Math.floor(Math.random() * categories.length)];
    const transcript =
      MOCK_TRANSCRIPTS[Math.floor(Math.random() * MOCK_TRANSCRIPTS.length)];

    clips.push({
      id: `mock-${i}-${Math.random().toString(36).slice(2, 9)}`,
      projectId: project.id,
      startTime,
      endTime,
      duration,
      viralScore,
      description,
      category,
      transcript,
      outputFile: null,
      thumbnailUrl: null,
      aspectRatio,
      resolution,
      subtitles: null,
      editConfig: null,
      status: "ready",
      selected: false,
      createdAt: now,
      updatedAt: now,
    });
  }
  return clips.sort((a, b) => b.viralScore - a.viralScore);
}

/* ============================================================ */
/* Componente principal                                         */
/* ============================================================ */

export function ProcessingView() {
  const activeProjectId = useAppStore((s) => s.activeProjectId);
  const projects = useAppStore((s) => s.projects);
  const clips = useAppStore((s) => s.clips);
  const updateProject = useAppStore((s) => s.updateProject);
  const upsertProject = useAppStore((s) => s.upsertProject);
  const setClips = useAppStore((s) => s.setClips);
  const navigate = useAppStore((s) => s.navigate);

  // Cargar el proyecto desde la API al montar (por si acabamos de navegar)
  useEffect(() => {
    if (!activeProjectId) return;
    fetch(`/api/projects/${activeProjectId}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.project) upsertProject(data.project);
      })
      .catch(() => {});
  }, [activeProjectId, upsertProject]);

  // Guard para que la simulación solo arranque una vez por proyecto
  // (evita intervals duplicados en re-renders o StrictMode).
  const simulationStartedRef = useRef<string | null>(null);
  // Estado de transcripción real
  const transcribeTriggeredRef = useRef(false);
  const aiAnalyzeTriggeredRef = useRef(false);
  const downloadTriggeredRef = useRef(false);
  const [transcriptSegments, setTranscriptSegments] = useState<
    Array<{ start: number; end: number; text: string }>
  >([]);
  // Estado del análisis con IA
  const [aiMoments, setAiMoments] = useState<
    Array<{
      start: number;
      end: number;
      description: string;
      viralScore: number;
      category: string;
      reason: string;
    }>
  >([]);
  const [aiSummary, setAiSummary] = useState<string | null>(null);

  // Buscamos el proyecto activo en el store del cliente.
  const project = activeProjectId
    ? (projects.find((p) => p.id === activeProjectId) ?? null)
    : null;
  const projectStatus = project?.status;

  /* ---------------------------------------------------------- */
  /* FASE 2 — Procesamiento real con transcripción Whisper      */
  /* ---------------------------------------------------------- */
  useEffect(() => {
    if (!activeProjectId) return;

    const current = useAppStore
      .getState()
      .projects.find((p) => p.id === activeProjectId);
    if (!current) return;
    if (current.status !== "queued" && current.status !== "analyzing") return;
    if (current.progress >= 100) return;

    if (simulationStartedRef.current === activeProjectId) return;
    simulationStartedRef.current = activeProjectId;
    transcribeTriggeredRef.current = false;
    aiAnalyzeTriggeredRef.current = false;
    downloadTriggeredRef.current = false;

    const interval = setInterval(() => {
      const latest = useAppStore
        .getState()
        .projects.find((p) => p.id === activeProjectId);

      if (!latest) {
        clearInterval(interval);
        simulationStartedRef.current = null;
        return;
      }

      if (
        latest.progress >= 100 ||
        latest.status === "analyzed" ||
        latest.status === "done" ||
        latest.status === "error"
      ) {
        clearInterval(interval);
        simulationStartedRef.current = null;
        return;
      }

      // ===== Etapa de descarga (0% - 12%) =====
      // Para YouTube: avanzar directamente (se previsualiza via embed)
      // Para otros: intentar API de descarga (solo local)
      if (
        latest.progress < 12 &&
        !downloadTriggeredRef.current &&
        latest.sourceType === "url" &&
        !latest.sourceFile
      ) {
        downloadTriggeredRef.current = true;

        // Detectar YouTube
        let ytId: string | null = null;
        if (latest.analysisConfig) {
          try {
            ytId = JSON.parse(latest.analysisConfig).youtubeId ?? null;
          } catch {
            // ignorar
          }
        }
        if (!ytId && latest.sourceUrl) {
          const m = latest.sourceUrl.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/shorts\/)([a-zA-Z0-9_-]{11})/);
          if (m) ytId = m[1];
        }

        if (ytId) {
          // YouTube: avanzar directamente sin descargar
          updateProject(latest.id, {
            currentStage: "downloading",
            status: "analyzing",
          });
          updateLocalProject(latest.id, {
            thumbnailUrl: `https://img.youtube.com/vi/${ytId}/maxresdefault.jpg`,
          });
          // Pequeña pausa para simular descarga
          setTimeout(() => {
            updateProject(latest.id, {
              progress: 12,
              currentStage: "extracting-audio",
              status: "analyzing",
              thumbnailUrl: `https://img.youtube.com/vi/${ytId}/maxresdefault.jpg`,
            });
          }, 800);
        } else {
          // No es YouTube: intentar API de descarga (solo local)
          updateProject(latest.id, {
            currentStage: "downloading",
            status: "analyzing",
          });
          (async () => {
            try {
              const res = await fetch(
                `/api/projects/${latest.id}/download`,
                { method: "POST" }
              );
              const data = await res.json();
              if (!res.ok) throw new Error(data.error || "Error");
              updateProject(latest.id, {
                sourceFile: data.sourceFile,
                thumbnailUrl: data.thumbnail,
                duration: data.duration,
                resolution: data.resolution,
                title: data.title || latest.title,
                progress: 12,
                currentStage: "extracting-audio",
                status: "analyzing",
              });
            } catch (err) {
              console.error("API de descarga no disponible:", err);
              updateProject(latest.id, {
                status: "error",
                errorMessage:
                  "No se pudo descargar el vídeo. Para vídeos que no son de YouTube, ejecuta la app en local.",
                currentStage: null,
              });
            }
          })();
        }
        return;
      }

      // Si estamos descargando, mantener el progreso
      if (
        latest.progress < 12 &&
        downloadTriggeredRef.current &&
        latest.sourceType === "url" &&
        !latest.sourceFile
      ) {
        return;
      }

      // ===== Etapa de transcripción real (25% - 45%) =====
      // Cuando llegamos al 25% (etapa "transcribing"), disparamos la
      // transcripción real con Whisper y esperamos a que termine.
      if (
        latest.progress >= 25 &&
        latest.progress < 45 &&
        !transcribeTriggeredRef.current &&
        latest.sourceFile
      ) {
        transcribeTriggeredRef.current = true;
        updateProject(latest.id, {
          currentStage: "transcribing",
          status: "analyzing",
        });

        (async () => {
          try {
            const res = await fetch(
              `/api/projects/${latest.id}/transcribe`,
              { method: "POST" }
            );
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Error");
            setTranscriptSegments(data.segments ?? []);
            // Avanzar al 45% (transcripción completada)
            updateProject(latest.id, {
              progress: 45,
              currentStage: "detecting-scenes",
              status: "analyzing",
              language: data.language ?? latest.language,
            });
          } catch (err) {
            console.error("Error en transcripción:", err);
            // Si falla la transcripción, continuar sin ella
            updateProject(latest.id, { progress: 45 });
          }
        })();
        // No avanzar el progreso mientras transcribe
        return;
      }

      // Si estamos en medio de la transcripción, mantener el progreso
      if (
        latest.progress >= 25 &&
        latest.progress < 45 &&
        transcribeTriggeredRef.current
      ) {
        return;
      }

      // ===== Etapa de análisis con IA (60% - 80%) =====
      // FASE 3: cuando llegamos al 60% (etapa "analyzing"), disparamos
      // el análisis con LLM sobre la transcripción y esperamos a que termine.
      if (
        latest.progress >= 60 &&
        latest.progress < 80 &&
        !aiAnalyzeTriggeredRef.current &&
        transcriptSegments.length > 0
      ) {
        aiAnalyzeTriggeredRef.current = true;
        updateProject(latest.id, {
          currentStage: "analyzing",
          status: "analyzing",
        });

        (async () => {
          try {
            const res = await fetch(
              `/api/projects/${latest.id}/analyze`,
              { method: "POST" }
            );
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || "Error");
            if (data.moments && data.moments.length > 0) {
              setAiMoments(data.moments);
              setAiSummary(data.summary ?? null);
            }
            // Avanzar al 80% (análisis IA completado)
            updateProject(latest.id, {
              progress: 80,
              currentStage: "scoring",
              status: "analyzing",
            });
          } catch (err) {
            console.error("Error en análisis IA:", err);
            // Si falla el análisis IA, continuar con heurística
            updateProject(latest.id, { progress: 80 });
          }
        })();
        return;
      }

      // Si estamos en medio del análisis IA, mantener el progreso
      if (
        latest.progress >= 60 &&
        latest.progress < 80 &&
        aiAnalyzeTriggeredRef.current
      ) {
        return;
      }

      const nextProgress = Math.min(latest.progress + 2, 100);
      const nextStage = stageForProgress(nextProgress);

      if (nextProgress >= 100) {
        // Marcamos como "rendering" mientras se generan los clips.
        updateProject(latest.id, {
          progress: 100,
          currentStage: "rendering",
          status: "rendering",
        });

        // Generar clips directamente en localStorage (funciona en Vercel)
        (async () => {
          try {
            const { generateYouTubeClips } = await import("@/lib/local-db");
            const localClips = generateYouTubeClips(latest);
            setClips(localClips);
            updateLocalProject(latest.id, {
              status: "done",
              progress: 100,
              currentStage: null,
              momentsCount: localClips.length,
              clipsCount: localClips.length,
            });
            updateProject(latest.id, {
              status: "analyzed",
              momentsCount: localClips.length,
              clipsCount: localClips.length,
              currentStage: null,
            });
          } catch (err) {
            console.error("Error generando clips:", err);
            updateProject(latest.id, {
              status: "error",
              errorMessage: "No se pudieron generar los clips.",
              currentStage: null,
            });
          }
        })();

        clearInterval(interval);
        simulationStartedRef.current = null;
      } else {
        updateProject(latest.id, {
          progress: nextProgress,
          currentStage: nextStage,
          status: "analyzing",
        });
      }
    }, 400);

    return () => {
      clearInterval(interval);
      simulationStartedRef.current = null;
    };
  }, [activeProjectId, projectStatus, updateProject, setClips, transcriptSegments.length]);

  // Detectar si el proyecto es de YouTube (modo embed) — hooks antes de guards
  const youtubeId = useMemo(() => {
    if (!project?.analysisConfig) return null;
    try {
      const cfg = JSON.parse(project.analysisConfig);
      return cfg.youtubeId ?? null;
    } catch {
      return null;
    }
  }, [project?.analysisConfig]);
  const isYouTube = Boolean(youtubeId);
  const [ytDuration, setYtDuration] = useState<number>(0);

  /* ---------------------------------------------------------- */
  /* Guards de vacío / no encontrado                            */
  /* ---------------------------------------------------------- */

  if (!activeProjectId) {
    return (
      <EmptyState
        icon={AlertCircle}
        title="No hay proyecto en procesamiento"
        description="Crea o selecciona un proyecto para seguir su procesamiento en tiempo real."
        action={
          <Button
            onClick={() => navigate("new-project")}
            className="gap-2 bg-gradient-to-r from-violet-600 to-violet-500 text-white hover:from-violet-500 hover:to-violet-400"
          >
            <Sparkles className="h-4 w-4" />
            Ir a nuevo proyecto
          </Button>
        }
      />
    );
  }

  if (!project) {
    return (
      <EmptyState
        icon={AlertCircle}
        title="Proyecto no encontrado"
        description="El proyecto solicitado no existe o fue eliminado. Vuelve al inicio para continuar."
        action={
          <Button
            variant="outline"
            onClick={() => navigate("dashboard")}
            className="gap-2"
          >
            <ArrowLeft className="h-4 w-4" />
            Volver al inicio
          </Button>
        }
      />
    );
  }

  /* ---------------------------------------------------------- */
  /* Flags de estado                                            */
  /* ---------------------------------------------------------- */

  const isCompleted = project.status === "analyzed" || project.status === "done";
  const isError = project.status === "error";
  const showWaveform =
    project.status === "analyzing" || project.status === "rendering";
  const projectClipsCount = clips.filter(
    (c) => c.projectId === project.id
  ).length;

  const effectiveDuration = isYouTube && ytDuration > 0 ? ytDuration : project.duration;
  const PlatformIcon = PLATFORM_ICON[project.platform] ?? LinkIcon;
  const currentStageIndex = PROCESSING_STAGES.findIndex(
    (s) => s.id === project.currentStage
  );

  /* ---------------------------------------------------------- */
  /* Render                                                     */
  /* ---------------------------------------------------------- */

  return (
    <div className="space-y-6">
      {/* ===== Cabecera del proyecto ===== */}
      <Card className="py-0">
        <CardContent className="p-4 sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0 space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <Badge
                  variant="outline"
                  className={cn(
                    "gap-1.5",
                    PLATFORM_BADGE_COLOR[project.platform]
                  )}
                >
                  <PlatformIcon className="h-3 w-3" />
                  {PLATFORM_LABEL[project.platform]}
                </Badge>
                <Badge
                  variant="outline"
                  className="gap-1.5 border-border bg-muted/40 text-muted-foreground"
                >
                  {SOURCE_TYPE_LABEL[project.sourceType] ?? project.sourceType}
                </Badge>
                <Badge
                  variant="outline"
                  className={cn(
                    "gap-1.5",
                    getProjectStatusColor(project.status)
                  )}
                >
                  {getProjectStatusLabel(project.status)}
                </Badge>
              </div>
              <h1 className="truncate text-xl font-bold tracking-tight text-foreground sm:text-2xl">
                {project.title}
              </h1>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => navigate("dashboard")}
                className="h-8 w-fit gap-1.5 px-2 text-xs text-muted-foreground hover:text-foreground"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Volver
              </Button>
            </div>

            <div className="flex shrink-0 gap-4 sm:flex-col sm:gap-2 sm:text-right">
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Clock className="h-3.5 w-3.5 shrink-0" />
                <span>Duración original</span>
                <span className="font-medium text-foreground">
                  {formatDuration(project.duration)}
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground sm:justify-end">
                <Calendar className="h-3.5 w-3.5 shrink-0" />
                <span>Creado</span>
                <span className="font-medium text-foreground">
                  {formatRelativeDate(project.createdAt)}
                </span>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* ===== Estado de error ===== */}
      {isError && (
        <Card className="border-red-500/30 bg-red-500/5 py-0">
          <CardContent className="p-4 sm:p-6">
            <div className="flex flex-col items-center gap-4 text-center sm:flex-row sm:text-left">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-red-500/15 text-red-400">
                <AlertTriangle className="h-7 w-7" />
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <h2 className="text-base font-semibold text-foreground">
                  Error durante el procesamiento
                </h2>
                <p className="text-sm text-muted-foreground">
                  {project.errorMessage ||
                    "Se produjo un error inesperado durante el análisis."}
                </p>
              </div>
              <div className="flex shrink-0 gap-2">
                <Button
                  variant="outline"
                  onClick={() => {
                    // Reintentar: resetear el proyecto a queued
                    simulationStartedRef.current = null;
                    downloadTriggeredRef.current = false;
                    transcribeTriggeredRef.current = false;
                    aiAnalyzeTriggeredRef.current = false;
                    updateProject(project.id, {
                      status: "queued",
                      progress: 0,
                      currentStage: "downloading",
                      errorMessage: null,
                    });
                  }}
                  className="gap-2 border-red-500/30 bg-red-500/10 text-red-400 hover:bg-red-500/20 hover:text-red-300"
                >
                  <RotateCcw className="h-4 w-4" />
                  Reintentar
                </Button>
                <Button
                  onClick={() => navigate("new-project")}
                  className="gap-2 bg-gradient-to-r from-violet-600 to-violet-500 text-white hover:from-violet-500 hover:to-violet-400"
                >
                  <Upload className="h-4 w-4" />
                  Subir manualmente
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* ===== Estado completado ===== */}
      {isCompleted && (
        <Card className="border-emerald-500/30 bg-emerald-500/5 py-0">
          <CardContent className="p-4 sm:p-8">
            <div className="flex flex-col items-center gap-6 text-center">
              <div className="flex h-20 w-20 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-400">
                <CheckCircle2 className="h-12 w-12" />
              </div>
              <div className="space-y-2">
                <h2 className="text-2xl font-bold tracking-tight text-foreground">
                  ¡Análisis completado!
                </h2>
                <p className="text-sm text-muted-foreground">
                  Hemos analizado tu vídeo y generado los mejores momentos.
                </p>
              </div>
              <div className="grid w-full max-w-md grid-cols-2 gap-3">
                <div className="rounded-xl border border-border bg-card p-4">
                  <p className="text-2xl font-bold text-foreground">
                    {project.momentsCount}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    momentos detectados
                  </p>
                </div>
                <div className="rounded-xl border border-border bg-card p-4">
                  <p className="text-2xl font-bold text-foreground">
                    {projectClipsCount}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    clips generados
                  </p>
                </div>
              </div>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Button
                  onClick={() => navigate("clips")}
                  className="gap-2 bg-gradient-to-r from-violet-600 to-violet-500 text-white hover:from-violet-500 hover:to-violet-400"
                >
                  <Scissors className="h-4 w-4" />
                  Ver mis clips
                </Button>
                <Button
                  variant="outline"
                  onClick={() => navigate("dashboard")}
                  className="gap-2"
                >
                  <ArrowLeft className="h-4 w-4" />
                  Volver al inicio
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* ===== Panel de procesamiento (en curso) ===== */}
      {!isCompleted && !isError && (
        <Card className="py-0">
          <CardContent className="space-y-6 p-4 sm:p-6">
            {/* Banner FASE 1 */}
            <div
              role="status"
              className="flex items-start gap-3 rounded-lg border border-violet-500/30 bg-violet-500/10 p-3 text-violet-300"
            >
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0" />
              <p className="text-xs leading-relaxed">
                <span className="font-semibold">
                  FASE 3 — Inteligencia artificial:
                </span>{" "}
                extracción de audio con FFmpeg, transcripción con Vosk y
                <strong> análisis inteligente con IA</strong> para detectar los
                momentos con mayor potencial viral. Recorte real de clips en 9:16.
              </p>
            </div>

            {/* Grid: vídeo original + progreso */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              {/* Vídeo original */}
              {isYouTube && youtubeId ? (
                <div className="space-y-2">
                  <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                    Vídeo original · YouTube
                  </p>
                  <div className="overflow-hidden rounded-lg border border-border bg-black">
                    <YouTubePlayer
                      videoId={youtubeId}
                      className="aspect-video w-full"
                      onDuration={(d) => {
                        setYtDuration(d);
                        updateProject(project.id, { duration: d });
                      }}
                    />
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    {project.title} · {formatDuration(effectiveDuration)}
                  </p>
                </div>
              ) : project.sourceFile ? (
                <div className="space-y-2">
                  <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                    Vídeo original
                  </p>
                  <div className="overflow-hidden rounded-lg border border-border bg-black">
                    <video
                      src={`/api/files/${encodeURIComponent(project.sourceFile)}?type=video`}
                      controls
                      muted
                      playsInline
                      className="aspect-video w-full bg-black"
                      poster={
                        project.thumbnailUrl
                          ? `/api/files/${encodeURIComponent(project.thumbnailUrl)}?type=thumb`
                          : undefined
                      }
                    />
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    {project.resolution ?? "Resolución no detectada"} ·{" "}
                    {formatDuration(project.duration)}
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                    Vídeo original
                  </p>
                  <div className="flex aspect-video w-full items-center justify-center rounded-lg border border-dashed border-border bg-muted/20 text-center">
                    <div className="space-y-1 px-4">
                      <LinkIcon className="mx-auto h-8 w-8 text-muted-foreground/50" />
                      <p className="text-xs text-muted-foreground">
                        Importado desde URL
                      </p>
                      <p className="text-[11px] text-muted-foreground/70">
                        Obteniendo metadatos del vídeo...
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* Progreso circular */}
              <div className="flex flex-col items-center justify-center gap-4 text-center">
                <div className="relative flex h-32 w-32 items-center justify-center">
                  <svg
                    className="h-full w-full -rotate-90"
                    viewBox="0 0 120 120"
                    aria-hidden="true"
                  >
                    <defs>
                      <linearGradient
                        id="processing-progress-gradient"
                        x1="0%"
                        y1="0%"
                        x2="100%"
                        y2="100%"
                      >
                        <stop
                          offset="0%"
                          stopColor="oklch(0.62 0.26 295)"
                        />
                        <stop
                          offset="100%"
                          stopColor="oklch(0.65 0.2 250)"
                        />
                      </linearGradient>
                    </defs>
                    <circle
                      cx="60"
                      cy="60"
                      r="52"
                      fill="none"
                      strokeWidth="10"
                      className="text-muted/30"
                      stroke="currentColor"
                    />
                    <circle
                      cx="60"
                      cy="60"
                      r="52"
                      fill="none"
                      strokeWidth="10"
                      strokeLinecap="round"
                      stroke="url(#processing-progress-gradient)"
                      strokeDasharray={2 * Math.PI * 52}
                      strokeDashoffset={
                        2 * Math.PI * 52 * (1 - project.progress / 100)
                      }
                      className="transition-all duration-300"
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-3xl font-bold tabular-nums text-foreground">
                      {Math.round(project.progress)}
                    </span>
                    <span className="text-xs text-muted-foreground">%</span>
                  </div>
                </div>
                <div className="space-y-1" aria-live="polite">
                  <p className="text-sm font-medium text-foreground">
                    {stageLabel(project.currentStage)}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Procesando tu vídeo, esto puede tardar unos minutos.
                  </p>
                </div>
              </div>
            </div>

            {/* Onda de audio animada */}
            {showWaveform && (
              <div
                className="flex items-end justify-center gap-1.5"
                aria-hidden="true"
              >
                {AUDIO_BAR_DELAYS.map((delay, i) => (
                  <span
                    key={i}
                    className="audio-bar h-8 w-1.5 rounded-full bg-violet-500"
                    style={{ animationDelay: `${delay}ms` }}
                  />
                ))}
              </div>
            )}

            <Separator />

            {/* Timeline de etapas */}
            <div className="space-y-1" role="list">
              {PROCESSING_STAGES.map((stage, idx) => {
                const isStageDone = idx < currentStageIndex;
                const isStageCurrent = idx === currentStageIndex;
                const isStageFuture = idx > currentStageIndex;
                const StageIcon = STAGE_ICONS[stage.icon] ?? Circle;

                return (
                  <div
                    key={stage.id}
                    role="listitem"
                    className={cn(
                      "flex items-center gap-3 rounded-lg px-3 py-2.5 transition-colors",
                      isStageCurrent &&
                        "animate-pulse-glow bg-violet-500/10",
                      !isStageCurrent && "hover:bg-muted/30"
                    )}
                  >
                    <div
                      className={cn(
                        "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg",
                        isStageDone && "bg-emerald-500/15 text-emerald-400",
                        isStageCurrent && "bg-violet-500/15 text-violet-400",
                        isStageFuture &&
                          "bg-muted/40 text-muted-foreground/40"
                      )}
                    >
                      <StageIcon className="h-[18px] w-[18px]" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p
                        className={cn(
                          "text-sm font-medium",
                          isStageDone && "text-foreground",
                          isStageCurrent && "text-foreground",
                          isStageFuture && "text-muted-foreground/60"
                        )}
                      >
                        {stage.label}
                      </p>
                    </div>
                    <div className="shrink-0">
                      {isStageDone && (
                        <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                      )}
                      {isStageCurrent && (
                        <Loader2 className="h-5 w-5 animate-spin text-violet-400" />
                      )}
                      {isStageFuture && (
                        <Circle className="h-5 w-5 text-muted-foreground/40" />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Panel de transcripción real */}
            {transcriptSegments.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <Mic className="h-4 w-4 text-violet-400" />
                  <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                    Transcripción Vosk ({transcriptSegments.length} segmentos)
                  </p>
                </div>
                <div className="max-h-48 space-y-1 overflow-y-auto rounded-lg border border-border bg-muted/20 p-3">
                  {transcriptSegments.slice(0, 20).map((seg, i) => (
                    <div key={i} className="flex gap-2 text-xs">
                      <span className="shrink-0 font-mono text-muted-foreground">
                        {formatDuration(seg.start)}
                      </span>
                      <span className="text-foreground/90">{seg.text}</span>
                    </div>
                  ))}
                  {transcriptSegments.length > 20 && (
                    <p className="text-center text-[11px] text-muted-foreground">
                      +{transcriptSegments.length - 20} segmentos más...
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* Panel de análisis con IA — momentos detectados */}
            {aiMoments.length > 0 && (
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <Brain className="h-4 w-4 text-violet-400" />
                  <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                    Análisis IA — {aiMoments.length} momentos detectados
                  </p>
                </div>
                {aiSummary && (
                  <div className="rounded-lg border border-violet-500/30 bg-violet-500/5 p-3">
                    <p className="text-xs leading-relaxed text-violet-200">
                      <span className="font-semibold">Resumen IA: </span>
                      {aiSummary}
                    </p>
                  </div>
                )}
                <div className="space-y-2">
                  {aiMoments.map((m, i) => (
                    <div
                      key={i}
                      className="flex items-start gap-3 rounded-lg border border-border bg-card p-3"
                    >
                      <div className="flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded-full border-2 border-violet-500/50 bg-background">
                        <span className="text-sm font-bold text-violet-400">
                          {m.viralScore}
                        </span>
                      </div>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-full bg-violet-500/15 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-violet-400">
                            {m.category}
                          </span>
                          <span className="font-mono text-[10px] text-muted-foreground">
                            {formatDuration(m.start)} - {formatDuration(m.end)}
                          </span>
                        </div>
                        <p className="text-sm font-medium text-foreground">
                          {m.description}
                        </p>
                        {m.reason && (
                          <p className="text-[11px] leading-snug text-muted-foreground">
                            {m.reason}
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

export default ProcessingView;
