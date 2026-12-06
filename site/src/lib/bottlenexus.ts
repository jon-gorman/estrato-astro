// Bottle Nexus (commerce) identifiers. The brand token is a public, client-side
// token — it ships to the browser by design in the vendor's own snippets.
export const BN_TOKEN = "395946b6-68ca-11f0-9f57-0242ac110002";

// Product 7652 = "Estrato Indigo Agave Spirit 750ml". Multi-bottle
// options add this same product at quantity 3 / 6, so there is no bulk pricing.
export const BN_PRODUCT_ID = 7652;

// THE ONE PLACE TO CHANGE THE PRICE. Price per 750 ml bottle, flat — no bulk discount.
// Every page, component and the batch calculator reads from here (so does the pair total below).
// Keep it in step with the price in the Bottle Nexus cart. The emails in site/emails/ are
// static HTML and are NOT driven by this; update them by hand when the price changes.
export const BOTTLE_PRICE = 17.3;

// Money as a display string, always two decimals ("17.30", "34.60").
export const money = (n: number) => n.toFixed(2);
export const BOTTLE_PRICE_STR = money(BOTTLE_PRICE);

// Bottle Nexus online checkout needs a $29.99 merchandise minimum, so the house-pour page sells a
// two-bottle pair instead of a single bottle.
export const CART_MINIMUM = 29.99;
export const PAIR_QTY = 2;
export const PAIR_PRICE_STR = money(BOTTLE_PRICE * PAIR_QTY);
