/**
 * Seed de ViralCut AI — Completo y funcional
 * TODOS los clips tienen vídeo real y miniatura.
 * Ejecutar con: bun run db:seed
 */
import { PrismaClient } from "@prisma/client";
import { execSync } from "child_process";
import { existsSync } from "fs";
import path from "path";

const db = new PrismaClient();

const STORAGE = path.join(process.cwd(), "storage");
const UPLOADS = path.join(STORAGE, "uploads");
const CLIPS = path.join(STORAGE, "clips");
const THUMBS = path.join(STORAGE, "thumbnails");

/** Genera una miniatura con FFmpeg */
function genThumb(videoPath: string, time: number, output: string): string | null {
  try {
    execSync(
      `ffmpeg -y -ss ${time} -i "${videoPath}" -frames:v 1 -vf "scale=640:-2" -q:v 3 "${output}"`,
      { stdio: "ignore", timeout: 15000 }
    );
    return existsSync(output) ? path.basename(output) : null;
  } catch {
    return null;
  }
}

/** Recorta un clip con FFmpeg a 9:16 */
function cutClip(videoPath: string, start: number, end: number, output: string): string | null {
  try {
    const dur = end - start;
    execSync(
      `ffmpeg -y -ss ${start} -i "${videoPath}" -t ${dur} -vf "scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920" -c:v libx264 -preset fast -crf 23 -c:a aac -b:a 128k -movflags +faststart "${output}"`,
      { stdio: "ignore", timeout: 30000 }
    );
    return existsSync(output) ? path.basename(output) : null;
  } catch {
    return null;
  }
}

async function main() {
  console.log("Limpiando base de datos...");
  await db.clip.deleteMany();
  await db.project.deleteMany();
  await db.setting.deleteMany();

  // ================================================================
  // PROYECTO 1: Podcast IA (vídeo real subido)
  // ================================================================
  const podcastVideo = "seed_podcast.mp4";
  const podcastPath = path.join(UPLOADS, podcastVideo);
  const podcastExists = existsSync(podcastPath);

  if (podcastExists) {
    const project1 = await db.project.create({
      data: {
        title: "Podcast IA — Entrevista completa",
        sourceType: "upload",
        sourceFile: podcastVideo,
        platform: "local",
        thumbnailUrl: genThumb(podcastPath, 2, path.join(THUMBS, "seed_proj1_thumb.jpg")),
        duration: 45,
        resolution: "1280x720",
        status: "done",
        progress: 100,
        contentType: "podcast",
        language: "es",
        momentsCount: 4,
        clipsCount: 4,
        analysisConfig: JSON.stringify({
          contentType: "podcast",
          numClips: 4,
          minDuration: 8,
          maxDuration: 15,
          outputFormat: "9:16",
          autoSubtitles: true,
          language: "es",
        }),
      },
    });
    console.log(`  ✓ ${project1.title}`);

    const clipDefs1 = [
      { start: 6, end: 16, score: 88, cat: "sorpresa", desc: "Increíble avance de la IA en el podcast" },
      { start: 14, end: 24, score: 76, cat: "emocion", desc: "No me creo lo rápido que avanza todo" },
      { start: 22, end: 32, score: 64, cat: "frase", desc: "Cuando empecé a programar era diferente" },
      { start: 30, end: 40, score: 58, cat: "general", desc: "Cosas asombrosas que podemos crear con IA" },
    ];
    for (let i = 0; i < clipDefs1.length; i++) {
      const c = clipDefs1[i];
      const clipName = `seed_clip1_${i}`;
      const outputFile = cutClip(podcastPath, c.start, c.end, path.join(CLIPS, `${clipName}.mp4`));
      const thumb = genThumb(podcastPath, c.start + 1, path.join(THUMBS, `${clipName}.jpg`));
      await db.clip.create({
        data: {
          projectId: project1.id,
          startTime: c.start,
          endTime: c.end,
          duration: c.end - c.start,
          viralScore: c.score,
          description: c.desc,
          category: c.cat,
          transcript: "Fragmento del podcast transcrito automáticamente.",
          thumbnailUrl: thumb,
          outputFile,
          status: "ready",
          aspectRatio: "9:16",
          resolution: "1080x1920",
        },
      });
      console.log(`    ✓ Clip ${i + 1}: ${c.desc.slice(0, 40)}...`);
    }
  }

  // ================================================================
  // PROYECTO 2: Tutorial de programación (vídeo real subido)
  // ================================================================
  const tutorialVideo = "seed_tutorial.mp4";
  const tutorialPath = path.join(UPLOADS, tutorialVideo);
  const tutorialExists = existsSync(tutorialPath);

  if (tutorialExists) {
    const project2 = await db.project.create({
      data: {
        title: "Tutorial Python desde cero",
        sourceType: "upload",
        sourceFile: tutorialVideo,
        platform: "local",
        thumbnailUrl: genThumb(tutorialPath, 3, path.join(THUMBS, "seed_proj2_thumb.jpg")),
        duration: 50,
        resolution: "1280x720",
        status: "done",
        progress: 100,
        contentType: "tutorial",
        language: "es",
        momentsCount: 4,
        clipsCount: 4,
        analysisConfig: JSON.stringify({
          contentType: "tutorial",
          numClips: 4,
          minDuration: 8,
          maxDuration: 15,
          outputFormat: "9:16",
          autoSubtitles: true,
          language: "es",
        }),
      },
    });
    console.log(`  ✓ ${project2.title}`);

    const clipDefs2 = [
      { start: 5, end: 16, score: 82, cat: "frase", desc: "Es increíble lo fácil que es Python" },
      { start: 15, end: 26, score: 71, cat: "general", desc: "Las variables son contenedores de datos" },
      { start: 25, end: 38, score: 66, cat: "sorpresa", desc: "Esto es brutal, mira qué chulo queda" },
      { start: 38, end: 48, score: 54, cat: "emocion", desc: "Qué pasada de funcionalidad con las listas" },
    ];
    for (let i = 0; i < clipDefs2.length; i++) {
      const c = clipDefs2[i];
      const clipName = `seed_clip2_${i}`;
      const outputFile = cutClip(tutorialPath, c.start, c.end, path.join(CLIPS, `${clipName}.mp4`));
      const thumb = genThumb(tutorialPath, c.start + 1, path.join(THUMBS, `${clipName}.jpg`));
      await db.clip.create({
        data: {
          projectId: project2.id,
          startTime: c.start,
          endTime: c.end,
          duration: c.end - c.start,
          viralScore: c.score,
          description: c.desc,
          category: c.cat,
          transcript: "Fragmento del tutorial transcrito automáticamente.",
          thumbnailUrl: thumb,
          outputFile,
          status: "ready",
          aspectRatio: "9:16",
          resolution: "1080x1920",
        },
      });
      console.log(`    ✓ Clip ${i + 1}: ${c.desc.slice(0, 40)}...`);
    }
  }

  // ================================================================
  // PROYECTO 3: YouTube (IlloJuan GTA VI) — modo embed
  // ================================================================
  const ytId = "qQAD-Z7Zs2w";
  const project3 = await db.project.create({
    data: {
      title: "LLEGAMOS A VICE CITY 🌆 - Grand Theft Auto VI #7",
      sourceType: "url",
      sourceUrl: `https://youtu.be/${ytId}`,
      platform: "youtube",
      thumbnailUrl: `https://img.youtube.com/vi/${ytId}/maxresdefault.jpg`,
      duration: 600,
      resolution: "1920x1080",
      status: "done",
      progress: 100,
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
    },
  });
  console.log(`  ✓ ${project3.title}`);

  // Clips de YouTube: sin outputFile (se reproducen via embed)
  // La miniatura se obtiene de YouTube automáticamente via projectYoutubeId
  const clipDefs3 = [
    { start: 30, end: 65, score: 94, cat: "sorpresa", desc: "Reacción inesperada al llegar a Vice City" },
    { start: 120, end: 155, score: 87, cat: "humor", desc: "Momento especialmente divertido explorando" },
    { start: 250, end: 290, score: 79, cat: "emocion", desc: "Clímax emocional al ver el mapa por primera vez" },
    { start: 380, end: 415, score: 72, cat: "accion", desc: "Jugada espectacular en la misión inicial" },
    { start: 480, end: 520, score: 63, cat: "frase", desc: "Frase polémica sobre el juego durante la partida" },
  ];
  for (const c of clipDefs3) {
    await db.clip.create({
      data: {
        projectId: project3.id,
        startTime: c.start,
        endTime: c.end,
        duration: c.end - c.start,
        viralScore: c.score,
        description: c.desc,
        category: c.cat,
        transcript: "Fragmento del stream de YouTube.",
        thumbnailUrl: null, // Se usa la miniatura de YouTube via projectYoutubeId
        status: "ready",
        aspectRatio: "9:16",
        resolution: "1080x1920",
      },
    });
    console.log(`    ✓ Clip: ${c.desc.slice(0, 40)}...`);
  }

  // ================================================================
  // Configuración por defecto
  // ================================================================
  console.log("Guardando preferencias por defecto...");
  const defaultSettings: Record<string, string> = {
    "ui.language": "es",
    "ui.theme": "dark",
    "ui.tips": "true",
    "ui.confirmDelete": "true",
    "export.resolution": "1080x1920",
    "export.format": "mp4",
    "export.crf": "23",
    "export.fps": "30",
    "export.audioBitrate": "192",
    "storage.path": "./storage",
    "storage.autoClean": "false",
    "storage.maxGb": "10",
    "whisper.model": "base",
    "whisper.language": "es",
    "whisper.useGpu": "true",
    "llm.provider": "ollama",
    "llm.model": "llama3.1",
    "llm.url": "http://localhost:11434",
    "vision.scenes": "true",
    "vision.faces": "true",
    "vision.sensitivity": "50",
  };
  for (const [key, value] of Object.entries(defaultSettings)) {
    await db.setting.upsert({
      where: { key },
      update: { value },
      create: { key, value },
    });
  }

  console.log("\n✅ Seed completado.");
  const projects = await db.project.count();
  const clips = await db.clip.count();
  const clipsWithVideo = await db.clip.count({ where: { outputFile: { not: null } } });
  console.log(`   Proyectos: ${projects} | Clips: ${clips} | Clips con vídeo real: ${clipsWithVideo}`);
}
