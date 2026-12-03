import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

/** GET /api/projects/[id]/clips — lista los clips de un proyecto */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const clips = await db.clip.findMany({
      where: { projectId: id },
      orderBy: { viralScore: "desc" },
    });
    return NextResponse.json({ clips });
  } catch (err) {
    console.error("Error listando clips:", err);
    return NextResponse.json(
      { error: "No se pudieron listar los clips." },
      { status: 500 }
    );
  }
}
