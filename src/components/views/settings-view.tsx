"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Settings as SettingsIcon,
  Save,
  HardDrive,
  Trash2,
  Info,
  Database,
  Palette,
  Subtitles,
  Languages,
  Scissors,
  Film,
  Sparkles,
  Code,
  ExternalLink,
  Loader2,
  CheckCircle2,
  Smartphone,
  Cpu,
  Brain,
} from "lucide-react";

import { cn } from "@/lib/utils";
import { toast } from "@/components/ui/sonner";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Slider } from "@/components/ui/slider";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import { useAppStore } from "@/lib/store";
import {
  getLocalProjects,
  getLocalClips,
  saveLocalProjects,
  saveLocalClips,
  getSetting,
  setSetting,
} from "@/lib/local-db";
import {
  getStorageEstimate,
  cleanupOrphanBlobs,
  deleteVideoBlob,
  deleteClipBlob,
} from "@/lib/idb-storage";
import { formatBytes } from "@/lib/format";
import { SUBTITLE_STYLES } from "@/lib/types";

// ===== Claves de settings =====
const SETTING_KEYS = {
  subtitleStyle: "default.subtitleStyle",
  quality: "default.quality",
  language: "default.language",
  numClips: "default.numClips",
} as const;

const DEFAULTS = {
  subtitleStyle: "tiktok",
  quality: "1080p",
  language: "es",
  numClips: 5,
} as const;

// ===== Opciones de UI =====
const QUALITY_OPTIONS = [
  { value: "1080p", label: "1080p", hint: "Alta calidad" },
  { value: "720p", label: "720p", hint: "Más rápido" },
];

const LANGUAGE_OPTIONS = [
  { value: "es", label: "Español" },
  { value: "en", label: "Inglés" },
  { value: "auto", label: "Auto (detectar)" },
];

const TECH_BADGES = [
  "Next.js 16",
  "React 19",
  "TypeScript",
  "Tailwind CSS",
  "ffmpeg.wasm",
  "z-ai SDK",
];

export function SettingsView() {
  const navigate = useAppStore((s) => s.navigate);
  const setProjects = useAppStore((s) => s.setProjects);
  const setClips = useAppStore((s) => s.setClips);

  // ===== Estado de la pestaña activa =====
  const [tab, setTab] = useState<"general" | "storage" | "about">("general");

  return (
    <div className="space-y-6">
      {/* ===== Cabecera ===== */}
      <header className="space-y-1.5">
        <h1 className="bg-gradient-to-r from-violet-500 via-violet-400 to-blue-400 bg-clip-text text-2xl font-bold tracking-tight text-transparent sm:text-3xl">
          Configuración
        </h1>
        <p className="text-sm text-muted-foreground sm:text-base">
          Personaliza los valores por defecto y gestiona el almacenamiento del
          navegador
        </p>
      </header>

      <Tabs
        value={tab}
        onValueChange={(v) => setTab(v as typeof tab)}
        className="w-full"
      >
        <TabsList className="grid w-full grid-cols-3 sm:w-auto">
          <TabsTrigger value="general" className="gap-1.5">
            <SettingsIcon className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">General</span>
          </TabsTrigger>
          <TabsTrigger value="storage" className="gap-1.5">
            <HardDrive className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Almacenamiento</span>
          </TabsTrigger>
          <TabsTrigger value="about" className="gap-1.5">
            <Info className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Acerca de</span>
          </TabsTrigger>
        </TabsList>

        {/* ===== Tab General ===== */}
        <TabsContent value="general" className="mt-4">
          <GeneralTab />
        </TabsContent>

        {/* ===== Tab Almacenamiento ===== */}
        <TabsContent value="storage" className="mt-4">
          <StorageTab
            navigate={navigate}
            setProjects={setProjects}
            setClips={setClips}
          />
        </TabsContent>

        {/* ===== Tab Acerca de ===== */}
        <TabsContent value="about" className="mt-4">
          <AboutTab />
        </TabsContent>
      </Tabs>
    </div>
  );
}

// =============================================================
// Tab General: preferencias por defecto
// =============================================================
function GeneralTab() {
  const [subtitleStyle, setSubtitleStyle] = useState<string>(
    DEFAULTS.subtitleStyle
  );
  const [quality, setQuality] = useState<string>(DEFAULTS.quality);
  const [language, setLanguage] = useState<string>(DEFAULTS.language);
  const [numClips, setNumClips] = useState<number>(DEFAULTS.numClips);
  const [saving, setSaving] = useState(false);
  const [loaded, setLoaded] = useState(false);

  // Cargar valores guardados al montar
  useEffect(() => {
    setSubtitleStyle(getSetting(SETTING_KEYS.subtitleStyle, DEFAULTS.subtitleStyle));
    setQuality(getSetting(SETTING_KEYS.quality, DEFAULTS.quality));
    setLanguage(getSetting(SETTING_KEYS.language, DEFAULTS.language));
    const savedNum = Number(
      getSetting(SETTING_KEYS.numClips, String(DEFAULTS.numClips))
    );
    if (!Number.isNaN(savedNum) && savedNum >= 3 && savedNum <= 8) {
      setNumClips(savedNum);
    }
    setLoaded(true);
  }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      // Pequeña espera para feedback visual del botón
      await new Promise((r) => setTimeout(r, 250));
      setSetting(SETTING_KEYS.subtitleStyle, subtitleStyle);
      setSetting(SETTING_KEYS.quality, quality);
      setSetting(SETTING_KEYS.language, language);
      setSetting(SETTING_KEYS.numClips, String(numClips));
      toast.success("Preferencias guardadas", {
        description: "Los nuevos valores se usarán en los próximos proyectos.",
      });
    } catch {
      toast.error("Error al guardar", {
        description: "No se pudieron guardar las preferencias.",
      });
    } finally {
      setSaving(false);
    }
  };

  if (!loaded) {
    return (
      <Card className="border-border bg-card/50">
        <CardContent className="flex items-center justify-center py-12">
          <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <Card className="border-border bg-card/50">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Palette className="h-4 w-4 text-violet-400" />
            Preferencias por defecto
          </CardTitle>
          <CardDescription>
            Estos valores se aplican cuando creas un nuevo proyecto. Puedes
            cambiarlos individualmente en cada análisis.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Estilo de subtítulos */}
          <div className="space-y-2">
            <Label
              htmlFor="subtitle-style"
              className="gap-2 text-sm font-medium"
            >
              <Subtitles className="h-4 w-4 text-muted-foreground" />
              Estilo de subtítulos por defecto
            </Label>
            <Select value={subtitleStyle} onValueChange={setSubtitleStyle}>
              <SelectTrigger
                id="subtitle-style"
                className="w-full sm:w-[280px]"
              >
                <SelectValue placeholder="Selecciona un estilo" />
              </SelectTrigger>
              <SelectContent>
                {SUBTITLE_STYLES.map((style) => (
                  <SelectItem key={style.id} value={style.id}>
                    {style.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              Estilo visual de los subtítulos quemados en los clips virales.
            </p>
          </div>

          <Separator />

          {/* Calidad de salida */}
          <div className="space-y-3">
            <Label className="gap-2 text-sm font-medium">
              <Smartphone className="h-4 w-4 text-muted-foreground" />
              Calidad por defecto
            </Label>
            <RadioGroup
              value={quality}
              onValueChange={setQuality}
              className="grid grid-cols-1 gap-2 sm:grid-cols-2"
            >
              {QUALITY_OPTIONS.map((opt) => (
                <label
                  key={opt.value}
                  htmlFor={`quality-${opt.value}`}
                  className={cn(
                    "flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors",
                    quality === opt.value
                      ? "border-violet-500/40 bg-violet-500/10"
                      : "border-border bg-card/40 hover:border-border hover:bg-accent/30"
                  )}
                >
                  <RadioGroupItem
                    id={`quality-${opt.value}`}
                    value={opt.value}
                    className="mt-0.5"
                  />
                  <div className="space-y-0.5">
                    <p className="text-sm font-medium text-foreground">
                      {opt.label}
                    </p>
                    <p className="text-xs text-muted-foreground">{opt.hint}</p>
                  </div>
                </label>
              ))}
            </RadioGroup>
          </div>

          <Separator />

          {/* Idioma */}
          <div className="space-y-3">
            <Label className="gap-2 text-sm font-medium">
              <Languages className="h-4 w-4 text-muted-foreground" />
              Idioma por defecto
            </Label>
            <RadioGroup
              value={language}
              onValueChange={setLanguage}
              className="grid grid-cols-1 gap-2 sm:grid-cols-3"
            >
              {LANGUAGE_OPTIONS.map((opt) => (
                <label
                  key={opt.value}
                  htmlFor={`lang-${opt.value}`}
                  className={cn(
                    "flex cursor-pointer items-center gap-3 rounded-lg border p-3 transition-colors",
                    language === opt.value
                      ? "border-violet-500/40 bg-violet-500/10"
                      : "border-border bg-card/40 hover:border-border hover:bg-accent/30"
                  )}
                >
                  <RadioGroupItem
                    id={`lang-${opt.value}`}
                    value={opt.value}
                  />
                  <span className="text-sm font-medium text-foreground">
                    {opt.label}
                  </span>
                </label>
              ))}
            </RadioGroup>
          </div>

          <Separator />

          {/* Número de clips */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <Label
                htmlFor="num-clips"
                className="gap-2 text-sm font-medium"
              >
                <Scissors className="h-4 w-4 text-muted-foreground" />
                Número de clips por proyecto
              </Label>
              <span className="inline-flex h-7 min-w-9 items-center justify-center rounded-md bg-violet-500/15 px-2 text-sm font-semibold text-violet-300">
                {numClips}
              </span>
            </div>
            <Slider
              id="num-clips"
              min={3}
              max={8}
              step={1}
              value={[numClips]}
              onValueChange={(v) => setNumClips(v[0] ?? DEFAULTS.numClips)}
              className="w-full"
            />
            <div className="flex justify-between text-[11px] text-muted-foreground">
              <span>3 (mínimo)</span>
              <span>8 (máximo)</span>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Botón guardar */}
      <div className="flex justify-end">
        <Button
          onClick={handleSave}
          disabled={saving}
          className="gap-2 bg-gradient-to-r from-violet-600 to-blue-600 text-white hover:from-violet-500 hover:to-blue-500"
        >
          {saving ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Save className="h-4 w-4" />
          )}
          {saving ? "Guardando..." : "Guardar preferencias"}
        </Button>
      </div>
    </div>
  );
}

// =============================================================
// Tab Almacenamiento: gestión de IndexedDB + localStorage
// =============================================================
function StorageTab({
  navigate,
  setProjects,
  setClips,
}: {
  navigate: ReturnType<typeof useAppStore.getState>["navigate"];
  setProjects: ReturnType<typeof useAppStore.getState>["setProjects"];
  setClips: ReturnType<typeof useAppStore.getState>["setClips"];
}) {
  const [storage, setStorage] = useState<{
    usage: number;
    quota: number;
  } | null>(null);
  const [counts, setCounts] = useState<{ projects: number; clips: number }>({
    projects: 0,
    clips: 0,
  });
  const [cleaning, setCleaning] = useState(false);
  const [deletingAll, setDeletingAll] = useState(false);

  // Refresca estimación + contadores
  const refresh = async () => {
    const est = await getStorageEstimate();
    setStorage(est);
    setCounts({
      projects: getLocalProjects().length,
      clips: getLocalClips().length,
    });
  };

  useEffect(() => {
    void refresh();
  }, []);

  const usagePct = useMemo(() => {
    if (!storage || storage.quota <= 0) return 0;
    return Math.min(100, Math.round((storage.usage / storage.quota) * 100));
  }, [storage]);

  /** Limpia los blobs huérfanos en IndexedDB. */
  const handleCleanOrphans = async () => {
    setCleaning(true);
    try {
      const projects = getLocalProjects();
      const clips = getLocalClips();
      const validProjectIds = new Set(
        projects.map((p) => p.videoBlobId).filter(Boolean) as string[]
      );
      const validClipIds = new Set(
        clips.map((c) => c.clipBlobId).filter(Boolean) as string[]
      );
      // Incluimos también los IDs de proyecto/clip, ya que el blob puede
      // guardarse con el id del proyecto/clip en algunos flujos.
      projects.forEach((p) => validProjectIds.add(p.id));
      clips.forEach((c) => validClipIds.add(c.id));
      await cleanupOrphanBlobs(validProjectIds, validClipIds);
      toast.success("Limpieza completada", {
        description: "Se han eliminado los blobs huérfanos de IndexedDB.",
      });
      await refresh();
    } catch {
      toast.error("Error en la limpieza", {
        description: "No se pudieron limpiar los blobs huérfanos.",
      });
    } finally {
      setCleaning(false);
    }
  };

  /** Elimina TODOS los proyectos, clips y blobs. Acción destructiva. */
  const handleDeleteAll = async () => {
    if (
      !window.confirm(
        "¿Seguro que quieres eliminar TODOS los proyectos y clips? Esta acción no se puede deshacer. Se borrarán también los vídeos almacenados en IndexedDB."
      )
    )
      return;

    setDeletingAll(true);
    try {
      const projects = getLocalProjects();
      const clips = getLocalClips();

      // Borra todos los blobs de vídeo en IndexedDB
      for (const p of projects) {
        if (p.videoBlobId) {
          await deleteVideoBlob(p.videoBlobId);
        }
        // También intenta por id (algunos flujos guardan con el id del proyecto)
        await deleteVideoBlob(p.id);
      }

      // Borra todos los blobs de clip en IndexedDB
      for (const c of clips) {
        if (c.clipBlobId) {
          await deleteClipBlob(c.clipBlobId);
        }
        await deleteClipBlob(c.id);
      }

      // Limpia localStorage (proyectos + clips, pero mantiene settings)
      saveLocalProjects([]);
      saveLocalClips([]);

      // Limpia el store Zustand
      setProjects([]);
      setClips([]);

      toast.success("Todo eliminado", {
        description:
          "Se han borrado todos los proyectos, clips y blobs almacenados.",
      });

      // Vuelve al dashboard
      navigate("dashboard");
    } catch {
      toast.error("Error al eliminar", {
        description: "No se pudieron eliminar todos los datos.",
      });
    } finally {
      setDeletingAll(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Uso de almacenamiento */}
      <Card className="border-border bg-card/50">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <HardDrive className="h-4 w-4 text-amber-400" />
            Uso de almacenamiento
          </CardTitle>
          <CardDescription>
            Estimación del navegador (navigator.storage.estimate). Incluye
            IndexedDB y otros orígenes del sitio.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {storage ? (
            <>
              <div className="flex items-end justify-between">
                <div>
                  <p className="text-2xl font-bold text-foreground">
                    {formatBytes(storage.usage)}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    de {formatBytes(storage.quota)} totales
                  </p>
                </div>
                <span className="text-sm font-medium text-muted-foreground">
                  {usagePct}%
                </span>
              </div>
              <Progress value={usagePct} className="h-2" />
            </>
          ) : (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Estimando almacenamiento...
            </div>
          )}
        </CardContent>
      </Card>

      {/* Conteo de registros */}
      <Card className="border-border bg-card/50">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Database className="h-4 w-4 text-blue-400" />
            Registros almacenados
          </CardTitle>
          <CardDescription>
            Metadatos guardados en localStorage. Los blobs de vídeo y clip se
            guardan en IndexedDB.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-2 gap-4">
          <div className="rounded-lg border border-border bg-card/40 p-4">
            <div className="flex items-center gap-2 text-muted-foreground">
              <Film className="h-4 w-4" />
              <span className="text-xs font-medium">Proyectos</span>
            </div>
            <p className="mt-2 text-2xl font-bold text-foreground">
              {counts.projects}
            </p>
          </div>
          <div className="rounded-lg border border-border bg-card/40 p-4">
            <div className="flex items-center gap-2 text-muted-foreground">
              <Scissors className="h-4 w-4" />
              <span className="text-xs font-medium">Clips</span>
            </div>
            <p className="mt-2 text-2xl font-bold text-foreground">
              {counts.clips}
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Acciones de mantenimiento */}
      <Card className="border-border bg-card/50">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Sparkles className="h-4 w-4 text-violet-400" />
            Mantenimiento
          </CardTitle>
          <CardDescription>
            Herramientas para liberar espacio y mantener el almacenamiento
            limpio.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-0.5">
              <p className="text-sm font-medium text-foreground">
                Limpiar clips huérfanos
              </p>
              <p className="text-xs text-muted-foreground">
                Elimina los blobs en IndexedDB cuyo proyecto o clip ya no
                existe en localStorage.
              </p>
            </div>
            <Button
              variant="outline"
              onClick={handleCleanOrphans}
              disabled={cleaning}
              className="gap-2"
            >
              {cleaning ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Trash2 className="h-4 w-4" />
              )}
              Limpiar
            </Button>
          </div>

          <Separator />

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-0.5">
              <p className="text-sm font-medium text-red-400">
                Eliminar todos los proyectos
              </p>
              <p className="text-xs text-muted-foreground">
                Borra permanentemente todos los proyectos, clips y blobs de
                vídeo. Esta acción es irreversible.
              </p>
            </div>
            <Button
              variant="destructive"
              onClick={handleDeleteAll}
              disabled={deletingAll}
              className="gap-2"
            >
              {deletingAll ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Trash2 className="h-4 w-4" />
              )}
              Eliminar todo
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

// =============================================================
// Tab Acerca de: info de versión y arquitectura
// =============================================================
function AboutTab() {
  return (
    <div className="space-y-4">
      {/* Tarjeta principal: presentación */}
      <Card className="relative overflow-hidden border-border bg-card/50">
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-violet-500/10 via-transparent to-blue-500/10" />
        <CardContent className="relative space-y-4">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-blue-600 text-white shadow-lg shadow-violet-600/30">
              <Sparkles className="h-5 w-5" />
            </div>
            <div className="space-y-0.5">
              <h2 className="text-xl font-bold tracking-tight text-foreground">
                ViralCut AI
              </h2>
              <p className="text-xs text-muted-foreground">
                Versión 0.3.0 · Clips virales generados con IA
              </p>
            </div>
          </div>
          <p className="text-sm leading-relaxed text-muted-foreground">
            ViralCut AI convierte tus vídeos largos en clips verticales (9:16)
            listos para TikTok, Reels y Shorts. Importa desde YouTube, Twitch o
            Kick, o sube un archivo local. La IA transcribe el contenido,
            detecta los mejores momentos y genera clips con subtítulos virales.
          </p>
        </CardContent>
      </Card>

      {/* Arquitectura */}
      <Card className="border-border bg-card/50">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Cpu className="h-4 w-4 text-violet-400" />
            Arquitectura
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm leading-relaxed text-muted-foreground">
            Procesamiento 100% en el navegador con ffmpeg.wasm. IA mediante
            z-ai-web-dev-sdk (ASR + LLM). Almacenamiento en IndexedDB +
            localStorage. Desplegable en Vercel sin configuración.
          </p>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <ArchPill
              icon={Film}
              title="Cliente"
              desc="ffmpeg.wasm + Web APIs"
              accent="violet"
            />
            <ArchPill
              icon={Brain}
              title="IA"
              desc="z-ai-web-dev-sdk"
              accent="blue"
            />
            <ArchPill
              icon={Database}
              title="Datos"
              desc="IndexedDB + localStorage"
              accent="emerald"
            />
          </div>
        </CardContent>
      </Card>

      {/* Stack técnico */}
      <Card className="border-border bg-card/50">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Code className="h-4 w-4 text-blue-400" />
            Stack técnico
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {TECH_BADGES.map((tech) => (
              <Badge
                key={tech}
                variant="outline"
                className="border-violet-500/30 bg-violet-500/10 text-violet-300"
              >
                {tech}
              </Badge>
            ))}
          </div>

          <Separator />

          {/* Enlace al código fuente (placeholder) */}
          <a
            href="#"
            onClick={(e) => {
              e.preventDefault();
              toast.info("Código fuente", {
                description: "El repositorio aún no está disponible públicamente.",
              });
            }}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-violet-400 hover:text-violet-300 hover:underline"
          >
            Ver código fuente
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </CardContent>
      </Card>

      {/* Pie informativo */}
      <div className="flex items-start gap-2 rounded-lg border border-border bg-card/30 p-3 text-xs text-muted-foreground">
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
        <p>
          Todos tus datos se almacenan localmente en este navegador. No se
          envían a ningún servidor externo salvo las llamadas necesarias a las
          API de IA para transcripción y análisis.
        </p>
      </div>
    </div>
  );
}

/** Pill pequeño para la sección de arquitectura. */
function ArchPill({
  icon: Icon,
  title,
  desc,
  accent,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  desc: string;
  accent: "violet" | "blue" | "emerald";
}) {
  const accents: Record<typeof accent, string> = {
    violet: "bg-violet-500/10 text-violet-400 border-violet-500/30",
    blue: "bg-blue-500/10 text-blue-400 border-blue-500/30",
    emerald: "bg-emerald-500/10 text-emerald-400 border-emerald-500/30",
  };
  return (
    <div className="rounded-lg border border-border bg-card/40 p-3">
      <div
        className={cn(
          "mb-2 flex h-8 w-8 items-center justify-center rounded-md border",
          accents[accent]
        )}
      >
        <Icon className="h-4 w-4" />
      </div>
      <p className="text-sm font-medium text-foreground">{title}</p>
      <p className="text-xs text-muted-foreground">{desc}</p>
    </div>
  );
}

export default SettingsView;
