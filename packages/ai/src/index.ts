export type AIProvider = "openai" | "anthropic" | "gemini";

export interface AIMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface AIChatOptions {
  messages: AIMessage[];
  stream?: boolean;
  temperature?: number;
  maxTokens?: number;
}

export interface AIChatResult {
  text: string;
  raw: unknown;
}

export interface AIEmbeddingsOptions {
  input: string[];
  model?: string;
}

export interface AIClientOptions {
  provider: AIProvider;
  apiKey: string;
  model: string;
  baseUrl?: string;
  headers?: Record<string, string>;
}

export interface AIClient {
  readonly provider: AIProvider;
  readonly model: string;
  chat(options: AIChatOptions): Promise<AIChatResult>;
  embeddings(options: AIEmbeddingsOptions): Promise<number[][]>;
}

export interface VectorRecord {
  id: string;
  values: number[];
  metadata?: Record<string, unknown>;
}

export interface VectorStoreAdapter {
  upsert(items: VectorRecord[]): Promise<void>;
  query(input: number[], limit: number): Promise<VectorRecord[]>;
}

export interface EmbeddingProvider {
  embed(input: string[]): Promise<number[][]>;
}

export function createAIClient(options: AIClientOptions): AIClient {
  return {
    provider: options.provider,
    model: options.model,
    chat: async (chatOptions) => runChat(options, chatOptions),
    embeddings: async (embeddingOptions) => runEmbeddings(options, embeddingOptions),
  };
}

export interface CreateAIHandlerOptions {
  client?: AIClient;
  clientOptions?: AIClientOptions;
  defaultStream?: boolean;
}

export function createAIHandler(options: CreateAIHandlerOptions): (request: Request) => Promise<Response> {
  const client = options.client ?? createAIClient(assertClientOptions(options.clientOptions));

  return async (request: Request): Promise<Response> => {
    if (request.method.toUpperCase() !== "POST") {
      return new Response("Method Not Allowed", {
        status: 405,
        headers: {
          allow: "POST",
        },
      });
    }

    try {
      const body = (await request.json()) as {
        messages?: AIMessage[];
        stream?: boolean;
        temperature?: number;
        maxTokens?: number;
      };

      const messages = body.messages ?? [];
      const shouldStream = body.stream ?? options.defaultStream ?? false;

      const result = await client.chat({
        messages,
        stream: shouldStream,
        temperature: body.temperature,
        maxTokens: body.maxTokens,
      });

      if (shouldStream) {
        return toSSE(result.text);
      }

      return Response.json({
        provider: client.provider,
        model: client.model,
        text: result.text,
      });
    } catch (error) {
      return Response.json(
        {
          error: error instanceof Error ? error.message : String(error),
        },
        {
          status: 500,
        },
      );
    }
  };
}

async function runChat(client: AIClientOptions, options: AIChatOptions): Promise<AIChatResult> {
  switch (client.provider) {
    case "openai":
      return runOpenAIChat(client, options);
    case "anthropic":
      return runAnthropicChat(client, options);
    case "gemini":
      return runGeminiChat(client, options);
    default:
      throw new Error(`Unsupported provider: ${String(client.provider)}`);
  }
}

async function runEmbeddings(client: AIClientOptions, options: AIEmbeddingsOptions): Promise<number[][]> {
  if (client.provider !== "openai") {
    // TODO: Implement Anthropic/Gemini embeddings adapters when stable endpoints are available.
    return options.input.map(() => []);
  }

  const endpoint = `${stripTrailingSlash(client.baseUrl ?? "https://api.openai.com/v1")}/embeddings`;
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${client.apiKey}`,
      "content-type": "application/json",
      ...(client.headers ?? {}),
    },
    body: JSON.stringify({
      model: options.model ?? "text-embedding-3-small",
      input: options.input,
    }),
  });

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`OpenAI embeddings failed (${response.status}): ${detail}`);
  }

  const payload = (await response.json()) as { data?: Array<{ embedding?: number[] }> };
  return (payload.data ?? []).map((item) => item.embedding ?? []);
}

async function runOpenAIChat(client: AIClientOptions, options: AIChatOptions): Promise<AIChatResult> {
  const endpoint = `${stripTrailingSlash(client.baseUrl ?? "https://api.openai.com/v1")}/chat/completions`;
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${client.apiKey}`,
      "content-type": "application/json",
      ...(client.headers ?? {}),
    },
    body: JSON.stringify({
      model: client.model,
      messages: options.messages,
      stream: false,
      temperature: options.temperature,
      max_tokens: options.maxTokens,
    }),
  });

  if (!response.ok) {
    throw new Error(await formatProviderError("OpenAI", response));
  }

  const payload = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };

  const text = payload.choices?.[0]?.message?.content ?? "";

  return { text, raw: payload };
}

async function runAnthropicChat(client: AIClientOptions, options: AIChatOptions): Promise<AIChatResult> {
  const endpoint = `${stripTrailingSlash(client.baseUrl ?? "https://api.anthropic.com")}/v1/messages`;
  const system = options.messages
    .filter((message) => message.role === "system")
    .map((message) => message.content)
    .join("\n\n");
  const messages = options.messages
    .filter((message) => message.role !== "system")
    .map((message) => ({
      role: message.role,
      content: message.content,
    }));

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "x-api-key": client.apiKey,
      "anthropic-version": "2023-06-01",
      "content-type": "application/json",
      ...(client.headers ?? {}),
    },
    body: JSON.stringify({
      model: client.model,
      max_tokens: options.maxTokens ?? 1024,
      temperature: options.temperature,
      system: system || undefined,
      messages,
      stream: false,
    }),
  });

  if (!response.ok) {
    throw new Error(await formatProviderError("Anthropic", response));
  }

  const payload = (await response.json()) as {
    content?: Array<{ type?: string; text?: string }>;
  };

  const text = (payload.content ?? []).find((item) => item.type === "text")?.text ?? "";
  return { text, raw: payload };
}

async function runGeminiChat(client: AIClientOptions, options: AIChatOptions): Promise<AIChatResult> {
  const base = client.baseUrl ?? "https://generativelanguage.googleapis.com/v1beta";
  const endpoint = `${stripTrailingSlash(base)}/models/${client.model}:generateContent?key=${encodeURIComponent(client.apiKey)}`;

  const contents = options.messages
    .filter((message) => message.role !== "system")
    .map((message) => ({
      role: message.role === "assistant" ? "model" : "user",
      parts: [{ text: message.content }],
    }));

  const systemText = options.messages
    .filter((message) => message.role === "system")
    .map((message) => message.content)
    .join("\n\n");

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(client.headers ?? {}),
    },
    body: JSON.stringify({
      contents,
      system_instruction: systemText ? { parts: [{ text: systemText }] } : undefined,
      generationConfig: {
        temperature: options.temperature,
        maxOutputTokens: options.maxTokens,
      },
    }),
  });

  if (!response.ok) {
    throw new Error(await formatProviderError("Gemini", response));
  }

  const payload = (await response.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };

  const text = payload.candidates?.[0]?.content?.parts?.map((part) => part.text ?? "").join("\n") ?? "";
  return { text, raw: payload };
}

async function formatProviderError(provider: string, response: Response): Promise<string> {
  const detail = await response.text();
  return `${provider} request failed (${response.status}): ${detail}`;
}

function stripTrailingSlash(value: string): string {
  return value.replace(/\/+$/u, "");
}

function assertClientOptions(options: AIClientOptions | undefined): AIClientOptions {
  if (!options) {
    throw new Error("createAIHandler requires client or clientOptions");
  }

  return options;
}

function toSSE(text: string): Response {
  const encoder = new TextEncoder();
  const payload = `data: ${JSON.stringify({ text })}\n\ndata: [DONE]\n\n`;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(encoder.encode(payload));
      controller.close();
    },
  });

  return new Response(stream, {
    headers: {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-cache, no-transform",
      connection: "keep-alive",
    },
  });
}

export function createInMemoryVectorStore(): VectorStoreAdapter {
  const values = new Map<string, VectorRecord>();

  return {
    async upsert(items: VectorRecord[]): Promise<void> {
      for (const item of items) {
        values.set(item.id, item);
      }
    },
    async query(input: number[], limit: number): Promise<VectorRecord[]> {
      return [...values.values()]
        .map((record) => ({
          record,
          score: cosineSimilarity(input, record.values),
        }))
        .sort((a, b) => b.score - a.score)
        .slice(0, limit)
        .map((entry) => entry.record);
    },
  };
}

function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length === 0 || b.length === 0 || a.length !== b.length) {
    return 0;
  }

  let dot = 0;
  let normA = 0;
  let normB = 0;

  for (let index = 0; index < a.length; index += 1) {
    const valueA = a[index] ?? 0;
    const valueB = b[index] ?? 0;
    dot += valueA * valueB;
    normA += valueA * valueA;
    normB += valueB * valueB;
  }

  if (normA === 0 || normB === 0) {
    return 0;
  }

  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}
