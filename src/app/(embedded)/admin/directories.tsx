"use client";

import type {} from "@shopify/polaris-types";
import { useCallback, useState } from "react";
import type { ProductReviewStats, ReviewAuthor } from "@/lib/reviews";
import { productCatalog, shopifyGraphql } from "@/lib/shopify-client";
import type { InboxSelection } from "./admin";
import { displayAverage, displayDate, request, useApi, useRequest } from "./data";

type DirectoryProps = { revision: number; openInbox: (selection: InboxSelection) => void };

export function Customers({ revision, openInbox }: DirectoryProps) {
  const [page, setPage] = useState(0);
  const result = useApi<{ customers: ReviewAuthor[]; hasMore: boolean }>("/customers?page=" + page, revision);
  const data = result?.value;
  return <s-section heading="Clients ayant laissé un avis">
    {!result && <s-spinner accessibilityLabel="Chargement des clients" />}
    {result?.error && <s-banner tone="critical">{result.error}</s-banner>}
    {data && <>
      {data.customers.length === 0 && <s-paragraph>Aucun client sur cette page.</s-paragraph>}
      {data.customers.length > 0 && <s-table>
        <s-table-header-row>
          <s-table-header listSlot="primary">Client</s-table-header>
          <s-table-header listSlot="secondary">Courriel</s-table-header>
          <s-table-header>Dernier avis</s-table-header>
          <s-table-header>Avis</s-table-header>
        </s-table-header-row>
        <s-table-body>{data.customers.map((customer) => <s-table-row key={customer.id}>
          <s-table-cell>{customer.author}</s-table-cell>
          <s-table-cell>{customer.email}</s-table-cell>
          <s-table-cell>{displayDate(customer.last_review)}</s-table-cell>
          <s-table-cell><s-button variant="tertiary" accessibilityLabel={customer.total + " avis de " + customer.author}
            onClick={() => openInbox({ customer: { id: customer.id, title: customer.author } })}>{customer.total} avis</s-button></s-table-cell>
        </s-table-row>)}</s-table-body>
      </s-table>}
      <Pager previous={page > 0 ? () => setPage(page - 1) : undefined} next={data.hasMore ? () => setPage(page + 1) : undefined} />
    </>}
  </s-section>;
}

type Catalog = {
  products: {
    nodes: { id: string; title: string }[];
    pageInfo: { endCursor: string | null; hasNextPage: boolean };
  };
};

export function Products({ revision, openInbox }: DirectoryProps) {
  const [cursors, setCursors] = useState<(string | null)[]>([null]);
  const after = cursors.at(-1) ?? null;

  const load = useCallback(async (signal: AbortSignal) => {
    const { products } = await shopifyGraphql<Catalog>(productCatalog, { first: 25, after }, signal);
    const nodes = products.nodes.map((node) => ({ id: node.id.split("/").at(-1)!, title: node.title }));
    const params = new URLSearchParams();
    for (const node of nodes) params.append("id", node.id);
    const stats = nodes.length ? await request<ProductReviewStats[]>("/products?" + params, { signal }) : [];
    return { nodes, stats: new Map(stats.map((item) => [item.product_id, item])), pageInfo: products.pageInfo };
  }, [after]);

  const result = useRequest(load, revision);
  const data = result?.value;

  return <s-section heading="Produits">
    {!result && <s-spinner accessibilityLabel="Chargement des produits Shopify" />}
    {result?.error && <s-banner tone="critical">{result.error}</s-banner>}
    {data && <>
      {!data.nodes.length && <s-paragraph>Aucun produit Shopify sur cette page.</s-paragraph>}
      {data.nodes.length > 0 && <s-table>
        <s-table-header-row>
          <s-table-header listSlot="primary">Produit</s-table-header>
          <s-table-header listSlot="secondary">Note publiée</s-table-header>
          <s-table-header>Publiés</s-table-header>
          <s-table-header>En attente</s-table-header>
          <s-table-header>Avis</s-table-header>
        </s-table-header-row>
        <s-table-body>{data.nodes.map((product) => {
          const stats = data.stats.get(product.id);
          return <s-table-row key={product.id}>
            <s-table-cell>{product.title}</s-table-cell>
            <s-table-cell>{displayAverage(stats?.average)}</s-table-cell>
            <s-table-cell>{stats?.published ?? 0}</s-table-cell>
            <s-table-cell>{stats?.pending ?? 0}</s-table-cell>
            <s-table-cell><s-button variant="tertiary" accessibilityLabel={"Voir les avis de " + product.title}
              onClick={() => openInbox({ product })}>{stats?.total ?? 0} avis</s-button></s-table-cell>
          </s-table-row>;
        })}</s-table-body>
      </s-table>}
      <Pager previous={cursors.length > 1 ? () => setCursors(cursors.slice(0, -1)) : undefined}
        next={data.pageInfo.hasNextPage && data.pageInfo.endCursor ? () => setCursors([...cursors, data.pageInfo.endCursor]) : undefined} />
    </>}
  </s-section>;
}

export function Pager({ previous, next }: { previous?: () => void; next?: () => void }) {
  return previous || next ? <s-stack direction="inline" gap="small">
    {previous && <s-button variant="secondary" onClick={previous}>Précédent</s-button>}
    {next && <s-button variant="secondary" onClick={next}>Suivant</s-button>}
  </s-stack> : null;
}
