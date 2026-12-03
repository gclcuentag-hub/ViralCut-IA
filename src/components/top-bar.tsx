"use client";

import { useState } from "react";
import { useAppStore } from "@/lib/store";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { Sidebar } from "@/components/sidebar";
import { Logo } from "@/components/logo";
import {
  Menu,
  Sparkles,
  Github,
  Sun,
  Moon,
} from "lucide-react";
import { useTheme } from "next-themes";

const VIEW_TITLES: Record<string, { title: string; subtitle: string }> = {
  dashboard: {
    title: "Inicio",
    subtitle: "Resumen de tu actividad de creación de clips",
  },
  "new-project": {
    title: "Nuevo proyecto",
    subtitle: "Importa un vídeo y configura el análisis con IA",
  },
  processing: {
    title: "Procesando vídeo",
    subtitle: "Análisis inteligente en curso",
  },
  clips: {
    title: "Mis clips",
    subtitle: "Galería de momentos detectados",
  },
  editor: {
    title: "Editor de clip",
    subtitle: "Personaliza y exporta tu clip",
  },
  settings: {
    title: "Configuración",
    subtitle: "Preferencias y modelos de IA",
  },
};

export function TopBar() {
  const currentView = useAppStore((s) => s.currentView);
  const navigate = useAppStore((s) => s.navigate);
  const [mobileOpen, setMobileOpen] = useState(false);
  const { theme, setTheme } = useTheme();

  const info = VIEW_TITLES[currentView] ?? VIEW_TITLES.dashboard;

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-border bg-background/80 px-4 backdrop-blur-md md:px-6">
      {/* Menú móvil */}
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="md:hidden"
            aria-label="Abrir menú"
          >
            <Menu className="h-5 w-5" />
          </Button>
        </SheetTrigger>
        <SheetContent side="left" className="w-72 p-0">
          <Sidebar onNavigate={() => setMobileOpen(false)} />
        </SheetContent>
      </Sheet>

      {/* Título de la vista */}
      <div className="flex flex-1 flex-col">
        <h1 className="text-base font-semibold leading-tight text-foreground md:text-lg">
          {info.title}
        </h1>
        <p className="hidden text-xs text-muted-foreground sm:block">
          {info.subtitle}
        </p>
      </div>

      {/* Acciones */}
      <div className="flex items-center gap-2">
        <Button
          variant="ghost"
          size="icon"
          aria-label="Cambiar tema"
          onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
          className="text-muted-foreground"
        >
          <Sun className="h-[18px] w-[18px] rotate-0 scale-100 transition-all dark:-rotate-90 dark:scale-0" />
          <Moon className="absolute h-[18px] w-[18px] rotate-90 scale-0 transition-all dark:rotate-0 dark:scale-100" />
          <span className="sr-only">Cambiar tema</span>
        </Button>

        <a
          href="#"
          onClick={(e) => e.preventDefault()}
          className="hidden h-9 w-9 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground sm:flex"
          title="Código abierto"
        >
          <Github className="h-[18px] w-[18px]" />
        </a>

        <Button
          onClick={() => navigate("new-project")}
          className="hidden bg-gradient-to-r from-violet-600 to-blue-600 text-white shadow-lg shadow-violet-900/20 hover:brightness-110 sm:flex"
        >
          <Sparkles className="mr-1.5 h-4 w-4" />
          Nuevo análisis
        </Button>
      </div>
    </header>
  );
}
