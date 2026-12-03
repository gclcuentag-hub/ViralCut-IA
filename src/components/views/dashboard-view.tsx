"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Sparkles,
  Film,
  Scissors,
  TrendingUp,
  HardDrive,
  PlusCircle,
  Trash2,
  Youtube,
  Twitch,
  Gamepad2,
  FileVideo,
  Link as LinkIcon,
  Clock,
  Play,
} from "lucide-react";

import { useProjects, useAllClips } from "@/hooks/use-projects";
import { useAppStore } from "@/lib/store";
import { cn } from "@/lib/utils";
import {
  formatDuration,
  formatRelativeDate,
  formatBytes,
  getProjectStatusLabel,
  getProjectStatusColor,
} from "@/lib/format";
import type { Platform, Project, Clip } from "@/lib/types";
import { deleteLocalProject } from "@/lib/local-db";
import { getStorageEstimate } from "@/lib/idb-storage";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Progress } from "@/components/ui/progress";
import {
  StatCard,
  EmptyState,
  ViralScoreBadge,
} from "@/components/shared";

/** Mapa de icono por plataforma. */
const PLATFORM_ICON: Record<
  Platform,
  React.ComponentType<{ className?: string }>
> = {
  youtube: Youtube,
  twitch: Twitch,
  kick: Gamepad2,
  local: FileVideo,
  other: LinkIcon,
};

export function DashboardView() {
  const { projects, isLoading } = useProjects();
  const { clips } = useAllClips();
  const navigate = useAppStore((s) => s.navigate);
  const removeProject = useAppStore((s) => s.removeProject);

  // Estimación de almacenamiento del navegador (navigator.storage.estimate).
  const [storage, setStorage] = useState<{
    usage: number;
    quota: number;
  } | null>(null);

  useEffect(() => {
    let active = true;
    void (async () => {
      const est = await getStorageEstimate();
      if (active) setStorage(est);
    })();
    return () => {
      active = false;
    };
  }, []);

  // --- Métricas calculadas en cliente ---
  const stats = useMemo(() => {
    const totalProjects = projects.length;
    const totalClips = clips.length;
    const avgScore =
      totalClips > 0
        ? Math.round(
            clips.reduce((acc, c) => acc + (c.viralScore ?? 0), 0) / totalClips
          )
        : 0;
    const storageUsed = storage?.usage ?? 0;
    return { totalProjects, totalClips, avgScore, storageUsed };
  }, [projects, clips, storage]);

  // --- Proyectos recientes (máx 6, ordenados por createdAt desc) ---
  const recentProjects = useMemo(() => {
    return [...projects]
      .sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      )
      .slice(0, 6);
  }, [projects]);

  // --- Clips recientes (máx 8, ordenados por createdAt desc, solo finalizados) ---
  const recentClips = useMemo(() => {
    return clips
      .filter(
        (c) => c.status === "ready" || c.status === "edited" || c.status === "exported"
      )
      .sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      )
      .slice(0, 8);
  }, [clips]);

  const hasProjects = projects.length > 0;

  /** Elimina un proyecto (con confirmación) y limpia el store. */
  const handleDeleteProject = (project: Project) => {
    if (
      !window.confirm(
        `¿Eliminar el proyecto "${project.title}"? Se borrarán también sus clips y los blobs asociados.`
      )
    )
      return;
    deleteLocalProject(project.id);
    removeProject(project.id);
  };

  /** Navegación al hacer click en una tarjeta de proyecto. */
  const handleProjectClick = (project: Project) => {
    if (project.status === "done") {
      navigate("clips", { projectId: project.id });
    } else {
      navigate("processing", { projectId: project.id });
    }
  };

  // ===== Estado vacío: bienvenida =====
  if (!isLoading && !hasProjects) {
    return (
      <div className="space-y-6">
        <DashboardHeader />
        <EmptyState
          icon={Sparkles}
          title="Bienvenido a ViralCut AI"
          description="Aún no tienes proyectos. Importa tu primer vídeo desde YouTube, Twitch, Kick o sube un archivo local y deja que la IA detecte los mejores momentos virales."
          action={
            <Button
              onClick={() => navigate("new-project")}
              className="gap-2 bg-gradient-to-r from-violet-600 to-blue-600 text-white hover:from-violet-500 hover:to-blue-500"
            >
              <PlusCircle className="h-4 w-4" />
              Crear nuevo proyecto
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <DashboardHeader />

      {/* ===== Stats grid ===== */}
      <section aria-label="Estadísticas">
        {isLoading ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-[88px] rounded-xl" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              icon={Film}
              label="Total de proyectos"
              value={stats.totalProjects}
              hint="En tu biblioteca"
              accent="violet"
            />
            <StatCard
              icon={Scissors}
              label="Clips generados"
              value={stats.totalClips}
              hint="Listos o en edición"
              accent="blue"
            />
            <StatCard
              icon={TrendingUp}
              label="Puntuación media"
              value={`${stats.avgScore}/100`}
              hint="Media de viralidad"
              accent="emerald"
            />
            <StatCard
              icon={HardDrive}
              label="Almacenamiento usado"
              value={storage ? formatBytes(stats.storageUsed) : "—"}
              hint={
                storage && storage.quota > 0
                  ? `${formatBytes(storage.quota)} disponible`
                  : "Estimando..."
              }
              accent="amber"
            />
          </div>
        )}
      </section>

      {/* ===== Botón crear ===== */}
      <section aria-label="Acciones">
        <Button
          onClick={() => navigate("new-project")}
          className="gap-2 bg-gradient-to-r from-violet-600 to-blue-600 text-white shadow-lg shadow-violet-600/20 hover:from-violet-500 hover:to-blue-500"
        >
          <PlusCircle className="h-4 w-4" />
          Crear nuevo proyecto
        </Button>
      </section>

      {/* ===== Proyectos recientes ===== */}
      <section aria-label="Proyectos recientes" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-foreground">
            Proyectos recientes
          </h2>
          <span className="text-xs text-muted-foreground">
            {projects.length} en total
          </span>
        </div>

        {isLoading ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-[168px] rounded-xl" />
            ))}
          </div>
        ) : recentProjects.length === 0 ? (
          <EmptyState
            icon={Film}
            title="Sin proyectos recientes"
            description="Crea tu primer proyecto para empezar a generar clips virales con IA."
            action={
              <Button
                size="sm"
                onClick={() => navigate("new-project")}
                className="gap-2 bg-gradient-to-r from-violet-600 to-blue-600 text-white hover:from-violet-500 hover:to-blue-500"
              >
                <PlusCircle className="h-4 w-4" />
                Crear proyecto
              </Button>
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {recentProjects.map((project) => (
              <ProjectCard
                key={project.id}
                project={project}
                onClick={() => handleProjectClick(project)}
                onDelete={() => handleDeleteProject(project)}
              />
            ))}
          </div>
        )}
      </section>

      {/* ===== Clips recientes ===== */}
      {recentClips.length > 0 && (
        <section aria-label="Clips recientes" className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-foreground">
              Clips recientes
            </h2>
            <span className="text-xs text-muted-foreground">
              {recentClips.length} clips
            </span>
          </div>

          <div className="-mx-1 flex gap-4 overflow-x-auto px-1 pb-2 [scrollbar-width:thin]">
            {recentClips.map((clip) => (
              <RecentClipCard
                key={clip.id}
                clip={clip}
                onClick={() => navigate("editor", { clipId: clip.id })}
              />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

/** Cabecera con título de gradiente y subtítulo. */
function DashboardHeader() {
  return (
    <header className="space-y-1.5">
      <h1 className="bg-gradient-to-r from-violet-500 via-violet-400 to-blue-400 bg-clip-text text-2xl font-bold tracking-tight text-transparent sm:text-3xl">
        Inicio
      </h1>
      <p className="text-sm text-muted-foreground sm:text-base">
        Resumen de tu actividad de creación de clips
      </p>
    </header>
  );
}

/** Tarjeta de proyecto individual. */
function ProjectCard({
  project,
  onClick,
  onDelete,
}: {
  project: Project;
  onClick: () => void;
  onDelete: () => void;
}) {
  const Icon = PLATFORM_ICON[project.platform] ?? LinkIcon;
  const showProgress =
    project.status === "analyzing" || project.status === "rendering";

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onClick}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onClick();
        }
      }}
      className={cn(
        "group relative flex cursor-pointer flex-col gap-3 rounded-xl border border-border bg-card/50 p-4 transition-all",
        "hover:border-violet-500/40 hover:bg-card/80 hover:shadow-lg hover:shadow-violet-950/20",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
      )}
    >
      {/* Cabecera: icono plataforma + estado */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-violet-500/10 text-violet-400">
            <Icon className="h-[18px] w-[18px]" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-foreground">
              {project.title}
            </p>
            <p className="text-[11px] text-muted-foreground">
              {formatRelativeDate(project.createdAt)}
            </p>
          </div>
        </div>

        <span
          className={cn(
            "shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-medium",
            getProjectStatusColor(project.status)
          )}
        >
          {getProjectStatusLabel(project.status)}
        </span>
      </div>

      {/* Cuerpo: metadatos */}
      <div className="flex items-center gap-3 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1">
          <Clock className="h-3.5 w-3.5" />
          {formatDuration(project.duration)}
        </span>
        <span className="inline-flex items-center gap-1">
          <Scissors className="h-3.5 w-3.5" />
          {project.clipsCount} clips
        </span>
      </div>

      {/* Barra de progreso si está procesando */}
      {showProgress && (
        <div className="space-y-1">
          <Progress value={project.progress} className="h-1.5" />
          <p className="text-[11px] text-muted-foreground">
            {project.currentStage ?? "Procesando..."} ({project.progress}%)
          </p>
        </div>
      )}

      {/* Botón eliminar (visible al pasar el ratón) */}
      <button
        type="button"
        aria-label="Eliminar proyecto"
        onClick={(e) => {
          e.stopPropagation();
          onDelete();
        }}
        className={cn(
          "absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-lg border border-transparent text-muted-foreground transition-all",
          "opacity-0 hover:border-red-500/30 hover:bg-red-500/10 hover:text-red-400",
          "focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
          "group-hover:opacity-100"
        )}
      >
        <Trash2 className="h-4 w-4" />
      </button>
    </div>
  );
}

/** Tarjeta de clip reciente (vertical 9:16) en la fila horizontal. */
function RecentClipCard({
  clip,
  onClick,
}: {
  clip: Clip;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "group relative flex w-[148px] shrink-0 flex-col gap-2 text-left transition-all",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
      )}
    >
      {/* Miniatura vertical 9:16 */}
      <div className="relative aspect-[9/16] w-full overflow-hidden rounded-xl border border-border bg-muted">
        {clip.thumbnailUrl ? (
          <img
            src={clip.thumbnailUrl}
            alt={clip.description || "Clip viral"}
            className="h-full w-full object-cover transition-transform group-hover:scale-105"
            loading="lazy"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-violet-600/30 via-violet-500/20 to-blue-600/30">
            <Play className="h-7 w-7 text-white/80" />
          </div>
        )}

        {/* Overlay al hover */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent opacity-80 transition-opacity group-hover:opacity-100" />

        {/* Badge de puntuación */}
        <div className="absolute right-1.5 top-1.5">
          <ViralScoreBadge score={clip.viralScore} size="sm" />
        </div>

        {/* Duración */}
        <span className="absolute bottom-1.5 left-1.5 inline-flex items-center gap-1 rounded-md bg-black/70 px-1.5 py-0.5 text-[10px] font-medium text-white backdrop-blur-sm">
          <Clock className="h-3 w-3" />
          {formatDuration(clip.duration)}
        </span>

        {/* Icono play al hover */}
        <div className="absolute inset-0 flex items-center justify-center opacity-0 transition-opacity group-hover:opacity-100">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/20 backdrop-blur-md">
            <Play className="h-4 w-4 fill-white text-white" />
          </span>
        </div>
      </div>

      {/* Descripción (2 líneas) */}
      <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground">
        {clip.description || "Clip sin descripción"}
      </p>
    </button>
  );
}

export default DashboardView;
