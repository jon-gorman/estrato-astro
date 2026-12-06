// Shopify (Mexico storefront) — Storefront API client for the /mx/ site.
//
// The Storefront access token is PUBLIC by design (it can only read products and build carts), so it
// is fine in the repo. Never put an Admin API token here.
//
// Prices are NOT hard-coded: they are read live from Shopify for the Mexico market, so changing the
// price in Shopify changes the site. If the Markets/currency setup is not ready yet, Shopify returns the
// store's base currency and that is what we show.

export const SHOPIFY = {
  /** The shop's primary .myshopify.com domain (no https://). */
  domain: "agave-spirits-mexico.myshopify.com",
  /** Storefront API PUBLIC access token (Headless channel, "Estrato MX site"). Safe to ship; read-only + carts. */
  token: "6b275e960ff2c0d534e08f947a8a90a3",
  /** The product handle in Shopify ("Estrato 100% Agave Azul"). */
  productHandle: "estrato-100-agave-azul",
  apiVersion: "2025-01",
  country: "MX",
  locale: "es-MX",
};

export const shopifyReady = () => Boolean(SHOPIFY.domain && SHOPIFY.token && SHOPIFY.productHandle);

type Money = { amount: string; currencyCode: string };
export type CartLine = {
  id: string;
  quantity: number;
  title: string;
  image: string | null;
  unit: Money;
  total: Money;
};
export type Cart = { id: string; checkoutUrl: string; totalQuantity: number; subtotal: Money; lines: CartLine[] };

async function gql<T>(query: string, variables: Record<string, unknown> = {}): Promise<T> {
  const res = await fetch(`https://${SHOPIFY.domain}/api/${SHOPIFY.apiVersion}/graphql.json`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Shopify-Storefront-Access-Token": SHOPIFY.token,
    },
    body: JSON.stringify({ query, variables }),
  });
  if (!res.ok) throw new Error(`Shopify ${res.status}`);
  const json = await res.json();
  if (json.errors?.length) throw new Error(json.errors[0].message);
  return json.data as T;
}

/** Format an amount like "$299.00 MXN" (es-MX). */
export function formatMoney(m: Money, withCode = true): string {
  const n = new Intl.NumberFormat(SHOPIFY.locale, { style: "currency", currency: m.currencyCode }).format(Number(m.amount));
  return withCode ? `${n} ${m.currencyCode}` : n;
}
/** Just the number, no currency symbol ("299.00"). */
export function formatAmount(m: Money): string {
  return new Intl.NumberFormat(SHOPIFY.locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(m.amount));
}

export type Product = { variantId: string; price: Money; title: string };

/** Unit price + first available variant for the configured product, in the Mexico market. */
export async function fetchProduct(): Promise<Product> {
  const data = await gql<{
    product: { title: string; variants: { nodes: { id: string; availableForSale: boolean; price: Money }[] } } | null;
  }>(
    `query P($handle: String!, $country: CountryCode!) @inContext(country: $country) {
      product(handle: $handle) { title variants(first: 10) { nodes { id availableForSale price { amount currencyCode } } } }
    }`,
    { handle: SHOPIFY.productHandle, country: SHOPIFY.country },
  );
  const p = data.product;
  const v = p?.variants.nodes.find((x) => x.availableForSale) ?? p?.variants.nodes[0];
  if (!p || !v) throw new Error("Product not found");
  return { variantId: v.id, price: v.price, title: p.title };
}

const CART_FIELDS = `
  id checkoutUrl totalQuantity
  cost { subtotalAmount { amount currencyCode } }
  lines(first: 50) { nodes {
    id quantity
    cost { amountPerQuantity { amount currencyCode } totalAmount { amount currencyCode } }
    merchandise { ... on ProductVariant { title product { title } image { url(transform: { maxWidth: 160 }) } } }
  } }`;

type RawCart = {
  id: string;
  checkoutUrl: string;
  totalQuantity: number;
  cost: { subtotalAmount: Money };
  lines: {
    nodes: {
      id: string;
      quantity: number;
      cost: { amountPerQuantity: Money; totalAmount: Money };
      merchandise: { title: string; product: { title: string }; image: { url: string } | null };
    }[];
  };
};

const toCart = (c: RawCart): Cart => ({
  id: c.id,
  checkoutUrl: c.checkoutUrl,
  totalQuantity: c.totalQuantity,
  subtotal: c.cost.subtotalAmount,
  lines: c.lines.nodes.map((l) => ({
    id: l.id,
    quantity: l.quantity,
    title: l.merchandise.product.title,
    image: l.merchandise.image?.url ?? null,
    unit: l.cost.amountPerQuantity,
    total: l.cost.totalAmount,
  })),
});

export async function getCart(id: string): Promise<Cart | null> {
  const d = await gql<{ cart: RawCart | null }>(
    `query C($id: ID!, $country: CountryCode!) @inContext(country: $country) { cart(id: $id) { ${CART_FIELDS} } }`,
    { id, country: SHOPIFY.country },
  );
  return d.cart ? toCart(d.cart) : null;
}

export async function createCart(variantId: string, quantity: number): Promise<Cart> {
  const d = await gql<{ cartCreate: { cart: RawCart } }>(
    `mutation Create($lines: [CartLineInput!], $country: CountryCode!) @inContext(country: $country) {
      cartCreate(input: { lines: $lines, buyerIdentity: { countryCode: $country } }) { cart { ${CART_FIELDS} } }
    }`,
    { lines: [{ merchandiseId: variantId, quantity }], country: SHOPIFY.country },
  );
  return toCart(d.cartCreate.cart);
}

export async function addLine(cartId: string, variantId: string, quantity: number): Promise<Cart> {
  const d = await gql<{ cartLinesAdd: { cart: RawCart } }>(
    `mutation Add($id: ID!, $lines: [CartLineInput!]!, $country: CountryCode!) @inContext(country: $country) {
      cartLinesAdd(cartId: $id, lines: $lines) { cart { ${CART_FIELDS} } }
    }`,
    { id: cartId, lines: [{ merchandiseId: variantId, quantity }], country: SHOPIFY.country },
  );
  return toCart(d.cartLinesAdd.cart);
}

export async function setLineQuantity(cartId: string, lineId: string, quantity: number): Promise<Cart> {
  if (quantity <= 0) {
    const d = await gql<{ cartLinesRemove: { cart: RawCart } }>(
      `mutation Rm($id: ID!, $ids: [ID!]!, $country: CountryCode!) @inContext(country: $country) {
        cartLinesRemove(cartId: $id, lineIds: $ids) { cart { ${CART_FIELDS} } }
      }`,
      { id: cartId, ids: [lineId], country: SHOPIFY.country },
    );
    return toCart(d.cartLinesRemove.cart);
  }
  const d = await gql<{ cartLinesUpdate: { cart: RawCart } }>(
    `mutation Up($id: ID!, $lines: [CartLineUpdateInput!]!, $country: CountryCode!) @inContext(country: $country) {
      cartLinesUpdate(cartId: $id, lines: $lines) { cart { ${CART_FIELDS} } }
    }`,
    { id: cartId, lines: [{ id: lineId, quantity }], country: SHOPIFY.country },
  );
  return toCart(d.cartLinesUpdate.cart);
}
