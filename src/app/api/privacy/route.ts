import { getCloudflareContext } from "@opennextjs/cloudflare";
import { adminShop } from "@/lib/auth";
import { json } from "@/lib/http";
import { photoIdsSql } from "@/lib/review-photos";

export async function GET(request: Request) {
  const { env } = getCloudflareContext();
  const shop = await adminShop(request, env);
  if (!shop) return json({ error: "unauthorized" }, 401);
  const id = new URL(request.url).searchParams.get("id");
  if (!id) {
    const rows = await env.DB.prepare(`SELECT request_id, created_at FROM privacy_requests
      WHERE shop = ? AND created_at >= ? ORDER BY created_at DESC LIMIT 30`)
      .bind(shop, Date.now() - 30 * 86400000).all();
    return json(rows.results);
  }
  if (!/^\d+$/.test(id)) return json({ error: "invalid" }, 400);
  const entry = await env.DB.prepare("SELECT email FROM privacy_requests WHERE shop = ? AND request_id = ? AND created_at >= ?")
    .bind(shop, id, Date.now() - 30 * 86400000).first<{ email: string }>();
  if (!entry) return json({ error: "missing" }, 404);
  const rows = await env.DB.prepare(`SELECT author, email, product_id, rating, body, language, status, created_at, read_at, flagged_at, reply, replied_at,
    ${photoIdsSql("reviews.id")}
    FROM reviews WHERE shop = ? AND email = ?`).bind(shop, entry.email).all();
  return json({ request_id: id, shop, reviews: rows.results });
}
