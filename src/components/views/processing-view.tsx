"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import {
  AlertCircle,
  ArrowLeft,
  Brain,
  CheckCircle2,
  Circle,
  Clock,
  Download,
  Upload,
  AudioLines,
  Mic,
  Film,
  TrendingUp,
  Scissors,
  Video,
  Loader2,
  RotateCcw,
  Sparkles,
  type LucideIcon,
} from "lucide-react";

import { useAppStore } from "@/lib/store";
import {
  updateLocalProject,
  createLocalClip,
  saveLocalClip,
  deleteLocalClipsByProject,
  getLocalProject,
} from "@/lib/local-db";
import { getVideoBlob, saveClipBlob, saveVideoBlob } from "@/lib/idb-storage";
import { loadFFmpeg, getVideoMetadata } from "@/lib/ffmpeg-wasm";
import {
  transcribeVideo,
  analyzeMoments,
  generateHeuristicMoments,
  generateUniformMoments,
  type TranscribeProgress,
} from "@/lib/ai-moments";
import { segmentsToCues, cuesToASS } from "@/lib/subtitles";
import { cn } from "@/lib/utils";
import { toast } from "@/components/ui/sonner";
import {
  formatDuration,
  getProjectStatusLabel,
  getProjectStatusColor,
} from "@/lib/format";
import {
  PROCESSING_STAGES,
  SUBTITLE_STYLES,
  type AIMoment,
  type AnalysisConfig,
  type Clip,
  type Project,
  type TranscriptResult,
  type TranscriptSegment,
  type SubtitleCue,
} from "@/lib/types";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import { YouTubePlayer } from "@/components/youtube-player";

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

type StageStatus = "pending" | "active" | "done" | "error";

interface StageState {
  id: string;
  label: string;
  status: StageStatus;
  progress: number; // 0-100
  detail?: string;
}

export function ProcessingView() {
  const navigate = useAppStore((s) => s.navigate);
  const activeProjectId = useAppStore((s) => s.activeProjectId);
  const upsertProject = useAppStore((s) => s.upsertProject);
  const upsertClips = useAppStore((s) => s.upsertClips);
  const setFFmpegLoading = useAppStore((s) => s.setFFmpegLoading);
  const setFFmpegReady = useAppStore((s) => s.setFFmpegReady);

  const [project, setProject] = useState<Project | null>(null);
  const [stages, setStages] = useState<StageState[]>([]);
  const [overallProgress, setOverallProgress] = useState(0);
  const [moments, setMoments] = useState<AIMoment[]>([]);
  const [clips, setClips] = useState<Clip[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [videoURL, setVideoURL] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);
  const [ffmpegLoadingMsg, setFfmpegLoadingMsg] = useState<string | null>(null);
  const [transcriptPreview, setTranscriptPreview] = useState<string | null>(null);
  const startedRef = useRef(false);

  // ============ Cargar el proyecto activo ============
  useEffect(() => {
    if (!activeProjectId) {
      navigate("dashboard");
      return;
    }
    const proj = getLocalProject(activeProjectId);
    if (!proj) {
      navigate("dashboard");
      return;
    }
    setProject(proj);
    // Crear objectURL si hay blob
    if (proj.videoBlobId) {
      getVideoBlob(proj.videoBlobId).then((blob) => {
        if (blob) setVideoURL(URL.createObjectURL(blob));
      });
    }
  }, [activeProjectId, navigate]);

  // ============ YouTube Pipeline (descarga + recorte real) ============
  // Descarga el vídeo de YouTube y recorta clips reales con ffmpeg.wasm.
  // Los clips son MP4 recortados (no embeds), con efectos virales y subtítulos.
  const runYouTubeFastPipeline = useCallback(async (
    proj: Project,
    ytId: string,
    config: AnalysisConfig
  ) => {
    const initialStages: StageState[] = PROCESSING_STAGES.map((s) => ({
      id: s.id,
      label: s.label,
      status: "pending" as const,
      progress: 0,
    }));
    setStages(initialStages);

    const updateStage = (id: string, patch: Partial<StageState>) => {
      setStages((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
    };

    const updateProjectState = (patch: Partial<Project>) => {
      setProject((prev) => (prev ? { ...prev, ...patch } : prev));
      updateLocalProject(proj.id, patch);
      upsertProject({ ...proj, ...patch, updatedAt: new Date().toISOString() });
    };

    try {
      // Etapa 1: Importar (metadata instantánea)
      updateStage("importing", { status: "done", progress: 100, detail: "Vídeo de YouTube" });
      setOverallProgress(5);

      // Etapa 2: Descargar el vídeo completo de YouTube
      updateStage("extracting-audio", { status: "active", progress: 20, detail: "Descargando vídeo de YouTube…" });
      setOverallProgress(10);

      const { downloadYouTubeVideo } = await import("@/lib/yt-downloader");
      const { saveVideoBlob } = await import("@/lib/idb-storage");
      const { loadFFmpeg, getVideoMetadata } = await import("@/lib/ffmpeg-wasm");

      let videoBlob: Blob | null = null;
      let duration = 0;
      let videoBlobId: string | null = null;

      try {
        const result = await downloadYouTubeVideo(proj.sourceUrl!, {
          quality: 720,
          onProgress: (p) => {
            const pct = Math.round(p.ratio * 100);
            updateStage("extracting-audio", {
              progress: 20 + pct * 0.6,
              detail: p.message || `Descargando… ${pct}%`,
            });
            setOverallProgress(10 + pct * 0.3);
          },
        });

        if (result && result.blob) {
          videoBlob = result.blob;
          duration = result.duration || 0;
          videoBlobId = `vid_${proj.id}_${Date.now()}`;
          await saveVideoBlob(videoBlobId, videoBlob);
          updateProjectState({ videoBlobId, duration, fileSize: videoBlob.size });
        }
      } catch (dlErr) {
        console.warn("Descarga de YouTube falló:", dlErr);
      }

      if (!videoBlob) {
        // La descarga automática falló — YouTube bloquea servidores cloud.
        // Pero NO abortamos: generamos clips con el reproductor controlado de YouTube.
        // El YouTubeClipPlayer bloquea el seeking fuera del rango del clip.
        updateStage("extracting-audio", { status: "done", progress: 100, detail: "Usando reproductor controlado de YouTube" });
        duration = proj.duration || 600;
        setOverallProgress(30);

        toast.info("Descarga automática no disponible", {
          description: "Los clips se previsualizarán con un reproductor controlado que solo reproduce el fragmento del clip.",
          duration: 6000,
        });
      }

      // Si la descarga funcionó, obtener duración y cargar ffmpeg
      if (videoBlob) {
        // Obtener duración real del blob si no la tenemos
        if (!duration) {
          try {
            const meta = await getVideoMetadata(videoBlob);
            if (meta && meta.duration > 0) duration = meta.duration;
          } catch {
            duration = proj.duration || 600;
          }
        }
        updateProjectState({ duration });
        updateStage("extracting-audio", { status: "done", progress: 100, detail: `Descargado (${(videoBlob.size / 1024 / 1024).toFixed(1)}MB)` });
        setOverallProgress(35);

        // Cargar ffmpeg.wasm para recortar
        updateStage("transcribing", { status: "active", progress: 30, detail: "Cargando motor de recorte…" });
        await loadFFmpeg();
      }

      updateStage("transcribing", { status: "done", progress: 100, detail: videoBlob ? "Listo para recortar" : "Sin transcripción" });
      setOverallProgress(40);

      // Etapa 3-4: Análisis IA para detectar mejores momentos
      updateStage("analyzing", { status: "active", progress: 50, detail: "Analizando con IA…" });

      let finalMoments: AIMoment[] = [];
      try {
        const { analyzeMoments } = await import("@/lib/ai-moments");
        const syntheticSegments: Array<{ start: number; end: number; text: string }> = [];
        const segCount = Math.min(Math.floor(duration / 30), 20);
        for (let i = 0; i < segCount; i++) {
          syntheticSegments.push({
            start: i * (duration / segCount),
            end: (i + 1) * (duration / segCount),
            text: `Segmento ${i + 1} del vídeo "${proj.title}". Tipo: ${config.contentType}.`,
          });
        }

        const analysis = await analyzeMoments(syntheticSegments, {
          numClips: config.numClips,
          minDuration: config.minDuration,
          maxDuration: config.maxDuration,
          contentType: config.contentType,
          language: config.language,
          videoDuration: duration,
        });

        if (analysis && analysis.moments.length > 0) {
          finalMoments = analysis.moments;
        }
      } catch (err) {
        console.warn("Análisis IA no disponible:", err);
      }

      if (finalMoments.length === 0) {
        finalMoments = generateUniformMoments(
          config.numClips,
          config.minDuration,
          config.maxDuration,
          duration
        );
      }

      setMoments(finalMoments);
      updateStage("analyzing", { status: "done", progress: 100 });
      updateStage("scoring", { status: "done", progress: 100 });
      updateStage("selecting", { status: "done", progress: 100, detail: `${finalMoments.length} momentos seleccionados` });
      setOverallProgress(55);

      // Etapa 5: Recortar clips reales con ffmpeg.wasm (si tenemos el vídeo)
      updateStage("rendering", { status: "active", progress: 0, detail: "Recortando clips…" });

      deleteLocalClipsByProject(proj.id);
      const generatedClips: Clip[] = [];
      const targetWidth = 720;
      const targetHeight = 1280;

      for (let i = 0; i < finalMoments.length; i++) {
        const m = finalMoments[i];
        updateStage("rendering", {
          progress: (i / finalMoments.length) * 100,
          detail: `Recortando clip ${i + 1} de ${finalMoments.length}…`,
        });
        setOverallProgress(55 + (i / finalMoments.length) * 40);

        let clipBlobId: string | null = null;
        let thumbUrl: string | null = `https://img.youtube.com/vi/${ytId}/hqdefault.jpg`;
        let clipSubtitles: string | null = null;

        // Si tenemos el vídeo descargado, recortar el clip real
        if (videoBlob) {
          try {
            const { renderFullClip } = await import("@/lib/ffmpeg-wasm");
            const result = await renderFullClip(videoBlob, {
              start: m.start,
              end: m.end,
              srtContent: null,
              width: targetWidth,
              height: targetHeight,
              cropMode: "blur",
              onProgress: (stage, ratio) => {
                updateStage("rendering", {
                  progress: ((i + ratio) / finalMoments.length) * 100,
                  detail: `Clip ${i + 1}: ${stage}…`,
                });
              },
            });

            if (result && result.clipBlob) {
              clipBlobId = `clip_${proj.id}_${i}_${Date.now()}`;
              const { saveClipBlob } = await import("@/lib/idb-storage");
              await saveClipBlob(clipBlobId, result.clipBlob);

              if (result.thumbnailBlob) {
                try {
                  const { blobToDataURL } = await import("@/lib/ffmpeg-wasm");
                  thumbUrl = await blobToDataURL(result.thumbnailBlob);
                } catch {
                  // mantener thumbnail de YouTube
                }
              }
            }
          } catch (err) {
            console.warn(`Error recortando clip ${i + 1}:`, err);
          }
        }

        // Generar efectos virales para el clip
        let viralEffects: import("@/lib/viral-effects").ClipEffectsConfig | null = null;
        try {
          const { generateViralEffects } = await import("@/lib/viral-effects");
          viralEffects = generateViralEffects({
            clipDuration: m.end - m.start,
            category: m.category,
            emotion: m.emotion,
            contentType: config.contentType,
            transcript: m.text,
          });
        } catch (e) {
          console.warn("No se pudieron generar efectos virales:", e);
        }

        // Generar subtítulos
        if (config.autoSubtitles) {
          const clipDur = m.end - m.start;
          const subtitleCues = [
            { start: 0, end: clipDur * 0.5, text: m.description || "Momento clave" },
            { start: clipDur * 0.5, end: clipDur, text: m.reason || "Alto potencial viral" },
          ];
          clipSubtitles = JSON.stringify(subtitleCues);
        }

        const clip: Clip = {
          id: clipBlobId || `ytclip_${proj.id}_${i}_${Date.now()}`,
          projectId: proj.id,
          startTime: m.start,
          endTime: m.end,
          duration: m.end - m.start,
          viralScore: m.viralScore,
          description: m.description,
          category: m.category,
          emotion: m.emotion,
          reason: m.reason,
          transcript: m.text,
          subtitles: clipSubtitles,
          clipBlobId,
          thumbnailUrl: thumbUrl,
          aspectRatio: "9:16",
          resolution: `${targetWidth}x${targetHeight}`,
          status: "ready" as const,
          editConfig: viralEffects ? JSON.stringify(viralEffects) : null,
          selected: false,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        saveLocalClip(clip);
        generatedClips.push(clip);
      }

      setClips(generatedClips);
      upsertClips(generatedClips);
      updateStage("rendering", { status: "done", progress: 100, detail: `${generatedClips.length} clips recortados` });

      updateProjectState({
        status: "done",
        progress: 100,
        currentStage: null,
        momentsCount: finalMoments.length,
        clipsCount: generatedClips.length,
      });
      setOverallProgress(100);
      setProcessing(false);

      const recortados = generatedClips.filter((c) => c.clipBlobId).length;
      toast.success("¡Clips generados!", {
        description: `${recortados} clips recortados, ${generatedClips.length - recortados} en modo embed.`,
      });
    } catch (err) {
      console.error("YouTube pipeline error:", err);
      const msg = err instanceof Error ? err.message : "Error desconocido";
      setError(msg);
      updateProjectState({ status: "error", errorMessage: msg });
      setProcessing(false);
      toast.error("Error en el procesamiento", { description: msg });
    }
  }, [upsertProject, upsertClips]);

  // ============ Pipeline principal ============
  const runPipeline = useCallback(async () => {
    if (!project || startedRef.current) return;
    startedRef.current = true;
    setProcessing(true);
    setError(null);

    const config: AnalysisConfig = project.analysisConfig
      ? JSON.parse(project.analysisConfig)
      : {
          contentType: "general",
          numClips: 5,
          minDuration: 15,
          maxDuration: 45,
          outputFormat: "9:16",
          prioritize: [],
          autoSubtitles: true,
          subtitleStyle: "tiktok",
          language: "es",
          quality: "1080p",
        };

    // Detectar YouTube Fast Mode
    const ytConfig = config as AnalysisConfig & { youtubeId?: string; youtubeFastMode?: boolean };
    if (ytConfig.youtubeFastMode && ytConfig.youtubeId) {
      // ===== YOUTUBE FAST MODE =====
      // No descargar el vídeo. Generar clips con timestamps y previsualizar con embeds.
      return runYouTubeFastPipeline(project, ytConfig.youtubeId, config);
    }

    // ===== MODO NORMAL (archivos subidos / URLs descargadas) =====
    if (!project.videoBlobId) {
      setError("No se encontró el vídeo para procesar.");
      setProcessing(false);
      return;
    }

    const initialStages: StageState[] = PROCESSING_STAGES.map((s) => ({
      id: s.id,
      label: s.label,
      status: "pending",
      progress: 0,
    }));
    setStages(initialStages);

    const updateStage = (id: string, patch: Partial<StageState>) => {
      setStages((prev) =>
        prev.map((s) => (s.id === id ? { ...s, ...patch } : s))
      );
    };

    const updateProjectState = (patch: Partial<Project>) => {
      setProject((prev) => (prev ? { ...prev, ...patch } : prev));
      if (project) {
        const updated = { ...project, ...patch, updatedAt: new Date().toISOString() };
        updateLocalProject(project.id, patch);
        upsertProject(updated);
      }
    };

    try {
      // ===== Etapa 1: Cargar ffmpeg.wasm =====
      setFfmpegLoadingMsg("Cargando motor de vídeo (ffmpeg.wasm)…");
      setFFmpegLoading(true);
      await loadFFmpeg();
      setFFmpegReady(true);
      setFFmpegLoading(false);
      setFfmpegLoadingMsg(null);
      updateStage("importing", { status: "done", progress: 100 });

      // ===== Etapa 2: Extraer audio + segmentar =====
      updateStage("extracting-audio", { status: "active" });
      updateProjectState({ status: "analyzing", currentStage: "extracting-audio", progress: 5 });

      const videoBlob = await getVideoBlob(project.videoBlobId);
      if (!videoBlob) {
        throw new Error("No se encontró el vídeo en el almacenamiento del navegador.");
      }

      // Leer metadatos si no los tenemos
      if (!project.duration) {
        try {
          const meta = await getVideoMetadata(videoBlob);
          if (meta && meta.duration > 0) {
            updateProjectState({
              duration: meta.duration,
              width: meta.width,
              height: meta.height,
              resolution: `${meta.width}x${meta.height}`,
            });
          }
        } catch {
          // no fatal
        }
      }

      updateStage("extracting-audio", { status: "done", progress: 100 });

      // ===== Etapa 3-4: Transcribir con IA =====
      updateStage("transcribing", { status: "active" });
      updateProjectState({ currentStage: "transcribing", progress: 15 });

      const transcribeProgressHandler = (p: TranscribeProgress) => {
        const ratio = p.total > 0 ? p.current / p.total : 0;
        if (p.stage === "extracting") {
          updateStage("extracting-audio", { status: "active", progress: ratio * 100, detail: p.message });
        } else if (p.stage === "transcribing") {
          updateStage("transcribing", { status: "active", progress: ratio * 100, detail: p.message });
        } else if (p.stage === "done") {
          updateStage("transcribing", { status: "done", progress: 100, detail: "Transcripción completada" });
        }
        // Actualizar progreso global
        setOverallProgress(15 + ratio * 30);
      };

      const transcript = await transcribeVideo(videoBlob, {
        language: config.language,
        segmentSeconds: 25, // límite del ASR z-ai es 30s; 25s con margen
        onProgress: transcribeProgressHandler,
      });

      // Si la transcripción falla, NO abortar. Continuar con generación heurística.
      if (!transcript || transcript.segments.length === 0) {
        console.warn("Transcripción sin resultados, continuando con clips heurísticos");
        updateStage("transcribing", { status: "done", progress: 100, detail: "Transcripción omitida (usando detección heurística)" });
        toast.warning("Transcripción no disponible", {
          description: "Generando clips con detección heurística de momentos.",
        });
      } else {
        // Guardar transcript en el proyecto
        updateProjectState({
          transcript: JSON.stringify(transcript),
          currentStage: "analyzing",
        });
        setTranscriptPreview(transcript.segments.slice(0, 5).map((s) => s.text).join(" "));
      }

      // ===== Etapa 5: Analizar con IA (LLM) =====
      updateStage("analyzing", { status: "active" });
      updateStage("scoring", { status: "active" });
      updateProjectState({ progress: 50 });

      let analysis;
      if (transcript && transcript.segments.length > 0) {
        try {
          analysis = await analyzeMoments(transcript.segments, {
            numClips: config.numClips,
            minDuration: config.minDuration,
            maxDuration: config.maxDuration,
            contentType: config.contentType,
            language: config.language,
            videoDuration: project.duration,
          });
        } catch (err) {
          console.warn("Análisis IA falló, usando heurística:", err);
        }
      }

      let finalMoments: AIMoment[];
      if (analysis && analysis.moments.length > 0) {
        finalMoments = analysis.moments;
      } else if (transcript && transcript.segments.length > 0) {
        finalMoments = generateHeuristicMoments(transcript.segments, {
          numClips: config.numClips,
          minDuration: config.minDuration,
          maxDuration: config.maxDuration,
          videoDuration: project.duration,
        });
      } else {
        // Sin transcripción: generar momentos distribuidos uniformemente
        finalMoments = generateUniformMoments(
          config.numClips,
          config.minDuration,
          config.maxDuration,
          project.duration || 600
        );
      }

      setMoments(finalMoments);
      updateStage("analyzing", { status: "done", progress: 100 });
      updateStage("scoring", { status: "done", progress: 100 });
      updateStage("selecting", { status: "done", progress: 100, detail: `${finalMoments.length} momentos seleccionados` });

      // ===== Etapa 6: Renderizar clips verticales =====
      updateStage("rendering", { status: "active" });
      updateProjectState({ status: "rendering", currentStage: "rendering", progress: 60 });

      // Limpiar clips previos del proyecto
      deleteLocalClipsByProject(project.id);

      const subtitleStyle = SUBTITLE_STYLES.find((s) => s.id === config.subtitleStyle) ?? SUBTITLE_STYLES[0];
      const generatedClips: Clip[] = [];
      // Forzar 720p por defecto para mayor estabilidad de ffmpeg.wasm (memory limits).
      const targetHeight = 1280;
      const targetWidth = 720;

      for (let i = 0; i < finalMoments.length; i++) {
        const m = finalMoments[i];
        updateStage("rendering", {
          progress: (i / finalMoments.length) * 100,
          detail: `Renderizando clip ${i + 1} de ${finalMoments.length}…`,
        });
        setOverallProgress(60 + (i / finalMoments.length) * 38);

        try {
          // Generar subtítulos del clip (cues relativos al clip) para el editor (overlay HTML/CSS).
          // NOTA: No quemamos subtítulos en ffmpeg.wasm porque el filtro `subtitles=` causa
          // "memory access out of bounds" en el core single-thread. Los subtítulos se
          // muestran como overlay en el reproductor del editor y se pueden exportar como SRT.
          // El usuario puede pedir "quemar subtítulos" en el editor para un clip concreto.
          let cues: SubtitleCue[] = [];
          if (config.autoSubtitles && transcript && transcript.segments.length > 0) {
            cues = segmentsToCues(
              transcript.segments,
              m.start,
              m.end,
              42,
              3.5
            );
          }

          // Generar subtítulos SRT del clip para quemarlos en el vídeo
          let srtContent: string | null = null;
          if (config.autoSubtitles && transcript && transcript.segments.length > 0) {
            try {
              const { cuesToSRT } = await import("@/lib/subtitles");
              srtContent = cuesToSRT(cues);
            } catch (e) {
              console.warn("No se pudo generar SRT:", e);
            }
          }

          // Generar efectos virales para el clip
          let viralEffects: import("@/lib/viral-effects").ClipEffectsConfig | null = null;
          try {
            const { generateViralEffects } = await import("@/lib/viral-effects");
            viralEffects = generateViralEffects({
              clipDuration: m.end - m.start,
              category: m.category,
              emotion: m.emotion,
              contentType: config.contentType,
              transcript: m.text,
            });
          } catch (e) {
            console.warn("No se pudieron generar efectos virales:", e);
          }

          // Renderizar el clip CON subtítulos quemados
          const { renderFullClip } = await import("@/lib/ffmpeg-wasm");
          const result = await renderFullClip(videoBlob, {
            start: m.start,
            end: m.end,
            srtContent, // Quemar subtítulos en el clip
            width: targetWidth,
            height: targetHeight,
            cropMode: "blur",
            onProgress: (stage, ratio) => {
              const sub = (i + ratio) / finalMoments.length;
              updateStage("rendering", {
                progress: sub * 100,
                detail: `Clip ${i + 1}: ${stage}…`,
              });
            },
          });

          if (!result || !result.clipBlob) {
            console.warn(`[ViralCut] No se pudo renderizar el clip ${i + 1}`);
            continue;
          }

          // Guardar el clip en IndexedDB
          const clipBlobId = `clip_${project.id}_${i}_${Date.now()}`;
          console.log(`[ViralCut] Clip ${i + 1} renderizado (${(result.clipBlob.size / 1024 / 1024).toFixed(2)}MB), guardando en IndexedDB…`);
          try {
            await saveClipBlob(clipBlobId, result.clipBlob);
            console.log(`[ViralCut] Clip ${i + 1} guardado en IndexedDB con id ${clipBlobId}`);
          } catch (saveErr) {
            console.error(`[ViralCut] Error guardando clip ${i + 1} en IndexedDB:`, saveErr);
            continue;
          }

          // Crear miniatura como data URL si existe
          let thumbUrl: string | null = null;
          if (result.thumbnailBlob) {
            try {
              thumbUrl = await blobToDataURL(result.thumbnailBlob);
            } catch (e) {
              console.warn(`[ViralCut] No se pudo convertir miniatura a dataURL:`, e);
            }
          }

          // Fallback: generar miniatura con <video> + canvas si ffmpeg no la generó
          if (!thumbUrl && videoBlob) {
            try {
              const { generateThumbnail } = await import("@/lib/ffmpeg-wasm");
              const thumbBlob = await generateThumbnail(videoBlob, m.start + 1, 480);
              if (thumbBlob) {
                thumbUrl = await blobToDataURL(thumbBlob);
              }
            } catch (e) {
              console.warn(`[ViralCut] Fallback thumbnail falló:`, e);
            }
          }

          // Crear el clip en localStorage con efectos virales
          const clip: Clip = {
            id: clipBlobId,
            projectId: project.id,
            startTime: m.start,
            endTime: m.end,
            duration: m.end - m.start,
            viralScore: m.viralScore,
            description: m.description,
            category: m.category,
            emotion: m.emotion,
            reason: m.reason,
            transcript: m.text,
            subtitles: cues.length > 0 ? JSON.stringify(cues) : null,
            clipBlobId,
            thumbnailUrl: thumbUrl,
            aspectRatio: "9:16",
            resolution: `${targetWidth}x${targetHeight}`,
            status: "ready",
            editConfig: viralEffects ? JSON.stringify(viralEffects) : null,
            selected: false,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          };
          saveLocalClip(clip);
          generatedClips.push(clip);
        } catch (err) {
          console.error(`Error renderizando clip ${i + 1}:`, err);
          // continuar con el siguiente
        }
      }

      setClips(generatedClips);
      upsertClips(generatedClips);
      updateStage("rendering", { status: "done", progress: 100, detail: `${generatedClips.length} clips generados` });

      // ===== Finalizar =====
      updateProjectState({
        status: "done",
        progress: 100,
        currentStage: null,
        momentsCount: finalMoments.length,
        clipsCount: generatedClips.length,
      });
      setOverallProgress(100);
      setProcessing(false);

      toast.success("Proceso completado", {
        description: `${generatedClips.length} clips verticales generados.`,
      });
    } catch (err) {
      console.error("Pipeline error:", err);
      const msg = err instanceof Error ? err.message : "Error desconocido";
      setError(msg);
      updateProjectState({
        status: "error",
        errorMessage: msg,
      });
      setProcessing(false);
      toast.error("Error en el procesamiento", { description: msg });
    }
  }, [project, upsertProject, upsertClips, setFFmpegLoading, setFFmpegReady]);

  // ============ Auto-iniciar pipeline ============
  useEffect(() => {
    if (project && !processing && !error && project.status === "queued") {
      // Iniciar si tiene vídeo (modo normal) o si es YouTube fast mode
      const config = project.analysisConfig ? JSON.parse(project.analysisConfig) : {};
      const isYtFast = config.youtubeFastMode === true;
      if (project.videoBlobId || isYtFast) {
        void runPipeline();
      }
    }
  }, [project, processing, error, runPipeline]);

  // ============ Reintentar ============
  const handleRetry = () => {
    startedRef.current = false;
    setError(null);
    setStages([]);
    setMoments([]);
    setClips([]);
    setOverallProgress(0);
    if (project) {
      updateLocalProject(project.id, { status: "queued", errorMessage: null, progress: 0 });
      setProject({ ...project, status: "queued", errorMessage: null, progress: 0 });
    }
  };

  // ============ Render ============
  if (!project) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-8 w-8 animate-spin text-violet-400" />
      </div>
    );
  }

  const isDraftUrl = project.status === "draft" && !project.videoBlobId;

  return (
    <div className="space-y-6">
      {/* Header con volver */}
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => navigate("dashboard")}
            aria-label="Volver"
          >
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div className="min-w-0">
            <h2 className="truncate text-lg font-bold text-foreground">
              {project.title}
            </h2>
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Badge variant="outline" className={cn("gap-1", getProjectStatusColor(project.status))}>
                {getProjectStatusLabel(project.status)}
              </Badge>
              {project.duration > 0 && (
                <span className="flex items-center gap-1">
                  <Clock className="h-3 w-3" />
                  {formatDuration(project.duration)}
                </span>
              )}
              {project.resolution && <span>· {project.resolution}</span>}
            </div>
          </div>
        </div>
        {error && (
          <Button onClick={handleRetry} variant="outline" size="sm">
            <RotateCcw className="mr-1.5 h-4 w-4" />
            Reintentar
          </Button>
        )}
        {project.status === "done" && clips.length > 0 && (
          <Button
            onClick={() => navigate("clips", { projectId: project.id })}
            className="bg-gradient-to-r from-violet-600 to-blue-600 text-white"
          >
            Ver clips
            <Sparkles className="ml-1.5 h-4 w-4" />
          </Button>
        )}
      </div>

      {/* Estado: draft URL sin vídeo */}
      {isDraftUrl && (
        <Card className="border-amber-500/30 bg-amber-500/5">
          <CardContent className="flex flex-col items-center gap-4 p-8 text-center">
            <AlertCircle className="h-10 w-10 text-amber-400" />
            <div className="space-y-1">
              <h3 className="text-base font-semibold">Este proyecto necesita un archivo de vídeo</h3>
              <p className="text-sm text-muted-foreground">
                Importaste una URL pero no se puede descargar en el navegador. Sube el archivo
                para procesarlo.
              </p>
            </div>
            <Button
              onClick={() => navigate("new-project")}
              className="bg-gradient-to-r from-violet-600 to-blue-600 text-white"
            >
              <Upload className="mr-1.5 h-4 w-4" />
              Subir vídeo
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Progreso global */}
      {!isDraftUrl && (
        <Card className="border-border bg-card/50">
          <CardContent className="space-y-4 p-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                {ffmpegLoadingMsg ? (
                  <Loader2 className="h-4 w-4 animate-spin text-violet-400" />
                ) : processing ? (
                  <Loader2 className="h-4 w-4 animate-spin text-violet-400" />
                ) : error ? (
                  <AlertCircle className="h-4 w-4 text-red-400" />
                ) : project.status === "done" ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                ) : (
                  <Circle className="h-4 w-4 text-muted-foreground" />
                )}
                <span className="text-sm font-medium">
                  {ffmpegLoadingMsg ??
                    (processing
                      ? "Procesando…"
                      : error
                        ? "Error"
                        : project.status === "done"
                          ? "Completado"
                          : "En espera")}
                </span>
              </div>
              <span className="text-sm font-mono text-muted-foreground">
                {Math.round(overallProgress)}%
              </span>
            </div>
            <Progress value={overallProgress} className="h-2" />

            {/* Etapas */}
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {stages.map((stage) => {
                const Icon = STAGE_ICONS[stage.id] ?? Circle;
                return (
                  <div
                    key={stage.id}
                    className={cn(
                      "rounded-lg border p-3 transition-colors",
                      stage.status === "done"
                        ? "border-emerald-500/30 bg-emerald-500/5"
                        : stage.status === "active"
                          ? "border-violet-500/40 bg-violet-500/10"
                          : stage.status === "error"
                            ? "border-red-500/30 bg-red-500/5"
                            : "border-border bg-card/40 opacity-60"
                    )}
                  >
                    <div className="flex items-center gap-2">
                      {stage.status === "done" ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                      ) : stage.status === "active" ? (
                        <Loader2 className="h-4 w-4 shrink-0 animate-spin text-violet-400" />
                      ) : stage.status === "error" ? (
                        <AlertCircle className="h-4 w-4 shrink-0 text-red-400" />
                      ) : (
                        <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
                      )}
                      <span className="text-xs font-medium">{stage.label}</span>
                    </div>
                    {stage.detail && (
                      <p className="mt-1 text-[10px] text-muted-foreground">{stage.detail}</p>
                    )}
                    {stage.status === "active" && stage.progress > 0 && (
                      <Progress value={stage.progress} className="mt-2 h-1" />
                    )}
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_1fr]">
        {/* Vídeo original */}
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-muted-foreground">Vídeo original</h3>
          <Card className="overflow-hidden border-border bg-black">
            <CardContent className="p-0">
              {videoURL ? (
                <video
                  src={videoURL}
                  controls
                  className="aspect-video w-full"
                  preload="metadata"
                />
              ) : project.sourceType === "url" && project.sourceUrl ? (
                <YouTubePlayerFromUrl url={project.sourceUrl} />
              ) : (
                <div className="flex aspect-video items-center justify-center text-muted-foreground">
                  <Film className="h-12 w-12" />
                </div>
              )}
            </CardContent>
          </Card>
          {transcriptPreview && (
            <div className="rounded-lg border border-border bg-card/40 p-3">
              <p className="mb-1 text-xs font-semibold text-muted-foreground">
                Vista previa de la transcripción
              </p>
              <p className="text-xs text-foreground/80 line-clamp-3">{transcriptPreview}</p>
            </div>
          )}
        </div>

        {/* Momentos detectados */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-muted-foreground">
              Momentos detectados ({moments.length})
            </h3>
            {clips.length > 0 && (
              <Badge variant="secondary" className="gap-1">
                <Video className="h-3 w-3" />
                {clips.length} clips listos
              </Badge>
            )}
          </div>
          <div className="max-h-[500px] space-y-2 overflow-y-auto pr-1">
            {moments.length === 0 && !processing && (
              <div className="rounded-lg border border-dashed border-border bg-card/30 p-6 text-center text-xs text-muted-foreground">
                Los momentos aparecerán aquí cuando la IA termine el análisis.
              </div>
            )}
            {moments.map((m, i) => {
              const clip = clips.find((c) => c.startTime === m.start && c.endTime === m.end);
              return (
                <Card
                  key={i}
                  className={cn(
                    "border-border bg-card/50 transition-colors",
                    clip && "border-emerald-500/30 bg-emerald-500/5"
                  )}
                >
                  <CardContent className="flex items-start gap-3 p-3">
                    <div
                      className={cn(
                        "flex h-10 w-10 shrink-0 flex-col items-center justify-center rounded-full border-2 text-xs font-bold",
                        m.viralScore >= 85
                          ? "border-emerald-500/50 text-emerald-400"
                          : m.viralScore >= 70
                            ? "border-violet-500/50 text-violet-400"
                            : m.viralScore >= 50
                              ? "border-sky-500/50 text-sky-400"
                              : "border-amber-500/50 text-amber-400"
                      )}
                    >
                      {m.viralScore}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className="text-[10px]">
                          {m.category}
                        </Badge>
                        <span className="text-[10px] text-muted-foreground">
                          {formatDuration(m.start)} - {formatDuration(m.end)}
                        </span>
                        {clip && (
                          <Badge variant="secondary" className="ml-auto text-[10px] text-emerald-400">
                            <CheckCircle2 className="mr-1 h-2.5 w-2.5" /> Listo
                          </Badge>
                        )}
                      </div>
                      <p className="mt-1 text-xs font-medium text-foreground line-clamp-2">
                        {m.description}
                      </p>
                      <p className="mt-0.5 text-[10px] text-muted-foreground line-clamp-2">
                        {m.text}
                      </p>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      </div>

      {project.status === "done" && clips.length > 0 && (
        <Card className="border-emerald-500/30 bg-emerald-500/5">
          <CardContent className="flex flex-col items-center gap-3 p-6 text-center">
            <CheckCircle2 className="h-10 w-10 text-emerald-400" />
            <div className="space-y-1">
              <h3 className="text-base font-semibold">Proceso completado</h3>
              <p className="text-sm text-muted-foreground">
                Se generaron {clips.length} clips verticales 9:16 con IA. Revísalos y exporta los que quieras.
              </p>
            </div>
            <Button
              onClick={() => navigate("clips", { projectId: project.id })}
              className="bg-gradient-to-r from-violet-600 to-blue-600 text-white"
            >
              Ver mis clips
              <Sparkles className="ml-1.5 h-4 w-4" />
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

// ============ Helpers ============

function blobToDataURL(blob: Blob): Promise<string> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => resolve("");
    reader.readAsDataURL(blob);
  });
}

function YouTubePlayerFromUrl({ url }: { url: string }) {
  // Extraer YouTube ID
  const match = url.match(
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/shorts\/)([a-zA-Z0-9_-]{11})/
  );
  const videoId = match?.[1];
  if (!videoId) {
    return (
      <div className="flex aspect-video items-center justify-center text-muted-foreground">
        <Film className="h-12 w-12" />
      </div>
    );
  }
  return (
    <div className="aspect-video w-full">
      <YouTubePlayer videoId={videoId} />
    </div>
  );
}
