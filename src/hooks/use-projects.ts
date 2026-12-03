"use client";

import { useEffect, useCallback } from "react";
import { useAppStore } from "@/lib/store";
import type { Project, Clip } from "@/lib/types";

/** Hook que carga los proyectos desde la API al montar */
export function useProjects() {
  const projects = useAppStore((s) => s.projects);
  const setProjects = useAppStore((s) => s.setProjects);
  const isLoading = useAppStore((s) => s.isLoadingProjects);
  const setLoading = useAppStore((s) => s.setLoadingProjects);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/projects", { cache: "no-store" });
      if (!res.ok) throw new Error("fetch");
      const data = (await res.json()) as { projects: Project[] };
      setProjects(data.projects ?? []);
    } catch (err) {
      console.error("Error cargando proyectos:", err);
    } finally {
      setLoading(false);
    }
  }, [setProjects, setLoading]);

  useEffect(() => {
    void load();
  }, [load]);

  return { projects, isLoading, reload: load };
}

/** Hook que carga TODOS los clips (para dashboard y galería global) */
export function useAllClips() {
  const clips = useAppStore((s) => s.clips);
  const setClips = useAppStore((s) => s.setClips);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/clips?limit=200", { cache: "no-store" });
      if (!res.ok) throw new Error("fetch");
      const data = (await res.json()) as { clips: Clip[] };
      setClips(data.clips ?? []);
    } catch (err) {
      console.error("Error cargando clips:", err);
    }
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
      setClips([]);
      return;
    }
    try {
      const res = await fetch(`/api/projects/${projectId}/clips`, {
        cache: "no-store",
      });
      if (!res.ok) throw new Error("fetch");
      const data = (await res.json()) as { clips: Clip[] };
      setClips(data.clips ?? []);
    } catch (err) {
      console.error("Error cargando clips:", err);
      setClips([]);
    }
  }, [projectId, setClips]);

  useEffect(() => {
    void load();
  }, [load]);

  return { clips, reload: load };
}
