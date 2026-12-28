import "@fontsource-variable/manrope";
import "./style.css";
import { Cookies } from "./chrome";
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
