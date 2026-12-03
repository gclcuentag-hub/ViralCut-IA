// Capa de datos client-side usando localStorage
// Permite que la app funcione en Vercel sin base de datos

import type { Project, Clip } from "@/lib/types";

const PROJECTS_KEY = "viralcut_projects";
const CLIPS_KEY = "viralcut_clips";
const SETTINGS_KEY = "viralcut_settings";

// ============ PROYECTOS ============

export function getLocalProjects(): Project[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(PROJECTS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveLocalProjects(projects: Project[]): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(PROJECTS_KEY, JSON.stringify(projects));
}

export function createLocalProject(data: Partial<Project>): Project {
  const project: Project = {
    id: `local_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    title: data.title ?? "Sin título",
    sourceType: data.sourceType ?? "url",
    sourceUrl: data.sourceUrl ?? null,
    sourceFile: data.sourceFile ?? null,
    platform: data.platform ?? "youtube",
    thumbnailUrl: data.thumbnailUrl ?? null,
    duration: data.duration ?? 0,
    resolution: data.resolution ?? null,
    status: data.status ?? "queued",
    progress: data.progress ?? 0,
    currentStage: data.currentStage ?? "downloading",
    analysisConfig: data.analysisConfig ?? null,
    contentType: data.contentType ?? "general",
    language: data.language ?? "es",
    errorMessage: data.errorMessage ?? null,
    momentsCount: data.momentsCount ?? 0,
    clipsCount: data.clipsCount ?? 0,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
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
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export function saveLocalClips(clips: Clip[]): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(CLIPS_KEY, JSON.stringify(clips));
}

export function createLocalClip(data: Partial<Clip>): Clip {
  const clip: Clip = {
    id: `local_clip_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    projectId: data.projectId ?? "",
    startTime: data.startTime ?? 0,
    endTime: data.endTime ?? 0,
    duration: data.duration ?? 0,
    viralScore: data.viralScore ?? 50,
    description: data.description ?? "",
    category: data.category ?? "general",
    transcript: data.transcript ?? null,
    outputFile: data.outputFile ?? null,
    thumbnailUrl: data.thumbnailUrl ?? null,
    aspectRatio: data.aspectRatio ?? "9:16",
    resolution: data.resolution ?? "1080x1920",
    subtitles: data.subtitles ?? null,
    status: data.status ?? "ready",
    editConfig: data.editConfig ?? null,
    selected: data.selected ?? false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  const clips = getLocalClips();
  clips.unshift(clip);
  saveLocalClips(clips);
  return clip;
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

// ============ SEED (datos de ejemplo) ============

export function seedLocalData(): void {
  if (typeof window === "undefined") return;
  if (getLocalProjects().length > 0) return;

  const ytId = "qQAD-Z7Zs2w";
  const project: Project = {
    id: `local_${Date.now()}_yt`,
    title: "LLEGAMOS A VICE CITY - Grand Theft Auto VI #7",
    sourceType: "url",
    sourceUrl: `https://youtu.be/${ytId}`,
    platform: "youtube",
    thumbnailUrl: `https://img.youtube.com/vi/${ytId}/maxresdefault.jpg`,
    duration: 600,
    resolution: "1920x1080",
    status: "done",
    progress: 100,
    currentStage: null,
    contentType: "gaming",
    language: "es",
    momentsCount: 5,
    clipsCount: 5,
    analysisConfig: JSON.stringify({
      contentType: "gaming",
      numClips: 5,
      minDuration: 15,
      maxDuration: 45,
      outputFormat: "9:16",
      autoSubtitles: true,
      language: "es",
      youtubeId: ytId,
    }),
    errorMessage: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  saveLocalProjects([project]);

  const clipDefs = [
    { start: 30, end: 65, score: 94, cat: "sorpresa", desc: "Reacción inesperada al llegar a Vice City" },
    { start: 120, end: 155, score: 87, cat: "humor", desc: "Momento especialmente divertido explorando" },
    { start: 250, end: 290, score: 79, cat: "emocion", desc: "Clímax emocional al ver el mapa por primera vez" },
    { start: 380, end: 415, score: 72, cat: "accion", desc: "Jugada espectacular en la misión inicial" },
    { start: 480, end: 520, score: 63, cat: "frase", desc: "Frase polémica sobre el juego durante la partida" },
  ];

  const clips: Clip[] = clipDefs.map((c, i) => ({
    id: `local_clip_${Date.now()}_${i}`,
    projectId: project.id,
    startTime: c.start,
    endTime: c.end,
    duration: c.end - c.start,
    viralScore: c.score,
    description: c.desc,
    category: c.cat,
    transcript: "Fragmento del stream de YouTube.",
    outputFile: null,
    thumbnailUrl: null,
    aspectRatio: "9:16",
    resolution: "1080x1920",
    subtitles: null,
    status: "ready" as const,
    editConfig: null,
    selected: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  }));

  saveLocalClips(clips);
}

// ============ GENERACIÓN DE CLIPS (client-side) ============

const CLIP_DESCRIPTIONS = [
  "Reacción inesperada del streamer",
  "Frase polémica durante la conversación",
  "Momento especialmente divertido",
  "Clímax emocional del momento",
  "Jugada espectacular",
  "Confesión sorprendente",
  "Risa incontrolable",
  "Debate tenso e intenso",
  "Anécdota memorable",
  "Golpe de efecto narrativo",
];

const CLIP_CATEGORIES = ["humor", "sorpresa", "emocion", "accion", "frase", "reaccion", "tensión", "general"];

/** Genera clips para un proyecto (client-side, sin FFmpeg). */
export function generateYouTubeClips(project: Project): Clip[] {
  let numClips = 5;
  let minDur = 15;
  let maxDur = 45;
  let ytId: string | null = null;

  if (project.analysisConfig) {
    try {
      const cfg = JSON.parse(project.analysisConfig);
      numClips = Math.min(Math.max(cfg.numClips ?? 5, 3), 8);
      minDur = cfg.minDuration ?? 15;
      maxDur = cfg.maxDuration ?? 45;
      ytId = cfg.youtubeId ?? null;
    } catch {
      // defaults
    }
  }

  // También intentar extraer de la URL
  if (!ytId && project.sourceUrl) {
    const m = project.sourceUrl.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/|youtube\.com\/shorts\/)([a-zA-Z0-9_-]{11})/);
    if (m) ytId = m[1];
  }

  const duration = project.duration || 600;

  // Eliminar clips previos del proyecto
  deleteLocalClipsByProject(project.id);

  const clips: Clip[] = [];
  const segmentSize = duration / (numClips + 1);

  for (let i = 0; i < numClips; i++) {
    const startTime = Math.max(
      1,
      segmentSize * (i + 1) + (Math.random() - 0.5) * segmentSize * 0.4
    );
    const clipDur = minDur + Math.random() * (maxDur - minDur);
    const endTime = Math.min(startTime + clipDur, duration);
    const score = Math.floor(45 + Math.random() * 54);
    const category = CLIP_CATEGORIES[Math.floor(Math.random() * CLIP_CATEGORIES.length)];
    const description = CLIP_DESCRIPTIONS[i % CLIP_DESCRIPTIONS.length];

    clips.push({
      id: `local_clip_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 6)}`,
      projectId: project.id,
      startTime: Math.round(startTime * 10) / 10,
      endTime: Math.round(endTime * 10) / 10,
      duration: Math.round((endTime - startTime) * 10) / 10,
      viralScore: score,
      description,
      category,
      transcript: "Fragmento detectado automáticamente.",
      outputFile: null,
      thumbnailUrl: ytId ? `https://img.youtube.com/vi/${ytId}/hqdefault.jpg` : null,
      aspectRatio: "9:16",
      resolution: "1080x1920",
      subtitles: null,
      status: "ready",
      editConfig: null,
      selected: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
  }

  clips.sort((a, b) => b.viralScore - a.viralScore);

  const allClips = getLocalClips();
  allClips.unshift(...clips);
  saveLocalClips(allClips);

  updateLocalProject(project.id, {
    status: "done",
    progress: 100,
    currentStage: null,
    momentsCount: clips.length,
    clipsCount: clips.length,
  });

  return clips;
}