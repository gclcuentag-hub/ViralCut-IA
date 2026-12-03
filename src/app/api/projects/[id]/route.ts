import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { promises as fs } from "fs";
import path from "path";
import { UPLOADS_DIR } from "@/lib/storage";

/** GET /api/projects/[id] — detalle de un proyecto */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const project = await db.project.findUnique({ where: { id } });
    if (!project) {
      return NextResponse.json(
        { error: "Proyecto no encontrado." },
        { status: 404 }
      );
    }
    return NextResponse.json({ project });
  } catch (err) {
    console.error("Error obteniendo proyecto:", err);
    return NextResponse.json(
      { error: "No se pudo obtener el proyecto." },
      { status: 500 }
    );
  }
}

/** DELETE /api/projects/[id] — elimina un proyecto y su archivo fuente */
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const project = await db.project.findUnique({ where: { id } });
    if (!project) {
      return NextResponse.json(
        { error: "Proyecto no encontrado." },
        { status: 404 }
      );
    }

    // Eliminar archivo fuente subido si existe
    if (project.sourceFile) {
      const filePath = path.join(UPLOADS_DIR, path.basename(project.sourceFile));
      try {
        await fs.unlink(filePath);
      } catch {
        // No fatal si el archivo ya no existe
      }
    }

    await db.project.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Error eliminando proyecto:", err);
    return NextResponse.json(
      { error: "No se pudo eliminar el proyecto." },
      { status: 500 }
    );
  }
}

/** PATCH /api/projects/[id] — actualiza estado/progreso de un proyecto */
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await req.json();
    const allowed: string[] = [
      "status",
      "progress",
      "currentStage",
      "momentsCount",
      "clipsCount",
      "errorMessage",
      "thumbnailUrl",
      "duration",
      "resolution",
    ];
    const data: Record<string, unknown> = {};
    for (const key of allowed) {
      if (key in body) data[key] = body[key];
    }
    const project = await db.project.update({
      where: { id },
      data,
    });
    return NextResponse.json({ project });
  } catch (err) {
    console.error("Error actualizando proyecto:", err);
    return NextResponse.json(
      { error: "No se pudo actualizar el proyecto." },
      { status: 500 }
    );
  }
}
