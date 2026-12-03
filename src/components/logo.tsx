"use client";

import { cn } from "@/lib/utils";

interface LogoProps {
  className?: string;
  showText?: boolean;
  size?: number;
}

/** Logotipo de ViralCut AI: tijas estilizadas con destello de IA */
export function Logo({ className, showText = true, size = 32 }: LogoProps) {
  return (
    <div className={cn("flex items-center gap-2.5", className)}>
      <div
        className="relative flex items-center justify-center rounded-xl"
        style={{ width: size, height: size }}
      >
        <svg
          width={size}
          height={size}
          viewBox="0 0 40 40"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <linearGradient
              id="vc-grad"
              x1="0"
              y1="0"
              x2="40"
              y2="40"
              gradientUnits="userSpaceOnUse"
            >
              <stop stopColor="#a855f7" />
              <stop offset="1" stopColor="#3b82f6" />
            </linearGradient>
          </defs>
          <rect width="40" height="40" rx="11" fill="url(#vc-grad)" />
          {/* Tijas estilizadas */}
          <path
            d="M13 13L27 27M27 13L13 27"
            stroke="white"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
          <circle cx="13" cy="13" r="2.6" fill="white" />
          <circle cx="27" cy="13" r="2.6" fill="white" />
          <circle cx="13" cy="27" r="2.6" fill="white" />
          <circle cx="27" cy="27" r="2.6" fill="white" />
          {/* Destello IA */}
          <path
            d="M20 16.5L21.2 18.8L23.5 20L21.2 21.2L20 23.5L18.8 21.2L16.5 20L18.8 18.8L20 16.5Z"
            fill="white"
          />
        </svg>
      </div>
      {showText && (
        <div className="flex flex-col leading-none">
          <span className="text-[15px] font-bold tracking-tight text-foreground">
            ViralCut
            <span className="text-gradient ml-1">AI</span>
          </span>
          <span className="text-[10px] font-medium text-muted-foreground/80">
            Clips con IA
          </span>
        </div>
      )}
    </div>
  );
}
