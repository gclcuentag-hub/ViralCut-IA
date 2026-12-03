import { spawn } from "child_process";
import { promises as fs } from "fs";
import path from "path";
import { UPLOADS_DIR, ensureStorageDirs } from "@/lib/storage";

export interface TranscriptionSegment {
  start: number;
  end: number;
  text: string;
}

export interface TranscriptionResult {
  language: string;
  language_probability: number;
  duration: number;
  segments: TranscriptionSegment[];
  segment_count: number;
}

const SCRIPT_PATH = path.join(process.cwd(), "scripts", "transcribe.py");

/** Ejecuta el script de transcripción con faster-whisper.
 *  Devuelve el resultado parseado o null si falla.
 */
export async function transcribeAudio(opts: {
  audioPath: string; // ruta absoluta al WAV
  modelSize?: string; // tiny | base | small | medium | large-v3
  language?: string; // es | en | auto
}): Promise<TranscriptionResult | null> {
  const { audioPath, modelSize = "base", language = "auto" } = opts;
  await ensureStorageDirs();

  const outputName = `${path.basename(audioPath, ".wav")}_transcript.json`;
  const outputPath = path.join(UPLOADS_DIR, outputName);

  return new Promise((resolve) => {
    const proc = spawn("python3", [
      SCRIPT_PATH,
      audioPath,
      modelSize,
      language,
      outputPath,
    ]);

    let stdout = "";
    let stderr = "";
    proc.stdout.on("data", (d) => (stdout += d.toString()));
    proc.stderr.on("data", (d) => (stderr += d.toString()));

    proc.on("error", (err) => {
      console.error("Error ejecutando transcribe.py:", err.message);
      resolve(null);
    });

    proc.on("close", async (code) => {
      if (code !== 0) {
        console.error(`transcribe.py salió con código ${code}`);
        console.error("stderr:", stderr.slice(-500));
        resolve(null);
        return;
      }

      try {
        // El script imprime un resumen JSON a stdout, pero el resultado
        // completo está en outputPath
        const raw = await fs.readFile(outputPath, "utf-8");
        const result = JSON.parse(raw) as TranscriptionResult;
        resolve(result);
      } catch (err) {
        console.error("Error leyendo resultado de transcripción:", err);
        resolve(null);
      }
    });
  });
}
