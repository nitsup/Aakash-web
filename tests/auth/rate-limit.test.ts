import { beforeEach, describe, expect, it, vi } from "vitest";

const { evalMock } = vi.hoisted(() => ({
  evalMock: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@upstash/redis", () => ({
  Redis: class {
    eval = evalMock;
  },
}));

describe("Upstash distributed rate limiter", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.clearAllMocks();
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://redis.example.test");
    vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "redis-token");
    vi.stubEnv("AUTH_RATE_LIMIT_HMAC_KEY", "h".repeat(40));
    vi.stubEnv("VERCEL_ENV", "test");
    evalMock.mockResolvedValue([1, 0]);
  });

  it("reserves login capacity in one atomic multi-key Lua operation", async () => {
    const limiter = await import("@/lib/auth/rate-limit");
    const email = "aakash+news@example.test";
    const ip = "203.0.113.12";

    const result = await limiter.reservePasswordLogin(email, ip);

    expect(result.allowed).toBe(true);
    expect(evalMock).toHaveBeenCalledTimes(1);
    const [script, keys, args] = evalMock.mock.calls[0];
    expect(keys).toHaveLength(6);
    expect(script).toContain("ZCARD");
    expect(script).toContain("ZADD");
    expect(keys.join(" ")).not.toContain(email);
    expect(keys.join(" ")).not.toContain(ip);
    expect(JSON.stringify(args)).not.toContain(email);
    expect(JSON.stringify(args)).not.toContain(ip);
  });

  it("finalizes failures and clears the pair counter after successful login", async () => {
    const limiter = await import("@/lib/auth/rate-limit");

    await limiter.finishPasswordLogin(
      "person@example.test",
      "203.0.113.4",
      "attempt-id",
      "failed",
    );
    const [failureScript, failureKeys, failureArgs] = evalMock.mock.calls[0];
    expect(failureKeys).toHaveLength(6);
    expect(failureScript).toContain("cooldown");
    expect(failureArgs).toContain("failed");

    await limiter.finishPasswordLogin(
      "person@example.test",
      "203.0.113.4",
      "attempt-id",
      "success",
    );
    const [successScript, , successArgs] = evalMock.mock.calls[1];
    expect(successScript).toContain('outcome == "success"');
    expect(successArgs).toContain("success");
  });

  it("applies endpoint limits atomically and pseudonymizes identifiers", async () => {
    const limiter = await import("@/lib/auth/rate-limit");

    const result = await limiter.checkEndpointRateLimit(
      "recovery",
      "person@example.test",
      "198.51.100.9",
    );

    expect(result.allowed).toBe(true);
    expect(evalMock).toHaveBeenCalledTimes(1);
    const [script, keys] = evalMock.mock.calls[0];
    expect(keys).toHaveLength(2);
    expect(script).toContain("ZREMRANGEBYSCORE");
    expect(keys.join(" ")).not.toContain("person@example.test");
    expect(keys.join(" ")).not.toContain("198.51.100.9");
  });

  it("isolates email/IP pairs while sharing only the IP spray bucket", async () => {
    const limiter = await import("@/lib/auth/rate-limit");

    await limiter.reservePasswordLogin("first@example.test", "203.0.113.8");
    await limiter.reservePasswordLogin("second@example.test", "203.0.113.8");
    const firstKeys = evalMock.mock.calls[0][1] as string[];
    const secondKeys = evalMock.mock.calls[1][1] as string[];

    expect(firstKeys[0]).not.toBe(secondKeys[0]);
    expect(firstKeys[3]).toBe(secondKeys[3]);
    expect(firstKeys[5]).toBe(secondKeys[5]);

    await limiter.reservePasswordLogin("second@example.test", "203.0.113.9");
    const otherIpKeys = evalMock.mock.calls[2][1] as string[];
    expect(secondKeys[0]).not.toBe(otherIpKeys[0]);
    expect(secondKeys[3]).not.toBe(otherIpKeys[3]);
  });

  it("uses distinct approved limits for signup, recovery, and password updates", async () => {
    const limiter = await import("@/lib/auth/rate-limit");
    const now = 1_800_000_000_000;

    await limiter.checkEndpointRateLimit(
      "signup",
      "person@example.test",
      "203.0.113.2",
      now,
    );
    await limiter.checkEndpointRateLimit(
      "recovery",
      "person@example.test",
      "203.0.113.2",
      now,
    );
    await limiter.checkEndpointRateLimit(
      "password-update",
      "verified-user",
      "203.0.113.2",
      now,
    );
    await limiter.checkEndpointRateLimit(
      "oauth",
      "203.0.113.2",
      "203.0.113.2",
      now,
    );

    expect(evalMock.mock.calls[0][2]).toEqual([
      now,
      60 * 60 * 1000,
      5,
      20,
      expect.any(String),
    ]);
    expect(evalMock.mock.calls[1][2]).toEqual([
      now,
      60 * 60 * 1000,
      3,
      10,
      expect.any(String),
    ]);
    expect(evalMock.mock.calls[2][2]).toEqual([
      now,
      60 * 60 * 1000,
      5,
      10,
      expect.any(String),
    ]);
    expect(evalMock.mock.calls[3][2]).toEqual([
      now,
      15 * 60 * 1000,
      10,
      30,
      expect.any(String),
    ]);
  });

  it("fails closed when Redis is missing or times out", async () => {
    const limiter = await import("@/lib/auth/rate-limit");
    vi.stubEnv("UPSTASH_REDIS_REST_URL", "");

    await expect(
      limiter.checkEndpointRateLimit(
        "signup",
        "person@example.test",
        "203.0.113.8",
      ),
    ).rejects.toBeInstanceOf(limiter.RateLimitUnavailable);
    expect(evalMock).not.toHaveBeenCalled();

    vi.stubEnv("UPSTASH_REDIS_REST_URL", "https://redis.example.test");
    evalMock.mockRejectedValueOnce(new Error("redis detail"));
    await expect(
      limiter.reservePasswordLogin(
        "person@example.test",
        "203.0.113.8",
      ),
    ).rejects.toBeInstanceOf(limiter.RateLimitUnavailable);
  });

  it("fails closed when any required Redis credential is missing or invalid", async () => {
    const limiter = await import("@/lib/auth/rate-limit");

    for (const [name, value] of [
      ["UPSTASH_REDIS_REST_URL", ""],
      ["UPSTASH_REDIS_REST_TOKEN", ""],
      ["AUTH_RATE_LIMIT_HMAC_KEY", "short"],
    ]) {
      vi.stubEnv(name, value);

      await expect(
        limiter.checkEndpointRateLimit(
          "signup",
          "person@example.test",
          "203.0.113.8",
        ),
      ).rejects.toBeInstanceOf(limiter.RateLimitUnavailable);
    }

    expect(evalMock).not.toHaveBeenCalled();
  });

  it("fails closed when failure finalization cannot reach Redis", async () => {
    const limiter = await import("@/lib/auth/rate-limit");
    evalMock.mockRejectedValueOnce(new Error("Redis unavailable"));

    await expect(
      limiter.finishPasswordLogin(
        "person@example.test",
        "203.0.113.8",
        "attempt-id",
        "failed",
      ),
    ).rejects.toBeInstanceOf(limiter.RateLimitUnavailable);
  });
});
