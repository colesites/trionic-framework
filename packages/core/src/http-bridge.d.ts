import type { IncomingMessage, ServerResponse } from "node:http";
export declare function toWebRequest(req: IncomingMessage, origin: string): Promise<Request>;
export declare function sendWebResponse(res: ServerResponse, response: Response): Promise<void>;
