"use client";

import { useCallback, useEffect, useState } from "react";
import { useTheme } from "next-themes";
import {
  BrainCircuit,
  Cpu,
  Eye,
  Film,
  FolderOpen,
  Globe,
  HardDrive,
  Info,
  Languages,
  Lightbulb,
  Loader2,
  Monitor,
  Moon,
  Plug,
  RotateCcw,
  Save,
  ScanFace,
  Settings as SettingsIcon,
  ShieldCheck,
  Sun,
  Trash2,
  Zap,
} from "lucide-react";

import { cn } from "@/lib/utils";
import { toast } from "@/components/ui/sonner";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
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

/**
 * Preferencias por defecto. Se usan como fallback cuando la API no devuelve
 * una clave concreta y como estado inicial antes de la primera carga.
 */
const DEFAULTS: Record<string, string> = {
  "ui.language": "es",
  "ui.theme": "dark",
  "ui.tips": "true",
  "ui.confirmDelete": "true",
  "export.resolution": "1080p",
  "export.format": "mp4-h264",
  "export.crf": "23",
  "export.fps": "30",
  "export.audioBitrate": "192",
  "storage.path": "./storage",
  "storage.autoClean": "false",
  "storage.maxGb": "10",
  "whisper.model": "base",
  "whisper.language": "es",
  "whisper.useGpu": "true",
  "llm.provider": "ollama",
  "llm.model": "llama3.1",
  "llm.url": "http://localhost:11434",
  "vision.scenes": "true",
  "vision.faces": "true",
  "vision.sensitivity": "50",
};

/** Uso de disco simulado (constante estable para la vista previa). */
const SIMULATED_DISK_USED_GB = 2.3;

export function SettingsView() {
  const [settings, setSettings] = useState<Record<string, string>>(DEFAULTS);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const { setTheme } = useTheme();

  /** Carga las preferencias desde la API. */
  const load = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await fetch("/api/settings", { cache: "no-store" });
      if (!res.ok) throw new Error("fetch");
      const data = (await res.json()) as { settings?: Record<string, string> };
      setSettings({ ...DEFAULTS, ...(data.settings ?? {}) });
    } catch (err) {
      console.error("Error cargando preferencias:", err);
      toast.error("No se pudieron cargar las preferencias");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  /** Lee un valor aplicando el default si no existe. */
  const get = (key: string): string => settings[key] ?? DEFAULTS[key] ?? "";

  /** Lee un valor booleano. */
  const getBool = (key: string): boolean => get(key) === "true";

  /** Lee un valor numérico (0 si no es parseable). */
  const getNum = (key: string): number => {
    const n = Number(get(key));
    return Number.isFinite(n) ? n : 0;
  };

  /** Actualiza una clave del objeto de preferencias. */
  const update = (key: string, value: string) => {
    setSettings((prev) => ({ ...prev, [key]: value }));
  };

  /** Aplica el tema real teniendo en cuenta la opción "Sistema". */
  const applyTheme = (value: string) => {
    if (value === "system") {
      const prefersDark =
        typeof window !== "undefined" && typeof window.matchMedia === "function"
          ? window.matchMedia("(prefers-color-scheme: dark)").matches
          : true;
      setTheme(prefersDark ? "dark" : "light");
    } else {
      setTheme(value);
    }
  };

  /** Guarda todas las preferencias en la API. */
  const save = async () => {
    setIsSaving(true);
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      });
      if (!res.ok) throw new Error("save");
      toast.success("Preferencias guardadas");
    } catch (err) {
      console.error("Error guardando preferencias:", err);
      toast.error("No se pudieron guardar las preferencias");
    } finally {
      setIsSaving(false);
    }
  };

  /** Restablece: recarga los valores desde la API. */
  const reset = async () => {
    await load();
    toast.info("Preferencias restauradas");
  };

  /** Prueba la conexión con Ollama (simulación diferida a la FASE 3). */
  const testOllama = () => {
    const id = toast.loading("Probando conexión con Ollama…");
    window.setTimeout(() => {
      toast.dismiss(id);
      toast.info("La prueba de conexión estará disponible en la FASE 3.");
    }, 1000);
  };

  // Disco usado frente al máximo configurado.
  const maxGb = getNum("storage.maxGb") || 10;
  const diskPct = Math.min(100, (SIMULATED_DISK_USED_GB / maxGb) * 100);

  return (
    <div className="space-y-6 pb-28">
      {/* ===== Banner informativo de fases ===== */}
      <div
        role="note"
        className="flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-amber-300"
      >
        <Info className="mt-0.5 h-4 w-4 shrink-0" />
        <p className="text-xs leading-relaxed">
          Algunas opciones se aplicarán a partir de la{" "}
          <strong className="font-semibold">FASE 3 (IA)</strong> y{" "}
          <strong className="font-semibold">FASE 6 (exportación)</strong>.
        </p>
      </div>

      {isLoading ? (
        <SettingsSkeleton />
      ) : (
        <Tabs defaultValue="general" className="gap-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
            {/* Lista de pestañas: horizontal scroll en móvil, vertical en escritorio */}
            <div className="overflow-x-auto pb-1 lg:w-60 lg:shrink-0 lg:overflow-visible lg:pb-0">
              <TabsList className="flex h-auto w-max min-w-full gap-1 p-1 lg:w-full lg:flex-col lg:items-stretch lg:justify-start">
                <TabsTrigger
                  value="general"
                  className="gap-2 px-3 py-1.5 lg:justify-start"
                >
                  <SettingsIcon className="h-4 w-4" />
                  General
                </TabsTrigger>
                <TabsTrigger
                  value="export"
                  className="gap-2 px-3 py-1.5 lg:justify-start"
                >
                  <Film className="h-4 w-4" />
                  Exportación
                </TabsTrigger>
                <TabsTrigger
                  value="storage"
                  className="gap-2 px-3 py-1.5 lg:justify-start"
                >
                  <HardDrive className="h-4 w-4" />
                  Almacenamiento
                </TabsTrigger>
                <TabsTrigger
                  value="models"
                  className="gap-2 px-3 py-1.5 lg:justify-start"
                >
                  <BrainCircuit className="h-4 w-4" />
                  Modelos de IA
                </TabsTrigger>
              </TabsList>
            </div>

            <div className="min-w-0 flex-1 space-y-6">
              {/* ===== General ===== */}
              <TabsContent value="general" className="mt-0">
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">
                      Preferencias generales
                    </CardTitle>
                    <CardDescription>
                      Idioma, apariencia y comportamiento de la interfaz.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-6">
                    <SettingRow
                      icon={Globe}
                      label="Idioma de la interfaz"
                      desc="Idioma de los textos de la aplicación."
                    >
                      <Select
                        value={get("ui.language")}
                        onValueChange={(v) => update("ui.language", v)}
                      >
                        <SelectTrigger className="w-full sm:w-48">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="es">Español</SelectItem>
                          <SelectItem value="en">English</SelectItem>
                        </SelectContent>
                      </Select>
                    </SettingRow>

                    <Separator />

                    <div className="space-y-3">
                      <SettingRow
                        icon={Moon}
                        label="Tema"
                        desc="Aspecto visual de la aplicación."
                      >
                        <span className="sr-only">Selecciona un tema</span>
                      </SettingRow>
                      <RadioGroup
                        value={get("ui.theme")}
                        onValueChange={(v) => {
                          update("ui.theme", v);
                          applyTheme(v);
                        }}
                        className="grid grid-cols-1 gap-2 sm:grid-cols-3"
                      >
                        <ThemeOption value="dark" label="Oscuro" icon={Moon} />
                        <ThemeOption value="light" label="Claro" icon={Sun} />
                        <ThemeOption
                          value="system"
                          label="Sistema"
                          icon={Monitor}
                        />
                      </RadioGroup>
                    </div>

                    <Separator />

                    <SettingRow
                      icon={Lightbulb}
                      label="Mostrar consejos"
                      desc="Muestra sugerencias contextuales en la interfaz."
                    >
                      <Switch
                        checked={getBool("ui.tips")}
                        onCheckedChange={(v) =>
                          update("ui.tips", String(v))
                        }
                        aria-label="Mostrar consejos"
                      />
                    </SettingRow>

                    <Separator />

                    <SettingRow
                      icon={ShieldCheck}
                      label="Confirmar antes de eliminar"
                      desc="Pide confirmación al borrar proyectos o clips."
                    >
                      <Switch
                        checked={getBool("ui.confirmDelete")}
                        onCheckedChange={(v) =>
                          update("ui.confirmDelete", String(v))
                        }
                        aria-label="Confirmar antes de eliminar"
                      />
                    </SettingRow>
                  </CardContent>
                </Card>
              </TabsContent>

              {/* ===== Calidad de exportación ===== */}
              <TabsContent value="export" className="mt-0">
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">
                      Calidad de exportación
                    </CardTitle>
                    <CardDescription>
                      Parámetros de salida para los clips exportados.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-6">
                    <SettingRow
                      icon={Film}
                      label="Resolución por defecto"
                      desc="Resolución vertical de los clips exportados."
                    >
                      <Select
                        value={get("export.resolution")}
                        onValueChange={(v) => update("export.resolution", v)}
                      >
                        <SelectTrigger className="w-full sm:w-56">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="1080p">
                            1080p · 1080×1920
                          </SelectItem>
                          <SelectItem value="720p">720p · 720×1280</SelectItem>
                          <SelectItem value="480p">480p · 480×854</SelectItem>
                        </SelectContent>
                      </Select>
                    </SettingRow>

                    <Separator />

                    <SettingRow
                      icon={Film}
                      label="Formato"
                      desc="Códec de vídeo para la exportación."
                    >
                      <Select
                        value={get("export.format")}
                        onValueChange={(v) => update("export.format", v)}
                      >
                        <SelectTrigger className="w-full sm:w-56">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="mp4-h264">MP4 · H.264</SelectItem>
                        </SelectContent>
                      </Select>
                    </SettingRow>

                    <Separator />

                    <div className="space-y-3">
                      <SettingRow
                        icon={Zap}
                        label="Calidad (CRF)"
                        desc="Menor valor = mejor calidad y archivo más grande."
                      >
                        <Badge variant="outline" className="tabular-nums">
                          CRF {get("export.crf")}
                        </Badge>
                      </SettingRow>
                      <Slider
                        value={[getNum("export.crf")]}
                        min={18}
                        max={30}
                        step={1}
                        onValueChange={(v) =>
                          update("export.crf", String(v[0]))
                        }
                        aria-label="Calidad CRF"
                      />
                      <div className="flex justify-between text-[11px] text-muted-foreground">
                        <span>18 · mejor calidad</span>
                        <span>30 · menor tamaño</span>
                      </div>
                    </div>

                    <Separator />

                    <SettingRow
                      icon={Film}
                      label="Fps"
                      desc="Fotogramas por segundo del vídeo de salida."
                    >
                      <Select
                        value={get("export.fps")}
                        onValueChange={(v) => update("export.fps", v)}
                      >
                        <SelectTrigger className="w-full sm:w-32">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="30">30 fps</SelectItem>
                          <SelectItem value="60">60 fps</SelectItem>
                        </SelectContent>
                      </Select>
                    </SettingRow>

                    <Separator />

                    <SettingRow
                      icon={Zap}
                      label="Bitrate de audio"
                      desc="Calidad de la pista de audio exportada."
                    >
                      <Select
                        value={get("export.audioBitrate")}
                        onValueChange={(v) => update("export.audioBitrate", v)}
                      >
                        <SelectTrigger className="w-full sm:w-40">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="128">128 kbps</SelectItem>
                          <SelectItem value="192">192 kbps</SelectItem>
                          <SelectItem value="256">256 kbps</SelectItem>
                        </SelectContent>
                      </Select>
                    </SettingRow>
                  </CardContent>
                </Card>
              </TabsContent>

              {/* ===== Almacenamiento ===== */}
              <TabsContent value="storage" className="mt-0">
                <Card>
                  <CardHeader>
                    <CardTitle className="text-base">Almacenamiento</CardTitle>
                    <CardDescription>
                      Gestiona dónde y cómo se guardan los vídeos y clips.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-6">
                    <SettingRow
                      icon={FolderOpen}
                      label="Ubicación de almacenamiento"
                      desc="Los vídeos y clips se guardan en tu equipo."
                    >
                      <Input
                        readOnly
                        value={get("storage.path")}
                        className="w-full font-mono text-xs sm:w-64"
                      />
                    </SettingRow>

                    <Separator />

                    <SettingRow
                      icon={Trash2}
                      label="Limpieza automática"
                      desc="Eliminar archivos temporales al cerrar."
                    >
                      <Switch
                        checked={getBool("storage.autoClean")}
                        onCheckedChange={(v) =>
                          update("storage.autoClean", String(v))
                        }
                        aria-label="Limpieza automática"
                      />
                    </SettingRow>

                    <Separator />

                    <div className="space-y-3">
                      <SettingRow
                        icon={HardDrive}
                        label="Espacio máximo de almacenamiento"
                        desc="Límite total antes de avisar al usuario."
                      >
                        <Badge variant="outline" className="tabular-nums">
                          {get("storage.maxGb")} GB
                        </Badge>
                      </SettingRow>
                      <Slider
                        value={[getNum("storage.maxGb")]}
                        min={1}
                        max={50}
                        step={1}
                        onValueChange={(v) =>
                          update("storage.maxGb", String(v[0]))
                        }
                        aria-label="Espacio máximo de almacenamiento"
                      />
                      <div className="flex justify-between text-[11px] text-muted-foreground">
                        <span>1 GB</span>
                        <span>50 GB</span>
                      </div>
                    </div>

                    <Separator />

                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <Label className="text-sm">Uso de disco</Label>
                        <span className="text-xs tabular-nums text-muted-foreground">
                          {SIMULATED_DISK_USED_GB.toFixed(1)} GB / {maxGb} GB
                        </span>
                      </div>
                      <Progress
                        value={diskPct}
                        className="h-2 bg-muted"
                      />
                      <p className="text-[11px] text-muted-foreground">
                        Valor simulado. El cálculo real estará disponible en la
                        FASE 6.
                      </p>
                    </div>

                    <Separator />

                    <div className="flex justify-end">
                      <Button
                        variant="outline"
                        className="gap-2 border-amber-500/40 text-amber-300 hover:bg-amber-500/10 hover:text-amber-200"
                        onClick={() =>
                          toast.info(
                            "La limpieza de archivos se implementará en la FASE 6"
                          )
                        }
                      >
                        <Trash2 className="h-4 w-4" />
                        Limpiar ahora
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              </TabsContent>

              {/* ===== Modelos de IA ===== */}
              <TabsContent value="models" className="mt-0">
                <div className="space-y-6">
                  {/* Transcripción (Whisper) */}
                  <Card>
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2 text-base">
                        <Languages className="h-4 w-4 text-violet-400" />
                        Transcripción (Whisper)
                      </CardTitle>
                      <CardDescription>
                        Motor de reconocimiento de voz a texto.
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-6">
                      <SettingRow
                        icon={Cpu}
                        label="Modelo"
                        desc="Modelos más grandes = mejor precisión pero más lento."
                      >
                        <Select
                          value={get("whisper.model")}
                          onValueChange={(v) => update("whisper.model", v)}
                        >
                          <SelectTrigger className="w-full sm:w-44">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="tiny">tiny</SelectItem>
                            <SelectItem value="base">base</SelectItem>
                            <SelectItem value="small">small</SelectItem>
                            <SelectItem value="medium">medium</SelectItem>
                            <SelectItem value="large-v3">large-v3</SelectItem>
                          </SelectContent>
                        </Select>
                      </SettingRow>

                      <Separator />

                      <SettingRow
                        icon={Globe}
                        label="Idioma por defecto"
                        desc="Idioma usado en la transcripción."
                      >
                        <Select
                          value={get("whisper.language")}
                          onValueChange={(v) => update("whisper.language", v)}
                        >
                          <SelectTrigger className="w-full sm:w-48">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="es">Español</SelectItem>
                            <SelectItem value="en">Inglés</SelectItem>
                            <SelectItem value="auto">Auto-detectar</SelectItem>
                          </SelectContent>
                        </Select>
                      </SettingRow>

                      <Separator />

                      <SettingRow
                        icon={Zap}
                        label="Usar GPU si está disponible"
                        desc="Acelera la transcripción con CUDA o Metal."
                      >
                        <Switch
                          checked={getBool("whisper.useGpu")}
                          onCheckedChange={(v) =>
                            update("whisper.useGpu", String(v))
                          }
                          aria-label="Usar GPU si está disponible"
                        />
                      </SettingRow>
                    </CardContent>
                  </Card>

                  {/* Análisis semántico (LLM local) */}
                  <Card>
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2 text-base">
                        <BrainCircuit className="h-4 w-4 text-blue-400" />
                        Análisis semántico (LLM local)
                      </CardTitle>
                      <CardDescription>
                        Modelo de lenguaje para detectar momentos virales.
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-6">
                      <SettingRow
                        icon={Cpu}
                        label="Proveedor"
                        desc="Motor del modelo de lenguaje."
                      >
                        <Select
                          value={get("llm.provider")}
                          onValueChange={(v) => update("llm.provider", v)}
                        >
                          <SelectTrigger className="w-full sm:w-64">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="ollama">
                              Ollama (local)
                            </SelectItem>
                            <SelectItem value="none">
                              Sin LLM (solo heurísticas)
                            </SelectItem>
                          </SelectContent>
                        </Select>
                      </SettingRow>

                      <Separator />

                      <SettingRow
                        icon={BrainCircuit}
                        label="Modelo Ollama"
                        desc="Descarga el modelo con `ollama pull llama3.1`."
                      >
                        <Input
                          value={get("llm.model")}
                          onChange={(e) => update("llm.model", e.target.value)}
                          placeholder="llama3.1"
                          className="w-full font-mono text-xs sm:w-48"
                        />
                      </SettingRow>

                      <Separator />

                      <SettingRow
                        icon={Plug}
                        label="URL de Ollama"
                        desc="Endpoint del servidor local de Ollama."
                      >
                        <Input
                          value={get("llm.url")}
                          onChange={(e) => update("llm.url", e.target.value)}
                          placeholder="http://localhost:11434"
                          className="w-full font-mono text-xs sm:w-64"
                        />
                      </SettingRow>

                      <Separator />

                      <div className="flex justify-end">
                        <Button
                          variant="outline"
                          className="gap-2"
                          onClick={testOllama}
                        >
                          <Plug className="h-4 w-4" />
                          Probar conexión
                        </Button>
                      </div>
                    </CardContent>
                  </Card>

                  {/* Detección visual */}
                  <Card>
                    <CardHeader>
                      <CardTitle className="flex items-center gap-2 text-base">
                        <Eye className="h-4 w-4 text-emerald-400" />
                        Detección visual
                      </CardTitle>
                      <CardDescription>
                        Análisis de imagen para escenas y rostros.
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-6">
                      <SettingRow
                        icon={Film}
                        label="Detección de escenas (PySceneDetect)"
                        desc="Detecta cortes y cambios de plano en el vídeo."
                      >
                        <Switch
                          checked={getBool("vision.scenes")}
                          onCheckedChange={(v) =>
                            update("vision.scenes", String(v))
                          }
                          aria-label="Detección de escenas"
                        />
                      </SettingRow>

                      <Separator />

                      <SettingRow
                        icon={ScanFace}
                        label="Detección de rostros (OpenCV)"
                        desc="Identifica rostros para el encuadre automático."
                      >
                        <Switch
                          checked={getBool("vision.faces")}
                          onCheckedChange={(v) =>
                            update("vision.faces", String(v))
                          }
                          aria-label="Detección de rostros"
                        />
                      </SettingRow>

                      <Separator />

                      <div className="space-y-3">
                        <SettingRow
                          icon={Eye}
                          label="Sensibilidad de detección"
                          desc="Mayor valor = más sensible a los cambios."
                        >
                          <Badge variant="outline" className="tabular-nums">
                            {get("vision.sensitivity")}
                          </Badge>
                        </SettingRow>
                        <Slider
                          value={[getNum("vision.sensitivity")]}
                          min={10}
                          max={90}
                          step={1}
                          onValueChange={(v) =>
                            update("vision.sensitivity", String(v[0]))
                          }
                          aria-label="Sensibilidad de detección"
                        />
                        <div className="flex justify-between text-[11px] text-muted-foreground">
                          <span>10</span>
                          <span>90</span>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                </div>
              </TabsContent>
            </div>
          </div>
        </Tabs>
      )}

      {/* ===== Barra de guardado fija ===== */}
      <div className="sticky bottom-0 z-20 -mx-4 flex items-center justify-end gap-3 border-t border-border bg-background/80 px-4 py-3 backdrop-blur-md md:-mx-6 md:px-6">
        <p className="mr-auto text-xs text-muted-foreground">
          Los cambios se guardan en tu equipo.
        </p>
        <Button
          variant="outline"
          className="gap-2"
          onClick={reset}
          disabled={isSaving || isLoading}
        >
          <RotateCcw className="h-4 w-4" />
          <span className="hidden sm:inline">Restablecer</span>
        </Button>
        <Button
          className="gap-2 bg-gradient-to-r from-violet-600 to-violet-500 text-white shadow-lg shadow-violet-600/20 hover:from-violet-500 hover:to-violet-400"
          onClick={save}
          disabled={isSaving || isLoading}
        >
          {isSaving ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Save className="h-4 w-4" />
          )}
          <span className="hidden sm:inline">Guardar cambios</span>
          <span className="sm:hidden">Guardar</span>
        </Button>
      </div>
    </div>
  );
}

/* ===================== Subcomponentes ===================== */

/**
 * Fila de ajuste: icono + etiqueta + descripción a la izquierda, control a
 * la derecha. Apila verticalmente en móvil y se reparte en horizontal a
 * partir del breakpoint `sm`.
 */
function SettingRow({
  icon: Icon,
  label,
  desc,
  children,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  desc?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-3">
        <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
          <Icon className="h-4 w-4" />
        </div>
        <div className="min-w-0 space-y-0.5">
          <Label className="text-sm font-medium text-foreground">
            {label}
          </Label>
          {desc && (
            <p className="text-xs leading-relaxed text-muted-foreground">
              {desc}
            </p>
          )}
        </div>
      </div>
      <div className="shrink-0 sm:pl-4">{children}</div>
    </div>
  );
}

/** Opción del RadioGroup de tema con icono y estilo de selección. */
function ThemeOption({
  value,
  label,
  icon: Icon,
}: {
  value: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}) {
  return (
    <Label
      className={cn(
        "flex cursor-pointer items-center gap-2 rounded-lg border border-border bg-card/50 px-3 py-2 text-sm transition-colors",
        "has-[[data-state=checked]]:border-violet-500/50 has-[[data-state=checked]]:bg-violet-500/10 has-[[data-state=checked]]:text-violet-300"
      )}
    >
      <RadioGroupItem value={value} className="sr-only" />
      <Icon className="h-4 w-4" />
      <span>{label}</span>
    </Label>
  );
}

/** Skeleton de carga de la vista de ajustes. */
function SettingsSkeleton() {
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
        <Skeleton className="h-10 w-full lg:w-60" />
        <div className="flex-1 space-y-4">
          <Skeleton className="h-64 w-full rounded-xl" />
          <Skeleton className="h-40 w-full rounded-xl" />
        </div>
      </div>
      <Skeleton className="h-16 w-full rounded-xl" />
    </div>
  );
}

export default SettingsView;
