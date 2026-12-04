export function getSupabasePublicConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !publishableKey) {
    throw new Error(
      "Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY to use Supabase.",
    );
  }

  return { url, publishableKey };
}

export function getAppSiteUrl() {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;

  if (!siteUrl) {
    throw new Error("Set NEXT_PUBLIC_SITE_URL to the canonical application origin.");
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(siteUrl);
  } catch {
    throw new Error("NEXT_PUBLIC_SITE_URL must be a valid origin.");
  }

  const isLocalDevelopment =
    process.env.NODE_ENV !== "production" &&
    (parsedUrl.hostname === "localhost" || parsedUrl.hostname === "127.0.0.1") &&
    parsedUrl.protocol === "http:";

  if (
    (!isLocalDevelopment && parsedUrl.protocol !== "https:") ||
    parsedUrl.username ||
    parsedUrl.password ||
    parsedUrl.pathname !== "/" ||
    parsedUrl.search ||
    parsedUrl.hash
  ) {
    throw new Error("NEXT_PUBLIC_SITE_URL must be an HTTPS origin without a path.");
  }

  return parsedUrl.origin;
}

export function getTurnstileSiteKey() {
  return process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
}
