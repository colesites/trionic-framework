export default async function middleware(request: Request): Promise<Response | void> {
  const url = new URL(request.url);
  if (url.pathname === "/api/ping") {
    return Response.json({ ok: true, framework: "trionic" });
  }

  return undefined;
}
