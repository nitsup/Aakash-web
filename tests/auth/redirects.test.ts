import { describe, expect, it } from "vitest";
import { safeRedirectPath } from "@/lib/auth/redirects";

describe("safeRedirectPath", () => {
  it("allows only configured same-site destinations", () => {
    expect(safeRedirectPath("/account")).toBe("/account");
    expect(
      safeRedirectPath("/dashboard", ["/account", "/dashboard"], "/dashboard"),
    ).toBe("/dashboard");
    expect(
      safeRedirectPath("/reset-password", ["/reset-password"], "/account"),
    ).toBe("/reset-password");
  });

  it.each([
    "https://attacker.example",
    "//attacker.example",
    "/\\attacker.example",
    "/account?next=https://attacker.example",
    "/account#external",
    "/dashboard?next=https://attacker.example",
    "/%2f%2fattacker.example",
    "/%ZZ",
    "/missing",
    "",
  ])("rejects unsafe or unrecognized destination %s", (candidate) => {
    expect(safeRedirectPath(candidate)).toBe("/account");
  });

  it("uses the supplied fixed fallback when a destination is not allowed", () => {
    expect(
      safeRedirectPath("/account", ["/reset-password"], "/reset-password"),
    ).toBe("/reset-password");
  });
});
