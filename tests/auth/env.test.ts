import { afterEach, describe, expect, it, vi } from "vitest";
import { getAppSiteUrl } from "@/lib/supabase/env";

describe("getAppSiteUrl", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("accepts a configured HTTPS origin", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://site.example.test");

    expect(getAppSiteUrl()).toBe("https://site.example.test");
  });

  it("allows HTTP only for local development origins", () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "http://localhost:3000");

    expect(getAppSiteUrl()).toBe("http://localhost:3000");
  });

  it.each([
    "http://site.example.test",
    "https://site.example.test/path",
    "https://user:password@site.example.test",
    "not-an-origin",
  ])("rejects an unsafe or malformed origin: %s", (siteUrl) => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", siteUrl);

    expect(() => getAppSiteUrl()).toThrow();
  });
});
