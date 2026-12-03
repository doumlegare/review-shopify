import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
import { SignJWT } from "jose";

// Run against a disposable local Worker with the sample configuration.
const base = process.env.REVIEW_TEST_URL ?? "http://localhost:8788";
const key = "replace-with-your-app-client-id";
const secret = "local-fixture-secret";
const suffix = randomUUID().slice(0, 8);
const first = "first-" + suffix + ".myshopify.com";
const second = "second-" + suffix + ".myshopify.com";
const reviewer = "writer@example.com";
const product = "12345";
const jpeg = "/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAMCAgMCAgMDAwMEAwMEBQgFBQQEBQoHBwYIDAoMDAsKCwsNDhIQDQ4RDgsLEBYQERMUFRUVDA8XGBYUGBIUFRT/2wBDAQMEBAUEBQkFBQkUDQsNFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBT/wAARCAAIAAgDASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwD5sooor9jIP//Z";

async function verify(response, status) {
  assert.equal(response.status, status, response.url);
  return status === 204 ? null : response.json();
}

async function admin(shop, path = "", changes) {
  const token = await new SignJWT({ dest: "https://" + shop })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuer("https://" + shop + "/admin")
    .setAudience(key)
    .setSubject("1")
    .setNotBefore("0s")
    .setExpirationTime("1m")
    .sign(new TextEncoder().encode(secret));
  return fetch(base + "/api/admin" + path, {
    method: changes ? "PATCH" : "GET",
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: changes && JSON.stringify(changes),
  });
}

function storefront(shop, review, rating, photo, productId = product) {
  const query = new URLSearchParams({ shop, product: productId, timestamp: String(Math.floor(Date.now() / 1000)) });
  if (rating !== undefined) query.set("rating", String(rating));
  if (photo) query.set("photo", photo);
  const content = [...query].map(([name, value]) => name + "=" + value).sort().join("");
  query.set("signature", createHmac("sha256", secret).update(content).digest("hex"));
  return fetch(base + "/api/storefront?" + query, {
    method: review ? "POST" : "GET",
    headers: { "Content-Type": "application/json" },
    body: review && JSON.stringify(review),
  });
}

function redact(shop) {
  const body = JSON.stringify({ shop_domain: shop, customer: { email: reviewer } });
  return fetch(base + "/api/webhooks", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-shopify-shop-domain": shop,
      "x-shopify-topic": "customers/redact",
      "x-shopify-hmac-sha256": createHmac("sha256", secret).update(body).digest("base64"),
    },
    body,
  });
}

for (const shop of [first, second]) {
  await verify(await admin(shop, "", { action: "settings", email: "merchant@example.com" }), 200);
}
const reviewWithPhoto = { author: "Rita", email: reviewer, rating: 5, body: "Très bien.", language: "fr", photos: [jpeg] };
assert.equal((await verify(await storefront(first, { ...reviewWithPhoto, photos: ["aGVsbG8="] }), 400)).error, "photos");
await verify(await storefront(first, reviewWithPhoto), 201);
await verify(await storefront(second, { author: "Autre auteur", email: reviewer, rating: 2, body: "Avis distinct.", language: "fr" }), 201);

const unread = await verify(await admin(first, "?queue=unread"), 200);
const { id } = unread.reviews[0];
const photo = unread.reviews[0].photo_ids;
assert.ok(photo);
assert.equal((await storefront(first, undefined, undefined, photo)).status, 404);
assert.equal((await admin(second, "?photo=" + photo)).status, 404);
const reviewPhoto = await admin(first, "?photo=" + photo);
assert.equal(reviewPhoto.status, 200);
assert.equal(reviewPhoto.headers.get("content-type"), "image/jpeg");
const cleaned = Buffer.from(await reviewPhoto.arrayBuffer());
assert.equal(cleaned.readUInt16BE(0), 0xffd8);
assert.equal(cleaned.includes("JFIF"), false);
assert.equal(unread.counts.unread, 1);
assert.equal(unread.reviews[0].read_at, null);
await verify(await admin(second, "", { action: "flag", id, enabled: true }), 409);
await verify(await admin(first, "", { action: "flag", id, enabled: true }), 200);
assert.equal((await verify(await admin(first, "?queue=flagged"), 200)).reviews[0].id, id);
assert.equal((await verify(await admin(second, "?queue=flagged"), 200)).reviews.length, 0);
await verify(await admin(first, "", { action: "reply", id, reply: "Merci.", previous: null, repliedAt: null }), 409);
await verify(await admin(first, "", { id, status: "published", previous: "pending" }), 200);
assert.equal((await verify(await admin(first, "?queue=read"), 200)).reviews[0].id, id);
assert.equal((await verify(await admin(first, "?queue=unanswered"), 200)).reviews[0].id, id);

await verify(await admin(first, "", { action: "reply", id, reply: "Merci.", previous: null, repliedAt: null }), 200);
await verify(await admin(first, "", { action: "reply", id, reply: "Écriture obsolète.", previous: null, repliedAt: null }), 409);
assert.equal((await verify(await admin(first, "?queue=unanswered"), 200)).reviews.length, 0);
const published = (await verify(await storefront(first), 200)).reviews;
assert.equal(published[0].reply, "Merci.");
assert.deepEqual(Object.keys(published[0]).sort(), ["author", "body", "created_at", "photos", "rating", "reply"]);
assert.deepEqual(published[0].photos, [photo]);
const publicPhoto = await storefront(first, undefined, undefined, photo);
assert.equal(publicPhoto.status, 200);
assert.deepEqual(Buffer.from(await publicPhoto.arrayBuffer()), cleaned);
assert.equal((await storefront(second, undefined, undefined, photo)).status, 404);
assert.equal((await storefront(first, undefined, undefined, photo, "98765")).status, 404);
assert.equal((await verify(await storefront(second), 200)).reviews.length, 0);
await verify(await storefront(first, { author: "Alex", email: "alex@example.com", rating: 4, body: "Deuxième avis.", language: "fr" }), 201);
const fourStar = (await verify(await admin(first, "?state=pending"), 200)).reviews[0];
await verify(await admin(first, "", { id: fourStar.id, status: "published", previous: "pending" }), 200);
const fiveOnly = await verify(await storefront(first, undefined, 5), 200);
assert.deepEqual(fiveOnly.reviews.map((item) => item.rating), [5]);
assert.deepEqual(fiveOnly.distribution.sort((first, second) => first.rating - second.rating),
  [{ rating: 4, count: 1 }, { rating: 5, count: 1 }]);
assert.deepEqual((await verify(await storefront(first, undefined, 4), 200)).reviews.map((item) => item.rating), [4]);
assert.equal((await verify(await storefront(first, undefined, 3), 200)).reviews.length, 0);
assert.equal((await verify(await storefront(second, undefined, 5), 200)).reviews.length, 0);
await verify(await storefront(first, undefined, 0), 400);
await verify(await admin(first, "", { id: fourStar.id, status: "rejected", previous: "published" }), 200);


const customers = (await verify(await admin(first, "/customers"), 200)).customers;
const rita = customers.find((customer) => customer.author === "Rita");
assert.ok(rita);
assert.equal((await verify(await admin(second, "?customer=" + rita.id), 200)).reviews.length, 0);
assert.equal((await verify(await admin(first, "?customer=" + rita.id), 200)).reviews[0].id, id);
const analytics = await verify(await admin(first, "/analytics?days=7"), 200);
assert.equal(analytics.average, 4.5);
assert.equal(analytics.replied, 1);
assert.equal(analytics.trend.length, 7);
assert.equal(analytics.trend.reduce((total, day) => total + day.count, 0), 2);
assert.equal((await verify(await admin(second, "/analytics"), 200)).average, 2);
assert.equal((await verify(await admin(first, "/products?id=" + product), 200))[0].published, 1);
assert.equal((await verify(await admin(second, "/products?id=" + product), 200))[0].published, 0);

await verify(await redact(first), 204);
assert.ok(!(await verify(await admin(first, "/customers"), 200)).customers.some((customer) => customer.author === "Rita"));
assert.equal((await verify(await admin(second, "/customers"), 200)).customers[0].author, "Autre auteur");
assert.equal((await verify(await admin(first, "?state=published"), 200)).reviews[0].reply, null);
assert.equal((await verify(await storefront(first), 200)).reviews.length, 0);
assert.equal((await storefront(first, undefined, undefined, photo)).status, 404);
assert.equal((await admin(first, "?photo=" + photo)).status, 404);
console.log("Merchant workspace: inbox, storefront, photos, analytics and tenant isolation passed.");
