import './globals.css';
import { Manrope, Cormorant_Garamond, Bebas_Neue, Space_Grotesk } from 'next/font/google';
import { Sidebar } from '../components/Sidebar';

const manrope = Manrope({ subsets: ['latin'], variable: '--font-manrope' });
const cormorant = Cormorant_Garamond({ subsets: ['latin'], variable: '--font-cormorant', weight: ['500', '600', '700'] });
const bebasNeue = Bebas_Neue({ subsets: ['latin'], variable: '--font-bebas', weight: '400' });
const spaceGrotesk = Space_Grotesk({ subsets: ['latin'], variable: '--font-logo', weight: ['700'] });

export const metadata = {
  title: 'doc.flow',
  description: 'Gestão de Orçamentos Cirúrgicos',
  manifest: '/manifest.json',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'doc.flow',
  },
};

export const viewport = {
  themeColor: '#f97316',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="pt">
      <head>
        {/* Favicon */}
        <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
        {/* PWA / iOS Safari */}
        <link rel="manifest" href="/manifest.json" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <meta name="apple-mobile-web-app-title" content="doc.flow" />
        <link rel="apple-touch-icon" href="/icon-192.png" />
        <meta name="theme-color" content="#f97316" />
      </head>
      <body className={`${manrope.variable} ${cormorant.variable} ${bebasNeue.variable} ${spaceGrotesk.variable} font-sans`}>
        <div className="flex h-screen bg-transparent overflow-hidden">
          <Sidebar />
          <main className="flex-1 overflow-y-auto p-4 md:p-8 min-w-0">
            {children}
          </main>
        </div>
      </body>
    </html>
  );
}
