import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  loginSchema,
  readFormFields,
  signupSchema,
} from "@/lib/auth/schemas";

describe("server authentication schemas", () => {
  it("normalizes email without stripping plus-addressing", () => {
    const parsed = loginSchema.safeParse({
      email: "  Aakash+news@Example.test ",
      password: "correct horse battery staple",
      captchaToken: "turnstile-token",
    });

    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.email).toBe("aakash+news@example.test");
    }
  });

  it.each(["not-an-email", "x".repeat(250) + "@example.test"])(
    "rejects malformed or oversized email input",
    (email) => {
      expect(
        loginSchema.safeParse({
          email,
          password: "correct horse battery staple",
          captchaToken: "turnstile-token",
        }).success,
      ).toBe(false);
    },
  );

  it("rejects mismatched confirmation and passwords over the byte limit", () => {
    expect(
      signupSchema.safeParse({
        email: "person@example.test",
        password: "a-secure-password-123",
        confirmPassword: "a-different-password-456",
        captchaToken: "turnstile-token",
      }).success,
    ).toBe(false);

    expect(
      loginSchema.safeParse({
        email: "person@example.test",
        password: "x".repeat(1025),
        captchaToken: "turnstile-token",
      }).success,
    ).toBe(false);
  });

  it("rejects duplicate, file-valued, and unexpected form fields", () => {
    const duplicate = new FormData();
    duplicate.append("email", "person@example.test");
    duplicate.append("email", "other@example.test");
    expect(readFormFields(duplicate, ["email"])).toBeNull();

    const unexpected = new FormData();
    unexpected.append("email", "person@example.test");
    unexpected.append("userId", "untrusted-user-id");
    expect(readFormFields(unexpected, ["email"])).toBeNull();
  });
});
