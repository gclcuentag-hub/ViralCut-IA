import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { promises as fs } from "fs";
import path from "path";
import { CLIPS_DIR } from "@/lib/storage";
import { spawn } from "child_process";

/**
 * POST /api/clips/export-zip
 * FASE 6: Exporta múltiples clips seleccionados en un archivo ZIP.
 * Body: { clipIds: string[] }
 * Devuelve el nombre del ZIP generado.
 */
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const clipIds: string[] = body.clipIds;
    if (!Array.isArray(clipIds) || clipIds.length === 0) {
      return NextResponse.json(
        { error: "Debes seleccionar al menos un clip." },
        { status: 400 }
      );
    }

    // Obtener los clips con su proyecto
    const clips = await db.clip.findMany({
      where: { id: { in: clipIds } },
      include: { project: { select: { title: true } } },
    });

    if (clips.length === 0) {
      return NextResponse.json(
        { error: "No se encontraron los clips seleccionados." },
        { status: 404 }
      );
    }

    // Verificar que cada clip tenga archivo y construir la lista
    const fileList: Array<{ path: string; name: string }> = [];
    for (const clip of clips) {
      if (!clip.outputFile) continue;
      const clipPath = path.join(CLIPS_DIR, clip.outputFile);
      const exists = await fs.stat(clipPath).then(() => true).catch(() => false);
      if (!exists) continue;
      // Nombre legible: project_title_score.mp4
      const safeTitle = (clip.project.title || "clip")
        .replace(/[^a-zA-Z0-9-_]/g, "_")
        .slice(0, 30);
      const safeDesc = (clip.description || "clip")
        .replace(/[^a-zA-Z0-9-_]/g, "_")
        .slice(0, 40);
      fileList.push({
        path: clipPath,
        name: `${safeTitle}_${clip.viralScore}_${safeDesc}.mp4`,
      });
    }

    if (fileList.length === 0) {
      return NextResponse.json(
        { error: "Ninguno de los clips seleccionados tiene archivo recortado." },
        { status: 400 }
      );
    }

    // Generar el ZIP usando el comando zip del sistema
    const zipName = `viracut_clips_${Date.now()}.zip`;
    const zipPath = path.join(CLIPS_DIR, zipName);

    // Generar el ZIP usando el comando zip del sistema con archivos como args
    await new Promise<void>((resolve, reject) => {
      const args = ["-j", "-q", zipPath, ...fileList.map((f) => f.path)];
      const proc = spawn("zip", args, { stdio: "ignore" });
      proc.on("error", reject);
      proc.on("close", (code) => {
        if (code === 0) resolve();
        else reject(new Error(`zip salió con código ${code}`));
      });
    });

    return NextResponse.json({
      ok: true,
      zipName,
      clipCount: fileList.length,
      url: `/api/files/${zipName}?type=video&clips=1`,
    });
  } catch (err) {
    console.error("Error exportando ZIP:", err);
    return NextResponse.json(
      { error: "No se pudo generar el ZIP." },
      { status: 500 }
    );
  }
}
