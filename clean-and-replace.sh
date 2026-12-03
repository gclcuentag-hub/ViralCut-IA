#!/bin/bash
# Script de limpieza para el repo ViralCut-IA.
# EJECUTAR DENTRO DEL REPO CLONADO antes de descomprimir el nuevo ZIP.
# Borra TODOS los archivos viejos (excepto .git) para que el repo quede limpio.

set -e

echo "=========================================="
echo "  Limpieza del repo ViralCut-IA"
echo "=========================================="

if [ ! -d ".git" ]; then
  echo "ERROR: No estás en un repo git. Clona el repo primero:"
  echo "  git clone https://github.com/gclcuentag-hub/ViralCut-IA.git"
  echo "  cd ViralCut-IA"
  exit 1
fi

echo "Borrando archivos viejos (excepto .git)..."
find . -maxdepth 1 -not -name '.git' -not -name '.' -not -name '..' -exec rm -rf {} + 2>/dev/null || true

echo "Archivos viejos borrados."
echo ""
echo "Ahora descomprime el ZIP aquí:"
echo "  unzip ViralCut-AI-vercel.zip"
echo ""
echo "Y haz commit + push:"
echo "  git add -A"
echo "  git commit -m 'v0.4: descarga automatica + arquitectura limpia'"
echo "  git push origin main"
echo ""
echo "Despues conecta el repo en Vercel y despliega."
