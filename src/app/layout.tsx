import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { QueryProvider } from "@/providers/query-provider";
import { AuthProvider } from "@/providers/auth-provider";
import { SessionGuardProvider } from "@/providers/session-guard-provider";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Autentia — Historia auténtica de tu vehículo",
  description:
    "Plataforma de historial vehicular confiable y trazable para talleres y propietarios.",
  icons: {
    icon: "/favicon.svg",
  },
};

// viewport-fit=cover: permite que env(safe-area-inset-*) funcione en iPhone
// (barra inferior del visor de fotos/preview de documentos).
export const viewport: Viewport = {
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="es"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <QueryProvider>
          <AuthProvider>
            <SessionGuardProvider>{children}</SessionGuardProvider>
          </AuthProvider>
        </QueryProvider>
      </body>
    </html>
  );
}
