
import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "../../../../lib/prisma";
import { createSession } from "../../../../lib/auth/session";
import {
  getClientIp,
  hashClientIp,
  checkLoginRateLimit,
  recordFailedLogin,
  clearLoginRateLimit,
} from "../../../../lib/auth/login-rate-limit";

const MAX_BODY_SIZE = 16 * 1024;

function jsonResponse(
  body: Record<string, unknown>,
  status: number,
  extraHeaders: Record<string, string> = {}
) {
  return NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store",
      ...extraHeaders,
    },
  });
}

export async function POST(request: Request) {
  const contentType = request.headers.get("content-type") ?? "";

  if (!contentType.toLowerCase().includes("application/json")) {
    return jsonResponse(
      { error: "نوع بيانات الطلب غير مدعوم." },
      415
    );
  }

  const contentLength = Number(
    request.headers.get("content-length") ?? "0"
  );

  if (
    Number.isFinite(contentLength) &&
    contentLength > MAX_BODY_SIZE
  ) {
    return jsonResponse(
      { error: "حجم الطلب أكبر من المسموح." },
      413
    );
  }

  let rawBody: string;

  try {
    rawBody = await request.text();
  } catch {
    return jsonResponse(
      { error: "تعذر قراءة بيانات الطلب." },
      400
    );
  }

  if (new TextEncoder().encode(rawBody).byteLength > MAX_BODY_SIZE) {
    return jsonResponse(
      { error: "حجم الطلب أكبر من المسموح." },
      413
    );
  }

  let body: unknown;

  try {
    body = JSON.parse(rawBody);
  } catch {
    return jsonResponse(
      { error: "بيانات الطلب غير صالحة." },
      400
    );
  }

  if (
    !body ||
    typeof body !== "object" ||
    Array.isArray(body)
  ) {
    return jsonResponse(
      { error: "بيانات الطلب غير صالحة." },
      400
    );
  }

  const data = body as Record<string, unknown>;

  if (
    typeof data.email !== "string" ||
    typeof data.password !== "string"
  ) {
    return jsonResponse(
      { error: "يرجى إدخال البريد وكلمة المرور." },
      400
    );
  }

  const email = data.email.trim().toLowerCase();
  const password = data.password;

  if (
    !email ||
    email.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    !password ||
    password.length > 256
  ) {
    return jsonResponse(
      { error: "يرجى التحقق من البريد وكلمة المرور." },
      400
    );
  }

  const rateLimitEnabled =
    process.env.LOGIN_RATE_LIMIT_ENABLED === "true";

  let ipHash: string | null = null;

  try {
    if (rateLimitEnabled) {
      const secret = process.env.RATE_LIMIT_SECRET;

      if (
        !secret ||
        secret.length < 32 ||
        secret.includes("استبدل_هنا")
      ) {
        console.error("Login rate limit secret is not configured.");

        return jsonResponse(
          { error: "إعدادات الحماية غير مكتملة." },
          503
        );
      }

      ipHash = hashClientIp(getClientIp(request));

      const limit = await checkLoginRateLimit(ipHash);

      if (limit.blocked) {
        return jsonResponse(
          {
            error:
              "تم إيقاف محاولات الدخول مؤقتاً. حاول بعد انتهاء مدة الحظر.",
          },
          429,
          {
            "Retry-After": String(limit.retryAfterSeconds),
          }
        );
      }
    }

    const user = await prisma.user.findUnique({
      where: { email },
      select: {
        id: true,
        email: true,
        passwordHash: true,
        role: true,
      },
    });

    if (
      !user ||
      user.role !== "ADMIN" ||
      !(await bcrypt.compare(password, user.passwordHash))
    ) {
      if (rateLimitEnabled && ipHash) {
        await recordFailedLogin(ipHash);
      }

      return jsonResponse(
        { error: "البريد أو كلمة المرور غير صحيحة." },
        401
      );
    }

    if (rateLimitEnabled && ipHash) {
      await clearLoginRateLimit(ipHash);
    }

    await createSession(user.id);

    return jsonResponse({ success: true }, 200);
  } catch (error) {
    console.error("Login error:", error);

    return jsonResponse(
      { error: "حدث خطأ أثناء تسجيل الدخول." },
      500
    );
  }
}
