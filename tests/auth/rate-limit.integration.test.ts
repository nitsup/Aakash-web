import { randomUUID } from "node:crypto";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  checkEndpointRateLimit,
  finishPasswordLogin,
  reservePasswordLogin,
} from "@/lib/auth/rate-limit";

const enabled =
  process.env.RUN_UPSTASH_RATE_LIMIT_TESTS === "1" &&
  Boolean(
    process.env.UPSTASH_REDIS_REST_URL &&
      process.env.UPSTASH_REDIS_REST_TOKEN &&
      process.env.AUTH_RATE_LIMIT_HMAC_KEY,
  );

describe.skipIf(!enabled)("Upstash rate-limit concurrency integration", () => {
  it("admits only five concurrent pair attempts and expires the cooldown", async () => {
    const email = `rate-${randomUUID()}@example.test`;
    const ip = `198.51.${1 + Math.floor(Math.random() * 254)}.${1 + Math.floor(Math.random() * 254)}`;
    const now = Date.now();
    const results = await Promise.all(
      Array.from({ length: 20 }, () =>
        reservePasswordLogin(email, ip, now),
      ),
    );
    const admitted = results.filter((result) => result.allowed);

    expect(admitted).toHaveLength(5);
    await Promise.all(
      admitted.map((result) =>
        finishPasswordLogin(
          email,
          ip,
          result.reservationId,
          "failed",
          now,
        ),
      ),
    );

    await expect(reservePasswordLogin(email, ip, now + 19 * 60 * 1000)).resolves
      .toMatchObject({ allowed: false });

    const afterCooldown = await reservePasswordLogin(
      email,
      ip,
      now + 21 * 60 * 1000,
    );
    expect(afterCooldown.allowed).toBe(true);
    await finishPasswordLogin(
      email,
      ip,
      afterCooldown.reservationId,
      "neutral",
      now + 21 * 60 * 1000,
    );
  }, 20_000);

  it("clears the pair failure counter after a successful login", async () => {
    const email = `rate-success-${randomUUID()}@example.test`;
    const ip = `198.51.${1 + Math.floor(Math.random() * 254)}.${1 + Math.floor(Math.random() * 254)}`;
    const now = Date.now();
    const failures = await Promise.all(
      Array.from({ length: 4 }, () =>
        reservePasswordLogin(email, ip, now),
      ),
    );

    expect(failures.every((result) => result.allowed)).toBe(true);
    await Promise.all(
      failures.map((result) =>
        finishPasswordLogin(
          email,
          ip,
          result.reservationId,
          "failed",
          now,
        ),
      ),
    );

    const success = await reservePasswordLogin(email, ip, now);
    expect(success.allowed).toBe(true);
    await finishPasswordLogin(
      email,
      ip,
      success.reservationId,
      "success",
      now,
    );

    const afterSuccess = await Promise.all(
      Array.from({ length: 5 }, () =>
        reservePasswordLogin(email, ip, now),
      ),
    );
    const admitted = afterSuccess.filter((result) => result.allowed);
    expect(admitted).toHaveLength(5);

    await Promise.all(
      admitted.map((result) =>
        finishPasswordLogin(
          email,
          ip,
          result.reservationId,
          "neutral",
          now,
        ),
      ),
    );
  }, 20_000);

  it("enforces the independent IP spray limit across accounts", async () => {
    const ip = `198.51.${1 + Math.floor(Math.random() * 254)}.${1 + Math.floor(Math.random() * 254)}`;
    const now = Date.now();
    const emails = Array.from(
      { length: 30 },
      () => `spray-${randomUUID()}@example.test`,
    );
    const attempts = await Promise.all(
      emails.map((email) => reservePasswordLogin(email, ip, now)),
    );

    expect(attempts.every((result) => result.allowed)).toBe(true);
    await expect(
      reservePasswordLogin(`spray-${randomUUID()}@example.test`, ip, now),
    ).resolves.toMatchObject({ allowed: false });

    await Promise.all(
      attempts.map((result, index) =>
        finishPasswordLogin(
          emails[index],
          ip,
          result.reservationId,
          "failed",
          now,
        ),
      ),
    );
  }, 30_000);

  it("enforces the OAuth preflight limit under concurrent requests", async () => {
    const ip = `198.51.${1 + Math.floor(Math.random() * 254)}.${1 + Math.floor(Math.random() * 254)}`;
    const now = Date.now();
    const results = await Promise.all(
      Array.from({ length: 15 }, () =>
        checkEndpointRateLimit("oauth", ip, ip, now),
      ),
    );

    expect(results.filter((result) => result.allowed)).toHaveLength(10);
    await expect(
      checkEndpointRateLimit("oauth", ip, ip, now),
    ).resolves.toEqual({ allowed: false });
  }, 20_000);
});
