// Cloudflare Pages middleware: send visitors in Mexico from "/" to the Spanish Mexico storefront at "/mx/".
//
// - Only the home page is redirected (public/_routes.json limits this function to "/" and "/api/*", so
//   every other request is served straight from the static files).
// - A visitor's explicit choice wins: the language switcher sets the cookie `estrato-market=us|mx`,
//   and when it is present we never redirect.
// - Anything that goes wrong falls through to the normal US page, so this can never take the site down.

export const decide = (country: string | null | undefined, cookie: string, pathname: string, method: string): boolean => {
  if (method !== "GET" || pathname !== "/") return false;
  if (country !== "MX") return false;
  const pref = /(?:^|;\s*)estrato-market=(us|mx)/.exec(cookie)?.[1];
  return pref !== "us";
};

export const onRequest = async (context: {
  request: Request & { cf?: { country?: string } };
  next: () => Promise<Response>;
}): Promise<Response> => {
  try {
    const { request } = context;
    const url = new URL(request.url);
    const country = request.cf?.country ?? request.headers.get("CF-IPCountry");
    if (decide(country, request.headers.get("Cookie") ?? "", url.pathname, request.method)) {
      return new Response(null, {
        status: 302,
        headers: { Location: `/mx/${url.search}`, "Cache-Control": "no-store", Vary: "Cookie" },
      });
    }
  } catch {
    /* fall through to the US page */
  }
  return context.next();
};
