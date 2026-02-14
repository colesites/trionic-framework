import { createAIHandler } from "trionic/ai";

const provider = (process.env.AI_PROVIDER ?? "openai") as "openai" | "anthropic" | "gemini";
const model = process.env.AI_MODEL ?? "gpt-4.1-mini";
const apiKey = process.env.AI_KEY;

const handler = createAIHandler({
  clientOptions: {
    provider,
    model,
    apiKey: apiKey ?? "",
  },
});

export async function POST(request: Request): Promise<Response> {
  if (!apiKey) {
    return Response.json({
      text: "Set AI_KEY in your environment to enable real model responses.",
    });
  }

  return handler(request);
}
