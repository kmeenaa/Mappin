import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";

const omyuPretty = localFont({
  src: "./fonts/omyu pretty.ttf",
  variable: "--font-omyu-pretty",
  display: "swap",
});

const katuri = localFont({
  src: "./fonts/Katuri.ttf",
  variable: "--font-katuri",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Mappin",
  description: "아이가 AI 학생을 가르치며 배운 내용을 스스로 구조화하는 서비스",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko">
      <body className={`${omyuPretty.variable} ${katuri.variable} font-sans antialiased`}>
        {children}
      </body>
    </html>
  );
}
