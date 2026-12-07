import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Pelatih Catur Pemula — Sistem Pakar Forward Chaining',
  description: 'Sistem pakar berbasis aturan yang menganalisis posisi catur: taktik, kesalahan, pembukaan, struktur bidak, keamanan raja, dan endgame, lengkap dengan jejak penalarannya.',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#06182c',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <body>{children}</body>
    </html>
  );
}
