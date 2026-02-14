export interface AIChatMessage {
    role: "system" | "user" | "assistant";
    content: string;
}
export interface AIChatProps {
    endpoint?: string;
    placeholder?: string;
    className?: string;
    initialMessages?: AIChatMessage[];
}
export declare function AIChat(props: AIChatProps): import("react/jsx-runtime").JSX.Element;
