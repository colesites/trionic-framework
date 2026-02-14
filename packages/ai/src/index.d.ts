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
export declare function createAIClient(options: AIClientOptions): AIClient;
export interface CreateAIHandlerOptions {
    client?: AIClient;
    clientOptions?: AIClientOptions;
    defaultStream?: boolean;
}
export declare function createAIHandler(options: CreateAIHandlerOptions): (request: Request) => Promise<Response>;
export declare function createInMemoryVectorStore(): VectorStoreAdapter;
