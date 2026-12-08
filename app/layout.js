import { IBM_Plex_Sans_Thai, JetBrains_Mono } from 'next/font/google';
import './globals.css';

const ibmPlexThai = IBM_Plex_Sans_Thai({
  subsets: ['thai', 'latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-sans',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-mono',
  display: 'swap',
});

export const metadata = {
  title: 'ESP32 Temp Monitor — แดชบอร์ดวัดอุณหภูมิและความชื้นแบบเรียลไทม์',
  description:
    'ระบบติดตามค่าอุณหภูมิและความชื้นจาก ESP32 (DHT22) บน Vercel และ Supabase พร้อมระบบแจ้งเตือนอัตโนมัติเข้า Discord',
};

export default function RootLayout({ children }) {
  return (
    <html lang="th" className={`${ibmPlexThai.variable} ${jetbrainsMono.variable}`}>
      <body>{children}</body>
    </html>
  );
}
