import type { Metadata } from "next";
import { APP_NAME, STUDIO_NAME } from "@/lib/app-info";
import "./globals.css";

const siteTitle = `${APP_NAME} · ${STUDIO_NAME}`;
const siteDescription = "2D 디자인을 3D로 설계하는 신발 개발 파트너, 슈로프트.";
const shareImage = "https://shoeloft3d.com/shoeloft-share.png";

export const metadata: Metadata = {
  title: siteTitle,
  description: siteDescription,
  openGraph: {
    type: "website",
    url: "https://shoeloft3d.com/",
    title: siteTitle,
    description: siteDescription,
    images: [{ url: shareImage, width: 1200, height: 630, alt: "SHOELOFT · 3D Studio" }],
  },
  twitter: {
    card: "summary_large_image",
    title: siteTitle,
    description: siteDescription,
    images: [shareImage],
  },
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko">
      <body className="antialiased">{children}</body>
    </html>
  );
}
