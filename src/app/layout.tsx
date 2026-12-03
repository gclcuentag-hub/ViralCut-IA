import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as SonnerToaster } from "@/components/ui/sonner";
import { ThemeProvider } from "@/components/theme-provider";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "ViralCut AI — Clips virales con inteligencia artificial",
  description:
    "Plataforma inteligente que transforma vídeos largos y retransmisiones en clips cortos con potencial viral, listos para TikTok, Reels y Shorts.",
  keywords: [
    "ViralCut AI",
    "clips virales",
    "IA",
    "TikTok",
    "Reels",
    "Shorts",
    "Whisper",
    "FFmpeg",
  ],
  authors: [{ name: "ViralCut AI" }],
  openGraph: {
    title: "ViralCut AI",
    description: "Clips virales generados con inteligencia artificial",
    siteName: "ViralCut AI",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased bg-background text-foreground`}
      >
        <ThemeProvider
          attribute="class"
          defaultTheme="dark"
          enableSystem={false}
          disableTransitionOnChange
        >
          {children}
          <Toaster />
          <SonnerToaster
            position="bottom-right"
            theme="dark"
            richColors
            closeButton
          />
        </ThemeProvider>
      </body>
    </html>
  );
}
