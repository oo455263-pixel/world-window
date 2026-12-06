
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "../../../../lib/prisma";
import { requireAdmin } from "../../../../lib/auth/session";
import { validateRssUrl } from "../../../../lib/rss/security";

function jsonResponse(
  data: Record<string, unknown>,
  status = 200
) {
  return NextResponse.json(data, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

export async function POST(request: NextRequest) {
  try {
    await requireAdmin();

    if (
      !request.headers
        .get("content-type")
        ?.includes("application/json")
    ) {
      return jsonResponse(
        { error: "صيغة الطلب غير مدعومة." },
        415
      );
    }

    const contentLength = Number(
      request.headers.get("content-length") ?? "0"
    );

    if (
      Number.isFinite(contentLength) &&
      contentLength > 16_384
    ) {
      return jsonResponse(
        { error: "حجم الطلب أكبر من المسموح." },
        413
      );
    }

    const rawBody = await request.text();

    if (Buffer.byteLength(rawBody, "utf8") > 16_384) {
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
        { error: "بيانات الطلب غير صحيحة." },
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
    const name = data.name;
    const url = data.url;

    if (
      typeof name !== "string" ||
      name.trim().length < 2 ||
      name.trim().length > 100
    ) {
      return jsonResponse(
        { error: "اسم المصدر يجب أن يكون بين حرفين و100 حرف." },
        400
      );
    }

    if (
      typeof url !== "string" ||
      !url.trim() ||
      url.length > 2048
    ) {
      return jsonResponse(
        { error: "رابط RSS غير صالح." },
        400
      );
    }

    let validated;

    try {
      validated = await validateRssUrl(url.trim());
    } catch (error) {
      return jsonResponse(
        {
          error:
            error instanceof Error
              ? error.message
              : "تعذر التحقق من رابط المصدر.",
        },
        400
      );
    }

    const source = await prisma.source.create({
      data: {
        name: name.trim(),
        url: validated.url.toString(),
        type: "RSS",
        isActive: true,
      },
      select: {
        id: true,
        name: true,
        url: true,
        type: true,
        isActive: true,
        createdAt: true,
      },
    });

    return jsonResponse(
      {
        message: "تمت إضافة مصدر RSS بنجاح.",
        source,
      },
      201
    );
  } catch (error) {
    if (
      error &&
      typeof error === "object" &&
      "digest" in error &&
      typeof error.digest === "string" &&
      error.digest.startsWith("NEXT_REDIRECT")
    ) {
      throw error;
    }

    if (
      error &&
      typeof error === "object" &&
      "code" in error &&
      error.code === "P2002"
    ) {
      return jsonResponse(
        { error: "هذا المصدر مسجل مسبقاً." },
        409
      );
    }

    console.error("RSS source creation error:", error);

    return jsonResponse(
      { error: "تعذرت إضافة المصدر. حاول مرة أخرى." },
      500
    );
  }
}
