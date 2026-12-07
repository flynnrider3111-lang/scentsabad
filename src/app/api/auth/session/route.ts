import { ensureSeeded } from "@/db/bootstrap";
import { getOwnerSessionWithCsrf } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await ensureSeeded();
    const { owner, csrfToken } = await getOwnerSessionWithCsrf();
    return Response.json(
      {
        authenticated: Boolean(owner),
        owner,
        csrfToken,
      },
      {
        headers: {
          "Cache-Control": "private, no-store, max-age=0",
        },
      }
    );
  } catch (err) {
    console.error("Session error:", err);
    return Response.json(
      { authenticated: false, owner: null, csrfToken: null },
      {
        headers: {
          "Cache-Control": "private, no-store, max-age=0",
        },
      }
    );
  }
}
