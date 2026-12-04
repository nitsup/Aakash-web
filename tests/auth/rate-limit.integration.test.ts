import { randomUUID } from "node:crypto";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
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
  });
});
