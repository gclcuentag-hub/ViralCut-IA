"use client";

import { useEffect, useCallback } from "react";
import { useAppStore } from "@/lib/store";
import type { Project, Clip } from "@/lib/types";
import {
  getLocalProjects,
  getLocalClips,
  saveLocalProjects,
  saveLocalClips,
  saveLocalClip,
} from "@/lib/local-db";

/** Hook que carga los proyectos desde localStorage al montar.
 *  Arquitectura 100% client-side: no necesita API. */
export function useProjects() {
  const projects = useAppStore((s) => s.projects);
  const setProjects = useAppStore((s) => s.setProjects);
  const isLoading = useAppStore((s) => s.isLoadingProjects);
  const setLoading = useAppStore((s) => s.setLoadingProjects);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const localProjects = getLocalProjects();
      setProjects(localProjects);
    } catch (err) {
      console.error("Error cargando proyectos:", err);
      setProjects([]);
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
    const localClips = getLocalClips();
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
      setClips([]);
      return;
    }
    const all = getLocalClips();
    setClips(all.filter((c) => c.projectId === projectId));
  }, [projectId, setClips]);

  useEffect(() => {
    void load();
  }, [load]);

  return { clips, reload: load };
}

/** Persiste un clip en localStorage + actualiza el store. */
export function useSaveClip() {
  const upsertClip = useAppStore((s) => s.upsertClip);
  return useCallback(
    (clip: Clip) => {
      saveLocalClip(clip);
      upsertClip(clip);
    },
    [upsertClip]
  );
}

/** Persiste el array completo de proyectos y actualiza el store. */
export function useSaveProjects() {
  const setProjects = useAppStore((s) => s.setProjects);
  return useCallback(
    (projects: Project[]) => {
      saveLocalProjects(projects);
      setProjects(projects);
    },
    [setProjects]
  );
}

/** Persiste el array completo de clips y actualiza el store. */
export function useSaveClips() {
  const setClips = useAppStore((s) => s.setClips);
  return useCallback(
    (clips: Clip[]) => {
      saveLocalClips(clips);
      setClips(clips);
    },
    [setClips]
  );
}
