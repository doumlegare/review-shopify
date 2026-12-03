import { getCloudflareContext } from "@opennextjs/cloudflare";
import { adminShop } from "@/lib/auth";
import { json } from "@/lib/http";
import { pageSize, reviewPage } from "@/lib/review-queries";

export async function GET(request: Request) {
  const { env } = getCloudflareContext();
  const shop = await adminShop(request, env);
  if (!shop) return json({ error: "unauthorized" }, 401);
  const page = reviewPage(new URL(request.url).searchParams);
  if (page === null) return json({ error: "invalid" }, 400);
  const { results } = await env.DB.prepare(`WITH latest AS (
    SELECT r.id, r.author, r.email, r.created_at AS last_review,
      count(*) OVER (PARTITION BY r.email) AS total,
      row_number() OVER (PARTITION BY r.email ORDER BY r.created_at DESC, r.id DESC) AS row_number
    FROM reviews r JOIN shops s ON s.shop = r.shop AND s.active = 1 WHERE r.shop = ? AND r.author != ''
  )
  SELECT id, author, email, last_review, total FROM latest
  WHERE row_number = 1 ORDER BY last_review DESC, id DESC LIMIT ? OFFSET ?`)
    .bind(shop, pageSize + 1, pageSize * page).all();
  return json({ customers: results.slice(0, pageSize), hasMore: results.length > pageSize });
}
