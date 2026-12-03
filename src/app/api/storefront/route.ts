import { getCloudflareContext } from "@opennextjs/cloudflare";
import { hmac, isEmail, isProduct, proxyShop } from "@/lib/auth";
import { field, json, readJson } from "@/lib/http";
import { isReviewId } from "@/lib/review-queries";
import { maxSubmissionBytes, photoIdsSql, photoResponse, readPhotos } from "@/lib/review-photos";

export async function GET(request: Request) {
  const { env } = getCloudflareContext();
  const url = new URL(request.url);
  const shop = proxyShop(url, env.SHOPIFY_API_SECRET);
  if (!shop) return json({ error: "unauthorized" }, 401);
  const product = url.searchParams.get("product") ?? "";
  const photo = url.searchParams.get("photo");
  if (photo !== null) {
    if (!isProduct(product) || !isReviewId(photo)) return json({ error: "missing" }, 404);
    return photoResponse(await env.DB.prepare(`SELECT p.image FROM review_photos p
      JOIN reviews r ON r.id = p.review_id JOIN shops s ON s.shop = r.shop AND s.active = 1
      WHERE p.id = ? AND r.shop = ? AND r.product_id = ? AND r.status = 'published' AND r.author != ''`)
      .bind(photo, shop, product).first<{ image: number[] | ArrayBuffer }>());
  }
  const page = Number(url.searchParams.get("page") ?? "0");
  const rating = url.searchParams.get("rating");
  if ((rating !== null && !/^[1-5]$/.test(rating)) || !isProduct(product) || !Number.isSafeInteger(page) || page < 0 || page > 999) {
    return json({ error: "invalid" }, 400);
  }
  const filter = "WHERE shop = ? AND product_id = ? AND status = 'published' AND EXISTS (SELECT 1 FROM shops WHERE shop = reviews.shop AND active = 1)";
  const visible = filter + " AND author != ''";
  const ratingFilter = rating === null ? "" : " AND rating = ?";
  const itemParams = rating === null ? [shop, product] : [shop, product, Number(rating)];
  const [items, summary, settings, distribution] = await env.DB.batch<Record<string, unknown>>([
    env.DB.prepare("SELECT author, rating, body, created_at, reply, " + photoIdsSql("reviews.id") + " FROM reviews " + visible + ratingFilter +
      " ORDER BY created_at DESC, id DESC LIMIT 11 OFFSET ?").bind(...itemParams, page * 10),
    env.DB.prepare("SELECT count(*) AS count, avg(rating) AS average FROM reviews " + filter).bind(shop, product),
    env.DB.prepare("SELECT 1 FROM shops WHERE shop = ? AND active = 1").bind(shop),
    env.DB.prepare("SELECT rating, count(*) AS count FROM reviews " + visible + " GROUP BY rating").bind(shop, product),
  ]);
  return json({
    reviews: items.results.slice(0, 10).map(({ photo_ids, ...review }) =>
      typeof photo_ids === "string" ? { ...review, photos: photo_ids.split(",") } : review),
    hasMore: items.results.length > 10,
    summary: summary.results[0],
    distribution: distribution.results,
    ready: settings.results.length > 0,
  });
}

export async function POST(request: Request) {
  const { env } = getCloudflareContext();
  const url = new URL(request.url);
  const shop = proxyShop(url, env.SHOPIFY_API_SECRET);
  if (!shop) return json({ error: "unauthorized" }, 401);
  const product = url.searchParams.get("product") ?? "";
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get("content-type") ?? "")) {
    return json({ error: "unsupported_media_type" }, 415);
  }
  const input = await readJson(request, maxSubmissionBytes).catch(() => null);
  if (!input || !isProduct(product)) return json({ error: "invalid" }, 400);
  const author = field(input.author);
  const email = field(input.email).toLowerCase();
  const body = field(input.body);
  const rating = input.rating;
  if (field(input.website) || !author || author.length > 60 || !isEmail(email) ||
    body.length < 4 || body.length > 1500 || typeof rating !== "number" ||
    !Number.isInteger(rating) || rating < 1 || rating > 5) return json({ error: "invalid" }, 400);

  const settings = await env.DB.prepare("SELECT admin_email FROM shops WHERE shop = ? AND active = 1")
    .bind(shop).first<{ admin_email: string }>();
  if (!settings) return json({ error: "unconfigured" }, 503);
  const photos = readPhotos(input.photos);
  if (!photos) return json({ error: "photos" }, 400);
  const forwarded = request.headers.get("x-forwarded-for")?.split(",").map((ip) => ip.trim()) ?? [];
  const edgeIp = request.headers.get("cf-connecting-ip");
  if (edgeIp && forwarded.at(-1) === edgeIp) forwarded.pop();
  const ip = forwarded.at(-1) ?? "";
  const ipHash = hmac(env.SHOPIFY_API_SECRET, shop + ":" + ip).toString("hex");
  const now = Date.now();
  const day = now - 86_400_000;
  const id = crypto.randomUUID();
  const [submission] = await env.DB.batch([
    env.DB.prepare(`INSERT INTO reviews (id, shop, product_id, author, email, rating, body, language, ip_hash, created_at)
      SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
      WHERE (SELECT count(*) FROM reviews WHERE shop = ? AND ip_hash = ? AND created_at >= ?) < ?
        AND (SELECT count(*) FROM reviews WHERE shop = ? AND email = ? AND created_at >= ?) < 3
        AND (SELECT count(*) FROM reviews WHERE shop = ? AND created_at >= ?) < 250
      ON CONFLICT(shop, product_id, email) DO NOTHING`).bind(
      id, shop, product, author, email, rating, body, input.language === "en" ? "en" : "fr", ipHash, now,
      shop, ipHash, day, ip ? 12 : 250, shop, email, day, shop, day,
    ),
    env.DB.prepare(`INSERT INTO notifications (review_id, kind, recipient)
      SELECT id, 'admin', ? FROM reviews WHERE id = ?
      UNION ALL SELECT id, 'author', email FROM reviews WHERE id = ?`).bind(settings.admin_email, id, id),
    ...photos.map((image, position) => env.DB.prepare(`INSERT INTO review_photos(id, review_id, position, image)
      SELECT ?, id, ?, ? FROM reviews WHERE id = ?`).bind(crypto.randomUUID(), position, image.buffer, id)),
  ]);
  if (submission.meta.changes !== 1) return json({ error: "duplicate_or_limited" }, 429);
  return json({ accepted: true }, 201);
}
