import { PrismaClient } from '@prisma/client'

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined
}

// Verificar que DATABASE_URL esté configurada
if (!process.env.DATABASE_URL) {
  console.error('[DB] ERROR: DATABASE_URL no está configurada.')
  console.error('[DB] Si estás en Vercel, configura las variables de entorno:')
  console.error('[DB]   1. Crea una base de datos gratuita en https://neon.tech')
  console.error('[DB]   2. Copia la URL de conexión (formato: postgresql://...)') 
  console.error('[DB]   3. En Vercel: Settings → Environment Variables → añade DATABASE_URL')
  console.error('[DB]   4. Redeploy la aplicación')
}

export const db =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['error', 'warn'] : ['error'],
  })

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = db
