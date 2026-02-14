import { TrionicResponse } from "trionic/server";

export async function GET(): Promise<Response> {
  return TrionicResponse.json({ message: "Hello from Trionic API" });
}
