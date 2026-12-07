import { db } from "@/db";
import { ensureSeeded } from "@/db/bootstrap";
import { ownerUsers } from "@/db/schema";
import { eq, and } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await ensureSeeded();
    const [owner] = await db.select({ id: ownerUsers.id })
      .from(ownerUsers)
      .where(and(eq(ownerUsers.isActive, true), eq(ownerUsers.isVerified, true)))
      .limit(1);
    const configured = Boolean(
      process.env.OWNER_BOOTSTRAP_TOKEN && process.env.OWNER_BOOTSTRAP_TOKEN.length >= 32 &&
      process.env.MFA_ENCRYPTION_KEY && /^[a-f0-9]{64}$/i.test(process.env.MFA_ENCRYPTION_KEY)
    );
    return Response.json({ available: !owner && configured }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ available: false }, { headers: { "Cache-Control": "no-store" } });
  }
}
