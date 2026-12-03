"use client";

import type {} from "@shopify/polaris-types";
import { useCallback, useEffect, useState } from "react";
import { reviewQueues, statuses, type AdminData, type Review, type ReviewQueue, type Status } from "@/lib/reviews";
import { productTitles, shopifyGraphql, syncProduct } from "@/lib/shopify-client";
import type { InboxSelection } from "./admin";
import { displayDate, request, update, useApi, useRequest } from "./data";
import { Pager } from "./directories";

const statusNames = { pending: "En attente", published: "Publié", rejected: "Refusé" };
const queueNames = { unread: "Non lus", read: "Lus", unanswered: "À répondre", flagged: "Signalés" };
const mailNames = { sent: "Courriels transmis", queued: "Courriels en file", failed: "Échec d’envoi" };

export function Inbox({ initial, revision, onChange }: { initial: InboxSelection; revision: number; onChange: () => void }) {
  const [state, setState] = useState<Status | "all">("all");
  const [queue, setQueue] = useState<ReviewQueue | "all">(initial.queue ?? "all");
  const [scope, setScope] = useState(initial);
  const [page, setPage] = useState(0);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ text: string; error?: boolean }>();
  const [editing, setEditing] = useState<string>();
  const params = new URLSearchParams({ state, queue, page: String(page) });
  if (scope.product) params.set("product", scope.product.id);
  if (scope.customer) params.set("customer", scope.customer.id);
  const result = useApi<AdminData>("?" + params, revision);
  const data = result?.value;
  const productIds = [...new Set(data?.reviews.map((review) => review.product_id))].join(",");
  const loadTitles = useCallback(async (signal: AbortSignal) => {
    if (!productIds) return new Map<string, string>();
    const ids = productIds.split(",").map((id) => "gid://shopify/Product/" + id);
    const { nodes } = await shopifyGraphql<{ nodes: ({ id: string; title: string } | null)[] }>(productTitles, { ids }, signal);
    return new Map(nodes.flatMap((node) => node ? [[node.id.split("/").at(-1)!, node.title]] : []));
  }, [productIds]);
  const titles = useRequest(loadTitles)?.value;

  async function run(operation: () => Promise<string>) {
    setBusy(true);
    setNotice(undefined);
    try {
      setNotice({ text: await operation() });
    } catch (error) {
      setNotice({ text: error instanceof Error ? error.message : "L’opération a échoué.", error: true });
    } finally {
      setBusy(false);
    }
  }

  function sync(id: string, enable: boolean) {
    return syncProduct(id, enable, () => request("?aggregate=" + id));
  }

  function moderate(review: Review, status: Status) {
    void run(async () => {
      await update({ id: review.id, previous: review.status, status });
      onChange();
      if (review.status === "published" || status === "published") {
        try {
          await sync(review.product_id, false);
        } catch {
          throw new Error("L’avis a été mis à jour. Réessayez de synchroniser la note Shopify.");
        }
      }
      return status === "published" ? "Avis publié." : "Avis refusé.";
    });
  }

  function changeMark(review: Review, action: "read" | "flag", enabled: boolean) {
    void run(async () => {
      await update({ id: review.id, action, enabled });
      onChange();
      return action === "read" ? (enabled ? "Avis marqué comme lu." : "Avis marqué comme non lu.") :
        (enabled ? "Avis signalé." : "Signalement retiré.");
    });
  }

  function saveReply(review: Review, reply: string) {
    void run(async () => {
      await update({ id: review.id, action: "reply", reply, previous: review.reply, repliedAt: review.replied_at });
      setEditing(undefined);
      onChange();
      return reply.trim() ? "Réponse publique enregistrée." : "Réponse publique retirée.";
    });
  }

  return <s-section heading="Avis">
    <s-stack gap="base">
      {notice && <s-banner tone={notice.error ? "critical" : "success"}>{notice.text}</s-banner>}
      {(scope.product || scope.customer) && <s-stack direction="inline" gap="small" alignItems="center">
        <s-text>{scope.product ? "Produit · " + scope.product.title : "Client · " + scope.customer?.title}</s-text>
        <s-button variant="tertiary" onClick={() => { setScope({}); setPage(0); }}>Retirer le filtre</s-button>
      </s-stack>}
      <div className="review-filters">
        <s-select label="File de travail" value={queue} onChange={(event) => {
          setQueue(event.currentTarget.value as ReviewQueue | "all"); setPage(0);
        }}>
          <s-option value="all">Tous les avis</s-option>
          {reviewQueues.map((item) => <s-option key={item} value={item}>
            {queueNames[item]}{data ? " (" + data.counts[item] + ")" : ""}
          </s-option>)}
        </s-select>
        <s-select label="Publication" value={state} onChange={(event) => {
          setState(event.currentTarget.value as Status | "all"); setPage(0);
        }}>
          <s-option value="all">Tous les statuts</s-option>
          {statuses.map((item) => <s-option key={item} value={item}>{statusNames[item]}</s-option>)}
        </s-select>
      </div>
      {!result && <s-spinner accessibilityLabel="Chargement des avis" />}
      {result?.error && <s-banner tone="critical">{result.error}</s-banner>}
      {data?.reviews.length === 0 && <s-paragraph>Aucun avis ne correspond aux filtres sur cette page.</s-paragraph>}
      {data?.reviews.map((review) => <s-box key={review.id} padding="base" border="base" borderRadius="base">
        <s-stack gap="small">
          <s-heading>{titles?.get(review.product_id) ?? scope.product?.title ?? ("Produit " + review.product_id)}</s-heading>
          <s-stack direction="inline" gap="small" alignItems="center">
            <span className="rating-stars" role="img" aria-label={review.rating + " sur 5"}>{"★".repeat(review.rating)}{"☆".repeat(5 - review.rating)}</span>
            <s-text>{review.author || "Auteur anonymisé"}</s-text>
            <s-text>{displayDate(review.created_at)}</s-text>
          </s-stack>
          <s-stack direction="inline" gap="small">
            <s-badge tone={review.status === "published" ? "success" : review.status === "pending" ? "caution" : "neutral"}>{statusNames[review.status]}</s-badge>
            <s-badge tone={review.read_at === null ? "info" : "neutral"}>{review.read_at === null ? "Non lu" : "Lu"}</s-badge>
            {review.flagged_at !== null && <s-badge tone="warning">Signalé</s-badge>}
            {review.status === "published" && review.author && <s-badge tone={review.reply ? "success" : "neutral"}>{review.reply ? "Répondu" : "À répondre"}</s-badge>}
            {review.author && <s-badge tone={review.email_status === "failed" ? "critical" : "neutral"}>{mailNames[review.email_status]}</s-badge>}
          </s-stack>
          {review.body && <s-paragraph><span className="review-comment">{review.body}</span></s-paragraph>}
          {review.photo_ids && <s-stack direction="inline" gap="small">
            {review.photo_ids.split(",").map((id, index) => <ReviewPhoto key={id} id={id} index={index} />)}
          </s-stack>}
          {review.reply && editing !== review.id && <s-box padding="small" background="subdued">
            <s-text>Réponse de la boutique</s-text>
            <s-paragraph><span className="review-comment">{review.reply}</span></s-paragraph>
          </s-box>}
          {editing === review.id && review.status === "published" && <ReplyEditor initial={review.reply ?? ""} busy={busy}
            onCancel={() => setEditing(undefined)} onSave={(reply) => saveReply(review, reply)} />}
          <s-stack direction="inline" gap="small">
            {review.status !== "published" && <s-button variant="primary" disabled={busy}
              onClick={() => moderate(review, "published")}>Publier</s-button>}
            {review.status !== "rejected" && <s-button variant="secondary" disabled={busy}
              onClick={() => moderate(review, "rejected")}>{review.status === "published" ? "Retirer" : "Refuser"}</s-button>}
            {review.status === "published" && review.author && editing !== review.id && <s-button variant="secondary" disabled={busy}
              onClick={() => setEditing(review.id)}>{review.reply ? "Modifier la réponse" : "Répondre"}</s-button>}
            <s-button variant="tertiary" disabled={busy} onClick={() => changeMark(review, "read", review.read_at === null)}>
              {review.read_at === null ? "Marquer comme lu" : "Marquer comme non lu"}
            </s-button>
            <s-button variant="tertiary" disabled={busy} onClick={() => changeMark(review, "flag", review.flagged_at === null)}>
              {review.flagged_at === null ? "Signaler" : "Retirer le signalement"}
            </s-button>
            {review.status !== "pending" && <s-button variant="tertiary" disabled={busy} onClick={() => run(async () => {
              await sync(review.product_id, true);
              return "Note native Shopify synchronisée.";
            })}>Synchroniser les étoiles Shopify</s-button>}
          </s-stack>
        </s-stack>
      </s-box>)}
      {data && <Pager previous={page > 0 ? () => setPage(page - 1) : undefined} next={data.hasMore ? () => setPage(page + 1) : undefined} />}
    </s-stack>
  </s-section>;
}

function ReviewPhoto({ id, index }: { id: string; index: number }) {
  const [source, setSource] = useState<string>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    let source: string | undefined;
    void (async () => {
      try {
        const response = await fetch("/api/admin?photo=" + id, { signal: controller.signal });
        if (!response.ok) throw new Error("Photo indisponible");
        const image = await response.blob();
        if (controller.signal.aborted) return;
        source = URL.createObjectURL(image);
        setSource(source);
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    })();
    return () => {
      controller.abort();
      if (source) URL.revokeObjectURL(source);
    };
  }, [id]);
  const label = "Photo " + (index + 1) + " jointe à l’avis";
  if (failed) return <s-text>{label + " indisponible"}</s-text>;
  if (!source) return <s-spinner accessibilityLabel={"Chargement · " + label} />;
  return <a href={source} target="_blank" rel="noopener" aria-label={label}>
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img src={source} width="112" height="112" alt={label} style={{ objectFit: "cover", borderRadius: 8 }} />
  </a>;
}

function ReplyEditor({ initial, busy, onSave, onCancel }: { initial: string; busy: boolean; onSave: (value: string) => void; onCancel: () => void }) {
  const [reply, setReply] = useState(initial);
  return <s-stack gap="small">
    <s-text-area label="Réponse publique sur la fiche produit" value={reply} maxLength={1500}
      onInput={(event) => setReply(event.currentTarget.value)} />
    <s-stack direction="inline" gap="small">
      <s-button variant="primary" disabled={busy || !reply.trim() || reply.trim() === initial} onClick={() => onSave(reply)}>Publier la réponse</s-button>
      {initial && <s-button variant="secondary" disabled={busy} onClick={() => onSave("")}>Retirer la réponse</s-button>}
      <s-button variant="tertiary" disabled={busy} onClick={onCancel}>Annuler</s-button>
    </s-stack>
  </s-stack>;
}
