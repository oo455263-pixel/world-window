
import { createHmac } from "node:crypto";
import { isIP } from "node:net";
import { prisma } from "../prisma";

const MAX_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60 * 1000;
const BLOCK_MS = 15 * 60 * 1000;

export function getClientIp(request: Request): string {
  // Vercel overwrites this header to prevent external IP spoofing.
  const forwardedFor = request.headers.get("x-forwarded-for");

  if (!forwardedFor) {
    throw new Error("Client IP header is missing");
  }

  const ip = forwardedFor.trim();

  // Vercel provides the client IP. Reject ambiguous or invalid values.
  if (!ip || ip.includes(",") || isIP(ip) === 0) {
    throw new Error("Client IP header is invalid");
  }

  return ip;
}

export function hashClientIp(ip: string): string {
  const secret = process.env.RATE_LIMIT_SECRET;

  if (!secret || secret.length < 32) {
    throw new Error("RATE_LIMIT_SECRET is missing or too short");
  }

  return createHmac("sha256", secret)
    .update(ip)
    .digest("hex");
}

export async function checkLoginRateLimit(ipHash: string) {
  const now = new Date();

  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`
      SELECT pg_advisory_xact_lock(
        hashtextextended(${ipHash}, 0)
      )
    `;

    const record = await tx.loginAttempt.findUnique({
      where: { ipHash },
    });

    if (!record) {
      return {
        blocked: false,
        retryAfterSeconds: 0,
      };
    }

    if (record.blockedUntil && record.blockedUntil > now) {
      return {
        blocked: true,
        retryAfterSeconds: Math.ceil(
          (record.blockedUntil.getTime() - now.getTime()) / 1000
        ),
      };
    }

    const windowExpired =
      now.getTime() - record.windowStartedAt.getTime() >= WINDOW_MS;

    const blockExpired =
      record.blockedUntil !== null &&
      record.blockedUntil <= now;

    if (windowExpired || blockExpired) {
      await tx.loginAttempt.update({
        where: { ipHash },
        data: {
          failedCount: 0,
          windowStartedAt: now,
          blockedUntil: null,
        },
      });
    }

    return {
      blocked: false,
      retryAfterSeconds: 0,
    };
  });
}

export async function recordFailedLogin(ipHash: string) {
  const now = new Date();

  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`
      SELECT pg_advisory_xact_lock(
        hashtextextended(${ipHash}, 0)
      )
    `;

    const record = await tx.loginAttempt.findUnique({
      where: { ipHash },
    });

    const windowExpired =
      !record ||
      now.getTime() - record.windowStartedAt.getTime() >= WINDOW_MS;

    const blockExpired =
      record?.blockedUntil !== null &&
      record?.blockedUntil !== undefined &&
      record.blockedUntil <= now;

    let failedCount: number;

    if (!record) {
      failedCount = 1;

      await tx.loginAttempt.create({
        data: {
          ipHash,
          failedCount,
          windowStartedAt: now,
        },
      });
    } else if (windowExpired || blockExpired) {
      failedCount = 1;

      await tx.loginAttempt.update({
        where: { ipHash },
        data: {
          failedCount,
          windowStartedAt: now,
          blockedUntil: null,
        },
      });
    } else {
      failedCount = record.failedCount + 1;

      await tx.loginAttempt.update({
        where: { ipHash },
        data: {
          failedCount,
          blockedUntil:
            failedCount >= MAX_ATTEMPTS
              ? new Date(now.getTime() + BLOCK_MS)
              : null,
        },
      });
    }

    return {
      blocked: failedCount >= MAX_ATTEMPTS,
      failedCount,
      retryAfterSeconds:
        failedCount >= MAX_ATTEMPTS
          ? BLOCK_MS / 1000
          : 0,
    };
  });
}

export async function clearLoginRateLimit(ipHash: string) {
  await prisma.loginAttempt.deleteMany({
    where: { ipHash },
  });
}
