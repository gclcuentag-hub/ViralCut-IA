"use client";

import { Sidebar } from "@/components/sidebar";
import { TopBar } from "@/components/top-bar";
import { Footer } from "@/components/footer";
import { useAppStore } from "@/lib/store";
import { DashboardView } from "@/components/views/dashboard-view";
import { NewProjectView } from "@/components/views/new-project-view";
import { ProcessingView } from "@/components/views/processing-view";
import { ClipsView } from "@/components/views/clips-view";
import { EditorView } from "@/components/views/editor-view";
import { SettingsView } from "@/components/views/settings-view";

/** Shell principal: layout responsive con sidebar, topbar, contenido y footer */
export function AppShell() {
  const currentView = useAppStore((s) => s.currentView);

  return (
    <div className="flex min-h-screen bg-background">
      {/* Sidebar fijo en desktop */}
      <aside className="hidden w-64 shrink-0 border-r border-sidebar-border md:block">
        <div className="sticky top-0 h-screen">
          <Sidebar />
        </div>
      </aside>

      {/* Columna principal */}
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar />
        <main className="flex-1 bg-glow">
          <div className="mx-auto w-full max-w-[1600px] px-4 py-6 md:px-6 md:py-8">
            {currentView === "dashboard" && <DashboardView />}
            {currentView === "new-project" && <NewProjectView />}
            {currentView === "processing" && <ProcessingView />}
            {currentView === "clips" && <ClipsView />}
            {currentView === "editor" && <EditorView />}
            {currentView === "settings" && <SettingsView />}
          </div>
        </main>
        <Footer />
      </div>
    </div>
  );
}
