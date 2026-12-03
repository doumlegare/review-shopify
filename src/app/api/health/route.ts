import { getCloudflareContext } from "@opennextjs/cloudflare";
import { json } from "@/lib/http";

export async function GET() {
  const { env } = getCloudflareContext();
  await env.DB.prepare("SELECT 1 FROM shops LIMIT 1").first();
  return json({ ok: true });
}
