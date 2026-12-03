import { NextRequest, NextResponse } from "next/server";
import { promises as fs } from "fs";
import path from "path";
import { randomUUID } from "crypto";
import { ensureStorageDirs, sanitizeFilename, UPLOADS_DIR } from "@/lib/storage";
import {
  ALLOWED_VIDEO_EXTENSIONS,
  MAX_UPLOAD_SIZE,
} from "@/lib/format";
import {
  generateThumbnail,
  getVideoDuration,
  getVideoResolution,
} from "@/lib/ffmpeg";
import { isVercel } from "@/lib/env";

/**
 * POST /api/upload — sube un archivo de vídeo al almacenamiento local.
 * Recibe multipart/form-data con campo "file".
 * Genera una miniatura y extrae metadatos (duración, resolución) con FFmpeg.
 * NOTA: En Vercel, el almacenamiento local no está disponible. Usar URL.
 */
export async function POST(req: NextRequest) {
  // Vercel no permite escritura en filesystem ni tiene FFmpeg
  if (isVercel) {
    return NextResponse.json(
      {
        error:
          "La subida de archivos no está disponible en este despliegue (Vercel). Usa una URL de YouTube o ejecuta el proyecto en local/VPS para procesar vídeos subidos.",
      },
      { status: 501 }
    );
  }

  try {
    await ensureStorageDirs();
    const formData = await req.formData();
    const file = formData.get("file");

    if (!file || !(file instanceof File)) {
      return NextResponse.json(
        { error: "No se ha enviado ningún archivo." },
        { status: 400 }
      );
    }

    const originalName = file.name;
    const ext = path.extname(originalName).toLowerCase();

    if (!ALLOWED_VIDEO_EXTENSIONS.includes(ext)) {
      return NextResponse.json(
        {
          error: `Formato no soportado. Permitidos: ${ALLOWED_VIDEO_EXTENSIONS.join(", ")}.`,
        },
        { status: 400 }
      );
    }

    if (file.size > MAX_UPLOAD_SIZE) {
      return NextResponse.json(
        { error: "El archivo supera el tamaño máximo de 2 GB." },
        { status: 413 }
      );
    }

    // Nombre único: uuid + nombre saneado
    const uniqueId = randomUUID().slice(0, 8);
    const safeName = sanitizeFilename(path.basename(originalName, ext));
    const fileName = `${uniqueId}_${safeName}${ext}`;
    const filePath = path.join(UPLOADS_DIR, fileName);

    // Escribir el archivo
    const buffer = Buffer.from(await file.arrayBuffer());
    await fs.writeFile(filePath, buffer);

    // Extraer metadatos y generar miniatura con FFmpeg (no bloqueante si falla)
    let duration = 0;
    let resolution: string | null = null;
    let thumbnail: string | null = null;
    try {
      duration = await getVideoDuration(filePath);
      resolution = await getVideoResolution(filePath);
      // Miniatura en el segundo 1 (o 10% de la duración si es muy corto)
      const thumbTime = duration > 5 ? 1 : Math.max(0, duration * 0.1);
      thumbnail = await generateThumbnail({
        videoPath: filePath,
        timeOffset: thumbTime,
        outputName: `${uniqueId}_thumb`,
        width: 640,
      });
    } catch (err) {
      console.error("Error generando miniatura/metadatos:", err);
    }

    return NextResponse.json({
      sourceFile: fileName,
      originalName,
      size: file.size,
      mimeType: file.type,
      duration,
      resolution,
      thumbnail,
    });
  } catch (err) {
    console.error("Error en subida:", err);
    return NextResponse.json(
      { error: "No se pudo subir el archivo." },
      { status: 500 }
    );
  }
}
