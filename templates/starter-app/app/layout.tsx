import type { ReactNode } from "react";
import { Link } from "trionic/link";
import { Script } from "trionic/script";
import { font } from "trionic/font";

const inter = font({
  family: "Inter",
  weights: ["400", "600", "700"],
  subsets: ["latin"],
});

export const fonts = [inter];

export default function RootLayout(props: { children: ReactNode }) {
  return (
    <div className={inter.className} style={{ ...inter.style, padding: "2rem", maxWidth: 900, margin: "0 auto" }}>
      <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "2rem" }}>
        <strong>Trionic Starter</strong>
        <nav style={{ display: "flex", gap: "1rem" }}>
          <Link href="/">Home</Link>
          <Link href="/about">About</Link>
          <Link href="/blog/hello-trionic">Blog</Link>
        </nav>
      </header>
      <main>{props.children}</main>
      <Script src="https://cdn.jsdelivr.net/npm/dayjs@1/dayjs.min.js" strategy="afterInteractive" />
    </div>
  );
}
