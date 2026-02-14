import path from "node:path";

export function toPosix(input: string): string {
  return input.split(path.sep).join("/");
}

export function ensureLeadingSlash(input: string): string {
  if (!input) {
    return "/";
  }

  return input.startsWith("/") ? input : `/${input}`;
}

export function withLeadingDotSlash(input: string): string {
  if (input.startsWith("./") || input.startsWith("../")) {
    return input;
  }

  return `./${input}`;
}
