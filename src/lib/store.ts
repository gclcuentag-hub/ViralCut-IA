"use client";

import { create } from "zustand";
import type { ViewId, Project, Clip } from "@/lib/types";

interface AppState {
  // Navegación
  currentView: ViewId;
  activeProjectId: string | null;
  activeClipId: string | null;
  // Caché en cliente de proyectos y clips cargados
  projects: Project[];
  clips: Clip[];
  isLoadingProjects: boolean;
  // Acciones de navegación
  navigate: (view: ViewId, opts?: { projectId?: string; clipId?: string }) => void;
  // Acciones de datos
  setProjects: (projects: Project[]) => void;
  setClips: (clips: Clip[]) => void;
  upsertProject: (project: Project) => void;
  upsertClip: (clip: Clip) => void;
  removeProject: (id: string) => void;
  updateProject: (id: string, patch: Partial<Project>) => void;
  setLoadingProjects: (loading: boolean) => void;
}

export const useAppStore = create<AppState>((set) => ({
  currentView: "dashboard",
  activeProjectId: null,
  activeClipId: null,
  projects: [],
  clips: [],
  isLoadingProjects: false,

  navigate: (view, opts) =>
    set({
      currentView: view,
      activeProjectId: opts?.projectId ?? null,
      activeClipId: opts?.clipId ?? null,
    }),

  setProjects: (projects) => set({ projects }),
  setClips: (clips) => set({ clips }),
  upsertProject: (project) =>
    set((state) => {
      const exists = state.projects.some((p) => p.id === project.id);
      return {
        projects: exists
          ? state.projects.map((p) => (p.id === project.id ? project : p))
          : [project, ...state.projects],
      };
    }),
  upsertClip: (clip) =>
    set((state) => {
      const exists = state.clips.some((c) => c.id === clip.id);
      return {
        clips: exists
          ? state.clips.map((c) => (c.id === clip.id ? clip : c))
          : [clip, ...state.clips],
      };
    }),
  removeProject: (id) =>
    set((state) => ({
      projects: state.projects.filter((p) => p.id !== id),
      clips: state.clips.filter((c) => c.projectId !== id),
    })),
  updateProject: (id, patch) =>
    set((state) => ({
      projects: state.projects.map((p) =>
        p.id === id ? { ...p, ...patch } : p
      ),
    })),
  setLoadingProjects: (isLoadingProjects) => set({ isLoadingProjects }),
}));
