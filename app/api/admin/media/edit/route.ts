
import { NextRequest, NextResponse } from "next/server";
import { mkdir, readFile, writeFile, unlink } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import sharp from "sharp";

import { requireAdmin } from "../../../../../lib/auth/session";
import { prisma } from "../../../../../lib/prisma";

const MODEL_ID = "@cf/black-forest-labs/flux-2-klein-4b";
const MAX_PROMPT_LENGTH = 2000;
const MAX_IMAGE_SIZE = 15 * 1024 * 1024;
const MAX_INPUT_PIXELS = 40_000_000;

type CloudflareResponse = {
  success?: boolean;
  errors?: Array<{ message?: string }>;
  result?: {
    image?: string;
  };
};

function jsonResponse(
  data: Record<string, unknown>,
  status = 200,
) {
  return NextResponse.json(data, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

function isRedirectError(error: unknown): boolean {
  return (
    !!error &&
    typeof error === "object" &&
    "digest" in error &&
    typeof error.digest === "string" &&
    error.digest.startsWith("NEXT_REDIRECT")
  );
}

function getLocalImagePath(imageUrl: string): string {
  if (
    !imageUrl.startsWith("/uploads/") ||
    imageUrl.includes("..") ||
    imageUrl.includes("\\")
  ) {
    throw new Error("مصدر الصورة غير مدعوم. يجب أن تكون الصورة محفوظة داخل مكتبة الوسائط.");
  }

  const publicDirectory = path.resolve(process.cwd(), "public");
  const imagePath = path.resolve(
    publicDirectory,
    `.${imageUrl}`,
  );

  if (!imagePath.startsWith(publicDirectory + path.sep)) {
    throw new Error("مسار الصورة غير صالح.");
  }

  return imagePath;
}

export async function POST(request: NextRequest) {
  let originalPath: string | null = null;
  let processedPath: string | null = null;
  let createdMediaAssetId: string | null = null;

  let stage = "التحقق من صلاحية المسؤول";

  try {
    await requireAdmin();

    stage = "قراءة طلب التحرير";

    const body: unknown = await request.json();

    if (
      !body ||
      typeof body !== "object" ||
      !("mediaAssetId" in body) ||
      typeof body.mediaAssetId !== "string" ||
      !("prompt" in body) ||
      typeof body.prompt !== "string"
    ) {
      return jsonResponse(
        { error: "يرجى تحديد الصورة وكتابة وصف التعديل." },
        400,
      );
    }

    const mediaAssetId = body.mediaAssetId.trim();
    const prompt = body.prompt.trim();

    if (!mediaAssetId || !prompt) {
      return jsonResponse(
        { error: "الصورة ووصف التعديل مطلوبان." },
        400,
      );
    }

    if (prompt.length > MAX_PROMPT_LENGTH) {
      return jsonResponse(
        { error: "وصف التعديل أطول من الحد المسموح." },
        400,
      );
    }

    stage = "البحث عن الصورة الأصلية";

    const sourceAsset = await prisma.mediaAsset.findUnique({
      where: { id: mediaAssetId },
      select: {
        id: true,
        imageUrl: true,
        originalImageUrl: true,
        originalAssetId: true,
        altText: true,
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
      return jsonResponse(
        { error: "الصورة المطلوبة غير موجودة في المكتبة." },
        404,
      );
    }

    stage = "قراءة ملف الصورة";

    const sourceUrl = sourceAsset.imageUrl;

    const sourcePath = getLocalImagePath(sourceUrl);
    const sourceBuffer = await readFile(sourcePath);

    if (
      sourceBuffer.length === 0 ||
      sourceBuffer.length > MAX_IMAGE_SIZE
    ) {
      throw new Error("حجم الصورة الأصلية غير صالح أو يتجاوز الحد المسموح.");
    }

    stage = "التحقق من الصورة وتجهيزها";

    const sourceMetadata = await sharp(sourceBuffer, {
      limitInputPixels: MAX_INPUT_PIXELS,
    }).metadata();

    if (
      !sourceMetadata.width ||
      !sourceMetadata.height ||
      !["jpeg", "png", "webp"].includes(
        sourceMetadata.format || "",
      ) ||
      sourceMetadata.width * sourceMetadata.height >
        MAX_INPUT_PIXELS
    ) {
      throw new Error("صيغة الصورة أو أبعادها غير مدعومة.");
    }

    const inputBuffer = await sharp(sourceBuffer)
      .rotate()
      .resize(510, 510, {
       fit: "inside",
       withoutEnlargement: true,
      })
      .jpeg({ quality: 90 })
      .toBuffer();

    stage = "الاتصال بنموذج تحرير الصور";

    const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
    const token = process.env.CLOUDFLARE_API_TOKEN;

    if (!accountId || !token) {
      throw new Error("إعدادات Cloudflare غير مكتملة.");
    }

    const form = new FormData();

    form.append("prompt", prompt);
    form.append(
      "input_image_0",
      new Blob(
        [new Uint8Array(inputBuffer)],
        { type: "image/jpeg" },
      ),
      "source.jpg",
    );

    const maxDimension = Math.max(
      sourceMetadata.width,
      sourceMetadata.height,
    );

    const scale = Math.min(1, 1536 / maxDimension);

    form.append(
      "width",
      String(
        Math.max(256, Math.round(sourceMetadata.width * scale)),
      ),
    );

    form.append(
      "height",
      String(
        Math.max(256, Math.round(sourceMetadata.height * scale)),
      ),
    );

    const endpoint =
      `https://api.cloudflare.com/client/v4/accounts/${accountId}` +
      `/ai/run/${MODEL_ID}`;

    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: form,
      cache: "no-store",
    });

    const result =
      (await response.json()) as CloudflareResponse;

    if (!response.ok || !result.success) {
      const details =
        result.errors
          ?.map((item) => item.message)
          .filter(Boolean)
          .join("؛ ") || `HTTP ${response.status}`;

      throw new Error(`Cloudflare Image Editing: ${details}`);
    }

    const imageData = result.result?.image;

    if (!imageData) {
      throw new Error("لم يُرجع نموذج التحرير صورة.");
    }

    stage = "التحقق من الصورة المعدّلة";

    const base64 = imageData.replace(
      /^data:image\/[^;]+;base64,/,
      "",
    );

    const outputBuffer = Buffer.from(base64, "base64");

    if (
      outputBuffer.length === 0 ||
      outputBuffer.length > MAX_IMAGE_SIZE
    ) {
      throw new Error("حجم الصورة المعدّلة غير صالح.");
    }

    const outputMetadata = await sharp(outputBuffer, {
      limitInputPixels: MAX_INPUT_PIXELS,
    }).metadata();

    if (
      !outputMetadata.width ||
      !outputMetadata.height ||
      !["jpeg", "png", "webp"].includes(
        outputMetadata.format || "",
      ) ||
      outputMetadata.width * outputMetadata.height >
        MAX_INPUT_PIXELS
    ) {
      throw new Error("الصورة الناتجة غير صالحة.");
    }

    const extensionByFormat: Record<string, string> = {
      jpeg: "jpg",
      png: "png",
      webp: "webp",
    };

    const extension =
      extensionByFormat[outputMetadata.format || ""];

    if (!extension) {
      throw new Error("صيغة الصورة الناتجة غير مدعومة.");
    }

    stage = "معالجة الصورة وحفظها";

    const processedBuffer = await sharp(outputBuffer)
      .rotate()
      .resize(1200, 675, {
        fit: "contain",
        background: "#f1f5f9",
      })
      .webp({
        quality: 88,
        effort: 4,
      })
      .toBuffer();

    const fileId = randomUUID();

    const uploadDirectory = path.join(
      process.cwd(),
      "public",
      "uploads",
    );

    const originalsDirectory = path.join(
      uploadDirectory,
      "originals",
    );

    await mkdir(originalsDirectory, {
      recursive: true,
    });

    originalPath = path.join(
      originalsDirectory,
      `${fileId}.${extension}`,
    );

    processedPath = path.join(
      uploadDirectory,
      `${fileId}.webp`,
    );

    await writeFile(originalPath, outputBuffer, {
      flag: "wx",
    });

    await writeFile(processedPath, processedBuffer, {
      flag: "wx",
    });

    const imageUrl = `/uploads/${fileId}.webp`;

    const originalImageUrl =
      `/uploads/originals/${fileId}.${extension}`;

    stage = "حفظ النسخة الجديدة في مكتبة الوسائط";

    const mediaAsset = await prisma.mediaAsset.create({
      data: {
        origin: "AI_GENERATED",
        originalAssetId: sourceAsset.originalAssetId ?? sourceAsset.id,
        imageUrl,
        storagePath: `uploads/${fileId}.webp`,
        originalImageUrl,
        sourcePageUrl: sourceAsset.sourcePageUrl,
        sourceName: sourceAsset.sourceName,
        creatorName: sourceAsset.creatorName,
        licenseName: sourceAsset.licenseName,
        licenseUrl: sourceAsset.licenseUrl,
        attributionText: [
          sourceAsset.attributionText,
          `نسخة معدّلة بالذكاء الاصطناعي باستخدام Cloudflare FLUX.2 Klein 4B انطلاقاً من الصورة ${sourceAsset.id}.`,
        ].filter(Boolean).join("\n"),
        altText: sourceAsset.altText
          ? `${sourceAsset.altText} - نسخة معدّلة`
          : "صورة معدّلة بالذكاء الاصطناعي",
        rightsVerified: false,
        verifiedAt: null,
        width: 1200,
        height: 675,
        sizeBytes: processedBuffer.length,
      },
      select: {
        id: true,
        imageUrl: true,
        originalImageUrl: true,
        origin: true,
        sourceName: true,
        altText: true,
        width: true,
        height: true,
        sizeBytes: true,
        createdAt: true,
      },
    });

    createdMediaAssetId = mediaAsset.id;

    return jsonResponse({
      message: "تم تعديل الصورة وحفظ نسخة جديدة. الصورة الأصلية لم تتغير.",
      imageUrl: mediaAsset.imageUrl,
      mediaAsset,
    });
  } catch (error) {
    if (isRedirectError(error)) {
      throw error;
    }

    console.error("AI IMAGE EDITING FAILED");
    console.error("Stage:", stage);
    console.error("Error:", error);

    if (createdMediaAssetId) {
      await prisma.mediaAsset
        .delete({ where: { id: createdMediaAssetId } })
        .catch(console.error);
    }

    if (originalPath) {
      await unlink(originalPath).catch(console.error);
    }

    if (processedPath) {
      await unlink(processedPath).catch(console.error);
    }

    return jsonResponse(
      {
        error: `تعذر تعديل الصورة. المرحلة التي فشلت: ${stage}.`,
      },
      500,
    );
  }
}
