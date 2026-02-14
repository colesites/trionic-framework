var __create = Object.create;
var __getProtoOf = Object.getPrototypeOf;
var __defProp = Object.defineProperty;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __toESM = (mod, isNodeMode, target) => {
  target = mod != null ? __create(__getProtoOf(mod)) : {};
  const to = isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target;
  for (let key of __getOwnPropNames(mod))
    if (!__hasOwnProp.call(to, key))
      __defProp(to, key, {
        get: () => mod[key],
        enumerable: true
      });
  return to;
};
var __commonJS = (cb, mod) => () => (mod || cb((mod = { exports: {} }).exports, mod), mod.exports);

// ../../packages/ai/src/index.ts
function createAIClient(options) {
  return {
    provider: options.provider,
    model: options.model,
    chat: async (chatOptions) => runChat(options, chatOptions),
    embeddings: async (embeddingOptions) => runEmbeddings(options, embeddingOptions)
  };
}
function createAIHandler(options) {
  const client = options.client ?? createAIClient(assertClientOptions(options.clientOptions));
  return async (request) => {
    if (request.method.toUpperCase() !== "POST") {
      return new Response("Method Not Allowed", {
        status: 405,
        headers: {
          allow: "POST"
        }
      });
    }
    try {
      const body = await request.json();
      const messages = body.messages ?? [];
      const shouldStream = body.stream ?? options.defaultStream ?? false;
      const result = await client.chat({
        messages,
        stream: shouldStream,
        temperature: body.temperature,
        maxTokens: body.maxTokens
      });
      if (shouldStream) {
        return toSSE(result.text);
      }
      return Response.json({
        provider: client.provider,
        model: client.model,
        text: result.text
      });
    } catch (error) {
      return Response.json({
        error: error instanceof Error ? error.message : String(error)
      }, {
        status: 500
      });
    }
  };
}
async function runChat(client, options) {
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
async function runEmbeddings(client, options) {
  if (client.provider !== "openai") {
    return options.input.map(() => []);
  }
  const endpoint = `${stripTrailingSlash(client.baseUrl ?? "https://api.openai.com/v1")}/embeddings`;
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${client.apiKey}`,
      "content-type": "application/json",
      ...client.headers ?? {}
    },
    body: JSON.stringify({
      model: options.model ?? "text-embedding-3-small",
      input: options.input
    })
  });
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`OpenAI embeddings failed (${response.status}): ${detail}`);
  }
  const payload = await response.json();
  return (payload.data ?? []).map((item) => item.embedding ?? []);
}
async function runOpenAIChat(client, options) {
  const endpoint = `${stripTrailingSlash(client.baseUrl ?? "https://api.openai.com/v1")}/chat/completions`;
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${client.apiKey}`,
      "content-type": "application/json",
      ...client.headers ?? {}
    },
    body: JSON.stringify({
      model: client.model,
      messages: options.messages,
      stream: false,
      temperature: options.temperature,
      max_tokens: options.maxTokens
    })
  });
  if (!response.ok) {
    throw new Error(await formatProviderError("OpenAI", response));
  }
  const payload = await response.json();
  const text = payload.choices?.[0]?.message?.content ?? "";
  return { text, raw: payload };
}
async function runAnthropicChat(client, options) {
  const endpoint = `${stripTrailingSlash(client.baseUrl ?? "https://api.anthropic.com")}/v1/messages`;
  const system = options.messages.filter((message) => message.role === "system").map((message) => message.content).join(`

`);
  const messages = options.messages.filter((message) => message.role !== "system").map((message) => ({
    role: message.role,
    content: message.content
  }));
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "x-api-key": client.apiKey,
      "anthropic-version": "2023-06-01",
      "content-type": "application/json",
      ...client.headers ?? {}
    },
    body: JSON.stringify({
      model: client.model,
      max_tokens: options.maxTokens ?? 1024,
      temperature: options.temperature,
      system: system || undefined,
      messages,
      stream: false
    })
  });
  if (!response.ok) {
    throw new Error(await formatProviderError("Anthropic", response));
  }
  const payload = await response.json();
  const text = (payload.content ?? []).find((item) => item.type === "text")?.text ?? "";
  return { text, raw: payload };
}
async function runGeminiChat(client, options) {
  const base = client.baseUrl ?? "https://generativelanguage.googleapis.com/v1beta";
  const endpoint = `${stripTrailingSlash(base)}/models/${client.model}:generateContent?key=${encodeURIComponent(client.apiKey)}`;
  const contents = options.messages.filter((message) => message.role !== "system").map((message) => ({
    role: message.role === "assistant" ? "model" : "user",
    parts: [{ text: message.content }]
  }));
  const systemText = options.messages.filter((message) => message.role === "system").map((message) => message.content).join(`

`);
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...client.headers ?? {}
    },
    body: JSON.stringify({
      contents,
      system_instruction: systemText ? { parts: [{ text: systemText }] } : undefined,
      generationConfig: {
        temperature: options.temperature,
        maxOutputTokens: options.maxTokens
      }
    })
  });
  if (!response.ok) {
    throw new Error(await formatProviderError("Gemini", response));
  }
  const payload = await response.json();
  const text = payload.candidates?.[0]?.content?.parts?.map((part) => part.text ?? "").join(`
`) ?? "";
  return { text, raw: payload };
}
async function formatProviderError(provider, response) {
  const detail = await response.text();
  return `${provider} request failed (${response.status}): ${detail}`;
}
function stripTrailingSlash(value) {
  return value.replace(/\/+$/u, "");
}
function assertClientOptions(options) {
  if (!options) {
    throw new Error("createAIHandler requires client or clientOptions");
  }
  return options;
}
function toSSE(text) {
  const encoder = new TextEncoder;
  const payload = `data: ${JSON.stringify({ text })}

data: [DONE]

`;
  const stream = new ReadableStream({
    start(controller) {
      controller.enqueue(encoder.encode(payload));
      controller.close();
    }
  });
  return new Response(stream, {
    headers: {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-cache, no-transform",
      connection: "keep-alive"
    }
  });
}

// app/api/ai/chat/route.ts
var provider = process.env.AI_PROVIDER ?? "openai";
var model = process.env.AI_MODEL ?? "gpt-4.1-mini";
var apiKey = process.env.AI_KEY;
var handler = createAIHandler({
  clientOptions: {
    provider,
    model,
    apiKey: apiKey ?? ""
  }
});
async function POST(request) {
  if (!apiKey) {
    return Response.json({
      text: "Set AI_KEY in your environment to enable real model responses."
    });
  }
  return handler(request);
}
export {
  POST
};

//# debugId=DCA1513BCD8246A564756E2164756E21
