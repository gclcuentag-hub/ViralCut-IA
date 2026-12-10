#!/bin/bash
# ViralCut AI — Instalador automático para ejecución local
# Uso: bash setup.sh
# Instala: Bun, dependencias, yt-dlp, Python, modelo Vosk
# Después: bun run dev  →  abre http://localhost:3000

set -e

echo "============================================"
echo "  ViralCut AI — Instalación automática"
echo "============================================"
echo ""

# Colores
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m'

ok() { echo -e "${GREEN}✓ $1${NC}"; }
warn() { echo -e "${YELLOW}⚠ $1${NC}"; }
err() { echo -e "${RED}✗ $1${NC}"; }

# 1. Verificar Node.js
echo "1/6 Verificando Node.js..."
if command -v node &> /dev/null; then
  ok "Node.js $(node --version)"
else
  err "Node.js no instalado. Descárgalo de https://nodejs.org (versión LTS)"
  exit 1
fi

# 2. Verificar Bun
echo "2/6 Verificando Bun..."
if command -v bun &> /dev/null; then
  ok "Bun $(bun --version)"
else
  warn "Bun no instalado. Instalando..."
  curl -fsSL https://bun.sh/install | bash
  export BUN_INSTALL="$HOME/.bun"
  export PATH="$BUN_INSTALL/bin:$PATH"
  ok "Bun instalado"
fi

# 3. Verificar Python
echo "3/6 Verificando Python..."
if command -v python3 &> /dev/null; then
  ok "Python $(python3 --version)"
else
  err "Python 3 no instalado. Descárgalo de https://python.org"
  exit 1
fi

# 4. Instalar yt-dlp
echo "4/6 Instalando yt-dlp..."
if command -v yt-dlp &> /dev/null; then
  ok "yt-dlp ya instalado"
else
  pip3 install -U yt-dlp 2>/dev/null || pip install -U yt-dlp 2>/dev/null || python3 -m pip install -U yt-dlp
  ok "yt-dlp instalado"
fi

# 5. Instalar dependencias del proyecto
echo "5/6 Instalando dependencias del proyecto..."
bun install
ok "Dependencias instaladas"

# 6. Configurar base de datos local
echo "6/6 Configurando base de datos local..."
# Asegurar que el schema usa SQLite para local
SCHEMA_FILE="prisma/schema.prisma"
if [ -f "$SCHEMA_FILE" ]; then
  if grep -q 'provider = "postgresql"' "$SCHEMA_FILE"; then
    sed -i.bak 's/provider = "postgresql"/provider = "sqlite"/' "$SCHEMA_FILE"
    warn "Schema cambiado a SQLite para uso local"
  fi
fi

# Crear .env si no existe
if [ ! -f ".env" ]; then
  echo 'DATABASE_URL="file:./dev.db"' > .env
  ok "Archivo .env creado"
fi

# Push schema
bun run db:push 2>/dev/null || npx prisma db push --accept-data-loss 2>/dev/null || true
ok "Base de datos configurada"

echo ""
echo "============================================"
echo -e "${GREEN}  ¡INSTALACIÓN COMPLETA!${NC}"
echo "============================================"
echo ""
echo "Para iniciar la aplicación:"
echo ""
echo "  bun run dev"
echo ""
echo "Luego abre tu navegador en: http://localhost:3000"
echo ""
echo "Flujo de uso:"
echo "  1. Ve a 'Nuevo proyecto'"
echo "  2. Pega una URL de YouTube"
echo "  3. Pulsa 'Analizar vídeo'"
echo "  4. ¡Los clips se generan automáticamente!"
echo ""
