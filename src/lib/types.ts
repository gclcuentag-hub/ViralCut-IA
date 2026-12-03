// Tipos compartidos de ViralCut AI

export type ViewId =
  | "dashboard"
  | "new-project"
  | "processing"
  | "clips"
  | "editor"
  | "settings";

export type ProjectStatus =
  | "draft"
  | "queued"
  | "analyzing"
  | "analyzed"
  | "rendering"
  | "done"
  | "error";

export type SourceType = "url" | "upload";

export type Platform =
  | "youtube"
  | "twitch"
  | "kick"
  | "local"
  | "other";

export type ContentType =
  | "gaming"
  | "podcast"
  | "entrevista"
  | "conversacion"
  | "deportes"
  | "reaccion"
  | "humor"
  | "tutorial"
  | "charla"
  | "general";

export type ClipStatus =
  | "pending"
  | "ready"
  | "rendering"
  | "edited"
  | "exported";

export interface AnalysisConfig {
  contentType: ContentType;
  numClips: number;
  minDuration: number;
  maxDuration: number;
  outputFormat: "9:16" | "1:1" | "16:9";
  prioritize: string[];
  autoSubtitles: boolean;
  language: string;
}

export interface Project {
  id: string;
  title: string;
  sourceType: SourceType;
  sourceUrl: string | null;
  sourceFile: string | null;
  platform: Platform;
  thumbnailUrl: string | null;
  duration: number;
  resolution: string | null;
  status: ProjectStatus;
  progress: number;
  currentStage: string | null;
  analysisConfig: string | null;
  contentType: string | null;
  language: string;
  errorMessage: string | null;
  momentsCount: number;
  clipsCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface Clip {
  id: string;
  projectId: string;
  startTime: number;
  endTime: number;
  duration: number;
  viralScore: number;
  description: string;
  category: string;
  transcript: string | null;
  outputFile: string | null;
  thumbnailUrl: string | null;
  aspectRatio: string;
  resolution: string;
  subtitles: string | null;
  status: ClipStatus;
  editConfig: string | null;
  selected: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SubtitleCue {
  start: number;
  end: number;
  text: string;
}

// Etapas del procesamiento (orden)
export const PROCESSING_STAGES = [
  { id: "downloading", label: "Importando vídeo", icon: "download" },
  { id: "extracting-audio", label: "Extrayendo audio", icon: "audio" },
  { id: "transcribing", label: "Transcribiendo con Whisper", icon: "mic" },
  { id: "detecting-scenes", label: "Detectando escenas", icon: "film" },
  { id: "analyzing", label: "Analizando con IA", icon: "brain" },
  { id: "scoring", label: "Puntuando viralidad", icon: "trending" },
  { id: "selecting", label: "Seleccionando momentos", icon: "scissors" },
  { id: "rendering", label: "Generando clips", icon: "video" },
] as const;

// Duraciones recomendadas (segundos)
export const RECOMMENDED_DURATIONS = [15, 30, 45, 60, 90];

// Tipos de contenido con etiqueta e icono
export const CONTENT_TYPES: {
  value: ContentType;
  label: string;
  description: string;
}[] = [
  { value: "gaming", label: "Gaming / Streamers", description: "Videojuegos y retransmisiones" },
  { value: "podcast", label: "Podcast", description: "Conversaciones largas de audio" },
  { value: "entrevista", label: "Entrevista", description: "Entrevistas y preguntas" },
  { value: "conversacion", label: "Conversación", description: "Charlas entre varias personas" },
  { value: "deportes", label: "Deportes", description: "Momentos deportivos y jugadas" },
  { value: "reaccion", label: "Reacción", description: "Vídeos de reacción" },
  { value: "humor", label: "Humor", description: "Momentos cómicos" },
  { value: "tutorial", label: "Tutorial", description: "Explicaciones y enseñanzas" },
  { value: "charla", label: "Charla / Conferencia", description: "Ponencias y discursos" },
  { value: "general", label: "General", description: "Detección automática" },
];

// Categorías de momentos detectados
export const MOMENT_CATEGORIES: Record<string, { label: string; color: string }> = {
  humor: { label: "Humor", color: "amber" },
  sorpresa: { label: "Sorpresa", color: "violet" },
  emocion: { label: "Emoción", color: "rose" },
  accion: { label: "Acción", color: "orange" },
  frase: { label: "Frase llamativa", color: "sky" },
  reaccion: { label: "Reacción", color: "emerald" },
  tensión: { label: "Tensión", color: "red" },
  general: { label: "General", color: "slate" },
};
