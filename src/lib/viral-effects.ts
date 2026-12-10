// ============================================================
// ViralCut AI — Motor de efectos de retención virales
// ============================================================
// Análisis de técnicas usadas en clips virales reales:
//
// PODCASTS (Joe Rogan, Alex Hormozi, Andrew Huberman):
//   - Zoom in en momentos clave (cuando dicen algo impactante)
//   - Subtítulos grandes con resaltado de palabra clave
//   - Cuts rápidos entre hablantes
//   - Freeze frame + zoom en reacciones
//   - Emoji pop-ups (🤯 💀 🔥)
//
// GAMEPLAYS (Kai Cenat, xQc, IShowSpeed):
//   - Zoom agresivo en la cara del streamer (reacciones)
//   - Shake de cámara en momentos de tensión
//   - Color flash (rojo = danger, verde = hype)
//   - Speed ramp (slow-mo → fast-forward)
//   - Bouncing text en picos de volumen
//
// TALKING HEAD / IRL (Piers Morgan, Hasanabi):
//   - Crop dinámico siguiendo el rostro
//   - Subtítulos karaoke (palabra por palabra)
//   - Progress bar de retención visual
//   - Hook text en los primeros 3 segundos
//   - Zoom punch-in en preguntas/puntos clave
//
// HUMOR / REACTIONS:
//   - Freeze frame + zoom en la cara
//   - Vine boom sound effect en punchlines
//   - Cápsula de texto con la frase viral
//   - Emoji animations
// ============================================================

export type RetentionEffect =
  | "zoom-punch-in"      // Zoom rápido al inicio del momento clave
  | "zoom-shake"         // Zoom + vibración (tensión/hype)
  | "freeze-zoom"        // Congelar frame + zoom (reacciones)
  | "bounce-text"        // Texto que rebota (picos de energía)
  | "color-flash"        // Flash de color (emoción)
  | "speed-ramp"         // Cambio de velocidad (dramático)
  | "subtitle-highlight" // Subtítulo con palabra clave resaltada
  | "hook-text"          // Texto gancho en primeros segundos
  | "emoji-pop"          // Emoji que aparece
  | "progress-bar";      // Barra de progreso de retención

export interface ViralEffect {
  type: RetentionEffect;
  /** Tiempo de inicio relativo al clip (segundos) */
  start: number;
  /** Duración del efecto (segundos) */
  duration: number;
  /** Intensidad 0-1 */
  intensity: number;
  /** Datos adicionales según el tipo */
  data?: {
    zoomLevel?: number;       // 1.0 = sin zoom, 1.5 = 150%, 2.0 = 200%
    color?: string;           // para color-flash
    text?: string;            // para hook-text, bounce-text
    emoji?: string;           // para emoji-pop
    speed?: number;           // para speed-ramp (0.5 = mitad, 2 = doble)
    highlightedWord?: string; // para subtitle-highlight
  };
}

export interface ClipEffectsConfig {
  effects: ViralEffect[];
  /** Estilo de subtítulos recomendado */
  subtitleStyle: {
    fontSize: number;
    fontWeight: number;
    highlightColor: string;
    position: "top" | "center" | "bottom";
    animation: "pop" | "slide" | "fade" | "karaoke" | "bounce";
  };
  /** Velocidad de corte recomendada */
  cutPace: "slow" | "medium" | "fast" | "hyper";
}

// ============================================================
// Generador de efectos según tipo de contenido y emoción
// ============================================================

const EMOJI_MAP: Record<string, string[]> = {
  sorpresa: ["🤯", "😱", "💀", "🔥"],
  emocion: ["❤️", "😍", "🥺", "💙"],
  humor: ["😂", "🤣", "💀", "😭"],
  accion: ["🔥", "⚡", "💥", "🚀"],
  frase: ["💡", "📌", "💬", "🎯"],
  reaccion: ["😱", "🤯", "💀", "🔥"],
  tensión: ["😰", "⚠️", "🔴", "💥"],
  general: ["✨", "🔥", "💯", "⚡"],
};

const COLOR_FLASH_MAP: Record<string, string> = {
  sorpresa: "#FFD700",
  emocion: "#FF69B4",
  humor: "#00FF7F",
  accion: "#FF4500",
  frase: "#9370DB",
  reaccion: "#FF6347",
  tensión: "#DC143C",
  general: "#8A2BE2",
};

/** Genera efectos de retención virales para un clip basándose en
 *  su categoría, emoción y duración. Imita técnicas de clips virales reales. */
export function generateViralEffects(opts: {
  clipDuration: number;
  category: string;
  emotion: string;
  contentType: string; // podcast, gameplay, tutorial, etc.
  transcript?: string;
}): ClipEffectsConfig {
  const { clipDuration, category, emotion, contentType, transcript } = opts;
  const effects: ViralEffect[] = [];

  // 1. Hook text en los primeros 2 segundos (todos los formatos virales lo usan)
  const hookText = generateHookText(category, emotion, transcript);
  if (hookText) {
    effects.push({
      type: "hook-text",
      start: 0,
      duration: Math.min(2.5, clipDuration * 0.3),
      intensity: 1,
      data: { text: hookText },
    });
  }

  // 2. Zoom punch-in al inicio (estilo podcast/gameplay)
  effects.push({
    type: "zoom-punch-in",
    start: 0.3,
    duration: 0.8,
    intensity: 0.8,
    data: { zoomLevel: 1.3 },
  });

  // 3. Subtitle highlight (palabra clave del transcript)
  if (transcript) {
    const keyword = extractKeyword(transcript);
    if (keyword) {
      effects.push({
        type: "subtitle-highlight",
        start: Math.max(0.5, clipDuration * 0.15),
        duration: Math.min(2.5, clipDuration * 0.25), // máximo 2.5s, no todo el clip
        intensity: 0.9,
        data: { highlightedWord: keyword },
      });
    }
  }

  // 4. Efectos según tipo de contenido
  if (contentType === "gaming") {
    // Gameplays: zoom agresivo + shake + color flash
    effects.push({
      type: "zoom-shake",
      start: clipDuration * 0.3,
      duration: 1.5,
      intensity: 0.9,
      data: { zoomLevel: 1.6 },
    });
    effects.push({
      type: "color-flash",
      start: clipDuration * 0.5,
      duration: 0.3,
      intensity: 0.7,
      data: { color: COLOR_FLASH_MAP[category] || "#FF4500" },
    });
  } else if (contentType === "podcast" || contentType === "entrevista" || contentType === "conversacion") {
    // Podcasts: freeze-zoom en reacciones + speed ramp
    effects.push({
      type: "freeze-zoom",
      start: clipDuration * 0.4,
      duration: 1.2,
      intensity: 0.8,
      data: { zoomLevel: 1.8 },
    });
    effects.push({
      type: "speed-ramp",
      start: clipDuration * 0.7,
      duration: 0.5,
      intensity: 0.6,
      data: { speed: 0.5 }, // slow-mo dramático
    });
  } else if (contentType === "tutorial" || contentType === "charla") {
    // Tutoriales: zoom en puntos clave + progress bar
    effects.push({
      type: "zoom-punch-in",
      start: clipDuration * 0.5,
      duration: 1.0,
      intensity: 0.7,
      data: { zoomLevel: 1.4 },
    });
    effects.push({
      type: "progress-bar",
      start: 0,
      duration: clipDuration,
      intensity: 0.5,
    });
  } else {
    // General: bounce text + emoji pop
    effects.push({
      type: "bounce-text",
      start: clipDuration * 0.35,
      duration: 1.0,
      intensity: 0.7,
      data: { text: hookText?.slice(0, 20) || "🔥" },
    });
  }

  // 5. Emoji pop (solo en momentos de alta energía/viralidad, no en todos)
  // Aparece en clips con puntuación alta o categorías de alta reacción
  const shouldShowEmoji = ["humor", "sorpresa", "reaccion", "accion"].includes(category);
  if (shouldShowEmoji) {
    const emojis = EMOJI_MAP[category] || EMOJI_MAP.general;
    const emoji = emojis[Math.floor(Math.random() * emojis.length)];
    effects.push({
      type: "emoji-pop",
      start: clipDuration * 0.6,
      duration: 1.5,
      intensity: 0.8,
      data: { emoji },
    });
  }

  // 6. Zoom final (punch-out) para cerrar el clip
  if (clipDuration > 10) {
    effects.push({
      type: "zoom-punch-in",
      start: clipDuration - 1.5,
      duration: 1.0,
      intensity: 0.9,
      data: { zoomLevel: 1.5 },
    });
  }

  // Determinar estilo de subtítulos
  const subtitleStyle = getSubtitleStyle(contentType, category);

  // Determinar ritmo de corte
  const cutPace = getCutPace(contentType, category);

  return { effects, subtitleStyle, cutPace };
}

/** Genera un texto gancho para los primeros segundos del clip. */
function generateHookText(category: string, emotion: string, transcript?: string): string {
  const hooks: Record<string, string[]> = {
    sorpresa: ["¡NO ME LO CREO!", "¡ES INCREÍBLE!", "¡WAIT WHAT?!"],
    emocion: ["Esto me emociona", "Se me pone la piel de gallina", "Es brutal"],
    humor: ["JAJAJA espera", "Esto es brutal", "No puede ser 😂"],
    accion: ["¡MIRA ESTO!", "¡QUÉ JUGADA!", "🔥🔥🔥"],
    frase: ["Escucha esto", "Esta frase...", "Tomá nota:"],
    reaccion: ["Su reacción...", "Mira su cara", "¡NO PUEDE SER!"],
    tensión: ["Aquí viene...", "Prepárate", "Esto se pone tenso"],
    general: ["Mira esto 👀", "Atención a esto", "Esto es clave"],
  };

  const list = hooks[category] || hooks.general;
  return list[Math.floor(Math.random() * list.length)];
}

/** Extrae una palabra clave del transcript para resaltar en subtítulos. */
function extractKeyword(transcript: string): string | null {
  // Palabras de alta energía/impacto
  const powerWords = [
    "increíble", "brutal", "madre", "no", "nunca", "siempre", "mejor",
    "peor", "locura", "increíble", "joder", "hostia", "guau", "wow",
    "imposible", "verdader", "mentira", "seguro", "mejor", "imposible",
  ];

  const words = transcript.toLowerCase().split(/\s+/);
  for (const word of powerWords) {
    const found = words.find((w) => w.includes(word));
    if (found) return found;
  }

  // Si no hay power words, devolver la palabra más larga
  const sorted = [...words].sort((a, b) => b.length - a.length);
  return sorted[0] && sorted[0].length > 4 ? sorted[0] : null;
}

/** Determina el estilo de subtítulos según el tipo de contenido. */
function getSubtitleStyle(contentType: string, category: string): ClipEffectsConfig["subtitleStyle"] {
  if (contentType === "gaming") {
    return {
      fontSize: 48,
      fontWeight: 800,
      highlightColor: "#FFD700",
      position: "center",
      animation: "pop",
    };
  }
  if (contentType === "podcast" || contentType === "entrevista") {
    return {
      fontSize: 42,
      fontWeight: 700,
      highlightColor: "#00FF7F",
      position: "bottom",
      animation: "karaoke",
    };
  }
  if (contentType === "humor") {
    return {
      fontSize: 52,
      fontWeight: 900,
      highlightColor: "#FF6347",
      position: "center",
      animation: "bounce",
    };
  }
  // Default (TikTok style)
  return {
    fontSize: 46,
    fontWeight: 800,
    highlightColor: "#FFFFFF",
    position: "center",
    animation: "pop",
  };
}

/** Determina el ritmo de corte recomendado. */
function getCutPace(contentType: string, category: string): ClipEffectsConfig["cutPace"] {
  if (contentType === "gaming") return "hyper";
  if (contentType === "humor") return "fast";
  if (contentType === "podcast") return "medium";
  if (contentType === "tutorial") return "slow";
  return "medium";
}

// ============================================================
// Renderizado de efectos (filtro FFmpeg)
// ============================================================

/** Genera un filtro FFmpeg con zoom dinámico para simular punch-in.
 *  Esto crea un efecto de zoom suave que sigue un patrón. */
export function generateZoomFilter(opts: {
  start: number;
  duration: number;
  zoomLevel: number;
  width: number;
  height: number;
}): string {
  const { start, duration, zoomLevel, width, height } = opts;
  const end = start + duration;
  // zoompan con expresión temporal para zoom dinámico
  const frames = Math.round(duration * 30); // 30fps
  const zoomExpr = `if(between(on,${Math.round(start * 30)},${Math.round(end * 30)}),${1}+(${zoomLevel - 1})*((on-${Math.round(start * 30)})/${frames}),1)`;
  return `zoompan=z='${zoomExpr}':d=${frames}:s=${width}x${height}:fps=30`;
}

/** Genera un overlay de texto para FFmpeg (hook text, emoji, etc.) */
export function generateTextOverlay(opts: {
  text: string;
  start: number;
  duration: number;
  fontSize: number;
  color: string;
  position: "top" | "center" | "bottom";
  y?: number;
}): string {
  const { text, start, duration, fontSize, color, position, y } = opts;
  const end = start + duration;
  const escapedText = text.replace(/'/g, "\\'").replace(/:/g, "\\:");

  let yExpr: string;
  if (y !== undefined) {
    yExpr = `${y}`;
  } else if (position === "top") {
    yExpr = "(h/6)";
  } else if (position === "center") {
    yExpr = "(h/2)-(text_h/2)";
  } else {
    yExpr = "(h)-(h/4)";
  }

  return `drawtext=text='${escapedText}':fontcolor='${color}':fontsize=${fontSize}:x=(w-text_w)/2:y=${yExpr}:enable='between(t,${start},${end})':borderw=3:bordercolor=black`;
}
