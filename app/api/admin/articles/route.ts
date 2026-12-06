
import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { isIP } from "node:net";
import { prisma } from "../../../../lib/prisma";
import { requireAdmin } from "../../../../lib/auth/session";

function jsonResponse(
  data: Record<string, unknown>,
  status = 200
) {
  return NextResponse.json(data, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

function validateImageUrl(value: string): string {
  let url: URL;

  try {
    url = new URL(value.trim());
  } catch {
    throw new Error("رابط الصورة غير صالح.");
  }

  const hostname = url.hostname
    .toLowerCase()
    .replace(/\.$/, "")
    .replace(/^\[|\]$/g, "");

  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    (url.port && url.port !== "443") ||
    !hostname ||
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal") ||
    isIP(hostname) !== 0
  ) {
    throw new Error("يجب إدخال رابط صورة HTTPS عام وصالح.");
  }

  return url.toString();
}

function validateOriginalUrl(value: string): string {
  let url: URL;

  try {
    url = new URL(value.trim());
  } catch {
    throw new Error("رابط المصدر الأصلي غير صالح.");
  }

  if (
    !["https:", "http:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    !url.hostname ||
    url.hostname === "localhost" ||
    url.hostname.endsWith(".local")
  ) {
    throw new Error("رابط المصدر الأصلي غير صالح.");
  }

  return url.toString();
}

export async function POST(request: NextRequest) {
  try {
    const session = await requireAdmin();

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
      contentLength > 512_000
    ) {
      return jsonResponse(
        { error: "حجم الطلب أكبر من المسموح." },
        413
      );
    }

    const rawBody = await request.text();

    if (Buffer.byteLength(rawBody, "utf8") > 512_000) {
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

    const {
      title,
      content,
      summary,
      subtitle,
      editorialData,
      categoryId,
      regionId,
      imageUrl,
      seoTitle,
      seoDescription,
      keywords,
      originalUrl,
      originalTitle,
    } = data;

    if (
      typeof title !== "string" ||
      title.trim().length < 3 ||
      title.trim().length > 250 ||
      typeof content !== "string" ||
      content.trim().length < 10 ||
      content.length > 100_000 ||
      typeof categoryId !== "string" ||
      !categoryId.trim() ||
      categoryId.trim().length > 128
    ) {
      return jsonResponse(
        { error: "تحقق من العنوان والمحتوى والقسم." },
        400
      );
    }

    if (
      summary !== undefined &&
      summary !== null &&
      (
        typeof summary !== "string" ||
        summary.trim().length > 2000
      )
    ) {
      return jsonResponse(
        { error: "الملخص غير صالح." },
        400
      );
    }

    if (
      subtitle !== undefined &&
      subtitle !== null &&
      (
        typeof subtitle !== "string" ||
        subtitle.trim().length > 500
      )
    ) {
      return jsonResponse(
        { error: "العنوان الفرعي غير صالح." },
        400
      );
    }

    let cleanEditorialData: any = null;

    if (editorialData !== undefined && editorialData !== null) {
      if (
        typeof editorialData !== "object" ||
        Array.isArray(editorialData)
      ) {
        return jsonResponse(
          { error: "بيانات الملف الصحفي غير صالحة." },
          400
        );
      }

      const editorial = editorialData as Record<string, unknown>;
      const allowedKeys = [
        "research",
        "sources",
        "researchFallback",
        "factChecks",
        "unresolvedPoints",
        "confidenceNotes",
      ];

      if (
        Object.keys(editorial).some((key) => !allowedKeys.includes(key))
      ) {
        return jsonResponse(
          { error: "تحتوي البيانات الصحفية على حقول غير مسموحة." },
          400
        );
      }

      if (
        editorial.research !== undefined &&
        (
          typeof editorial.research !== "string" ||
          editorial.research.length > 30000
        )
      ) {
        return jsonResponse(
          { error: "بيانات البحث الصحفي غير صالحة." },
          400
        );
      }

      if (
        editorial.researchFallback !== undefined &&
        typeof editorial.researchFallback !== "boolean"
      ) {
        return jsonResponse(
          { error: "حالة البحث الاحتياطي غير صالحة." },
          400
        );
      }

      if (
        editorial.sources !== undefined &&
        (
          !Array.isArray(editorial.sources) ||
          editorial.sources.length > 30 ||
          editorial.sources.some((source) => {
            if (
              !source ||
              typeof source !== "object" ||
              Array.isArray(source)
            ) return true;

            const item = source as Record<string, unknown>;

            return (
              typeof item.title !== "string" ||
              item.title.length > 500 ||
              typeof item.url !== "string" ||
              item.url.length > 2000 ||
              typeof item.citedText !== "string" ||
              item.citedText.length > 4000 ||
              Object.keys(item).some(
                (key) => !["title", "url", "citedText"].includes(key)
              )
            );
          })
        )
      ) {
        return jsonResponse(
          { error: "قائمة المصادر الصحفية غير صالحة." },
          400
        );
      }

      for (const key of [
        "factChecks",
        "unresolvedPoints",
        "confidenceNotes",
      ]) {
        const value = editorial[key];

        if (
          value !== undefined &&
          (
            !Array.isArray(value) ||
            value.length > 30 ||
            value.some(
              (item) => typeof item !== "string" || item.length > 2000
            )
          )
        ) {
          return jsonResponse(
            { error: "قائمة التحقق الصحفي غير صالحة." },
            400
          );
        }
      }

      if (Buffer.byteLength(JSON.stringify(editorial), "utf8") > 180_000) {
        return jsonResponse(
          { error: "حجم الملف الصحفي أكبر من المسموح." },
          413
        );
      }

      const cleanEditorial: Record<string, unknown> = {};

      if (typeof editorial.research === "string") {
        cleanEditorial.research = editorial.research.trim();
      }

      if (Array.isArray(editorial.sources)) {
        cleanEditorial.sources = editorial.sources.map((source) => {
          const item = source as Record<string, string>;
          return {
            title: item.title.trim(),
            url: item.url.trim(),
            citedText: item.citedText.trim(),
          };
        });
      }

      if (typeof editorial.researchFallback === "boolean") {
        cleanEditorial.researchFallback = editorial.researchFallback;
      }

      for (const key of [
        "factChecks",
        "unresolvedPoints",
        "confidenceNotes",
      ]) {
        const value = editorial[key];
        if (Array.isArray(value)) {
          cleanEditorial[key] = value.map(
            (item) => (item as string).trim()
          );
        }
      }

      cleanEditorialData = JSON.parse(JSON.stringify(cleanEditorial));
    }

    if (
      seoTitle !== undefined &&
      seoTitle !== null &&
      (
        typeof seoTitle !== "string" ||
        seoTitle.trim().length > 250
      )
    ) {
      return jsonResponse(
        { error: "عنوان SEO غير صالح." },
        400
      );
    }

    if (
      seoDescription !== undefined &&
      seoDescription !== null &&
      (
        typeof seoDescription !== "string" ||
        seoDescription.trim().length > 500
      )
    ) {
      return jsonResponse(
        { error: "وصف SEO غير صالح." },
        400
      );
    }

    let cleanKeywords: string[] = [];

    if (keywords !== undefined && keywords !== null) {
      if (
        !Array.isArray(keywords) ||
        keywords.length > 30 ||
        keywords.some(
          (keyword) =>
            typeof keyword !== "string" ||
            keyword.trim().length > 80
        )
      ) {
        return jsonResponse(
          { error: "الكلمات المفتاحية غير صالحة." },
          400
        );
      }

      cleanKeywords = [
        ...new Set(
          keywords
            .map((keyword: string) => keyword.trim())
            .filter(Boolean)
        ),
      ];
    }

    let cleanRegionId: string | null = null;

    if (
      regionId !== undefined &&
      regionId !== null &&
      regionId !== ""
    ) {
      if (
        typeof regionId !== "string" ||
        !regionId.trim() ||
        regionId.trim().length > 128
      ) {
        return jsonResponse(
          { error: "المنطقة الجغرافية غير صالحة." },
          400
        );
      }

      cleanRegionId = regionId.trim();
    }

    let cleanImageUrl: string | null = null;

    if (
      imageUrl !== undefined &&
      imageUrl !== null &&
      imageUrl !== ""
    ) {
      if (
        typeof imageUrl !== "string" ||
        imageUrl.length > 2048
      ) {
        return jsonResponse(
          { error: "رابط الصورة غير صالح." },
          400
        );
      }

      try {
        cleanImageUrl = validateImageUrl(imageUrl);
      } catch (error) {
        return jsonResponse(
          {
            error:
              error instanceof Error
                ? error.message
                : "رابط الصورة غير صالح.",
          },
          400
        );
      }
    }

    let cleanOriginalUrl: string | null = null;

    if (
      originalUrl !== undefined &&
      originalUrl !== null &&
      originalUrl !== ""
    ) {
      if (
        typeof originalUrl !== "string" ||
        originalUrl.length > 2048
      ) {
        return jsonResponse(
          { error: "رابط المصدر الأصلي غير صالح." },
          400
        );
      }

      try {
        cleanOriginalUrl =
          validateOriginalUrl(originalUrl);
      } catch (error) {
        return jsonResponse(
          {
            error:
              error instanceof Error
                ? error.message
                : "رابط المصدر الأصلي غير صالح.",
          },
          400
        );
      }
    }

    if (
      originalTitle !== undefined &&
      originalTitle !== null &&
      (
        typeof originalTitle !== "string" ||
        originalTitle.trim().length > 500
      )
    ) {
      return jsonResponse(
        { error: "عنوان المصدر الأصلي غير صالح." },
        400
      );
    }

    const category = await prisma.category.findFirst({
      where: {
        id: categoryId.trim(),
        isActive: true,
      },
      select: { id: true },
    });

    if (!category) {
      return jsonResponse(
        { error: "القسم المحدد غير موجود أو غير مفعّل." },
        400
      );
    }

    if (cleanRegionId) {
      const region = await prisma.region.findFirst({
        where: {
          id: cleanRegionId,
          isActive: true,
        },
        select: { id: true },
      });

      if (!region) {
        return jsonResponse(
          {
            error:
              "المنطقة المحددة غير موجودة أو غير مفعّلة.",
          },
          400
        );
      }

      cleanRegionId = region.id;
    }

    const slug = `article-${randomUUID()}`;

    const article = await prisma.article.create({
      data: {
        title: title.trim(),
        slug,
        content: content.trim(),

        summary:
          typeof summary === "string" && summary.trim()
            ? summary.trim()
            : null,

        subtitle:
          typeof subtitle === "string" && subtitle.trim()
            ? subtitle.trim()
            : null,

        imageUrl: cleanImageUrl,

        seoTitle:
          typeof seoTitle === "string" &&
          seoTitle.trim()
            ? seoTitle.trim()
            : null,

        seoDescription:
          typeof seoDescription === "string" &&
          seoDescription.trim()
            ? seoDescription.trim()
            : null,

        keywords: cleanKeywords,

        editorialData: cleanEditorialData,

        originalUrl: cleanOriginalUrl,

        originalTitle:
          typeof originalTitle === "string" &&
          originalTitle.trim()
            ? originalTitle.trim()
            : null,

        status: "DRAFT",
        authorId: session.userId,
        categoryId: category.id,
        regionId: cleanRegionId,
      },

      select: {
        id: true,
        title: true,
        slug: true,
        status: true,
        summary: true,
        subtitle: true,
        editorialData: true,
        seoTitle: true,
        seoDescription: true,
        keywords: true,
        originalUrl: true,
        originalTitle: true,
        categoryId: true,
        regionId: true,
        createdAt: true,
      },
    });

    return jsonResponse(
      {
        message: "تم حفظ الخبر كمسودة بنجاح.",
        article,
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

    console.error("Article creation error:", error);

    return jsonResponse(
      { error: process.env.NODE_ENV === "development" && error instanceof Error ? `${error.name}: ${error.message}` : "تعذر حفظ الخبر. حاول مرة أخرى." },
      500
    );
  }
}
