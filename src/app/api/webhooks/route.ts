import { getCloudflareContext } from "@opennextjs/cloudflare";
import { isEmail, isShop, validWebhook } from "@/lib/auth";
import { field, readBody } from "@/lib/http";

export async function POST(request: Request) {
  const { env } = getCloudflareContext();
  const body = await readBody(request, 262144).catch(() => null);
  if (!body || !validWebhook(env.SHOPIFY_API_SECRET, body, request.headers.get("x-shopify-hmac-sha256"))) {
    return new Response(null, { status: 401 });
  }
  let payload;
  try {
    payload = JSON.parse(new TextDecoder().decode(body));
  } catch {
    return new Response(null, { status: 400 });
  }
  const shop = request.headers.get("x-shopify-shop-domain") ?? "";
  const topic = request.headers.get("x-shopify-topic");
  const signedShop = topic === "app/uninstalled" ? payload.myshopify_domain : payload.shop_domain;
  if (!isShop(shop) || signedShop !== shop) return new Response(null, { status: 400 });
  const email = field(payload.customer?.email).toLowerCase();

  switch (topic) {
    case "app/uninstalled":
      await env.DB.prepare("UPDATE shops SET active = 0 WHERE shop = ?").bind(shop).run();
      break;
    case "shop/redact":
      await env.DB.prepare("DELETE FROM shops WHERE shop = ? AND active = 0").bind(shop).run();
      break;
    case "customers/redact":
      if (!isEmail(email)) break;
      await env.DB.batch([
        env.DB.prepare("DELETE FROM privacy_requests WHERE shop = ? AND email = ?").bind(shop, email),
        env.DB.prepare("DELETE FROM notifications WHERE review_id IN (SELECT id FROM reviews WHERE shop = ? AND email = ?)").bind(shop, email),
        env.DB.prepare("DELETE FROM review_photos WHERE review_id IN (SELECT id FROM reviews WHERE shop = ? AND email = ?)").bind(shop, email),
        env.DB.prepare("DELETE FROM reviews WHERE shop = ? AND email = ? AND status != 'published'").bind(shop, email),
        env.DB.prepare(`UPDATE reviews SET author = '', body = '', email = id || '@redacted.invalid', ip_hash = '', reply = NULL, replied_at = NULL
          WHERE shop = ? AND email = ?`).bind(shop, email),
      ]);
      break;
    case "customers/data_request": {
      const id = String(payload.data_request?.id ?? "");
      if (!isEmail(email) || !/^\d+$/.test(id)) break;
      await env.DB.prepare(`INSERT INTO privacy_requests(shop, request_id, email, created_at)
        SELECT shop, ?, ?, ? FROM shops WHERE shop = ? ON CONFLICT(shop, request_id) DO NOTHING`)
        .bind(id, email, Date.now(), shop).run();
      break;
    }
  }
  return new Response(null, { status: 204 });
}
