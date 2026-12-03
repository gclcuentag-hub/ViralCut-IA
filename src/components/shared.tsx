"use client";

import { cn } from "@/lib/utils";
import { getScoreColor, getScoreBarColor } from "@/lib/format";

/** Badge circular con puntuación de viralidad */
export function ViralScoreBadge({
  score,
  size = "md",
  className,
}: {
  score: number;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const sizes = {
    sm: "h-10 w-10 text-xs",
    md: "h-14 w-14 text-sm",
    lg: "h-20 w-20 text-lg",
  };
  return (
    <div
      className={cn(
        "relative flex shrink-0 items-center justify-center rounded-full border-2 bg-background/80 backdrop-blur",
        size === "sm" && "h-10 w-10 text-xs",
        size === "md" && "h-14 w-14 text-sm",
        size === "lg" && "h-20 w-20 text-lg",
        score >= 85 && "border-emerald-500/50",
        score >= 70 && score < 85 && "border-violet-500/50",
        score >= 50 && score < 70 && "border-sky-500/50",
        score >= 30 && score < 50 && "border-amber-500/50",
        score < 30 && "border-muted-foreground/40",
        className
      )}
    >
      <div className="flex flex-col items-center leading-none">
        <span className={cn("font-bold", getScoreColor(score))}>{score}</span>
        <span className="text-[8px] font-medium uppercase tracking-wider text-muted-foreground">
          /100
        </span>
      </div>
    </div>
  );
}

/** Barra de puntuación lineal */
export function ViralScoreBar({
  score,
  className,
}: {
  score: number;
  className?: string;
}) {
  return (
    <div className={cn("h-1.5 w-full overflow-hidden rounded-full bg-muted", className)}>
      <div
        className={cn("h-full rounded-full transition-all", getScoreBarColor(score))}
        style={{ width: `${score}%` }}
      />
    </div>
  );
}

/** Tarjeta de estadística */
export function StatCard({
  icon: Icon,
  label,
  value,
  hint,
  accent = "violet",
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string | number;
  hint?: string;
  accent?: "violet" | "blue" | "emerald" | "amber";
}) {
  const accents = {
    violet: "bg-violet-500/10 text-violet-400",
    blue: "bg-blue-500/10 text-blue-400",
    emerald: "bg-emerald-500/10 text-emerald-400",
    amber: "bg-amber-500/10 text-amber-400",
  };
  return (
    <div className="border-gradient relative overflow-hidden rounded-xl border border-border bg-card p-4">
      <div className="flex items-start justify-between">
        <div className="min-w-0">
          <p className="text-xs font-medium text-muted-foreground">{label}</p>
          <p className="mt-1 text-2xl font-bold tracking-tight text-foreground">
            {value}
          </p>
          {hint && (
            <p className="mt-0.5 text-[11px] text-muted-foreground">{hint}</p>
          )}
        </div>
        <div
          className={cn(
            "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg",
            accents[accent]
          )}
        >
          <Icon className="h-[18px] w-[18px]" />
        </div>
      </div>
    </div>
  );
}

/** Estado vacío */
export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-card/40 px-6 py-12 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-violet-500/10 text-violet-400">
        <Icon className="h-7 w-7" />
      </div>
      <h3 className="mt-4 text-base font-semibold text-foreground">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-muted-foreground">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

/** Indicador de etapa pendiente vs disponible */
export function FeaturePill({
  available,
  children,
}: {
  available: boolean;
  children: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium",
        available
          ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-400"
          : "border-amber-500/30 bg-amber-500/10 text-amber-400"
      )}
    >
      <span
        className={cn(
          "h-1.5 w-1.5 rounded-full",
          available ? "bg-emerald-400" : "bg-amber-400"
        )}
      />
      {children}
    </span>
  );
}
