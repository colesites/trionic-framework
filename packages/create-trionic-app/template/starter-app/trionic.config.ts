import { defineConfig } from "trionic/config";

export default defineConfig({
  images: {
    domains: ["images.example.com"],
    formats: ["webp", "avif", "original"],
    deviceSizes: [640, 768, 1024, 1280],
    quality: 75,
  },
  fonts: {
    allowRemote: true,
  },
  ai: {
    defaultProvider: "openai",
    defaultModel: "gpt-4.1-mini",
  },
  server: {
    port: 3000,
    host: "0.0.0.0",
  },
});
