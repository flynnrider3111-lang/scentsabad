export const dynamic = "force-dynamic";
export async function GET() {
  return Response.json({ enabled: Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET && process.env.GOOGLE_REDIRECT_URI && process.env.SITE_URL) }, { headers: { "Cache-Control": "no-store" } });
}
