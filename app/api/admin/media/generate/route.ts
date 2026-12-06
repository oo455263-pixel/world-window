
import { NextRequest, NextResponse } from "next/server";
import { mkdir, writeFile, unlink } from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";
import sharp from "sharp";

import { requireAdmin } from "../../../../../lib/auth/session";
import { prisma } from "../../../../../lib/prisma";
import { generateGeminiImage } from "../../../../../lib/gemini";

const MAX_PROMPT_LENGTH = 2000;
const MAX_IMAGE_SIZE = 15 * 1024 * 1024;
const MAX_INPUT_PIXELS = 40_000_000;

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

function getSafeErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }

  return String(error);
}

export async function POST(request: NextRequest) {
  let originalPath: string | null = null;
  let processedPath: string | null = null;
  let createdMediaAssetId: string | null = null;

  let stage = "التحقق من صلاحية المسؤول";

  try {
    await requireAdmin();

    stage = "قراءة وصف الصورة";

    const body: unknown = await request.json();

    if (
      !body ||
      typeof body !== "object" ||
      !("prompt" in body) ||
      typeof body.prompt !== "string"
    ) {
      return jsonResponse(
        { error: "يرجى كتابة وصف صحيح للصورة." },
        400,
      );
    }

    const prompt = body.prompt.trim();

    if (!prompt) {
      return jsonResponse(
        { error: "لا يمكن إنشاء صورة دون وصف." },
        400,
      );
    }

    if (prompt.length > MAX_PROMPT_LENGTH) {
      return jsonResponse(
        { error: "وصف الصورة أطول من الحد المسموح." },
        400,
      );
    }

    // إنشاء الصورة بواسطة Gemini
    stage = "الاتصال بخدمة Gemini وتوليد الصورة";

    const generated = await generateGeminiImage(prompt);

    if (
      !generated ||
      typeof generated.data !== "string" ||
      !generated.data.trim()
    ) {
      throw new Error("Gemini لم يُرجع بيانات صورة صالحة.");
    }

    stage = "التحقق من صيغة الصورة";

    const extensionByMimeType: Record<string, string> = {
      "image/png": "png",
      "image/jpeg": "jpg",
      "image/webp": "webp",
    };

    const extension = extensionByMimeType[generated.mimeType];

    if (!extension) {
      throw new Error(
        `صيغة الصورة الناتجة غير مدعومة: ${generated.mimeType}`,
      );
    }

    stage = "فك بيانات الصورة والتحقق من حجمها";

    const originalBuffer = Buffer.from(
      generated.data,
      "base64",
    );

    if (
      originalBuffer.length === 0 ||
      originalBuffer.length > MAX_IMAGE_SIZE
    ) {
      throw new Error("حجم الصورة الناتجة غير صالح.");
    }

    stage = "فحص أبعاد الصورة";

    const image = sharp(originalBuffer, {
      limitInputPixels: MAX_INPUT_PIXELS,
    });

    const metadata = await image.metadata();

    if (
      !metadata.width ||
      !metadata.height ||
      !["png", "jpeg", "webp"].includes(metadata.format || "") ||
      metadata.width * metadata.height > MAX_INPUT_PIXELS
    ) {
      throw new Error(
        "الصورة الناتجة غير صالحة أو أبعادها كبيرة.",
      );
    }

    if (metadata.pages && metadata.pages > 1) {
      throw new Error(
        "الصورة المتحركة غير مدعومة حالياً.",
      );
    }

    stage = "تحويل الصورة إلى WebP";

    const processedBuffer = await image
      .rotate()
      .resize(1200, 675, {
        fit: "contain",
        background: "#f1f5f9",
      })
      .webp({
        quality: 85,
        effort: 4,
      })
      .toBuffer();

    stage = "تجهيز مجلدات حفظ الصورة";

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

    stage = "حفظ ملفات الصورة";

    await writeFile(originalPath, originalBuffer, {
      flag: "wx",
    });

    await writeFile(processedPath, processedBuffer, {
      flag: "wx",
    });

    const imageUrl = `/uploads/${fileId}.webp`;

    const originalImageUrl =
      `/uploads/originals/${fileId}.${extension}`;

    stage = "حفظ بيانات الصورة في قاعدة البيانات";

    const mediaAsset = await prisma.mediaAsset.create({
      data: {
        origin: "AI_GENERATED",
        imageUrl,
        storagePath: `uploads/${fileId}.webp`,
        originalImageUrl,
        sourceName: "Google Gemini",
        attributionText:
          "صورة توضيحية مولّدة بالذكاء الاصطناعي باستخدام Gemini.",
        altText:
          "صورة توضيحية مولّدة بالذكاء الاصطناعي",
        rightsVerified: false,
        width: 1200,
        height: 675,
        sizeBytes: processedBuffer.length,
      },
      select: {
        id: true,
        imageUrl: true,
        origin: true,
        sourceName: true,
        altText: true,
        rightsVerified: true,
        width: true,
        height: true,
        sizeBytes: true,
        createdAt: true,
      },
    });

    createdMediaAssetId = mediaAsset.id;

    stage = "إكمال طلب توليد الصورة";

    return jsonResponse({
      message: "تم إنشاء الصورة وحفظها في مكتبة الوسائط.",
      imageUrl: mediaAsset.imageUrl,
      mediaAsset,
    });
  } catch (error) {
    if (isRedirectError(error)) {
      throw error;
    }

    const errorMessage = getSafeErrorMessage(error);

    console.error("====================================");
    console.error("AI IMAGE GENERATION FAILED");
    console.error("Stage:", stage);
    console.error("Error:", errorMessage);

    if (error instanceof Error && error.stack) {
      console.error("Stack:", error.stack);
    }

    console.error("====================================");

    if (createdMediaAssetId) {
      await prisma.mediaAsset
        .delete({
          where: { id: createdMediaAssetId },
        })
        .catch((cleanupError) => {
          console.error(
            "Media database cleanup failed:",
            cleanupError,
          );
        });
    }

    if (originalPath) {
      await unlink(originalPath).catch((cleanupError) => {
        console.error(
          "Original image cleanup failed:",
          cleanupError,
        );
      });
    }

    if (processedPath) {
      await unlink(processedPath).catch((cleanupError) => {
        console.error(
          "Processed image cleanup failed:",
          cleanupError,
        );
      });
    }

    return jsonResponse(
      {
        error:
          `تعذر إنشاء الصورة. المرحلة التي فشلت: ${stage}. راجع سجل الخادم لمعرفة السبب.`,
      },
      500,
    );
  }
}
