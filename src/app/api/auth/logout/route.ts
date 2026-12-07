import { destroyOwnerSession } from "@/lib/auth";
import { verifySameOrigin } from "@/lib/security";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const originCheck = verifySameOrigin(req);
  if (!originCheck.ok) return originCheck.response;

  try {
    await destroyOwnerSession();
    return Response.json(
      { ok: true },
      { headers: { "Cache-Control": "private, no-store, max-age=0" } }
    );
  } catch (err) {
    console.error("Logout error:", err);
    return Response.json({ error: "Logout failed" }, { status: 500 });
  }
}
