"use client";

import { Sparkles, ShieldCheck, Heart } from "lucide-react";

export function Footer() {
  return (
    <footer className="mt-auto border-t border-border bg-background/60">
      <div className="mx-auto flex max-w-[1600px] flex-col items-center justify-between gap-3 px-4 py-4 text-xs text-muted-foreground md:flex-row md:px-6">
        <div className="flex items-center gap-2">
          <Sparkles className="h-3.5 w-3.5 text-violet-400" />
          <span>
            <span className="font-medium text-foreground">ViralCut AI</span>
            {" — "}
            Plataforma gratuita y de código abierto
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
          <span className="flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
            Procesamiento en el navegador
          </span>
          <span className="hidden md:inline">·</span>
          <span>
            Hecho con <Heart className="inline h-3 w-3 fill-violet-400 text-violet-400" /> usando Next.js · ffmpeg.wasm · IA z-ai
          </span>
        </div>
      </div>
    </footer>
  );
}
