// @vitest-environment jsdom

import { createBrowserClient } from "@supabase/ssr";
import { describe, expect, it } from "vitest";

describe("Supabase PKCE cookie persistence", () => {
  it("stores the verifier in a browser cookie before redirecting", async () => {
    const supabase = createBrowserClient(
      "https://pkce-test.supabase.co",
      "test-publishable-key",
    );

    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: "https://site.example.test/auth/callback?next=%2Fdashboard",
        skipBrowserRedirect: true,
      },
    });

    expect(error).toBeNull();
    expect(data.url).toContain("provider=google");
    const verifierCookie = document.cookie
      .split("; ")
      .find((cookie) => cookie.split("=")[0].endsWith("-code-verifier"));

    expect(verifierCookie).toBeDefined();
    expect(verifierCookie?.split("=")[1]).toBeTruthy();
  });
});
