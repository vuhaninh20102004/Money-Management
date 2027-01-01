import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "BankPulse Personal — Quản lý dòng tiền & Trợ lý AI",
    short_name: "BankPulse",
    description:
      "Ứng dụng theo dõi biến động số dư ngân hàng cá nhân thời gian thực, lọc trực quan và Trợ lý AI tính toán thu chi chính xác.",
    start_url: "/",
    display: "standalone",
    background_color: "#090d16",
    theme_color: "#059669",
    orientation: "portrait-primary",
    lang: "vi",
    icons: [
      {
        src: "/icon-192.svg",
        sizes: "192x192",
        type: "image/svg+xml",
        purpose: "any",
      },
      {
        src: "/icon-512.svg",
        sizes: "512x512",
        type: "image/svg+xml",
        purpose: "maskable",
      },
    ],
  };
}
