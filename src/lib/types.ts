// Tipos compartidos de ViralCut AI
// Arquitectura 100% client-side para despliegue en Vercel:
//  - Metadatos (proyectos/clips/settings) en localStorage
//  - Blobs de vídeo/audio en IndexedDB
//  - IA mediante API routes (z-ai-web-dev-sdk)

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
  | "analyzing"   // transcribiendo + analizando con IA
  | "analyzed"    // momentos detectados, pendiente de generar clips
  | "rendering"   // generando clips verticales con ffmpeg.wasm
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
  | "pending"    // detectado por la IA, sin renderizar
  | "rendering"  // generando clip vertical
  | "ready"      // clip vertical disponible en IndexedDB
  | "edited"     // el usuario ha modificado algo
  | "exported";

export interface AnalysisConfig {
  contentType: ContentType;
  numClips: number;
  minDuration: number;
  maxDuration: number;
  outputFormat: "9:16" | "1:1" | "16:9";
  prioritize: string[];
  autoSubtitles: boolean;
  subtitleStyle: string; // tiktok | hud | minimal | bold | neon
  language: string;
  quality: "720p" | "1080p";
}

export interface Project {
  id: string;
  title: string;
  sourceType: SourceType;
  sourceUrl: string | null;
  // Referencia al blob del vídeo original guardado en IndexedDB
  videoBlobId: string | null;
  platform: Platform;
  thumbnailUrl: string | null;
  duration: number;       // segundos
  resolution: string | null; // "1920x1080"
  width: number | null;
  height: number | null;
  fileSize: number | null; // bytes
  status: ProjectStatus;
  progress: number;       // 0-100
  currentStage: string | null;
  analysisConfig: string | null; // JSON de AnalysisConfig
  contentType: string | null;
  language: string;
  errorMessage: string | null;
  // Resultado del análisis IA (JSON de TranscriptResult)
  transcript: string | null;
  momentsCount: number;
  clipsCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface Clip {
  id: string;
  projectId: string;
  startTime: number;  // segundos en el vídeo original
  endTime: number;
  duration: number;
  // Puntuación de viralidad 0-100
  viralScore: number;
  description: string;
  category: string;       // humor, sorpresa, emocion, accion, frase, reaccion...
  emotion: string;
  reason: string;
  transcript: string | null;
  // Subtítulos del clip (JSON de SubtitleCue[])
  subtitles: string | null;
  // Referencia al blob del clip renderizado en IndexedDB
  clipBlobId: string | null;
  thumbnailUrl: string | null;
  aspectRatio: string;    // "9:16"
  resolution: string;     // "1080x1920"
  status: ClipStatus;
  // Configuración de edición del usuario (JSON): trim, subtitleStyle, title, crop, etc.
  editConfig: string | null;
  selected: boolean;      // seleccionado para exportación en lote
  createdAt: string;
  updatedAt: string;
}

export interface SubtitleCue {
  start: number; // segundos relativos al inicio del clip
  end: number;
  text: string;
  words?: Array<{ text: string; start: number; end: number }>; // karaoke word-by-word
}

export interface TranscriptSegment {
  start: number;
  end: number;
  text: string;
}

export interface TranscriptResult {
  language: string;
  duration: number;
  segments: TranscriptSegment[];
}

export interface AIMoment {
  start: number;
  end: number;
  text: string;
  viralScore: number;
  category: string;
  description: string;
  emotion: string;
  reason: string;
}

export interface AIAnalysisResult {
  moments: AIMoment[];
  summary: string;
  contentType: string;
  language: string;
}

// Etapas del procesamiento (orden) - el flujo client-side real
export const PROCESSING_STAGES = [
  { id: "importing", label: "Importando vídeo", icon: "download" },
  { id: "extracting-audio", label: "Extrayendo audio", icon: "audio" },
  { id: "transcribing", label: "Transcribiendo con IA", icon: "mic" },
  { id: "analyzing", label: "Analizando con IA", icon: "brain" },
  { id: "scoring", label: "Puntuando viralidad", icon: "trending" },
  { id: "selecting", label: "Seleccionando momentos", icon: "scissors" },
  { id: "rendering", label: "Generando clips verticales", icon: "video" },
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
  tension: { label: "Tensión", color: "red" },
  general: { label: "General", color: "slate" },
};

// Estilos de subtítulos virales
export interface SubtitleStyle {
  id: string;
  label: string;
  fontSize: number;
  primaryColor: string;     // ASS &HBBGGRR&
  outlineColor: string;
  backColor: string;
  fontName: string;
  bold: boolean;
  uppercase: boolean;
  karaoke: boolean;         // resaltado palabra a palabra
  marginV: number;           // posición vertical (margen desde abajo)
  alignment: number;         // 2=centro-abajo (ASS)
}

export const SUBTITLE_STYLES: SubtitleStyle[] = [
  {
    id: "tiktok",
    label: "TikTok Pro",
    fontSize: 30,
    primaryColor: "&H00FFFFFF&",
    outlineColor: "&H00000000&",
    backColor: "&H80000000&",
    fontName: "Montserrat-Bold",
    bold: true,
    uppercase: true,
    karaoke: true,
    marginV: 140,
    alignment: 2,
  },
  {
    id: "hud",
    label: "HUD Gaming",
    fontSize: 28,
    primaryColor: "&H0000FFFF&",
    outlineColor: "&H00000000&",
    backColor: "&H00000000&",
    fontName: "Impact",
    bold: true,
    uppercase: true,
    karaoke: true,
    marginV: 130,
    alignment: 2,
  },
  {
    id: "minimal",
    label: "Minimalista",
    fontSize: 26,
    primaryColor: "&H00FFFFFF&",
    outlineColor: "&H80000000&",
    backColor: "&H00000000&",
    fontName: "Inter",
    bold: false,
    uppercase: false,
    karaoke: false,
    marginV: 90,
    alignment: 2,
  },
  {
    id: "bold",
    label: "Bold Amarillo",
    fontSize: 32,
    primaryColor: "&H0000F7FF&",
    outlineColor: "&H00000000&",
    backColor: "&H00000000&",
    fontName: "Montserrat-Black",
    bold: true,
    uppercase: true,
    karaoke: true,
    marginV: 150,
    alignment: 2,
  },
  {
    id: "neon",
    label: "Neón Morado",
    fontSize: 30,
    primaryColor: "&H00FF7FFF&",
    outlineColor: "&H003300CC&",
    backColor: "&H00000000&",
    fontName: "Montserrat-Bold",
    bold: true,
    uppercase: true,
    karaoke: true,
    marginV: 140,
    alignment: 2,
  },
  {
    id: "hook",
    label: "Gancho Rojo",
    fontSize: 34,
    primaryColor: "&H000000FF&", // rojo brillante (BGR: 0000FF = rojo)
    outlineColor: "&H00FFFFFF&",
    backColor: "&H00000000&",
    fontName: "Montserrat-Black",
    bold: true,
    uppercase: true,
    karaoke: true,
    marginV: 160,
    alignment: 2,
  },
  {
    id: "podcast",
    label: "Podcast Sobrio",
    fontSize: 28,
    primaryColor: "&H00FFFFFF&",
    outlineColor: "&H00000000&",
    backColor: "&HC0000000&", // caja negra sólida
    fontName: "Georgia",
    bold: false,
    uppercase: false,
    karaoke: false,
    marginV: 100,
    alignment: 2,
  },
];

