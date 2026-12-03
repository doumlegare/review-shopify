import { isProduct } from "./auth";
import { isReviewQueue, isStatus, type ReviewQueue } from "./reviews";
import { photoIdsSql } from "./review-photos";

const queueSql: Record<ReviewQueue, string> = {
  unread: "r.read_at IS NULL",
  read: "r.read_at IS NOT NULL",
  unanswered: "r.status = 'published' AND r.reply IS NULL AND r.author != ''",
  flagged: "r.flagged_at IS NOT NULL",
};

export const isReviewId = (id: string) => /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id);
export const pageSize = 25;

export function reviewPage(params: URLSearchParams) {
  const page = Number(params.get("page") ?? "0");
  return Number.isSafeInteger(page) && page >= 0 && page <= 999 ? page : null;
}

export function inboxQueries(db: D1Database, shop: string, params: URLSearchParams) {
  const state = params.get("state") ?? "all";
  const queue = params.get("queue") ?? "all";
  const product = params.get("product");
  const customer = params.get("customer");
  const page = reviewPage(params);
  if (page === null || (state !== "all" && !isStatus(state)) ||
    (queue !== "all" && !isReviewQueue(queue)) || (product !== null && !isProduct(product)) ||
    (customer !== null && !isReviewId(customer))) return null;

  const source = "FROM reviews r JOIN shops s ON s.shop = r.shop AND s.active = 1";
  const scope = ["r.shop = ?"];
  const values = [shop];
  if (product !== null) {
    scope.push("r.product_id = ?");
    values.push(product);
  }
  if (customer !== null) {
    scope.push("r.email = (SELECT email FROM reviews WHERE shop = r.shop AND id = ? AND author != '')");
    values.push(customer);
  }

  const filtered = [...scope];
  const filteredValues = [...values];
  if (isStatus(state)) {
    filtered.push("r.status = ?");
    filteredValues.push(state);
  }
  if (isReviewQueue(queue)) filtered.push(queueSql[queue]);

  return [
    db.prepare(`SELECT r.id, r.product_id, r.author, r.rating, r.body, r.status, r.created_at,
      r.read_at, r.flagged_at, r.reply, r.replied_at, ${photoIdsSql("r.id")},
      CASE WHEN EXISTS (SELECT 1 FROM notifications n WHERE n.review_id = r.id AND n.sent_at IS NULL AND n.attempts >= 6) THEN 'failed'
           WHEN EXISTS (SELECT 1 FROM notifications n WHERE n.review_id = r.id AND n.sent_at IS NULL) THEN 'queued'
           ELSE 'sent' END AS email_status
      ${source} WHERE ${filtered.join(" AND ")}
      ORDER BY r.created_at DESC, r.id DESC LIMIT ? OFFSET ?`).bind(...filteredValues, pageSize + 1, pageSize * page),
    db.prepare(`SELECT count(CASE WHEN r.status = 'pending' THEN 1 END) AS pending,
      count(CASE WHEN r.status = 'published' THEN 1 END) AS published,
      count(CASE WHEN r.status = 'rejected' THEN 1 END) AS rejected,
      count(CASE WHEN ${queueSql.unread} THEN 1 END) AS unread,
      count(CASE WHEN ${queueSql.read} THEN 1 END) AS read,
      count(CASE WHEN ${queueSql.unanswered} THEN 1 END) AS unanswered,
      count(CASE WHEN ${queueSql.flagged} THEN 1 END) AS flagged
      ${source} WHERE ${scope.join(" AND ")}`).bind(...values),
    db.prepare("SELECT admin_email FROM shops WHERE active = 1 AND shop = ?").bind(shop),
  ];
}
