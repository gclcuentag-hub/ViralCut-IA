"use client";

import { useMemo } from "react";
import {
  Sparkles,
  FolderOpen,
  CheckCircle2,
  Film,
  TrendingUp,
  Youtube,
  Twitch,
  Gamepad2,
  FileVideo,
  Link as LinkIcon,
  ChevronRight,
  Wand2,
} from "lucide-react";

import { useProjects } from "@/hooks/use-projects";
import { useAppStore } from "@/lib/store";
import { cn } from "@/lib/utils";
import {
  formatRelativeDate,
  getProjectStatusLabel,
  getProjectStatusColor,
} from "@/lib/format";
import type { Platform, Project } from "@/lib/types";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  StatCard,
  EmptyState,
  FeaturePill,
} from "@/components/shared";

/** Mapa de icono por plataforma. */
const PLATFORM_ICON: Record<Platform, React.ComponentType<{ className?: string }>> = {
  youtube: Youtube,
  twitch: Twitch,
  kick: Gamepad2,
  local: FileVideo,
  other: LinkIcon,
};

/** Pasos de la guía "Cómo funciona". */
const HOW_STEPS = [
  { n: 1, title: "Importa", desc: "URL de YouTube/Twitch/Kick o sube un archivo." },
  { n: 2, title: "La IA analiza el contenido", desc: "Transcribe, detecta escenas y momentos." },
  { n: 3, title: "Revisa los mejores momentos", desc: "Filtra por puntuación de viralidad." },
  { n: 4, title: "Descarga tus clips", desc: "Exporta en formato vertical o cuadrado." },
];

/** Capacidades actuales por fase. */
const CAPABILITIES = [
  { label: "Importación de vídeos", available: true, note: "" },
  { label: "Análisis con IA", available: false, note: "FASE 3" },
  { label: "Editor de clips", available: false, note: "FASE 5" },
  { label: "Exportación", available: false, note: "FASE 6" },
];

export function DashboardView() {
  const { projects, isLoading } = useProjects();
  const navigate = useAppStore((s) => s.navigate);

  // Métricas calculadas en cliente a partir de los proyectos en el store.
  const stats = useMemo(() => {
    const total = projects.length;
    const processed = projects.filter((p) => p.status === "done").length;
    const clipsCount = projects.reduce((acc, p) => acc + (p.clipsCount ?? 0), 0);

    // Mejor puntuación: se mostrará cuando existan clips con viralScore.
    // Por ahora no hay clips disponibles en FASE 1, por lo que mostramos "—".
    const bestScore = 0;

    return {
      total,
      processed,
      clipsCount,
      bestScore,
    };
  }, [projects]);

  // Proyectos recientes (máx 5), ordenados por updatedAt desc.
  const recentProjects = useMemo(() => {
    return [...projects]
      .sort(
        (a, b) =>
          new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
      )
      .slice(0, 5);
  }, [projects]);

  const hasProjects = recentProjects.length > 0;

  return (
    <div className="space-y-6">
      {/* ===== Hero ===== */}
      <section
        aria-label="Bienvenida"
        className="bg-glow relative overflow-hidden rounded-2xl border border-border bg-card p-6 sm:p-8"
      >
        <div className="relative z-10 flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div className="max-w-2xl space-y-3">
            <div className="inline-flex items-center gap-2 rounded-full border border-violet-500/30 bg-violet-500/10 px-3 py-1 text-xs font-medium text-violet-300">
              <Sparkles className="h-3.5 w-3.5" />
              <span>FASE 1 · Importación</span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              Bienvenido a ViralCut AI
            </h1>
            <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
              Convierte tus vídeos largos en clips virales con inteligencia
              artificial. Importa desde YouTube, Twitch o Kick, deja que la IA
              detecte los mejores momentos y descarga clips listos para
              TikTok, Reels y Shorts.
            </p>
          </div>
          <div className="shrink-0">
            <Button
              size="lg"
              onClick={() => navigate("new-project")}
              className="h-11 gap-2 bg-gradient-to-r from-violet-600 to-violet-500 px-6 text-white shadow-lg shadow-violet-600/20 hover:from-violet-500 hover:to-violet-400"
            >
              <Wand2 className="h-4 w-4" />
              Analizar vídeo
            </Button>
          </div>
        </div>
      </section>

      {/* ===== Stats grid ===== */}
      <section aria-label="Estadísticas">
        {isLoading ? (
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-[88px] rounded-xl" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <StatCard
              icon={FolderOpen}
              label="Proyectos totales"
              value={stats.total}
              hint="En tu biblioteca"
              accent="violet"
            />
            <StatCard
              icon={CheckCircle2}
              label="Procesados"
              value={stats.processed}
              hint="Completados"
              accent="emerald"
            />
            <StatCard
              icon={Film}
              label="Clips generados"
              value={stats.clipsCount}
              hint="Listos para exportar"
              accent="blue"
            />
            <StatCard
              icon={TrendingUp}
              label="Mejor puntuación"
              value={stats.bestScore > 0 ? stats.bestScore : "—"}
              hint="Viralidad máxima"
              accent="amber"
            />
          </div>
        )}
      </section>

      {/* ===== Proyectos recientes + Cómo funciona ===== */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Proyectos recientes (col-span-2) */}
        <Card className="lg:col-span-2">
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle className="text-base">Proyectos recientes</CardTitle>
            {hasProjects && (
              <Button
                variant="ghost"
                size="sm"
                className="h-8 gap-1 text-xs text-muted-foreground hover:text-foreground"
                onClick={() => navigate("processing")}
              >
                Ver todos
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            )}
          </CardHeader>
          <CardContent className="space-y-1">
            {!isLoading && !hasProjects ? (
              <EmptyState
                icon={FolderOpen}
                title="Aún no tienes proyectos"
                description="Importa tu primer vídeo para empezar a generar clips virales con IA."
                action={
                  <Button
                    size="sm"
                    onClick={() => navigate("new-project")}
                    className="gap-2 bg-gradient-to-r from-violet-600 to-violet-500 text-white hover:from-violet-500 hover:to-violet-400"
                  >
                    <Wand2 className="h-4 w-4" />
                    Crear primer proyecto
                  </Button>
                }
              />
            ) : isLoading ? (
              <div className="space-y-2">
                {Array.from({ length: 3 }).map((_, i) => (
                  <Skeleton key={i} className="h-16 w-full rounded-lg" />
                ))}
              </div>
            ) : (
              <ul className="space-y-1">
                {recentProjects.map((project) => (
                  <ProjectRow
                    key={project.id}
                    project={project}
                    onClick={() =>
                      navigate("processing", { projectId: project.id })
                    }
                  />
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        {/* Cómo funciona (col-span-1) */}
        <Card className="lg:col-span-1">
          <CardHeader>
            <CardTitle className="text-base">Cómo funciona</CardTitle>
          </CardHeader>
          <CardContent>
            <ol className="space-y-4">
              {HOW_STEPS.map((step) => (
                <li key={step.n} className="flex items-start gap-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-violet-600 to-violet-500 text-xs font-bold text-white shadow-sm shadow-violet-600/30">
                    {step.n}
                  </span>
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-sm font-medium text-foreground">
                      {step.title}
                    </p>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {step.desc}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </CardContent>
        </Card>
      </section>

      {/* ===== Capacidades / Estado del desarrollo ===== */}
      <section aria-label="Estado del desarrollo">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Estado del desarrollo (FASE 1)</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-2">
              {CAPABILITIES.map((cap) => (
                <span
                  key={cap.label}
                  className="inline-flex items-center gap-2 rounded-full border border-border bg-card/60 px-3 py-1.5"
                >
                  <FeaturePill available={cap.available}>
                    {cap.label}
                    {cap.note ? ` · ${cap.note}` : ""}
                  </FeaturePill>
                </span>
              ))}
            </div>
            <p className="mt-4 text-xs text-muted-foreground">
              ViralCut AI se desarrolla por fases. La FASE 1 habilita la
              importación de vídeos; el análisis con IA y el editor de clips
              llegarán en fases posteriores.
            </p>
          </CardContent>
        </Card>
      </section>
    </div>
  );
}

/** Fila individual de proyecto en la lista de recientes. */
function ProjectRow({
  project,
  onClick,
}: {
  project: Project;
  onClick: () => void;
}) {
  const Icon = PLATFORM_ICON[project.platform] ?? LinkIcon;

  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        className={cn(
          "flex w-full items-center gap-3 rounded-lg border border-transparent px-3 py-2.5 text-left transition-colors",
          "hover:border-border hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
        )}
      >
        {/* Miniatura del proyecto o icono de plataforma */}
        {project.thumbnailUrl ? (
          <span className="relative h-9 w-14 shrink-0 overflow-hidden rounded-lg bg-muted">
            <img
              src={`/api/files/${encodeURIComponent(project.thumbnailUrl)}?type=thumb`}
              alt=""
              className="h-full w-full object-cover"
            />
            <span className="absolute inset-0 flex items-center justify-center bg-black/30">
              <Icon className="h-4 w-4 text-white" />
            </span>
          </span>
        ) : (
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
            <Icon className="h-[18px] w-[18px]" />
          </span>
        )}

        {/* Título + fecha */}
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-foreground">
            {project.title}
          </p>
          <p className="text-[11px] text-muted-foreground">
            {formatRelativeDate(project.updatedAt)}
          </p>
        </div>

        {/* Badge de estado */}
        <span
          className={cn(
            "shrink-0 border px-2 py-0.5 rounded-full text-[11px] font-medium",
            getProjectStatusColor(project.status)
          )}
        >
          {getProjectStatusLabel(project.status)}
        </span>

        {/* Chevron */}
        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
      </button>
    </li>
  );
}

export default DashboardView;
