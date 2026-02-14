import { TrionicResponse } from "trionic/server";

export async function POST(request: Request): Promise<Response> {
  const formData = await request.formData();
  const email = String(formData.get("email") ?? "");
  const message = String(formData.get("message") ?? "");

  return TrionicResponse.json({
    ok: true,
    received: {
      email,
      message,
    },
  });
}
