type Notification = {
  id: number;
  kind: "admin" | "author";
  recipient: string;
  language: "fr" | "en";
  attempts: number;
  product_id: string;
  rating: number;
  shop: string;
};

export async function deliverNotifications(env: Cloudflare.Env) {
  const now = Date.now();
  const due = await env.DB.prepare(`SELECT n.id, n.kind, n.recipient, n.attempts,
      r.language, r.product_id, r.rating, r.shop
    FROM notifications n JOIN reviews r ON r.id = n.review_id
    WHERE EXISTS (SELECT 1 FROM shops WHERE shop = r.shop AND active = 1) AND n.sent_at IS NULL AND n.attempts < 6 AND n.available_at <= ?
      AND (n.kind = 'admin' OR EXISTS (SELECT 1 FROM notifications a
        WHERE a.review_id = n.review_id AND a.kind = 'admin' AND (a.sent_at IS NOT NULL OR a.attempts >= 6)))
    ORDER BY n.id LIMIT 30`).bind(now).all<Notification>();

  await env.DB.prepare("DELETE FROM privacy_requests WHERE created_at < ?").bind(now - 30 * 86400000).run();

  for (const item of due.results) {
    const retryAt = now + 300_000 * 2 ** item.attempts;
    const claim = await env.DB.prepare(`UPDATE notifications SET attempts = attempts + 1, available_at = ?
      WHERE id = ? AND sent_at IS NULL AND attempts = ? AND available_at <= ?`)
      .bind(retryAt, item.id, item.attempts, now).run();
    if (!claim.meta.changes) continue;
    const admin = item.kind === "admin";
    const english = !admin && item.language === "en";
    const subject = admin ? "Review — Nouvel avis produit" : english ? "Review — Review received" : "Review — Avis reçu";
    const text = admin
      ? "Un avis de " + item.rating + "/5 est en attente pour le produit " + item.product_id +
        " de " + item.shop + ". Ouvrez Review dans Shopify pour le modérer."
      : english
        ? "Thank you for submitting your product review. The store will review it before it appears on the product page."
        : "Merci pour votre avis. La boutique l’examinera avant qu’il apparaisse sur la fiche produit.";
    try {
      const delivery = await env.EMAIL.send({ from: env.EMAIL_FROM, to: item.recipient, subject, text });
      if (!delivery.messageId) throw new Error("Missing message ID");
      await env.DB.prepare("UPDATE notifications SET sent_at = ? WHERE id = ?").bind(Date.now(), item.id).run();
    } catch (error) {
      console.error("Notification Review", { notification: item.id, attempt: item.attempts + 1,
        type: error instanceof Error ? error.name : "Unknown" });
    }
  }
}
