export { defineConfig } from "@trionic/core";
export { TrionicResponse } from "@trionic/core";

export { createAIClient, createAIHandler, createInMemoryVectorStore } from "@trionic/ai";
export type {
  AIClient,
  AIClientOptions,
  AIChatOptions,
  AIChatResult,
  AIMessage,
  VectorRecord,
  VectorStoreAdapter,
} from "@trionic/ai";

export { Image, Link, Script, Form, AIChat } from "@trionic/react";
export { font } from "@trionic/react/font";
export { bootTrionic, navigate, prefetch } from "@trionic/runtime";

export type {
  TrionicImageProps,
  TrionicImageLoader,
  TrionicImageLoaderArgs,
  TrionicStaticImageData,
  TrionicLinkProps,
  ScriptProps,
  ScriptStrategy,
  TrionicFormProps,
  FormActionHandler,
  FormActionResult,
  AIChatProps,
  AIChatMessage,
} from "@trionic/react";
export type { FontOptions, FontDefinition } from "@trionic/react/font";
export type { ClientRouteModule, BootTrionicOptions, NavigateOptions } from "@trionic/runtime";

export type {
  TrionicConfig,
  TrionicManifest,
  TrionicRequest,
  TrionicImagesConfig,
  TrionicFontsConfig,
  TrionicAIConfig,
  TrionicServerConfig,
} from "@trionic/core";
