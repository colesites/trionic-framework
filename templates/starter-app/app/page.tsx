import { Image } from "trionic/image";
import { Link } from "trionic/link";
import { Script } from "trionic/script";
import { Form } from "trionic/form";
import { AIChat } from "trionic/ai-chat";
import type { CSSProperties } from "react";

export const title = "Trionic Starter Home";

export default function HomePage() {
  return (
    <section style={{ display: "grid", gap: "1.5rem" }}>
      <h1 style={{ fontSize: "2.1rem", margin: 0 }}>Build React apps with Trionic</h1>

      <p style={{ margin: 0, color: "#475467" }}>
        This page demonstrates Trionic primitives: optimized image loading, prefetched links, scripts, forms, dynamic routes,
        and built-in AI helpers.
      </p>

      <Image src="/hero.svg" width={960} height={420} alt="Trionic hero" priority />

      <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap" }}>
        <Link href="/about">Go to About</Link>
        <Link href="/blog/ship-it">Go to dynamic blog route</Link>
      </div>

      <section>
        <h2 style={{ marginBottom: "0.5rem" }}>Enhanced form</h2>
        <Form
          action="/api/contact"
          method="post"
          validate={(formData) => {
            const email = String(formData.get("email") ?? "").trim();
            return email.includes("@") ? [] : ["Email must contain @"];
          }}
          onResult={(result) => {
            console.log("Form API result", result);
          }}
          style={{ display: "grid", gap: "0.5rem", maxWidth: 420 }}
        >
          <input name="email" type="email" placeholder="you@example.com" required style={fieldStyle} />
          <textarea name="message" rows={3} placeholder="Your message" style={fieldStyle} />
          <button type="submit" style={buttonStyle}>
            Send
          </button>
        </Form>
      </section>

      <section>
        <h2 style={{ marginBottom: "0.5rem" }}>AI Chat</h2>
        <AIChat endpoint="/api/ai/chat" />
      </section>

      <Script
        id="inline-hello"
        strategy="lazyOnload"
        dangerouslySetInnerHTML={{
          __html: "console.log('Trionic lazy script loaded')",
        }}
      />
    </section>
  );
}

const fieldStyle: CSSProperties = {
  border: "1px solid #d0d5dd",
  borderRadius: 8,
  padding: "0.625rem",
};

const buttonStyle: CSSProperties = {
  border: "none",
  borderRadius: 8,
  background: "#111827",
  color: "white",
  padding: "0.625rem 1rem",
};
