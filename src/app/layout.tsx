import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "still.room — Một thế giới nhỏ để học cùng nhau",
  description: "Đi dạo, chọn chỗ ngồi, bật timer và học cùng những người bạn trong một thế giới 3D yên bình.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="vi">
      <body>{children}</body>
    </html>
  );
}
