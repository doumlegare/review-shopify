import { getCloudflareContext } from "@opennextjs/cloudflare";
import { adminShop, isProduct } from "@/lib/auth";
import { json } from "@/lib/http";
import { pageSize } from "@/lib/review-queries";

export async function GET(request: Request) {
  const { env } = getCloudflareContext();
  const shop = await adminShop(request, env);
  if (!shop) return json({ error: "unauthorized" }, 401);
  const ids = new URL(request.url).searchParams.getAll("id");
  if (!ids.length || ids.length > pageSize || ids.some((id) => !isProduct(id))) return json({ error: "invalid" }, 400);
  const { results } = await env.DB.prepare(`SELECT product_id, count(*) AS total,
    count(CASE WHEN status = 'pending' THEN 1 END) AS pending,
    count(CASE WHEN status = 'published' THEN 1 END) AS published,
    avg(CASE WHEN status = 'published' THEN rating END) AS average
    FROM reviews WHERE shop = ? AND product_id IN (${ids.map(() => "?").join(",")})
    AND EXISTS (SELECT 1 FROM shops WHERE shop = reviews.shop AND active = 1)
    GROUP BY product_id`).bind(shop, ...ids).all();
  return json(results);
}
