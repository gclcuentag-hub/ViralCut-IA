"use client";

import { useState, useEffect } from "react";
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
  Square,
  RectangleHorizontal,
  Subtitles,
  Languages,
  X,
  Info,
  Wand2,
} from "lucide-react";

import { cn } from "@/lib/utils";
import { useAppStore } from "@/lib/store";
import { createLocalProject } from "@/lib/local-db";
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
  type ContentType,
  type Project,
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
import { Progress } from "@/components/ui/progress";
import { Separator } from "@/components/ui/separator";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type OutputFormat = "9:16" | "1:1" | "16:9";

const PLATFORM_BADGES: {
  key: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  color: string;
}[] = [
  {
    key: "youtube",
    label: "YouTube",
    icon: Youtube,
    color: "border-red-500/30 bg-red-500/10 text-red-400",
  },
  {
    key: "twitch",
    label: "Twitch",
    icon: Twitch,
    color: "border-violet-500/30 bg-violet-500/10 text-violet-400",
  },
  {
    key: "kick",
    label: "Kick",
    icon: Gamepad2,
    color: "border-emerald-500/30 bg-emerald-500/10 text-emerald-400",
  },
  {
    key: "file",
    label: "MP4/MOV/MKV/WebM",
    icon: FileVideo,
    color: "border-blue-500/30 bg-blue-500/10 text-blue-400",
  },
];

const PLATFORM_LABEL: Record<string, string> = {
  youtube: "YouTube",
  twitch: "Twitch",
  kick: "Kick",
  other: "Archivo de vídeo",
  local: "Archivo local",
};

const OUTPUT_FORMATS: {
  value: OutputFormat;
  label: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    value: "9:16",
    label: "9:16 Vertical",
    desc: "Reels / Shorts / TikTok",
    icon: Smartphone,
  },
  {
    value: "1:1",
    label: "1:1 Cuadrado",
    desc: "Feed de Instagram",
    icon: Square,
  },
  {
    value: "16:9",
    label: "16:9 Horizontal",
    desc: "YouTube / X",
    icon: RectangleHorizontal,
  },
];

const LANGUAGES = [
  { value: "es", label: "Español" },
  { value: "en", label: "Inglés" },
  { value: "auto", label: "Auto-detectar" },
];

/** Convierte un nombre de archivo en un título legible. */
function deriveTitleFromFilename(name: string): string {
  const dot = name.lastIndexOf(".");
  const base = dot > 0 ? name.slice(0, dot) : name;
  return base
    .replace(/[_\-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Fila del resumen en el panel derecho. */
function SummaryRow({
  icon: Icon,
  label,
  value,
  truncate,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
  truncate?: boolean;
}) {
  return (
    <li className="flex items-center gap-3">
      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
        <Icon className="h-3.5 w-3.5" />
      </div>
      <div className="flex min-w-0 flex-1 items-center justify-between gap-2">
        <span className="text-xs text-muted-foreground">{label}</span>
        <span
          className={cn(
            "text-xs font-medium text-foreground",
            truncate && "truncate"
          )}
          title={truncate ? value : undefined}
        >
          {value}
        </span>
      </div>
    </li>
  );
}

export function NewProjectView() {
  const navigate = useAppStore((s) => s.navigate);
  const upsertProject = useAppStore((s) => s.upsertProject);

  const [activeTab, setActiveTab] = useState<"url" | "upload">("url");
  const [url, setUrl] = useState("");
  const [urlPlatform, setUrlPlatform] = useState<{
    platform: string;
    valid: boolean;
    reason?: string;
  } | null>(null);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [sourceFile, setSourceFile] = useState<string | null>(null);
  const [originalName, setOriginalName] = useState<string | null>(null);
  const [uploadMeta, setUploadMeta] = useState<{
    thumbnail?: string | null;
    duration?: number;
    resolution?: string | null;
  }>({});
  const [title, setTitle] = useState("");
  const [contentType, setContentType] = useState<ContentType>("general");
  const [numClips, setNumClips] = useState(10);
  const [minDuration, setMinDuration] = useState(15);
  const [maxDuration, setMaxDuration] = useState(60);
  const [outputFormat, setOutputFormat] = useState<OutputFormat>("9:16");
  const [autoSubtitles, setAutoSubtitles] = useState(true);
  const [language, setLanguage] = useState("es");
  const [submitting, setSubmitting] = useState(false);

  // Detección de plataforma en vivo cuando cambia la URL.
  useEffect(() => {
    if (!url.trim()) {
      setUrlPlatform(null);
      return;
    }
    setUrlPlatform(detectPlatform(url));
  }, [url]);

  // Prefill del título al detectar una URL válida (solo si está vacío).
  useEffect(() => {
    if (urlPlatform?.valid) {
      setTitle(
        (prev) =>
          prev || `Vídeo de ${PLATFORM_LABEL[urlPlatform.platform] ?? "vídeo"}`
      );
    }
  }, [urlPlatform]);

  /** Procesa el archivo seleccionado: valida y sube a /api/upload. */
  const processFile = async (file: File) => {
    if (uploading) return;

    const ext = "." + (file.name.split(".").pop() ?? "").toLowerCase();
    if (!ALLOWED_VIDEO_EXTENSIONS.includes(ext)) {
      toast.error("Formato no soportado", {
        description: `Permitidos: ${ALLOWED_VIDEO_EXTENSIONS.join(", ")}.`,
      });
      return;
    }
    if (file.size > MAX_UPLOAD_SIZE) {
      toast.error("Archivo demasiado grande", {
        description: "El tamaño máximo es de 2 GB.",
      });
      return;
    }

    setUploadFile(file);
    setUploading(true);
    setUploadProgress(5);

    const formData = new FormData();
    formData.append("file", file);

    // Simulación de progreso (fetch no expone progreso de subida real).
    const interval = setInterval(() => {
      setUploadProgress((p) => Math.min(p + Math.random() * 12, 90));
    }, 250);

    try {
      const res = await fetch("/api/upload", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "No se pudo subir el archivo.");
      }
      clearInterval(interval);
      setUploadProgress(100);
      setSourceFile(data.sourceFile);
      setOriginalName(data.originalName);
      setUploadMeta({
        thumbnail: data.thumbnail ?? null,
        duration: data.duration ?? 0,
        resolution: data.resolution ?? null,
      });
      setTitle(deriveTitleFromFilename(data.originalName));
      toast.success("Archivo subido", {
        description: `${data.originalName} · ${formatBytes(data.size)}${
          data.duration ? ` · ${formatDuration(data.duration)}` : ""
        }`,
      });
    } catch (err) {
      clearInterval(interval);
      setUploadProgress(0);
      setUploadFile(null);
      toast.error("Error al subir el archivo", {
        description: err instanceof Error ? err.message : "Error desconocido.",
      });
    } finally {
      setUploading(false);
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) processFile(file);
  };

  const handleClearUpload = () => {
    setSourceFile(null);
    setOriginalName(null);
    setUploadFile(null);
    setUploadProgress(0);
  };

  const handleMinDurationChange = (value: string) => {
    const v = Number(value);
    setMinDuration(v);
    if (v > maxDuration) {
      toast.warning("Duración no coherente", {
        description: "La duración mínima no puede ser mayor que la máxima.",
      });
    }
  };

  const handleMaxDurationChange = (value: string) => {
    const v = Number(value);
    setMaxDuration(v);
    if (v < minDuration) {
      toast.warning("Duración no coherente", {
        description: "La duración máxima no puede ser menor que la mínima.",
      });
    }
  };

  const handleSubmit = async () => {
    const hasUrl = Boolean(url && urlPlatform?.valid);
    if (!sourceFile && !hasUrl) {
      toast.error("Falta el vídeo", {
        description:
          "Importa un vídeo por URL o sube un archivo para continuar.",
      });
      return;
    }
    if (!title.trim()) {
      toast.error("Falta el título", {
        description: "Introduce un título para el proyecto.",
      });
      return;
    }
    if (maxDuration < minDuration) {
      toast.error("Duración no válida", {
        description:
          "La duración máxima debe ser mayor o igual que la mínima.",
      });
      return;
    }

    const body = {
      title: title.trim(),
      sourceType: sourceFile ? ("upload" as const) : ("url" as const),
      sourceUrl: sourceFile ? null : url,
      sourceFile,
      thumbnailUrl: uploadMeta.thumbnail ?? null,
      duration: uploadMeta.duration ?? 0,
      resolution: uploadMeta.resolution ?? null,
      contentType,
      analysisConfig: {
        contentType,
        numClips,
        minDuration,
        maxDuration,
        outputFormat,
        autoSubtitles,
        language,
      },
    };

    setSubmitting(true);
    try {
      // Detectar si es YouTube para extraer el ID
      const ytMatch = url ? url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/shorts\/)([a-zA-Z0-9_-]{11})/) : null;
      const ytId = ytMatch ? ytMatch[1] : null;

      // Construir el análisis config con youtubeId si aplica
      const analysisConfigWithYt = {
        contentType,
        numClips,
        minDuration,
        maxDuration,
        outputFormat,
        autoSubtitles,
        language,
        ...(ytId ? { youtubeId: ytId } : {}),
      };

      // CREAR DIRECTAMENTE EN LOCALSTORAGE (funciona en Vercel sin DB)
      const project = createLocalProject({
        title: title.trim(),
        sourceType: sourceFile ? "upload" : "url",
        sourceUrl: sourceFile ? null : url,
        sourceFile: sourceFile ?? null,
        thumbnailUrl: ytId
          ? `https://img.youtube.com/vi/${ytId}/maxresdefault.jpg`
          : uploadMeta.thumbnail ?? null,
        duration: uploadMeta.duration ?? (ytId ? 600 : 0),
        resolution: uploadMeta.resolution ?? null,
        platform: ytId ? "youtube" : "local",
        contentType,
        analysisConfig: JSON.stringify(analysisConfigWithYt),
        status: "queued",
        progress: 0,
        currentStage: "downloading",
      });

      upsertProject(project);
      navigate("processing", { projectId: project.id });
      toast.success("Proyecto creado", {
        description: "Iniciando análisis del vídeo...",
      });
    } catch (err) {
      console.error("Error al crear proyecto:", err);
      toast.error("Error al crear el proyecto", {
        description: err instanceof Error ? err.message : "Error desconocido.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  // Valores derivados para el resumen.
  const hasSource = Boolean(sourceFile) || Boolean(url && urlPlatform?.valid);
  const contentTypeLabel =
    CONTENT_TYPES.find((c) => c.value === contentType)?.label ?? "General";
  const formatLabel =
    OUTPUT_FORMATS.find((f) => f.value === outputFormat)?.label ?? "9:16";
  const languageLabel =
    LANGUAGES.find((l) => l.value === language)?.label ?? "Español";
  const sourceLabel = sourceFile
    ? "Archivo subido"
    : url && urlPlatform?.valid
      ? `URL · ${PLATFORM_LABEL[urlPlatform.platform] ?? "vídeo"}`
      : "Sin origen";
  const SourceIcon = sourceFile
    ? UploadCloud
    : url && urlPlatform?.valid
      ? LinkIcon
      : FileVideo;
  const sourceDetail = sourceFile
    ? originalName ?? "Archivo subido"
    : url
      ? url
      : "Importa un vídeo para empezar";
  const FormatIcon =
    OUTPUT_FORMATS.find((f) => f.value === outputFormat)?.icon ?? Smartphone;

  return (
    <div className="space-y-6">
      {/* Encabezado */}
      <header className="space-y-2">
        <div className="inline-flex items-center gap-2 rounded-full border border-violet-500/30 bg-violet-500/10 px-3 py-1 text-xs font-medium text-violet-300">
          <Sparkles className="h-3.5 w-3.5" />
          <span>NUEVO PROYECTO</span>
        </div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
          Crea un nuevo análisis
        </h1>
        <p className="max-w-2xl text-sm text-muted-foreground">
          Importa un vídeo desde una URL o súbelo desde tu equipo, configura los
          parámetros del análisis y deja que ViralCut AI detecte los mejores
          momentos.
        </p>
      </header>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        {/* ===== COLUMNA IZQUIERDA ===== */}
        <div className="space-y-6 lg:col-span-3">
          {/* Tarjeta de importación */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <UploadCloud className="h-5 w-5 text-violet-400" />
                Importar vídeo
              </CardTitle>
              <CardDescription>
                Pega un enlace de YouTube, Twitch o Kick, o sube un archivo
                local.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Tabs
                value={activeTab}
                onValueChange={(v) => setActiveTab(v as "url" | "upload")}
              >
                <TabsList>
                  <TabsTrigger value="url" className="gap-1.5">
                    <LinkIcon className="h-3.5 w-3.5" />
                    URL
                  </TabsTrigger>
                  <TabsTrigger value="upload" className="gap-1.5">
                    <Upload className="h-3.5 w-3.5" />
                    Subir archivo
                  </TabsTrigger>
                </TabsList>

                {/* ----- URL ----- */}
                <TabsContent value="url" className="space-y-3 pt-1">
                  <div className="space-y-1.5">
                    <Label htmlFor="url-input">Enlace del vídeo</Label>
                    <Input
                      id="url-input"
                      type="url"
                      inputMode="url"
                      autoComplete="off"
                      placeholder="https://youtube.com/watch?v=..."
                      value={url}
                      onChange={(e) => setUrl(e.target.value)}
                      aria-invalid={Boolean(
                        url && urlPlatform && !urlPlatform.valid
                      )}
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {PLATFORM_BADGES.map((p) => (
                      <span
                        key={p.key}
                        className={cn(
                          "inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium",
                          p.color
                        )}
                      >
                        <p.icon className="h-3 w-3" />
                        {p.label}
                      </span>
                    ))}
                  </div>

                  {urlPlatform && (
                    <div
                      role={urlPlatform.valid ? "status" : "alert"}
                      className={cn(
                        "flex items-center gap-2 rounded-md border px-3 py-2 text-xs",
                        urlPlatform.valid
                          ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-400"
                          : "border-amber-500/30 bg-amber-500/10 text-amber-400"
                      )}
                    >
                      {urlPlatform.valid ? (
                        <>
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                          <span>
                            Plataforma detectada:{" "}
                            {PLATFORM_LABEL[urlPlatform.platform] ??
                              urlPlatform.platform}
                          </span>
                        </>
                      ) : (
                        <>
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                          <span>{urlPlatform.reason ?? "URL no válida."}</span>
                        </>
                      )}
                    </div>
                  )}

                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      toast.info("Próximamente", {
                        description:
                          "La obtención automática de metadatos estará disponible en la FASE 2.",
                      })
                    }
                  >
                    <Info className="h-3.5 w-3.5" />
                    Obtener información
                  </Button>
                </TabsContent>

                {/* ----- Upload ----- */}
                <TabsContent value="upload" className="space-y-3 pt-1">
                  <label
                    htmlFor="file-input"
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      if (uploading) return;
                      const file = e.dataTransfer.files?.[0];
                      if (file) processFile(file);
                    }}
                    className={cn(
                      "flex cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed border-border bg-muted/20 px-6 py-10 text-center transition-colors hover:border-violet-500/40 hover:bg-violet-500/5",
                      uploading && "pointer-events-none opacity-60"
                    )}
                  >
                    <input
                      id="file-input"
                      type="file"
                      accept={ALLOWED_VIDEO_EXTENSIONS.join(",")}
                      onChange={handleFileSelect}
                      className="sr-only"
                      aria-label="Seleccionar archivo de vídeo"
                    />
                    <div className="flex h-12 w-12 items-center justify-center rounded-full bg-violet-500/10 text-violet-400">
                      <UploadCloud className="h-6 w-6" />
                    </div>
                    <div className="space-y-1">
                      <p className="text-sm font-medium text-foreground">
                        Arrastra tu vídeo aquí o haz clic para seleccionar
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        MP4, MOV, MKV, WebM · Máx 2 GB
                      </p>
                    </div>
                  </label>

                  {uploading && (
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs text-muted-foreground">
                        <span className="truncate">
                          Subiendo {uploadFile?.name}...
                        </span>
                        <span className="shrink-0 tabular-nums">
                          {uploadProgress}%
                        </span>
                      </div>
                      <Progress value={uploadProgress} />
                    </div>
                  )}

                  {sourceFile && originalName && !uploading && (
                    <div className="flex items-center gap-2 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-3 py-2">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-medium text-foreground">
                          {originalName}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          {uploadFile ? formatBytes(uploadFile.size) : ""}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleClearUpload}
                        className="shrink-0 rounded p-1 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                        aria-label="Quitar archivo subido"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </TabsContent>
              </Tabs>
            </CardContent>
          </Card>

          {/* Tarjeta de configuración */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Wand2 className="h-5 w-5 text-violet-400" />
                Configuración del análisis
              </CardTitle>
              <CardDescription>
                Ajusta los parámetros para acotar la detección de momentos.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* Título */}
              <div className="space-y-1.5">
                <Label htmlFor="title-input">
                  Título del proyecto <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="title-input"
                  placeholder="Ej. Stream de Minecraft - partida épica"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                />
              </div>

              <Separator />

              {/* Tipo de contenido */}
              <div className="space-y-2">
                <Label className="flex items-center gap-2">
                  <Film className="h-4 w-4 text-muted-foreground" />
                  Tipo de contenido
                </Label>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {CONTENT_TYPES.map((ct) => {
                    const selected = contentType === ct.value;
                    return (
                      <button
                        key={ct.value}
                        type="button"
                        onClick={() => setContentType(ct.value)}
                        aria-pressed={selected}
                        className={cn(
                          "flex flex-col items-start gap-1 rounded-lg border p-3 text-left transition-all",
                          selected
                            ? "border-violet-500/50 bg-violet-500/10 ring-1 ring-violet-500/30"
                            : "border-border bg-card hover:border-violet-500/30 hover:bg-violet-500/5"
                        )}
                      >
                        <span className="text-sm font-medium text-foreground">
                          {ct.label}
                        </span>
                        <span className="line-clamp-1 text-[11px] text-muted-foreground">
                          {ct.description}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <Separator />

              {/* Número de clips */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <Label className="flex items-center gap-2">
                    <Scissors className="h-4 w-4 text-muted-foreground" />
                    Número de clips a generar
                  </Label>
                  <span className="rounded-md bg-violet-500/10 px-2 py-0.5 text-sm font-semibold tabular-nums text-violet-300">
                    {numClips}
                  </span>
                </div>
                <Slider
                  value={[numClips]}
                  onValueChange={(v) => setNumClips(v[0])}
                  min={1}
                  max={30}
                  step={1}
                  aria-label="Número de clips a generar"
                />
                <div className="flex justify-between text-[11px] text-muted-foreground">
                  <span>1</span>
                  <span>30</span>
                </div>
              </div>

              <Separator />

              {/* Duración de los clips */}
              <div className="space-y-3">
                <Label className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-muted-foreground" />
                  Duración de los clips
                </Label>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <span className="text-[11px] text-muted-foreground">
                      Duración mínima
                    </span>
                    <Select
                      value={String(minDuration)}
                      onValueChange={handleMinDurationChange}
                    >
                      <SelectTrigger
                        className="w-full"
                        aria-label="Duración mínima"
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {RECOMMENDED_DURATIONS.map((d) => (
                          <SelectItem key={d} value={String(d)}>
                            {d} s
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <span className="text-[11px] text-muted-foreground">
                      Duración máxima
                    </span>
                    <Select
                      value={String(maxDuration)}
                      onValueChange={handleMaxDurationChange}
                    >
                      <SelectTrigger
                        className="w-full"
                        aria-label="Duración máxima"
                      >
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {RECOMMENDED_DURATIONS.map((d) => (
                          <SelectItem key={d} value={String(d)}>
                            {d} s
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
              </div>

              <Separator />

              {/* Formato de salida */}
              <div className="space-y-3">
                <Label className="flex items-center gap-2">
                  <Smartphone className="h-4 w-4 text-muted-foreground" />
                  Formato de salida
                </Label>
                <RadioGroup
                  value={outputFormat}
                  onValueChange={(v) => setOutputFormat(v as OutputFormat)}
                  className="grid gap-2 sm:grid-cols-3"
                >
                  {OUTPUT_FORMATS.map((fmt) => {
                    const selected = outputFormat === fmt.value;
                    return (
                      <Label
                        key={fmt.value}
                        htmlFor={`fmt-${fmt.value}`}
                        className={cn(
                          "flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-all",
                          selected
                            ? "border-violet-500/50 bg-violet-500/10 ring-1 ring-violet-500/30"
                            : "border-border hover:border-violet-500/30 hover:bg-violet-500/5"
                        )}
                      >
                        <RadioGroupItem
                          id={`fmt-${fmt.value}`}
                          value={fmt.value}
                          className="mt-0.5"
                        />
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-1.5">
                            <fmt.icon className="h-3.5 w-3.5 text-muted-foreground" />
                            <span className="text-sm font-medium text-foreground">
                              {fmt.label}
                            </span>
                          </div>
                          <p className="text-[11px] text-muted-foreground">
                            {fmt.desc}
                          </p>
                        </div>
                      </Label>
                    );
                  })}
                </RadioGroup>
              </div>

              <Separator />

              {/* Subtítulos + idioma */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label className="flex items-center gap-2">
                    <Subtitles className="h-4 w-4 text-muted-foreground" />
                    Subtítulos automáticos
                  </Label>
                  <div className="flex items-start gap-3 rounded-lg border border-border bg-card p-3">
                    <Switch
                      id="subtitles-switch"
                      checked={autoSubtitles}
                      onCheckedChange={setAutoSubtitles}
                      className="mt-0.5"
                    />
                    <div className="space-y-0.5">
                      <Label
                        htmlFor="subtitles-switch"
                        className="cursor-pointer text-sm font-medium"
                      >
                        {autoSubtitles ? "Activados" : "Desactivados"}
                      </Label>
                      <p className="text-[11px] text-muted-foreground">
                        Transcribir con Whisper y generar subtítulos sincronizados.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label className="flex items-center gap-2">
                    <Languages className="h-4 w-4 text-muted-foreground" />
                    Idioma del audio
                  </Label>
                  <Select value={language} onValueChange={setLanguage}>
                    <SelectTrigger
                      className="w-full"
                      aria-label="Idioma del audio"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {LANGUAGES.map((l) => (
                        <SelectItem key={l.value} value={l.value}>
                          {l.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* ===== COLUMNA DERECHA ===== */}
        <div className="lg:col-span-2">
          <div className="space-y-4 lg:sticky lg:top-20">
            {/* Resumen del proyecto */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Sparkles className="h-5 w-5 text-violet-400" />
                  Resumen del proyecto
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <ul className="space-y-2.5 text-sm">
                  <SummaryRow
                    icon={SourceIcon}
                    label="Origen"
                    value={sourceLabel}
                  />
                  <SummaryRow
                    icon={FileVideo}
                    label="Referencia"
                    value={sourceDetail}
                    truncate
                  />
                  <SummaryRow
                    icon={Film}
                    label="Contenido"
                    value={contentTypeLabel}
                  />
                  <SummaryRow
                    icon={Scissors}
                    label="Clips"
                    value={`${numClips}`}
                  />
                  <SummaryRow
                    icon={Clock}
                    label="Duración"
                    value={`${minDuration}–${maxDuration} s`}
                  />
                  <SummaryRow
                    icon={FormatIcon}
                    label="Formato"
                    value={formatLabel}
                  />
                  <SummaryRow
                    icon={Subtitles}
                    label="Subtítulos"
                    value={autoSubtitles ? "Activados" : "Desactivados"}
                  />
                  <SummaryRow
                    icon={Languages}
                    label="Idioma"
                    value={languageLabel}
                  />
                </ul>

                <Separator />

                <Button
                  type="button"
                  size="lg"
                  disabled={submitting || !hasSource || !title.trim()}
                  onClick={handleSubmit}
                  className="w-full gap-2 bg-gradient-to-r from-violet-600 to-violet-500 text-white shadow-lg shadow-violet-600/20 hover:from-violet-500 hover:to-violet-400"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Creando proyecto...
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" />
                      Analizar vídeo
                    </>
                  )}
                </Button>

                {!hasSource && (
                  <p className="text-center text-[11px] text-muted-foreground">
                    Importa un vídeo para activar el análisis.
                  </p>
                )}
              </CardContent>
            </Card>

            {/* Nota de privacidad */}
            <Card className="border-emerald-500/20 bg-emerald-500/5">
              <CardContent className="flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-400">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-medium text-foreground">
                    Procesamiento local
                  </p>
                  <p className="text-[11px] leading-relaxed text-muted-foreground">
                    Tus vídeos se procesan localmente en tu equipo. No se suben a
                    servidores externos.
                  </p>
                </div>
              </CardContent>
            </Card>

            {/* Nota legal */}
            <p className="px-1 text-[11px] leading-relaxed text-muted-foreground">
              Solo analiza contenido del que tengas derechos o autorización.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

export default NewProjectView;
