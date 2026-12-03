"use client";

import { cn } from "@/lib/utils";
import { Logo } from "@/components/logo";
import { useAppStore } from "@/lib/store";
import type { ViewId } from "@/lib/types";
import {
  LayoutDashboard,
  PlusCircle,
  Film,
  Settings,
  Sparkles,
  Github,
  Zap,
} from "lucide-react";

interface NavItem {
  id: ViewId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  description: string;
}

const NAV_ITEMS: NavItem[] = [
  {
    id: "dashboard",
    label: "Inicio",
    icon: LayoutDashboard,
    description: "Panel principal",
  },
  {
    id: "new-project",
    label: "Nuevo proyecto",
    icon: PlusCircle,
    description: "Importar y analizar",
  },
  {
    id: "clips",
    label: "Mis clips",
    icon: Film,
    description: "Galería de clips",
  },
  {
    id: "settings",
    label: "Configuración",
    icon: Settings,
    description: "Preferencias",
  },
];

interface SidebarProps {
  onNavigate?: () => void;
}

export function Sidebar({ onNavigate }: SidebarProps) {
  const currentView = useAppStore((s) => s.currentView);
  const navigate = useAppStore((s) => s.navigate);

  return (
    <div className="flex h-full flex-col bg-sidebar">
      {/* Marca */}
      <div className="flex h-16 items-center border-b border-sidebar-border px-5">
        <Logo />
      </div>

      {/* Botón destacado para crear */}
      <div className="px-3 pt-4">
        <button
          onClick={() => {
            navigate("new-project");
            onNavigate?.();
          }}
          className={cn(
            "group flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold",
            "bg-gradient-to-r from-violet-600 to-blue-600 text-white shadow-lg shadow-violet-900/30",
            "transition-all hover:shadow-violet-700/40 hover:brightness-110 active:scale-[0.98]"
          )}
        >
          <Sparkles className="h-4 w-4" />
          Analizar vídeo
        </button>
      </div>

      {/* Navegación */}
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/70">
          Navegación
        </p>
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = currentView === item.id;
          return (
            <button
              key={item.id}
              onClick={() => {
                navigate(item.id);
                onNavigate?.();
              }}
              className={cn(
                "flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all",
                active
                  ? "bg-sidebar-accent text-sidebar-accent-foreground"
                  : "text-muted-foreground hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground"
              )}
            >
              <Icon
                className={cn(
                  "h-[18px] w-[18px] shrink-0",
                  active ? "text-violet-400" : ""
                )}
              />
              <span className="flex-1 text-left">{item.label}</span>
              {active && (
                <span className="h-1.5 w-1.5 rounded-full bg-violet-400" />
              )}
            </button>
          );
        })}
      </nav>

      {/* Pie de sidebar: estado del motor local */}
      <div className="border-t border-sidebar-border p-3">
        <div className="rounded-lg bg-sidebar-accent/50 p-3">
          <div className="flex items-center gap-2">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
            </span>
            <span className="text-xs font-medium text-foreground">
              Motor del navegador activo
            </span>
          </div>
          <p className="mt-1.5 text-[11px] leading-snug text-muted-foreground">
            ffmpeg.wasm · IA z-ai · IndexedDB. Procesamiento en tu navegador.
          </p>
        </div>
        <div className="mt-2 flex items-center justify-between px-1">
          <span className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
            <Zap className="h-3 w-3" />
            100% gratuito
          </span>
          <a
            href="#"
            onClick={(e) => e.preventDefault()}
            className="flex items-center gap-1 text-[11px] text-muted-foreground hover:text-foreground"
            title="Proyecto open source"
          >
            <Github className="h-3.5 w-3.5" />
            v0.3.0
          </a>
        </div>
      </div>
    </div>
  );
}
