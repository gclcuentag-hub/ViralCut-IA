// ViralCut AI — Script de build para Vercel
// Antes de build, asegura que el schema use PostgreSQL (para Vercel/Neon)
import { execSync } from "child_process";
import { readFileSync, writeFileSync } from "fs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const schemaPath = join(__dirname, "..", "prisma", "schema.prisma");
let schema = readFileSync(schemaPath, "utf-8");

// Asegurar que el provider sea postgresql para Vercel
if (schema.includes('provider = "sqlite"')) {
  schema = schema.replace('provider = "sqlite"', 'provider = "postgresql"');
  writeFileSync(schemaPath, schema);
  console.log("[Vercel build] Schema cambiado a PostgreSQL");
}

// Generar el cliente de Prisma
console.log("[Vercel build] Generando Prisma Client...");
execSync("npx prisma generate", { stdio: "inherit" });

// Build de Next.js
console.log("[Vercel build] Ejecutando next build...");
execSync("npx next build", { stdio: "inherit" });
