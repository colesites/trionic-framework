#!/usr/bin/env bun

import path from "node:path";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { build, dev, start } from "@trionic/core";
import { createNewProject } from "./scaffold";

async function run(): Promise<void> {
  const [command = "help", ...args] = process.argv.slice(2);

  switch (command) {
    case "dev": {
      const target = path.resolve(args[0] ?? process.cwd());
      await dev(target);
      return;
    }
    case "build": {
      const target = path.resolve(args[0] ?? process.cwd());
      await build(target);
      return;
    }
    case "start": {
      const target = path.resolve(args[0] ?? process.cwd());
      await start(target);
      return;
    }
    case "new": {
      const name = args[0] ?? (await promptProjectName());
      const result = await createNewProject(name, process.cwd());

      console.log(`\nCreated ${result.packageName} at ${result.targetDir}`);
      console.log("\nNext steps:");
      console.log(`  cd ${result.requestedName}`);
      console.log("  bun install");
      console.log("  bun run dev\n");
      return;
    }
    case "help":
    default:
      printHelp();
  }
}

async function promptProjectName(): Promise<string> {
  const rl = createInterface({ input: stdin, output: stdout });
  try {
    const answer = (await rl.question("Project name (use ./ for current directory): ")).trim();
    return answer || "./";
  } finally {
    rl.close();
  }
}

function printHelp(): void {
  console.log(`
Trionic CLI

Usage:
  trionic dev [path]
  trionic build [path]
  trionic start [path]
  trionic new [project-name]
`);
}

run().catch((error) => {
  const message = error instanceof Error ? error.stack ?? error.message : String(error);
  console.error(`[trionic:cli] ${message}`);
  process.exit(1);
});
