import "@fontsource-variable/manrope";
import "./style.css";
import { Cookies } from "./chrome";
import type { Metadata } from "next";
import icon from "../public/icon.png";
import appleIcon from "../public/apple-icon.png";

export const metadata: Metadata = {
  icons: {
    icon: { url: icon.src, type: "image/png", sizes: "32x32" },
    apple: { url: appleIcon.src, type: "image/png", sizes: "192x192" },
  },
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru">
      <body>
        {children}
        <Cookies />
      </body>
    </html>
  );
}
