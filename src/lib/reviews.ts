export const statuses = ["pending", "published", "rejected"] as const;
export type Status = typeof statuses[number];
export const isStatus = (value: unknown): value is Status => statuses.some((state) => state === value);

export const reviewQueues = ["unread", "read", "unanswered", "flagged"] as const;
export type ReviewQueue = typeof reviewQueues[number];
export const isReviewQueue = (value: unknown): value is ReviewQueue => reviewQueues.some((queue) => queue === value);

export type Review = {
  id: string;
  product_id: string;
  author: string;
  rating: number;
  body: string;
  status: Status;
  created_at: number;
  read_at: number | null;
  flagged_at: number | null;
  reply: string | null;
  replied_at: number | null;
  photo_ids: string | null;
};

export type AdminData = {
  reviews: (Review & { email_status: "sent" | "queued" | "failed" })[];
  counts: Record<Status | ReviewQueue, number>;
  adminEmail: string;
  hasMore: boolean;
};

export type ReviewAnalytics = {
  total: number;
  published: number;
  average: number | null;
  authors: number;
  replied: number;
  distribution: { rating: number; count: number }[];
  trend: { date: string; count: number }[];
};

export type ReviewAuthor = {
  id: string;
  author: string;
  email: string;
  total: number;
  last_review: number;
};

export type ProductReviewStats = {
  product_id: string;
  total: number;
  pending: number;
  published: number;
  average: number | null;
};
