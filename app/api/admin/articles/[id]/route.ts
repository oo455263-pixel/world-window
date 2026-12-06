
import { NextRequest, NextResponse } from "next/server";
import { isIP } from "node:net";
import { prisma } from "../../../../../lib/prisma";
import { requireAdmin } from "../../../../../lib/auth/session";

type RouteContext = {
  params: Promise<{ id: string }>;
};

function jsonResponse(
  data: Record<string, unknown>,
  status = 200
) {
  return NextResponse.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store",
    },
  });
}

function validateImageUrl(value: string): string {
  const cleanValue = value.trim();

  if (/^\/uploads\/(?:posters\/)?[a-f0-9-]{36}\.webp$/i.test(cleanValue)) {
    return cleanValue;
  }

  let url: URL;

  try {
    url = new URL(cleanValue);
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

export async function PATCH(
  request: NextRequest,
  { params }: RouteContext
) {
  try {
    await requireAdmin();

    const { id } = await params;

    if (!id || id.length > 128) {
      return jsonResponse(
        { error: "معرّف الخبر غير صالح." },
        400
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

    if (rawBody.length > 512_000) {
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
        { error: "بيانات الطلب ليست بصيغة JSON صحيحة." },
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
      summary,
      content,
      categoryId,
      imageUrl,
      regionId,
      seoTitle,
      seoDescription,
      keywords,
    } = data;

    if (
      typeof title !== "string" ||
      title.trim().length < 3 ||
      title.trim().length > 250 ||
      typeof content !== "string" ||
      content.trim().length < 10 ||
      content.length > 100_000 ||
      typeof categoryId !== "string" ||
      categoryId.trim().length === 0 ||
      categoryId.trim().length > 128
    ) {
      return jsonResponse(
        {
          error: "يرجى التحقق من العنوان والمحتوى والتصنيف.",
        },
        400
      );
    }

    const cleanCategoryId = categoryId.trim();

    if (
      summary !== undefined &&
      summary !== null &&
      (
        typeof summary !== "string" ||
        summary.trim().length > 2000
      )
    ) {
      return jsonResponse(
        { error: "الملخص غير صالح أو طويل جداً." },
        400
      );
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
        { error: "عنوان SEO غير صالح أو طويل جداً." },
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
        { error: "وصف SEO غير صالح أو طويل جداً." },
        400
      );
    }

    if (
      keywords !== undefined &&
      (
        !Array.isArray(keywords) ||
        keywords.length > 20 ||
        keywords.some(
          (keyword) =>
            typeof keyword !== "string" ||
            keyword.trim().length === 0 ||
            keyword.trim().length > 80
        )
      )
    ) {
      return jsonResponse(
        { error: "الكلمات المفتاحية غير صالحة." },
        400
      );
    }

    const existingArticle = await prisma.article.findUnique({
      where: { id },
      select: {
        id: true,
        categoryId: true,
        regionId: true,
      },
    });

    if (!existingArticle) {
      return jsonResponse(
        { error: "الخبر غير موجود." },
        404
      );
    }

    const category = await prisma.category.findUnique({
      where: { id: cleanCategoryId },
      select: {
        id: true,
        isActive: true,
      },
    });

    if (!category) {
      return jsonResponse(
        { error: "التصنيف المحدد غير موجود." },
        400
      );
    }

    if (
      !category.isActive &&
      category.id !== existingArticle.categoryId
    ) {
      return jsonResponse(
        { error: "لا يمكن إسناد خبر إلى تصنيف غير مفعّل." },
        400
      );
    }

    let cleanImageUrl: string | null | undefined;
    let cleanMediaAssetId: string | null | undefined;

    if (imageUrl !== undefined) {
      if (imageUrl === null || imageUrl === "") {
        cleanImageUrl = null;
        cleanMediaAssetId = null;
      } else {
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

        const mediaAsset = await prisma.mediaAsset.findUnique({
          where: {
            imageUrl: cleanImageUrl,
          },
          select: {
            id: true,
            imageUrl: true,
          },
        });

        const isLocalUpload = cleanImageUrl.startsWith("/uploads/");

        if (isLocalUpload && !mediaAsset) {
          return jsonResponse(
            {
              error: "لم يتم العثور على سجل الصورة في مكتبة الوسائط. أعد رفع الصورة.",
            },
            400
          );
        }

        cleanMediaAssetId = mediaAsset?.id ?? null;
      }
    }

    let cleanRegionId: string | null | undefined;

    if (regionId !== undefined) {
      if (regionId === null || regionId === "") {
        cleanRegionId = null;
      } else {
        if (
          typeof regionId !== "string" ||
          regionId.trim().length === 0 ||
          regionId.trim().length > 128
        ) {
          return jsonResponse(
            { error: "المنطقة الجغرافية المحددة غير صالحة." },
            400
          );
        }

        cleanRegionId = regionId.trim();

        const region = await prisma.region.findUnique({
          where: { id: cleanRegionId },
          select: {
            id: true,
            isActive: true,
          },
        });

        if (
          !region ||
          (
            !region.isActive &&
            region.id !== existingArticle.regionId
          )
        ) {
          return jsonResponse(
            { error: "المنطقة الجغرافية غير موجودة أو غير مفعّلة." },
            400
          );
        }
      }
    }

    const updateData = {
      title: title.trim(),
      content: content.trim(),
      categoryId: cleanCategoryId,

      ...(summary !== undefined
        ? {
            summary:
              typeof summary === "string" && summary.trim()
                ? summary.trim()
                : null,
          }
        : {}),

      ...(seoTitle !== undefined
        ? {
            seoTitle:
              typeof seoTitle === "string" && seoTitle.trim()
                ? seoTitle.trim()
                : null,
          }
        : {}),

      ...(seoDescription !== undefined
        ? {
            seoDescription:
              typeof seoDescription === "string" &&
              seoDescription.trim()
                ? seoDescription.trim()
                : null,
          }
        : {}),

      ...(keywords !== undefined
        ? {
            keywords: keywords.map(
              (keyword: string) => keyword.trim()
            ),
          }
        : {}),

      ...(cleanImageUrl !== undefined
        ? {
            imageUrl: cleanImageUrl,
            mediaAssetId: cleanMediaAssetId,
          }
        : {}),

      ...(cleanRegionId !== undefined
        ? { regionId: cleanRegionId }
        : {}),
    };

    const article = await prisma.article.update({
      where: { id },
      data: updateData,
      select: {
        id: true,
        title: true,
        summary: true,
        imageUrl: true,
        mediaAssetId: true,
        seoTitle: true,
        seoDescription: true,
        keywords: true,
        status: true,
        regionId: true,
        updatedAt: true,
      },
    });

    return jsonResponse({
      message: "تم حفظ تعديلات الخبر وربط الصورة بنجاح.",
      article,
    });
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

    console.error("Article update error:", error);

    return jsonResponse(
      { error: "حدث خطأ أثناء حفظ تعديلات الخبر." },
      500
    );
  }
}
