import { destroyUserSession, requireUserMutation } from "@/lib/auth-user";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const auth = await requireUserMutation(req);
  if (!auth.ok) return auth.response;
  await destroyUserSession();
  return Response.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
}
