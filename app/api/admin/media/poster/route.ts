import { NextRequest, NextResponse } from "next/server";
import { mkdir, writeFile, unlink } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { requireAdmin } from "../../../../../lib/auth/session";
import { prisma } from "../../../../../lib/prisma";

const MAX_DATA_LENGTH = 12 * 1024 * 1024;
const MAX_INPUT_PIXELS = 40_000_000;

function jsonResponse(data: Record<string, unknown>, status = 200) {
  return NextResponse.json(data, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

export async function POST(request: NextRequest) {
  let outputPath: string | null = null;

  try {
    await requireAdmin();

    const body = await request.json();
    const mediaAssetId =
      typeof body.mediaAssetId === "string" ? body.mediaAssetId.trim() : "";
    const imageDataUrl =
      typeof body.imageDataUrl === "string" ? body.imageDataUrl : "";
    const title =
      typeof body.title === "string" ? body.title.trim().slice(0, 180) : "";
    const width = Number(body.width);
    const height = Number(body.height);
    const allowedSizes = [
      "1080x1350",
      "1080x1080",
      "1920x1080",
      "1080x1920",
    ];
    const requestedSize = `${width}x${height}`;

    if (!allowedSizes.includes(requestedSize)) {
      return jsonResponse({ error: "مقاس البوستر غير مدعوم." }, 400);
    }

    if (!mediaAssetId || !imageDataUrl || !title) {
      return jsonResponse(
        { error: "الصورة والعنوان ومعرّف الصورة الأصلية مطلوبة." },
        400,
      );
    }

    if (imageDataUrl.length > MAX_DATA_LENGTH) {
      return jsonResponse({ error: "حجم تصميم البوستر أكبر من المسموح." }, 413);
    }

    const match = imageDataUrl.match(
      /^data:image\/(?:png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/,
    );

    if (!match) {
      return jsonResponse({ error: "صيغة صورة البوستر غير صالحة." }, 400);
    }

    const sourceAsset = await prisma.mediaAsset.findUnique({
      where: { id: mediaAssetId },
      select: {
        id: true,
        originalAssetId: true,
        origin: true,
        imageUrl: true,
        originalImageUrl: true,
        sourcePageUrl: true,
        sourceName: true,
        creatorName: true,
        licenseName: true,
        licenseUrl: true,
        attributionText: true,
        rightsVerified: true,
        verifiedAt: true,
      },
    });

    if (!sourceAsset) {
      return jsonResponse({ error: "الصورة الأصلية غير موجودة في المكتبة." }, 404);
    }

    const inputBuffer = Buffer.from(match[1], "base64");

    if (!inputBuffer.length || inputBuffer.length > 8 * 1024 * 1024) {
      return jsonResponse({ error: "حجم صورة البوستر غير صالح." }, 400);
    }

    const processedBuffer = await sharp(inputBuffer, {
      limitInputPixels: MAX_INPUT_PIXELS,
    })
      .resize(width, height, {
        fit: "cover",
        position: "centre",
      })
      .webp({ quality: 88, effort: 4 })
      .toBuffer();

    const metadata = await sharp(processedBuffer).metadata();

    if (metadata.width !== width || metadata.height !== height) {
      return jsonResponse({ error: "تعذر تجهيز أبعاد البوستر." }, 400);
    }

    const fileId = randomUUID();
    const directory = path.join(
      process.cwd(),
      "public",
      "uploads",
      "posters",
    );

    await mkdir(directory, { recursive: true });

    outputPath = path.join(directory, `${fileId}.webp`);
    await writeFile(outputPath, processedBuffer, { flag: "wx" });

    const imageUrl = `/uploads/posters/${fileId}.webp`;

    const mediaAsset = await prisma.mediaAsset.create({
      data: {
        origin: sourceAsset.origin,
        originalAssetId: sourceAsset.originalAssetId ?? sourceAsset.id,
        imageUrl,
        storagePath: `uploads/posters/${fileId}.webp`,
        originalImageUrl:
          sourceAsset.originalImageUrl || sourceAsset.imageUrl,
        sourcePageUrl: sourceAsset.sourcePageUrl,
        sourceName: sourceAsset.sourceName,
        creatorName: sourceAsset.creatorName,
        licenseName: sourceAsset.licenseName,
        licenseUrl: sourceAsset.licenseUrl,
        attributionText: [
          sourceAsset.attributionText,
          `بوستر صحفي مشتق من الصورة ${sourceAsset.id}؛ تصميم بصري لا يمثل تحققاً مستقلاً من حقوق الاستخدام.`,
        ].filter(Boolean).join("\n"),
        altText: `بوستر صحفي: ${title}`,
        rightsVerified: false,
        verifiedAt: null,
        width,
        height,
        sizeBytes: processedBuffer.length,
      },
      select: {
        id: true,
        imageUrl: true,
        origin: true,
        width: true,
        height: true,
        sizeBytes: true,
        createdAt: true,
      },
    });

    return jsonResponse({
      message: "تم حفظ البوستر في مكتبة الوسائط.",
      imageUrl,
      mediaAsset,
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

    if (outputPath) {
      await unlink(outputPath).catch(() => {});
    }

    console.error("Poster save error:", error);

    return jsonResponse(
      { error: "حدث خطأ أثناء حفظ البوستر." },
      500,
    );
  }
}
