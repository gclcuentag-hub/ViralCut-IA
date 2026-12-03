import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

/** GET /api/settings — devuelve todas las preferencias como objeto */
export async function GET() {
  try {
    const rows = await db.setting.findMany();
    const settings: Record<string, string> = {};
    for (const row of rows) settings[row.key] = row.value;
    return NextResponse.json({ settings });
  } catch (err) {
    console.error("Error leyendo settings:", err);
    return NextResponse.json(
      { error: "No se pudieron leer las preferencias." },
      { status: 500 }
    );
  }
}

/** PUT /api/settings — guarda preferencias (objeto clave-valor) */
export async function PUT(req: NextRequest) {
  try {
    const body = await req.json();
    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { error: "Cuerpo de petición no válido." },
        { status: 400 }
      );
    }
    const entries = Object.entries(body).filter(
      ([k, v]) => typeof k === "string" && typeof v === "string"
    );
    await db.$transaction(
      entries.map(([key, value]) =>
        db.setting.upsert({
          where: { key },
          update: { value: value as string },
          create: { key, value: value as string },
        })
      )
    );
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Error guardando settings:", err);
    return NextResponse.json(
      { error: "No se pudieron guardar las preferencias." },
      { status: 500 }
    );
  }
}
