"use client";

import { useEffect, useCallback } from "react";
import { useAppStore } from "@/lib/store";
import type { Project, Clip } from "@/lib/types";
import {
  getLocalProjects,
  getLocalClips,
  saveLocalProjects,
  saveLocalClips,
  seedLocalData,
} from "@/lib/local-db";

/** Hook que carga los proyectos al montar.
 *  Usa localStorage (funciona en Vercel sin base de datos). */
export function useProjects() {
  const projects = useAppStore((s) => s.projects);
  const setProjects = useAppStore((s) => s.setProjects);
  const isLoading = useAppStore((s) => s.isLoadingProjects);
  const setLoading = useAppStore((s) => s.setLoadingProjects);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      // Primero intentar cargar desde localStorage
      let localProjects = getLocalProjects();

      // Si no hay datos locales, hacer seed
      if (localProjects.length === 0) {
        seedLocalData();
        localProjects = getLocalProjects();
      }

      // Intentar también cargar desde la API (si está disponible en local)
      try {
        const res = await fetch("/api/projects", { cache: "no-store" });
        if (res.ok) {
          const data = (await res.json()) as { projects: Project[] };
          if (data.projects && data.projects.length > 0) {
            // Combinar: API (local con DB) + localStorage (Vercel)
            const apiIds = new Set(data.projects.map((p) => p.id));
            const localOnly = localProjects.filter((p) => !apiIds.has(p.id));
            setProjects([...data.projects, ...localOnly]);
            return;
          }
        }
      } catch {
        // API no disponible (Vercel), usar solo localStorage
      }

      setProjects(localProjects);
    } catch (err) {
      console.error("Error cargando proyectos:", err);
      setProjects(getLocalProjects());
    } finally {
      setLoading(false);
    }
  }, [setProjects, setLoading]);

  useEffect(() => {
    void load();
  }, [load]);

  return { projects, isLoading, reload: load };
}

/** Hook que carga TODOS los clips (para dashboard y galería global). */
export function useAllClips() {
  const clips = useAppStore((s) => s.clips);
  const setClips = useAppStore((s) => s.setClips);

  const load = useCallback(async () => {
    // Cargar desde localStorage
    const localClips = getLocalClips();

    // Intentar también desde la API
    try {
      const res = await fetch("/api/clips?limit=200", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as { clips: Clip[] };
        if (data.clips && data.clips.length > 0) {
          const apiIds = new Set(data.clips.map((c) => c.id));
          const localOnly = localClips.filter((c) => !apiIds.has(c.id));
          setClips([...data.clips, ...localOnly]);
          return;
        }
      }
    } catch {
      // API no disponible
    }

    setClips(localClips);
  }, [setClips]);

  useEffect(() => {
    void load();
  }, [load]);

  return { clips, reload: load };
}

/** Hook que carga los clips de un proyecto concreto */
export function useProjectClips(projectId: string | null) {
  const clips = useAppStore((s) => s.clips);
  const setClips = useAppStore((s) => s.setClips);

  const load = useCallback(async () => {
    if (!projectId) {
      return;
    }
    // Los clips ya están cargados en el store global via useAllClips
  }, [projectId, setClips]);

  useEffect(() => {
    void load();
  }, [load]);

  return { clips, reload: load };
}
