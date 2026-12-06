
import { connection, NextResponse } from "next/server";
import { requireAdmin } from "../../../../lib/auth/session";
import { prisma } from "../../../../lib/prisma";

function jsonResponse(
  data: Record<string, unknown>,
  status = 200,
) {
  return NextResponse.json(data, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

export async function GET() {
  await connection();

  try {
    await requireAdmin();

    const mediaAssets = await prisma.mediaAsset.findMany({
      orderBy: {
        createdAt: "desc",
      },
      take: 500,
      select: {
        id: true,
        origin: true,
        imageUrl: true,
        originalImageUrl: true,
        sourcePageUrl: true,
        sourceName: true,
        creatorName: true,
        licenseName: true,
        licenseUrl: true,
        attributionText: true,
        altText: true,
        rightsVerified: true,
        verifiedAt: true,
        width: true,
        height: true,
        sizeBytes: true,
        createdAt: true,
      },
    });

    const images = mediaAssets.map((asset) => ({
      id: asset.id,
      name: asset.imageUrl.split("/").pop() || asset.id,
      imageUrl: asset.imageUrl,

      origin: asset.origin,
      originalImageUrl: asset.originalImageUrl,

      sourcePageUrl: asset.sourcePageUrl,
      sourceName: asset.sourceName,
      creatorName: asset.creatorName,

      licenseName: asset.licenseName,
      licenseUrl: asset.licenseUrl,
      attributionText: asset.attributionText,

      altText: asset.altText,
      rightsVerified: asset.rightsVerified,
      verifiedAt: asset.verifiedAt,

      width: asset.width ?? 0,
      height: asset.height ?? 0,
      size: asset.sizeBytes ?? 0,
      createdAt: asset.createdAt.toISOString(),
    }));

    return jsonResponse({
      images,
      total: images.length,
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

    console.error("Media library error:", error);

    return jsonResponse(
      { error: "تعذر تحميل مكتبة الوسائط." },
      500,
    );
  }
}
