import type { Metadata } from "next";
import "./globals.css";
import { ToastProvider } from "@/components/ui/ToastProvider";

export const metadata: Metadata = {
  title: "SIM-DDA Klaten | BPS Kabupaten Klaten",
  description:
    "Sistem Evaluasi & Komparasi Data Daerah Dalam Angka — Bagian IPDS Badan Pusat Statistik Kabupaten Klaten",
  icons: {
    icon: "/images/logo-bps.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <body className="min-h-dvh bg-[#F8FAFC] text-slate-900 antialiased">
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
