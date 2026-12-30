import type { Metadata } from "next";
import "@fontsource-variable/dm-sans";
import "@fontsource/pixelify-sans/latin-600.css";
import "../style.css";

export const metadata: Metadata = {
  title: "Ulul Albab 4.0 · Proud Muslim Contest",
  robots: { index: false, follow: false },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body style={{ margin: 0 }}>
        <div id="root">{children}</div>
      </body>
    </html>
  );
}
