import { getCloudflareContext } from "@opennextjs/cloudflare";
import { adminShop, isEmail, isProduct } from "@/lib/auth";
import { field, json, readJson } from "@/lib/http";
import { inboxQueries, isReviewId, pageSize } from "@/lib/review-queries";
import { isStatus, type AdminData } from "@/lib/reviews";
import { photoResponse } from "@/lib/review-photos";

export async function GET(request: Request) {
  const { env } = getCloudflareContext();
  const shop = await adminShop(request, env);
  if (!shop) return json({ error: "unauthorized" }, 401);
  const params = new URL(request.url).searchParams;
  const photo = params.get("photo");
  if (photo !== null) {
    if (!isReviewId(photo)) return json({ error: "missing" }, 404);
    return photoResponse(await env.DB.prepare(`SELECT p.image FROM review_photos p
      JOIN reviews r ON r.id = p.review_id JOIN shops s ON s.shop = r.shop AND s.active = 1
      WHERE p.id = ? AND r.shop = ? AND r.author != ''`)
      .bind(photo, shop).first<{ image: number[] | ArrayBuffer }>());
  }
  const product = params.get("aggregate");
  if (product !== null) {
    if (!isProduct(product)) return json({ error: "invalid" }, 400);
    const summary = await env.DB.prepare(`SELECT count(*) AS count, avg(rating) AS average
      FROM reviews WHERE shop = ? AND product_id = ? AND status = 'published'
      AND EXISTS (SELECT 1 FROM shops WHERE shop = reviews.shop AND active = 1)`).bind(shop, product).first();
    return json(summary);
  }
  const queries = inboxQueries(env.DB, shop, params);
  if (!queries) return json({ error: "invalid" }, 400);
  if (params.get("summary") === "1") {
    const [counts, settings] = await env.DB.batch<Record<string, unknown>>(queries.slice(1));
    return json({ counts: counts.results[0], adminEmail: settings.results[0]?.admin_email ?? "" });
  }
  const [reviews, counts, settings] = await env.DB.batch<Record<string, unknown>>(queries);
  return json({
    reviews: reviews.results.slice(0, pageSize),
    hasMore: reviews.results.length > pageSize,
    counts: counts.results[0] as AdminData["counts"],
    adminEmail: settings.results[0]?.admin_email ?? "",
  });
}

export async function PATCH(request: Request) {
  const { env } = getCloudflareContext();
  const shop = await adminShop(request, env);
  if (!shop) return json({ error: "unauthorized" }, 401);
  const input = await readJson(request).catch(() => null);
  if (!input) return json({ error: "invalid" }, 400);

  if (input.action === "settings") {
    const email = field(input.email).toLowerCase();
    if (!isEmail(email)) return json({ error: "email" }, 400);
    await env.DB.prepare(`INSERT INTO shops (shop, admin_email) VALUES (?, ?)
      ON CONFLICT(shop) DO UPDATE SET admin_email = excluded.admin_email, active = 1`).bind(shop, email).run();
    return json({ ok: true });
  }

  const id = field(input.id);
  if (!isReviewId(id)) return json({ error: "invalid" }, 400);

  const row = "WHERE shop = ? AND id = ? AND EXISTS (SELECT 1 FROM shops WHERE shop = reviews.shop AND active = 1)";
  const now = Date.now();
  let update: D1PreparedStatement;

  if ((input.action === "read" || input.action === "flag") && typeof input.enabled === "boolean") {
    const column = input.action === "read" ? "read_at" : "flagged_at";
    update = env.DB.prepare(`UPDATE reviews SET ${column} = ? ${row}`).bind(input.enabled ? now : null, shop, id);
  } else if (input.action === "reply" && typeof input.reply === "string" &&
    (input.previous === null || typeof input.previous === "string") &&
    (input.repliedAt === null || (typeof input.repliedAt === "number" && Number.isSafeInteger(input.repliedAt)))) {
    const reply = input.reply.trim();
    if (reply.length > 1500) return json({ error: "invalid" }, 400);
    update = env.DB.prepare(`UPDATE reviews SET reply = ?, replied_at = ?, read_at = coalesce(read_at, ?)
      ${row} AND status = 'published' AND author != '' AND replied_at IS ? AND reply IS ?`)
      .bind(reply || null, reply ? now : null, now, shop, id, input.repliedAt, input.previous);
  } else if (input.action === undefined && isStatus(input.status) && isStatus(input.previous)) {
    update = env.DB.prepare(`UPDATE reviews SET status = ?, read_at = coalesce(read_at, ?)
      ${row} AND status = ?`).bind(input.status, now, shop, id, input.previous);
  } else {
    return json({ error: "invalid" }, 400);
  }

  const result = await update.run();
  return result.meta.changes === 1 ? json({ ok: true }) : json({ error: "conflict" }, 409);
}
