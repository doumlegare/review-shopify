export const productFields = `query ReviewProductFields($id: ID!) {
  product(id: $id) {
    rating: metafield(namespace: "reviews", key: "rating") { value compareDigest }
    count: metafield(namespace: "reviews", key: "rating_count") { value compareDigest }
    managed: metafield(namespace: "$app", key: "review_rating") { value compareDigest }
  }
}`;
export const productTitles = `query ReviewProductTitles($ids: [ID!]!) {
  nodes(ids: $ids) { ... on Product { id title } }
}`;
export const productCatalog = `query ReviewProductCatalog($first: Int!, $after: String) {
  products(first: $first, after: $after, sortKey: TITLE) {
    nodes { id title }
    pageInfo { endCursor hasNextPage }
  }
}`;
export const setRating = `mutation ReviewRating($values: [MetafieldsSetInput!]!) {
  metafieldsSet(metafields: $values) { userErrors { field message code } }
}`;
export const deleteRating = `mutation ReviewRemoveRating($values: [MetafieldIdentifierInput!]!) {
  metafieldsDelete(metafields: $values) { userErrors { field message } }
}`;

export async function shopifyGraphql<T>(query: string, variables: Record<string, unknown>, signal?: AbortSignal) {
  const response = await fetch("shopify:admin/api/2026-10/graphql.json", {
    method: "POST",
    signal,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query, variables }),
  });
  const result = await response.json() as { data?: T; errors?: unknown[] };
  if (!response.ok || result.errors?.length || !result.data) throw new Error("Shopify n’a pas pu accéder au produit.");
  return result.data as T;
}

type Metafield = { value: string; compareDigest: string };
type Product = { rating: Metafield | null; count: Metafield | null; managed: Metafield | null };
type Aggregate = { count: number; average: number | null };

function ratingValue(value: string | undefined) {
  if (!value) return null;
  const rating = JSON.parse(value);
  return [rating.value, rating.scale_min, rating.scale_max].map(Number).join("/");
}

export async function syncProduct(productId: string, enable: boolean, getSummary: () => Promise<Aggregate>) {
  const ownerId = "gid://shopify/Product/" + productId;
  const { product } = await shopifyGraphql<{ product: Product | null }>(productFields, { id: ownerId });
  if (!product) throw new Error("Produit introuvable dans cette boutique.");
  if (!enable && !product.managed) return;

  const previous = product.managed ? JSON.parse(product.managed.value) as { rating: string; count: string } : null;
  if ((product.rating || product.count) && (!previous ||
    ratingValue(product.rating?.value) !== ratingValue(previous.rating) || product.count?.value !== previous.count)) {
    throw new Error("Les champs de note Shopify contiennent déjà des données provenant d’une autre source.");
  }

  const summary = await getSummary();
  const values = [
    { ownerId, namespace: "reviews", key: "rating" },
    { ownerId, namespace: "reviews", key: "rating_count" },
    { ownerId, namespace: "$app", key: "review_rating" },
  ];
  if (!summary.count || summary.average === null) {
    if (!product.rating && !product.count) return;
    const { metafieldsDelete: result } = await shopifyGraphql<{ metafieldsDelete: Errors }>(deleteRating, { values: values.slice(0, 2) });
    if (result.userErrors.length) throw new Error(result.userErrors[0].message);
    return;
  }
  const rating = JSON.stringify({ value: summary.average.toFixed(2), scale_min: "1.0", scale_max: "5.0" });
  const count = String(summary.count);
  const fields = [
    { ...values[0], type: "rating", value: rating, compareDigest: product.rating?.compareDigest ?? null },
    { ...values[1], type: "number_integer", value: count, compareDigest: product.count?.compareDigest ?? null },
    { ...values[2], type: "json", value: JSON.stringify({ rating, count }), compareDigest: product.managed?.compareDigest ?? null },
  ];
  const { metafieldsSet: result } = await shopifyGraphql<{ metafieldsSet: Errors }>(setRating, { values: fields });
  if (result.userErrors.length) throw new Error(result.userErrors[0].message);
}
type Errors = { userErrors: { message: string }[] };
