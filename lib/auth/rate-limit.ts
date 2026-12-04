import "server-only";

import { createHmac, randomUUID } from "node:crypto";
import { Redis } from "@upstash/redis";

const loginWindowMs = 15 * 60 * 1000;
const loginCooldownMs = 20 * 60 * 1000;
const loginPairLimit = 5;
const loginIpLimit = 30;

const endpointPolicies = {
  signup: { windowMs: 60 * 60 * 1000, subjectLimit: 5, ipLimit: 20 },
  recovery: { windowMs: 60 * 60 * 1000, subjectLimit: 3, ipLimit: 10 },
  oauth: {
    windowMs: 15 * 60 * 1000,
    subjectLimit: 10,
    ipLimit: 30,
  },
  "password-update": {
    windowMs: 60 * 60 * 1000,
    subjectLimit: 5,
    ipLimit: 10,
  },
} as const;

export type EndpointLimit = keyof typeof endpointPolicies;
export type LoginAttemptOutcome = "failed" | "success" | "neutral";

export class RateLimitUnavailable extends Error {
  constructor() {
    super("The distributed rate limiter is unavailable.");
    this.name = "RateLimitUnavailable";
  }
}

const reserveLoginScript = `
local now = tonumber(ARGV[1])
local window = tonumber(ARGV[2])
local pairLimit = tonumber(ARGV[3])
local ipLimit = tonumber(ARGV[4])
local token = ARGV[5]

local function cooldownRemaining(key)
  local untilAt = redis.call("GET", key)
  if untilAt and tonumber(untilAt) > now then
    return tonumber(untilAt) - now
  end
  if untilAt then
    redis.call("DEL", key)
  end
  return 0
end

local pairCooldown = cooldownRemaining(KEYS[3])
local ipCooldown = cooldownRemaining(KEYS[6])
if pairCooldown > 0 or ipCooldown > 0 then
  return {0, math.max(pairCooldown, ipCooldown)}
end

if redis.call("ZSCORE", KEYS[2], token) then
  return {1, 0}
end

local cutoff = now - window
for _, key in ipairs({KEYS[1], KEYS[2], KEYS[4], KEYS[5]}) do
  redis.call("ZREMRANGEBYSCORE", key, "-inf", cutoff)
end

local pairCount = redis.call("ZCARD", KEYS[1]) + redis.call("ZCARD", KEYS[2])
local ipCount = redis.call("ZCARD", KEYS[4]) + redis.call("ZCARD", KEYS[5])
if pairCount >= pairLimit or ipCount >= ipLimit then
  return {0, 0}
end

redis.call("ZADD", KEYS[2], now, token)
redis.call("ZADD", KEYS[5], now, token)
redis.call("PEXPIRE", KEYS[1], window)
redis.call("PEXPIRE", KEYS[2], window)
redis.call("PEXPIRE", KEYS[4], window)
redis.call("PEXPIRE", KEYS[5], window)
return {1, 0}
`;

const finishLoginScript = `
local now = tonumber(ARGV[1])
local window = tonumber(ARGV[2])
local pairLimit = tonumber(ARGV[3])
local ipLimit = tonumber(ARGV[4])
local cooldown = tonumber(ARGV[5])
local token = ARGV[6]
local outcome = ARGV[7]

redis.call("ZREM", KEYS[2], token)
redis.call("ZREM", KEYS[5], token)

if outcome == "success" then
  redis.call("DEL", KEYS[1])
  return 1
end

if outcome ~= "failed" then
  return 1
end

local cutoff = now - window
redis.call("ZREMRANGEBYSCORE", KEYS[1], "-inf", cutoff)
redis.call("ZREMRANGEBYSCORE", KEYS[4], "-inf", cutoff)
redis.call("ZADD", KEYS[1], now, token)
redis.call("ZADD", KEYS[4], now, token)
redis.call("PEXPIRE", KEYS[1], window)
redis.call("PEXPIRE", KEYS[4], window)

if redis.call("ZCARD", KEYS[1]) >= pairLimit and not redis.call("GET", KEYS[3]) then
  redis.call("SET", KEYS[3], now + cooldown, "PX", cooldown)
end
if redis.call("ZCARD", KEYS[4]) >= ipLimit and not redis.call("GET", KEYS[6]) then
  redis.call("SET", KEYS[6], now + cooldown, "PX", cooldown)
end
return 1
`;

const endpointLimitScript = `
local now = tonumber(ARGV[1])
local window = tonumber(ARGV[2])
local subjectLimit = tonumber(ARGV[3])
local ipLimit = tonumber(ARGV[4])
local token = ARGV[5]
local cutoff = now - window

if redis.call("ZSCORE", KEYS[1], token) then
  return 1
end

redis.call("ZREMRANGEBYSCORE", KEYS[1], "-inf", cutoff)
redis.call("ZREMRANGEBYSCORE", KEYS[2], "-inf", cutoff)
if redis.call("ZCARD", KEYS[1]) >= subjectLimit or redis.call("ZCARD", KEYS[2]) >= ipLimit then
  return 0
end

redis.call("ZADD", KEYS[1], now, token)
redis.call("ZADD", KEYS[2], now, token)
redis.call("PEXPIRE", KEYS[1], window)
redis.call("PEXPIRE", KEYS[2], window)
return 1
`;

let redisClient: Redis | undefined;

function getRedisClient() {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  const hmacKey = process.env.AUTH_RATE_LIMIT_HMAC_KEY;

  if (
    !url ||
    !token ||
    !hmacKey ||
    Buffer.byteLength(hmacKey, "utf8") < 32
  ) {
    throw new RateLimitUnavailable();
  }

  if (!redisClient) {
    try {
      redisClient = new Redis({ url, token });
    } catch {
      throw new RateLimitUnavailable();
    }
  }

  return redisClient;
}

function identifierHash(kind: string, value: string) {
  const key = process.env.AUTH_RATE_LIMIT_HMAC_KEY;
  if (!key || Buffer.byteLength(key, "utf8") < 32) {
    throw new RateLimitUnavailable();
  }

  return createHmac("sha256", key)
    .update(`${kind}\0${value}`, "utf8")
    .digest("hex");
}

function keyPrefix() {
  const deployment =
    process.env.VERCEL_ENV ??
    (process.env.NODE_ENV === "production" ? "production" : "development");
  return `aakash-auth:v1:${deployment}`;
}

function emailPairKeys(email: string, ip: string) {
  const normalizedEmail = email.trim().normalize("NFC").toLowerCase();
  const emailHash = identifierHash("email", normalizedEmail);
  const ipHash = identifierHash("ip", ip);
  const prefix = keyPrefix();

  return {
    pairHash: `${emailHash}:${ipHash}`,
    ipHash,
    prefix,
  };
}

function parseAllowedResult(result: unknown) {
  if (!Array.isArray(result) && typeof result !== "number") {
    throw new RateLimitUnavailable();
  }

  const allowed =
    typeof result === "number"
      ? result === 1
      : Number(result[0]) === 1;
  return allowed;
}

export async function reservePasswordLogin(
  email: string,
  ip: string,
  nowMs = Date.now(),
) {
  const { pairHash, ipHash, prefix } = emailPairKeys(email, ip);
  const token = randomUUID();
  const keys = [
    `${prefix}:login:pair:${pairHash}:failures`,
    `${prefix}:login:pair:${pairHash}:pending`,
    `${prefix}:login:pair:${pairHash}:cooldown`,
    `${prefix}:login:ip:${ipHash}:failures`,
    `${prefix}:login:ip:${ipHash}:pending`,
    `${prefix}:login:ip:${ipHash}:cooldown`,
  ];

  try {
    const result = await getRedisClient().eval(
      reserveLoginScript,
      keys,
      [nowMs, loginWindowMs, loginPairLimit, loginIpLimit, token],
    );

    return { allowed: parseAllowedResult(result), reservationId: token };
  } catch (error) {
    if (error instanceof RateLimitUnavailable) {
      throw error;
    }
    throw new RateLimitUnavailable();
  }
}

export async function finishPasswordLogin(
  email: string,
  ip: string,
  reservationId: string,
  outcome: LoginAttemptOutcome,
  nowMs = Date.now(),
) {
  const { pairHash, ipHash, prefix } = emailPairKeys(email, ip);
  const keys = [
    `${prefix}:login:pair:${pairHash}:failures`,
    `${prefix}:login:pair:${pairHash}:pending`,
    `${prefix}:login:pair:${pairHash}:cooldown`,
    `${prefix}:login:ip:${ipHash}:failures`,
    `${prefix}:login:ip:${ipHash}:pending`,
    `${prefix}:login:ip:${ipHash}:cooldown`,
  ];

  try {
    await getRedisClient().eval(
      finishLoginScript,
      keys,
      [
        nowMs,
        loginWindowMs,
        loginPairLimit,
        loginIpLimit,
        loginCooldownMs,
        reservationId,
        outcome,
      ],
    );
  } catch {
    throw new RateLimitUnavailable();
  }
}

export async function checkEndpointRateLimit(
  endpoint: EndpointLimit,
  subject: string,
  ip: string,
  nowMs = Date.now(),
) {
  const policy = endpointPolicies[endpoint];
  const prefix = keyPrefix();
  const subjectHash = identifierHash(endpoint, subject);
  const ipHash = identifierHash("ip", ip);
  const token = randomUUID();
  const keys = [
    `${prefix}:${endpoint}:subject:${subjectHash}`,
    `${prefix}:${endpoint}:ip:${ipHash}`,
  ];

  try {
    const result = await getRedisClient().eval(
      endpointLimitScript,
      keys,
      [nowMs, policy.windowMs, policy.subjectLimit, policy.ipLimit, token],
    );
    return { allowed: parseAllowedResult(result) };
  } catch (error) {
    if (error instanceof RateLimitUnavailable) {
      throw error;
    }
    throw new RateLimitUnavailable();
  }
}
