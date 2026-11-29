import type { Metadata } from 'next';
import localFont from 'next/font/local';
import PublicAnalytics from '@/components/PublicAnalytics';
import VisitorTracker from '@/components/VisitorTracker';
import './globals.css';

const outfit = localFont({
  src: '../assets/fonts/outfit-latin.woff2',
  variable: '--font-outfit',
  weight: '300 800',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'EL ARCA DISPLAY CLUB | Catálogo Premium de Repuestos y Displays',
  description: 'Explora nuestro catálogo exclusivo de repuestos y pantallas displays de alta calidad para celulares. Samsung, iPhone, Xiaomi, Motorola y más.',
  keywords: 'displays, repuestos celulares, pantallas lcd, oled, incell, samsung, iphone, xiaomi, el arca display club',
  manifest: '/manifest.json',
  icons: {
    icon: '/icon-192.png',
    apple: '/apple-touch-icon.png',
  },
  appleWebApp: {
    capable: true,
    title: 'EL ARCA',
    statusBarStyle: 'black-translucent',
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" className={`${outfit.variable} dark`}>
      <body className="bg-[#090A0F] text-white antialiased selection:bg-[#D4AF37] selection:text-black">
        <VisitorTracker />
        {children}
        <PublicAnalytics />
      </body>
    </html>
  );
}

