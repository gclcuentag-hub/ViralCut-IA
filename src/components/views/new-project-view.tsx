"use client";

import { useState, useRef, useCallback } from "react";
import {
  Sparkles,
  Link as LinkIcon,
  Upload,
  UploadCloud,
  Youtube,
  Twitch,
  Gamepad2,
  FileVideo,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  Loader2,
  Film,
  Scissors,
  Clock,
  Smartphone,
  Subtitles,
  Languages,
  Info,
  Wand2,
} from "lucide-react";

import { cn } from "@/lib/utils";
import { useAppStore } from "@/lib/store";
import { createLocalProject } from "@/lib/local-db";
import { saveVideoBlob } from "@/lib/idb-storage";
import { getVideoMetadata } from "@/lib/ffmpeg-wasm";
import { extractYouTubeId, fetchYouTubeMetadata, youtubeThumbnail } from "@/lib/youtube";
import { toast } from "@/components/ui/sonner";
import {
  detectPlatform,
  formatBytes,
  formatDuration,
  ALLOWED_VIDEO_EXTENSIONS,
  MAX_UPLOAD_SIZE,
} from "@/lib/format";
import {
  CONTENT_TYPES,
  RECOMMENDED_DURATIONS,
  SUBTITLE_STYLES,
  type ContentType,
  type AnalysisConfig,
  type Platform,
} from "@/lib/types";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Separator } from "@/components/ui/separator";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";

export function NewProjectView() {
  const navigate = useAppStore((s) => s.navigate);
  const upsertProject = useAppStore((s) => s.upsertProject);

  const [tab, setTab] = useState<"upload" | "url">("upload");
  const [url, setUrl] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [filePreview, setFilePreview] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [readingMeta, setReadingMeta] = useState(false);
  const [videoMeta, setVideoMeta] = useState<{ duration: number; width: number; height: number } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Configuración de análisis
  const [contentType, setContentType] = useState<ContentType>("general");
  const [numClips, setNumClips] = useState(5);
  const [minDuration, setMinDuration] = useState(15);
  const [maxDuration, setMaxDuration] = useState(45);
  const [autoSubtitles, setAutoSubtitles] = useState(true);
  const [subtitleStyle, setSubtitleStyle] = useState("tiktok");
  const [language, setLanguage] = useState("es");
  const [quality, setQuality] = useState<"720p" | "1080p">("1080p");

  // ============ Manejo de archivo ============

  const handleFileSelect = useCallback(
    async (selectedFile: File | null) => {
      if (!selectedFile) return;

      // Validar extensión
      const ext = selectedFile.name.split(".").pop()?.toLowerCase();
      if (!ext || !ALLOWED_VIDEO_EXTENSIONS.includes(`.${ext}`)) {
        toast.error("Formato no soportado", {
          description: `Formatos válidos: ${ALLOWED_VIDEO_EXTENSIONS.join(", ")}`,
        });
        return;
      }

      // Validar tamaño
      if (selectedFile.size > MAX_UPLOAD_SIZE) {
        toast.error("Archivo demasiado grande", {
          description: `Máximo ${formatBytes(MAX_UPLOAD_SIZE)}. Tu archivo: ${formatBytes(selectedFile.size)}`,
        });
        return;
      }

      setFile(selectedFile);
      setVideoMeta(null);

      // Crear preview URL
      const previewUrl = URL.createObjectURL(selectedFile);
      setFilePreview(previewUrl);

      // Leer metadatos con ffmpeg.wasm (en background)
      setReadingMeta(true);
      try {
        const meta = await getVideoMetadata(selectedFile);
        if (meta) {
          setVideoMeta({ duration: meta.duration, width: meta.width, height: meta.height });
        }
      } catch (err) {
        console.warn("No se pudieron leer metadatos:", err);
      } finally {
        setReadingMeta(false);
      }
    },
    []
  );

  const onDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      const droppedFile = e.dataTransfer.files?.[0];
      if (droppedFile) handleFileSelect(droppedFile);
    },
    [handleFileSelect]
  );

  const onFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    if (selected) handleFileSelect(selected);
  };

  // ============ Manejo de URL ============

  const platformInfo = url ? detectPlatform(url) : null;
  const isYouTube = platformInfo?.platform === "youtube";

  // ============ Crear proyecto ============

  const handleAnalyze = async () => {
    setUploading(true);
    try {
      if (tab === "upload" && file) {
        // 1. Guardar el blob del vídeo en IndexedDB
        const videoBlobId = `vid_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        await saveVideoBlob(videoBlobId, file);

        // 2. Crear el proyecto en localStorage
        const config: AnalysisConfig = {
          contentType,
          numClips,
          minDuration,
          maxDuration,
          outputFormat: "9:16",
          prioritize: [],
          autoSubtitles,
          subtitleStyle,
          language,
          quality,
        };

        const project = createLocalProject({
          title: file.name.replace(/\.[^.]+$/, ""),
          sourceType: "upload",
          videoBlobId,
          platform: "local",
          thumbnailUrl: filePreview,
          duration: videoMeta?.duration ?? 0,
          resolution: videoMeta ? `${videoMeta.width}x${videoMeta.height}` : null,
          width: videoMeta?.width ?? null,
          height: videoMeta?.height ?? null,
          fileSize: file.size,
          status: "queued",
          progress: 0,
          currentStage: "importing",
          analysisConfig: JSON.stringify(config),
          contentType,
          language,
        });

        upsertProject(project);
        toast.success("Vídeo importado", {
          description: "Iniciando análisis con IA…",
        });

        // Navegar a la vista de procesamiento
        navigate("processing", { projectId: project.id });
      } else if (tab === "url" && url && platformInfo?.valid) {
        // === YouTube Fast Mode ===
        // Para YouTube: NO descargar el vídeo. Generar clips con timestamps,
        // efectos virales y subtítulos. Se previsualiza con embeds de YouTube.
        if (isYouTube) {
          const ytId = extractYouTubeId(url);
          if (ytId) {
            const config: AnalysisConfig = {
              contentType,
              numClips,
              minDuration,
              maxDuration,
              outputFormat: "9:16",
              prioritize: [],
              autoSubtitles,
              subtitleStyle,
              language,
              quality,
            };

            // Obtener metadata de YouTube vía oEmbed (título, miniatura)
            let ytTitle = url.slice(0, 60);
            let ytThumb = youtubeThumbnail(ytId, "max");
            try {
              const meta = await fetchYouTubeMetadata(url);
              if (meta) {
                ytTitle = meta.title;
                ytThumb = meta.thumbnail;
              }
            } catch {
              // no fatal
            }

            const project = createLocalProject({
              title: ytTitle,
              sourceType: "url",
              sourceUrl: url,
              platform: "youtube",
              thumbnailUrl: ytThumb,
              duration: 0, // se obtendrá en el cliente via YouTube IFrame API
              status: "queued",
              progress: 0,
              currentStage: "importing",
              analysisConfig: JSON.stringify({ ...config, youtubeId: ytId, youtubeFastMode: true }),
              contentType,
              language,
            });

            upsertProject(project);
            toast.success("Vídeo de YouTube importado", {
              description: "Generando clips con efectos virales…",
            });
            navigate("processing", { projectId: project.id });
            return;
          }
        }

        // === DESCARGA Y RECORTE REAL (no YouTube) ===
        // Para Twitch/Kick/enlaces directos: descargar al navegador.
        const videoBlobId = `vid_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        const downloadProgress = { ratio: 0, message: "" };
        let downloadToastId: string | number | undefined;

        // Toast persistente para mostrar el progreso de descarga
        downloadToastId = toast.loading("Descargando vídeo…", {
          description: "Obteniendo información…",
        });

        try {
          const { downloadAndSaveVideo } = await import("@/lib/downloader");
          const result = await downloadAndSaveVideo(url, videoBlobId, {
            quality: 720,
            onProgress: (p) => {
              downloadProgress.ratio = p.ratio;
              downloadProgress.message = p.message;
              if (p.stage === "info") {
                toast.loading("Descargando vídeo…", {
                  id: downloadToastId,
                  description: p.message,
                });
              } else if (p.stage === "downloading") {
                const pct = Math.round(p.ratio * 100);
                toast.loading(`Descargando vídeo… ${pct}%`, {
                  id: downloadToastId,
                  description: p.message,
                });
              }
            },
          });

          if (!result || !result.blob) {
            toast.error("No se pudo descargar el vídeo", {
              id: downloadToastId,
              description: "El servidor no devolvió un stream válido. Si es de YouTube, puede que el vídeo esté protegido.",
            });
            setUploading(false);
            return;
          }

          // Crear el proyecto con el vídeo ya descargado
          const config: AnalysisConfig = {
            contentType,
            numClips,
            minDuration,
            maxDuration,
            outputFormat: "9:16",
            prioritize: [],
            autoSubtitles,
            subtitleStyle,
            language,
            quality,
          };

          const project = createLocalProject({
            title: result.title || url.slice(0, 60),
            sourceType: "url",
            sourceUrl: url,
            videoBlobId,
            platform: platformInfo.platform as Platform,
            thumbnailUrl: result.thumbnail,
            duration: result.duration || 0,
            resolution: result.width && result.height ? `${result.width}x${result.height}` : null,
            width: result.width ?? null,
            height: result.height ?? null,
            fileSize: result.blob.size,
            status: "queued",
            progress: 0,
            currentStage: "importing",
            analysisConfig: JSON.stringify(config),
            contentType,
            language,
          });

          upsertProject(project);
          toast.success("Vídeo descargado", {
            id: downloadToastId,
            description: "Iniciando análisis con IA…",
          });

          navigate("processing", { projectId: project.id });
        } catch (err) {
          console.error("Error descargando:", err);
          const msg = err instanceof Error ? err.message : "Error desconocido";
          toast.error("Error al descargar el vídeo", {
            id: downloadToastId,
            description: msg + " — Si es de YouTube, prueba con un enlace directo a MP4 o sube el archivo manualmente.",
            duration: 8000,
          });
          setUploading(false);
          return;
        }
      } else {
        toast.error("Faltan datos", {
          description: tab === "upload" ? "Selecciona un archivo de vídeo." : "Introduce una URL válida.",
        });
      }
    } catch (err) {
      console.error("handleAnalyze error:", err);
      toast.error("Error al iniciar el análisis", {
        description: err instanceof Error ? err.message : "Error desconocido",
      });
    } finally {
      setUploading(false);
    }
  };

  const canAnalyze =
    (tab === "upload" && Boolean(file)) ||
    (tab === "url" && Boolean(url) && Boolean(platformInfo?.valid));

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <Wand2 className="h-5 w-5 text-violet-400" />
          <h2 className="text-xl font-bold tracking-tight text-foreground">
            Nuevo análisis de vídeo
          </h2>
        </div>
        <p className="text-sm text-muted-foreground">
          Importa un vídeo largo, retransmisión o grabación. La IA detectará los mejores
          momentos y generará clips verticales 9:16 listos para redes sociales.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        {/* Columna izquierda: importación */}
        <div className="space-y-4">
          <Tabs value={tab} onValueChange={(v) => setTab(v as "upload" | "url")}>
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="upload">
                <Upload className="mr-2 h-4 w-4" />
                Subir archivo
              </TabsTrigger>
              <TabsTrigger value="url">
                <LinkIcon className="mr-2 h-4 w-4" />
                Desde URL
              </TabsTrigger>
            </TabsList>

            {/* Tab: subida de archivo */}
            <TabsContent value="upload" className="mt-4">
              <Card className="border-border bg-card/50">
                <CardContent className="p-0">
                  <div
                    onDrop={onDrop}
                    onDragOver={(e) => e.preventDefault()}
                    onClick={() => fileInputRef.current?.click()}
                    className={cn(
                      "flex cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed p-8 text-center transition-colors",
                      file
                        ? "border-violet-500/40 bg-violet-500/5"
                        : "border-border hover:border-violet-500/40 hover:bg-violet-500/5"
                    )}
                  >
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept={ALLOWED_VIDEO_EXTENSIONS.join(",")}
                      onChange={onFileChange}
                      className="hidden"
                    />
                    {file ? (
                      <>
                        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-violet-500/15 text-violet-400">
                          <FileVideo className="h-7 w-7" />
                        </div>
                        <div className="space-y-1">
                          <p className="font-medium text-foreground">{file.name}</p>
                          <p className="text-xs text-muted-foreground">
                            {formatBytes(file.size)}
                            {videoMeta
                              ? ` · ${formatDuration(videoMeta.duration)} · ${videoMeta.width}×${videoMeta.height}`
                              : readingMeta
                                ? " · leyendo metadatos…"
                                : ""}
                          </p>
                        </div>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            setFile(null);
                            setFilePreview(null);
                            setVideoMeta(null);
                          }}
                          className="text-muted-foreground"
                        >
                          Cambiar archivo
                        </Button>
                      </>
                    ) : (
                      <>
                        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-violet-500/15 text-violet-400">
                          <UploadCloud className="h-7 w-7" />
                        </div>
                        <div className="space-y-1">
                          <p className="font-medium text-foreground">
                            Arrastra un vídeo o haz clic para seleccionar
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {ALLOWED_VIDEO_EXTENSIONS.join(" · ")} · hasta {formatBytes(MAX_UPLOAD_SIZE)}
                          </p>
                        </div>
                      </>
                    )}
                  </div>

                  {/* Preview del vídeo subido */}
                  {filePreview && (
                    <div className="mt-4 overflow-hidden rounded-lg border border-border bg-black">
                      <video
                        src={filePreview}
                        controls
                        className="aspect-video w-full"
                        preload="metadata"
                      />
                    </div>
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            {/* Tab: URL */}
            <TabsContent value="url" className="mt-4">
              <Card className="border-border bg-card/50">
                <CardContent className="space-y-4 p-5">
                  <div className="space-y-2">
                    <Label htmlFor="video-url">URL del vídeo</Label>
                    <Input
                      id="video-url"
                      type="url"
                      placeholder="https://youtube.com/watch?v=… o enlace .mp4 directo"
                      value={url}
                      onChange={(e) => setUrl(e.target.value)}
                    />
                  </div>

                  {url && platformInfo && (
                    <div
                      className={cn(
                        "flex items-center gap-2 rounded-lg border p-3 text-xs",
                        platformInfo.valid
                          ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-400"
                          : "border-amber-500/30 bg-amber-500/10 text-amber-400"
                      )}
                    >
                      {platformInfo.valid ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0" />
                      ) : (
                        <AlertTriangle className="h-4 w-4 shrink-0" />
                      )}
                      <div>
                        {platformInfo.valid ? (
                          <span>
                            Plataforma detectada:{" "}
                            <span className="font-semibold">{platformInfo.platform}</span>
                          </span>
                        ) : (
                          <span>{platformInfo.reason}</span>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Plataformas soportadas */}
                  <div className="flex flex-wrap gap-2">
                    <Badge variant="outline" className="gap-1.5">
                      <Youtube className="h-3.5 w-3.5 text-red-500" /> YouTube
                    </Badge>
                    <Badge variant="outline" className="gap-1.5">
                      <Twitch className="h-3.5 w-3.5 text-violet-500" /> Twitch
                    </Badge>
                    <Badge variant="outline" className="gap-1.5">
                      <Gamepad2 className="h-3.5 w-3.5 text-emerald-500" /> Kick
                    </Badge>
                    <Badge variant="outline" className="gap-1.5">
                      <Film className="h-3.5 w-3.5 text-sky-500" /> MP4/MOV/MKV
                    </Badge>
                  </div>

                  <div className="flex items-start gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-xs text-emerald-400">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <p>
                      <strong>Descarga automática:</strong> Pega una URL de YouTube, Twitch,
                      Kick o un enlace directo a MP4 y pulsa &quot;Analizar vídeo&quot;. El sistema
                      descargará el vídeo automáticamente y empezará el análisis. Para vídeos
                      muy largos (más de 10 min) puede tardar 1-2 minutos en descargarse.
                    </p>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>

          {/* Aviso de derechos */}
          <div className="flex items-start gap-2 rounded-lg border border-border bg-card/40 p-3 text-xs text-muted-foreground">
            <ShieldCheck className="h-4 w-4 shrink-0 text-emerald-400" />
            <p>
              Asegúrate de tener los derechos o autorización para usar el contenido.
              ViralCut AI no se hace responsable del uso indebido de vídeos de terceros.
            </p>
          </div>
        </div>

        {/* Columna derecha: configuración */}
        <div className="space-y-4">
          <Card className="border-border bg-card/50">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-2 text-base">
                <Sparkles className="h-4 w-4 text-violet-400" />
                Configuración del análisis
              </CardTitle>
              <CardDescription className="text-xs">
                Define qué tipo de momentos buscar y cómo generar los clips
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-5">
              {/* Tipo de contenido */}
              <div className="space-y-2">
                <Label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Tipo de contenido
                </Label>
                <Select value={contentType} onValueChange={(v) => setContentType(v as ContentType)}>
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CONTENT_TYPES.map((ct) => (
                      <SelectItem key={ct.value} value={ct.value}>
                        <div className="flex flex-col">
                          <span className="font-medium">{ct.label}</span>
                          <span className="text-[10px] text-muted-foreground">{ct.description}</span>
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Número de clips */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    <Scissors className="h-3.5 w-3.5" />
                    Número de clips
                  </Label>
                  <Badge variant="secondary">{numClips}</Badge>
                </div>
                <Slider
                  value={[numClips]}
                  min={3}
                  max={8}
                  step={1}
                  onValueChange={(v) => setNumClips(v[0])}
                />
                <div className="flex justify-between text-[10px] text-muted-foreground">
                  <span>3</span>
                  <span>8</span>
                </div>
              </div>

              {/* Duración */}
              <div className="space-y-2">
                <Label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  <Clock className="h-3.5 w-3.5" />
                  Duración objetivo
                </Label>
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <span className="text-[10px] text-muted-foreground">Mín (s)</span>
                    <Select value={String(minDuration)} onValueChange={(v) => setMinDuration(Number(v))}>
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {RECOMMENDED_DURATIONS.map((d) => (
                          <SelectItem key={d} value={String(d)}>
                            {d}s
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <span className="text-[10px] text-muted-foreground">Máx (s)</span>
                    <Select value={String(maxDuration)} onValueChange={(v) => setMaxDuration(Number(v))}>
                      <SelectTrigger className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {RECOMMENDED_DURATIONS.filter((d) => d >= minDuration).map((d) => (
                          <SelectItem key={d} value={String(d)}>
                            {d}s
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>

              {/* Formato vertical */}
              <div className="space-y-2">
                <Label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  <Smartphone className="h-3.5 w-3.5" />
                  Formato y calidad
                </Label>
                <div className="flex gap-2">
                  <Badge variant="secondary" className="gap-1.5">
                    <Smartphone className="h-3 w-3" /> 9:16 vertical
                  </Badge>
                  <Select value={quality} onValueChange={(v) => setQuality(v as "720p" | "1080p")}>
                    <SelectTrigger className="h-7 w-28 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="1080p">1080×1920</SelectItem>
                      <SelectItem value="720p">720×1280</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <Separator />

              {/* Subtítulos */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <Label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    <Subtitles className="h-3.5 w-3.5" />
                    Subtítulos automáticos
                  </Label>
                  <Switch checked={autoSubtitles} onCheckedChange={setAutoSubtitles} />
                </div>
                {autoSubtitles && (
                  <Select value={subtitleStyle} onValueChange={setSubtitleStyle} disabled={!autoSubtitles}>
                    <SelectTrigger className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {SUBTITLE_STYLES.map((s) => (
                        <SelectItem key={s.id} value={s.id}>
                          {s.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </div>

              {/* Idioma */}
              <div className="space-y-2">
                <Label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  <Languages className="h-3.5 w-3.5" />
                  Idioma del audio
                </Label>
                <RadioGroup
                  value={language}
                  onValueChange={setLanguage}
                  className="grid grid-cols-3 gap-2"
                >
                  <Label className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-border p-2 text-xs has-[:checked]:border-violet-500 has-[:checked]:bg-violet-500/10">
                    <RadioGroupItem value="es" className="h-3 w-3" />
                    Español
                  </Label>
                  <Label className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-border p-2 text-xs has-[:checked]:border-violet-500 has-[:checked]:bg-violet-500/10">
                    <RadioGroupItem value="en" className="h-3 w-3" />
                    Inglés
                  </Label>
                  <Label className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-border p-2 text-xs has-[:checked]:border-violet-500 has-[:checked]:bg-violet-500/10">
                    <RadioGroupItem value="auto" className="h-3 w-3" />
                    Auto
                  </Label>
                </RadioGroup>
              </div>
            </CardContent>
          </Card>

          {/* Botón ANALIZAR */}
          <Button
            onClick={handleAnalyze}
            disabled={!canAnalyze || uploading}
            className={cn(
              "w-full bg-gradient-to-r from-violet-600 to-blue-600 text-white shadow-lg shadow-violet-900/30",
              "h-12 text-base font-semibold transition-all hover:brightness-110 active:scale-[0.98]"
            )}
          >
            {uploading ? (
              <>
                <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                Preparando…
              </>
            ) : (
              <>
                <Sparkles className="mr-2 h-5 w-5" />
                Analizar vídeo
              </>
            )}
          </Button>
          {!canAnalyze && (
            <p className="text-center text-xs text-muted-foreground">
              {tab === "upload" ? "Sube un archivo para empezar" : "Introduce una URL válida"}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
