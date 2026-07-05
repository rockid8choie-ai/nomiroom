import type { Metadata, Viewport } from "next";
import { Jua, Noto_Sans_KR } from "next/font/google";
import "./globals.css";

const jua = Jua({
  variable: "--font-jua",
  weight: "400",
  subsets: ["latin"],
});

const noto = Noto_Sans_KR({
  variable: "--font-noto",
  weight: ["400", "500", "700", "800", "900"],
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "노미 · Nomi — AI 인공 전두엽",
  description:
    "목표 분해 → 다음 행동 추천 → 집중 유지 → 행동 분석을 반복하는 Multi-Agent 실행 루프. ADHD 사용자의 실행 기능을 돕는 AI 코파일럿.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko" className={`${jua.variable} ${noto.variable}`}>
      <body>{children}</body>
    </html>
  );
}
