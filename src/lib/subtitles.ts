// Generación de subtítulos virales (estilo TikTok/YouTube Shorts).
// Convierte transcripciones con timestamps en cues SRT/ASS con resaltado
// palabra a palabra (karaoke) y estilos llamativos.

import type { SubtitleCue, TranscriptSegment, SubtitleStyle } from "@/lib/types";

/** Divide un segmento en frases cortas (mejor legibilidad en móvil).
 *  Cada frase se convierte en un cue con su propio rango temporal. */
export function segmentsToCues(
  segments: TranscriptSegment[],
  clipStart: number, // tiempo de inicio del clip en el vídeo original
  clipEnd: number,
  maxCharsPerLine = 42,
  maxDurationPerCue = 3.5
): SubtitleCue[] {
  const cues: SubtitleCue[] = [];

  for (const seg of segments) {
    // Sólo segmentos que se solapan con el clip
    if (seg.end <= clipStart || seg.start >= clipEnd) continue;

    const text = seg.text.trim();
    if (!text) continue;

    // Dividir por puntuación en frases
    const sentences = text
      .split(/(?<=[.!?,:;])\s+/)
      .map((s) => s.trim())
      .filter(Boolean);

    if (sentences.length === 0) continue;

    // Distribuir el tiempo del segmento proporcionalmente por longitud
    const totalChars = sentences.reduce((a, s) => a + s.length, 0);
    const segDuration = seg.end - seg.start;

    let cursor = seg.start;
    for (const sentence of sentences) {
      const dur = Math.min(
        maxDurationPerCue,
        (sentence.length / totalChars) * segDuration
      );
      let cueStart = cursor;
      let cueEnd = cursor + dur;

      // Si la frase es muy larga, partir por palabras
      if (sentence.length > maxCharsPerLine) {
        const words = sentence.split(/\s+/);
        let chunk = "";
        let chunkStart = cursor;
        for (let i = 0; i < words.length; i++) {
          const candidate = chunk ? chunk + " " + words[i] : words[i];
          if (candidate.length > maxCharsPerLine && chunk) {
            const chunkDur = (chunk.length / totalChars) * segDuration;
            const chunkEnd = chunkStart + chunkDur;
            const relStart = Math.max(0, chunkStart - clipStart);
            const relEnd = Math.min(clipEnd - clipStart, chunkEnd - clipStart);
            if (relEnd > relStart) {
              cues.push({
                start: relStart,
                end: relEnd,
                text: chunk,
                words: splitWords(chunk, relStart, relEnd),
              });
            }
            chunkStart = chunkEnd;
            chunk = words[i];
          } else {
            chunk = candidate;
          }
        }
        if (chunk) {
          const chunkDur = (chunk.length / totalChars) * segDuration;
          const chunkEnd = chunkStart + chunkDur;
          const relStart = Math.max(0, chunkStart - clipStart);
          const relEnd = Math.min(clipEnd - clipStart, chunkEnd - clipStart);
          if (relEnd > relStart) {
            cues.push({
              start: relStart,
              end: relEnd,
              text: chunk,
              words: splitWords(chunk, relStart, relEnd),
            });
          }
        }
      } else {
        const relStart = Math.max(0, cueStart - clipStart);
        const relEnd = Math.min(clipEnd - clipStart, cueEnd - clipStart);
        if (relEnd > relStart) {
          cues.push({
            start: relStart,
            end: relEnd,
            text: sentence,
            words: splitWords(sentence, relStart, relEnd),
          });
        }
      }
      cursor = cueEnd;
    }
  }

  // Fusionar cues demasiado pegados (gap < 0.15s) y asegurar duración mínima
  return mergeShortCues(cues, 0.6);
}

/** Divide una frase en palabras con timestamps repartidos uniformemente. */
function splitWords(text: string, start: number, end: number) {
  const words = text.split(/\s+/).filter(Boolean);
  if (words.length <= 1) {
    return [{ text, start, end }];
  }
  const totalChars = words.reduce((a, w) => a + w.length, 0);
  let cursor = start;
  return words.map((w) => {
    const wDur = (w.length / totalChars) * (end - start);
    const ws = cursor;
    const we = cursor + wDur;
    cursor = we;
    return { text: w, start: ws, end: we };
  });
}

/** Fusiona cues con duración menor a minDur con el siguiente si es posible. */
function mergeShortCues(cues: SubtitleCue[], minDur: number): SubtitleCue[] {
  const result: SubtitleCue[] = [];
  for (const cue of cues) {
    const last = result[result.length - 1];
    if (last && last.end - last.start < minDur && cue.start - last.end < 0.3) {
      last.text += " " + cue.text;
      last.end = cue.end;
      // re-split words for merged cue
      last.words = splitWords(last.text, last.start, last.end);
    } else {
      result.push({ ...cue });
    }
  }
  return result;
}

/** Formatea cues a SRT estándar. */
export function cuesToSRT(cues: SubtitleCue[]): string {
  const formatTime = (s: number) => {
    const ms = Math.floor((s % 1) * 1000);
    const totalSec = Math.floor(s);
    const h = Math.floor(totalSec / 3600);
    const m = Math.floor((totalSec % 3600) / 60);
    const sec = totalSec % 60;
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")},${String(ms).padStart(3, "0")}`;
  };
  return cues
    .map((cue, i) => `${i + 1}\n${formatTime(cue.start)} --> ${formatTime(cue.end)}\n${cue.text}`)
    .join("\n\n");
}

/** Formatea cues a ASS/SSA con estilo (soporta karaoke palabra a palabra).
 *  El karaoke usa \k tags para resaltar palabra por palabra. */
export function cuesToASS(
  cues: SubtitleCue[],
  style: SubtitleStyle
): string {
  const formatTime = (s: number) => {
    const cs = Math.floor(s * 100);
    const h = Math.floor(cs / 360000);
    const m = Math.floor((cs % 360000) / 6000);
    const sec = Math.floor((cs % 6000) / 100);
    const csec = cs % 100;
    return `${String(h).padStart(1, "0")}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}.${String(csec).padStart(2, "0")}`;
  };

  const header = `[Script Info]
ScriptType: v4.00+
PlayResX: 1080
PlayResY: 1920
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,${style.fontName},${style.fontSize},${style.primaryColor},&H0000FFFF&,${style.outlineColor},${style.backColor},${style.bold ? -1 : 0},0,0,0,100,100,0,0,4,2,1,${style.alignment},40,40,${style.marginV},1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
`;

  const events = cues
    .map((cue) => {
      let text: string;
      if (style.karaoke && cue.words && cue.words.length > 1) {
        // Karaoke: cada palabra con su \k tag (centésimas de segundo)
        // + resaltado de palabras de impacto con color secundario (amarillo)
        text = cue.words
          .map((w) => {
            const dur = Math.max(1, Math.round((w.end - w.start) * 100));
            const cleanWord = w.text.toLowerCase().replace(/[.,;:!?¿¡()"]/g, "");
            // Si es palabra de impacto, la ponemos en MAYÚSCULAS + color secundario
            const isImpact = cleanWord.length >= 3 && IMPACT_WORDS.has(cleanWord);
            const displayWord = isImpact || style.uppercase ? w.text.toUpperCase() : w.text;
            const prefix = isImpact && !style.uppercase ? `{\\k${dur}\\1c&H0000F7FF&}` : `{\\k${dur}}`;
            return `${prefix}${displayWord}`;
          })
          .join(" ");
      } else {
        // Sin karaoke: aplicar resaltado de palabras de impacto
        text = highlightImpactWords(cue.text, style.uppercase);
        if (style.uppercase) text = text.toUpperCase();
      }
      // Pequeña animación: fade in/out + escala de entrada para enganchar
      text = `{\\fad(60,60)}${text}`;
      return `Dialogue: 0,${formatTime(cue.start)},${formatTime(cue.end)},Default,,0,0,0,,${text}`;
    })
    .join("\n");

  return header + events + "\n";
}

/** Devuelve un texto previsualizado del clip con el estilo aplicado (para editor). */
export function previewSubtitleText(cue: SubtitleCue, style: SubtitleStyle): string {
  let text = cue.text;
  if (style.uppercase) text = text.toUpperCase();
  return text;
}

/** Palabras de impacto que merecen MAYÚSCULAS extra (incluso en estilo no-uppercase)
 *  para crear contraste visual y retención. */
const IMPACT_WORDS = new Set([
  "nunca", "nadie", "siempre", "todo", "todos", "absoluto", "absolutamente",
  "increíble", "increible", "imposible", "imposible", "secreto", "secreta",
  "descubrí", "descubri", "descubrir", "encontré", "encontre",
  "juro", "jurar", "locura", "loco", "loca", "histórico", "historico",
  "no", "sí", "si", "stop", "frena", "espera", "atención", "atencion",
  "mira", "mirad", "ojo", "cuidado", "alerta", "atención",
  "error", "fallo", "roto", "rotísimo", "rotisimo",
  "mejor", "peor", "primero", "último", "ultimo", "único", "unico",
  "gratis", "free", "viral", "millón", "millon", "miles",
  "guau", "wow", "omg", "dios", "coño", "joder", "hostia",
  "verdad", "falso", "mentira",
]);

/** Resalta en MAYÚSCULAS las palabras de impacto dentro de un cue.
 *  Esto crea el efecto "caption highlight" típico de TikTok que dispara retención. */
export function highlightImpactWords(text: string, alreadyUppercase: boolean): string {
  if (alreadyUppercase) return text;
  return text
    .split(/(\s+)/)
    .map((tok) => {
      const clean = tok.toLowerCase().replace(/[.,;:!?¿¡()"]/g, "");
      if (clean.length >= 3 && IMPACT_WORDS.has(clean)) {
        return tok.toUpperCase();
      }
      return tok;
    })
    .join("");
}

/** Convierte un color ASS (&H00BBGGRR&) a CSS rgba para previsualización. */
export function assColorToCss(ass: string): string {
  // Formato ASS: &H00BBGGRR& o &H80BBGGRR& (los 2 primeros hex = alpha invertido)
  const m = ass.match(/&H([0-9A-Fa-f]{2})?([0-9A-Fa-f]{2})([0-9A-Fa-f]{2})([0-9A-Fa-f]{2})&?/);
  if (!m) return "#ffffff";
  const alphaHex = m[1] ?? "00";
  const b = parseInt(m[2], 16);
  const g = parseInt(m[3], 16);
  const r = parseInt(m[4], 16);
  // Alpha en ASS: 00 = opaco, FF = transparente. Invertir.
  const a = 1 - parseInt(alphaHex, 16) / 255;
  return `rgba(${r}, ${g}, ${b}, ${a.toFixed(2)})`;
}

/** Estilos de subtítulos disponibles (alias de SUBTITLE_STYLES para el editor). */
export { cuesToSRT as toSRT, cuesToASS as toASS };
