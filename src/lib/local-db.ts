"use client";
// Capa de datos client-side usando localStorage para metadatos.
// Los blobs de vídeo/audio van a IndexedDB (idb-storage.ts).
// Permite que la app funcione en Vercel sin base de datos.

import type { Project, Clip } from "@/lib/types";

const PROJECTS_KEY = "viralcut_projects";
const CLIPS_KEY = "viralcut_clips";
const SETTINGS_KEY = "viralcut_settings";

// ============ PROYECTOS ============

export function getLocalProjects(): Project[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(PROJECTS_KEY);
    return raw ? (JSON.parse(raw) as Project[]) : [];
  } catch {
    return [];
  }
}

export function saveLocalProjects(projects: Project[]): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(PROJECTS_KEY, JSON.stringify(projects));
}

export function getLocalProject(id: string): Project | null {
  return getLocalProjects().find((p) => p.id === id) ?? null;
}

export function createLocalProject(data: Partial<Project>): Project {
  const now = new Date().toISOString();
  const project: Project = {
    id: data.id ?? `proj_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    title: data.title ?? "Sin título",
    sourceType: data.sourceType ?? "upload",
    sourceUrl: data.sourceUrl ?? null,
    videoBlobId: data.videoBlobId ?? null,
    platform: data.platform ?? "local",
    thumbnailUrl: data.thumbnailUrl ?? null,
    duration: data.duration ?? 0,
    resolution: data.resolution ?? null,
    width: data.width ?? null,
    height: data.height ?? null,
    fileSize: data.fileSize ?? null,
    status: data.status ?? "queued",
    progress: data.progress ?? 0,
    currentStage: data.currentStage ?? "importing",
    analysisConfig: data.analysisConfig ?? null,
    contentType: data.contentType ?? "general",
    language: data.language ?? "es",
    errorMessage: data.errorMessage ?? null,
    transcript: data.transcript ?? null,
    momentsCount: data.momentsCount ?? 0,
    clipsCount: data.clipsCount ?? 0,
    createdAt: now,
    updatedAt: now,
  };
  const projects = getLocalProjects();
  projects.unshift(project);
  saveLocalProjects(projects);
  return project;
}

export function updateLocalProject(id: string, patch: Partial<Project>): void {
  const projects = getLocalProjects();
  const idx = projects.findIndex((p) => p.id === id);
  if (idx !== -1) {
    projects[idx] = { ...projects[idx], ...patch, updatedAt: new Date().toISOString() };
    saveLocalProjects(projects);
  }
}

export function deleteLocalProject(id: string): void {
  const projects = getLocalProjects().filter((p) => p.id !== id);
  saveLocalProjects(projects);
  const clips = getLocalClips().filter((c) => c.projectId !== id);
  saveLocalClips(clips);
}

// ============ CLIPS ============

export function getLocalClips(): Clip[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(CLIPS_KEY);
    return raw ? (JSON.parse(raw) as Clip[]) : [];
  } catch {
    return [];
  }
}

export function getLocalClipsByProject(projectId: string): Clip[] {
  return getLocalClips().filter((c) => c.projectId === projectId);
}

export function saveLocalClips(clips: Clip[]): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(CLIPS_KEY, JSON.stringify(clips));
}

export function saveLocalClip(clip: Clip): void {
  const clips = getLocalClips();
  const idx = clips.findIndex((c) => c.id === clip.id);
  if (idx !== -1) clips[idx] = clip;
  else clips.unshift(clip);
  saveLocalClips(clips);
}

export function updateLocalClip(id: string, patch: Partial<Clip>): void {
  const clips = getLocalClips();
  const idx = clips.findIndex((c) => c.id === id);
  if (idx !== -1) {
    clips[idx] = { ...clips[idx], ...patch, updatedAt: new Date().toISOString() };
    saveLocalClips(clips);
  }
}

export function createLocalClip(data: Partial<Clip>): Clip {
  const now = new Date().toISOString();
  const clip: Clip = {
    id: data.id ?? `clip_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    projectId: data.projectId ?? "",
    startTime: data.startTime ?? 0,
    endTime: data.endTime ?? 0,
    duration: data.duration ?? 0,
    viralScore: data.viralScore ?? 50,
    description: data.description ?? "",
    category: data.category ?? "general",
    emotion: data.emotion ?? "",
    reason: data.reason ?? "",
    transcript: data.transcript ?? null,
    subtitles: data.subtitles ?? null,
    clipBlobId: data.clipBlobId ?? null,
    thumbnailUrl: data.thumbnailUrl ?? null,
    aspectRatio: data.aspectRatio ?? "9:16",
    resolution: data.resolution ?? "1080x1920",
    status: data.status ?? "pending",
    editConfig: data.editConfig ?? null,
    selected: data.selected ?? false,
    createdAt: now,
    updatedAt: now,
  };
  const clips = getLocalClips();
  clips.unshift(clip);
  saveLocalClips(clips);
  return clip;
}

export function deleteLocalClip(id: string): void {
  const clips = getLocalClips().filter((c) => c.id !== id);
  saveLocalClips(clips);
}

export function deleteLocalClipsByProject(projectId: string): void {
  const clips = getLocalClips().filter((c) => c.projectId !== projectId);
  saveLocalClips(clips);
}

// ============ SETTINGS ============

export function getLocalSettings(): Record<string, string> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function saveLocalSettings(settings: Record<string, string>): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

export function getSetting(key: string, defaultValue = ""): string {
  const s = getLocalSettings();
  return s[key] ?? defaultValue;
}

export function setSetting(key: string, value: string): void {
  const s = getLocalSettings();
  s[key] = value;
  saveLocalSettings(s);
}
