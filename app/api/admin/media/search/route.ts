import {
  connection,
  NextRequest,
  NextResponse,
} from "next/server";

import { requireAdmin } from "../../../../../lib/auth/session";
import { prisma } from "../../../../../lib/prisma";

type CommonsMetadata = {
  value?: string;
};

type CommonsImage = {
  pageid?: number;
  title?: string;
  imageinfo?: Array<{
    url?: string;
    thumburl?: string;
    width?: number;
    height?: number;
    size?: number;
    extmetadata?: Record<string, CommonsMetadata>;
  }>;
};

function jsonResponse(data: Record<string, unknown>, status = 200) {
  return NextResponse.json(data, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

function cleanText(value?: string) {
  if (!value) return "";
  return value
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function metadataValue(
  metadata: Record<string, CommonsMetadata> | undefined,
  key: string,
) {
  return cleanText(metadata?.[key]?.value);
}

function safeString(value: unknown, maxLength: number): string | null {
  if (typeof value !== "string") return null;
  const cleaned = value.trim();
  return cleaned ? cleaned.slice(0, maxLength) : null;
}

function validHttpsUrl(
  value: unknown,
  allowedHosts: string[],
): string | null {
  if (typeof value !== "string") return null;

  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || !allowedHosts.includes(url.hostname)) {
      return null;
    }
    return value;
  } catch {
    return null;
  }
}

function isRedirectError(error: unknown) {
  return (
    error !== null &&
    typeof error === "object" &&
    "digest" in error &&
    typeof error.digest === "string" &&
    error.digest.startsWith("NEXT_REDIRECT")
  );
}

function normalizeSearchText(value: unknown): string {
  if (typeof value !== "string") return "";

  return value
    .normalize("NFKC")
    .toLocaleLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[إأآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function buildSearchTerms(query: string): string[] {
  const stopWords = new Set([
    "في", "من", "على", "إلى", "عن", "مع", "هذا", "هذه",
    "ذلك", "تلك", "بعد", "قبل", "بين", "عند", "ضمن",
    "كما", "وقد", "وذلك", "التي", "الذي", "الذين",
    "هناك", "حيث", "أمام", "خلال", "حول", "بسبب",
    "the", "and", "for", "with", "from", "into",
    "this", "that", "after", "before", "about",
  ]);

  const normalized = normalizeSearchText(query);

  const terms = normalized
    .split(/\s+/)
    .filter((word) => word.length > 1 && !stopWords.has(word));

  return [...new Set(terms)].slice(0, 8);
}

function rankAndDeduplicateImages(images: any[], searchTerms: string[]) {
  const ranked = images.map((image, index) => {
    const nameText = normalizeSearchText(image.name || "")
      .replace(/\b(petroleum|crude|fuel|gasoline)\b/g, "oil");

    const altText = normalizeSearchText(image.altText || "")
      .replace(/\b(petroleum|crude|fuel|gasoline)\b/g, "oil");

    const nameWords = new Set(nameText.split(/\s+/));
    const altWords = new Set(altText.split(/\s+/));
    const matched = new Set<string>();

    let score = 0;

    for (const term of searchTerms) {
      if (nameWords.has(term)) {
        score += 4;
        matched.add(term);
      } else if (nameText.includes(term)) {
        score += 2;
        matched.add(term);
      }

      if (altWords.has(term)) {
        score += 2;
        matched.add(term);
      } else if (altText.includes(term)) {
        score += 1;
        matched.add(term);
      }
    }

    return {
      image,
      score,
      matchedTerms: matched.size,
      index,
    };
  });

  const minimumMatches = Math.min(2, searchTerms.length);

  const eligible = ranked.filter(
    (item) =>
      minimumMatches === 0 || item.matchedTerms >= minimumMatches,
  );

  eligible.sort((a, b) => b.score - a.score || a.index - b.index);

  const seen = new Set<string>();
  const unique: any[] = [];

  for (const item of eligible) {
    const urls = [item.image.imageUrl, item.image.originalImageUrl]
      .filter((url): url is string => typeof url === "string" && !!url)
      .map((value) => {
        try {
          const url = new URL(value);
          url.search = "";
          url.hash = "";
          return url.toString();
        } catch {
          return value;
        }
      });

    if (urls.some((url) => seen.has(url))) continue;

    for (const url of urls) seen.add(url);

    unique.push({
      ...item.image,
      relevanceScore: item.score,
      matchedTerms: item.matchedTerms,
    });
  }

  return unique;
}async function searchCommons(query: string, limit: number) {
  const params = new URLSearchParams({
    action: "query",
    generator: "search",
    gsrsearch: `filetype:bitmap ${query}`,
    gsrnamespace: "6",
    gsrlimit: String(limit),
    prop: "imageinfo",
    iiprop: "url|size|extmetadata",
    iiurlwidth: "1200",
    format: "json",
    formatversion: "2",
  });

  const response = await fetch(
    `https://commons.wikimedia.org/w/api.php?${params.toString()}`,
    {
      headers: {
        Accept: "application/json",
        "User-Agent": "NafedatAlalam/1.0 (media search)",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    },
  );

  if (!response.ok) throw new Error(`Wikimedia HTTP ${response.status}`);

  const data = await response.json();
  const pages = (data?.query?.pages ?? []) as CommonsImage[];

  return pages
    .map((page) => {
      const info = page.imageinfo?.[0];
      if (!info?.url) return null;

      const metadata = info.extmetadata;
      const title = page.title || "صورة بدون اسم";
      const fileName = title.replace(/^File:/i, "");
      const sourcePageUrl =
        `https://commons.wikimedia.org/wiki/${encodeURIComponent(title.replace(/ /g, "_"))}`;

      const creatorName = metadataValue(metadata, "Artist");
      const licenseName = metadataValue(metadata, "LicenseShortName");
      const rawLicenseUrl = metadataValue(metadata, "LicenseUrl");
      const licenseUrl =
        rawLicenseUrl ||
        (/public\s*domain/i.test(licenseName || "") ? sourcePageUrl : null);
      const description =
        metadataValue(metadata, "ImageDescription") ||
        metadataValue(metadata, "ObjectName");
      const attributionText =
        metadataValue(metadata, "Credit") || creatorName;

      return {
        id: `commons-${page.pageid ?? fileName}`,
        name: fileName,
        imageUrl: info.thumburl || info.url,
        origin: "EXTERNAL" as const,
        originalImageUrl: info.url,
        sourcePageUrl,
        sourceName: "Wikimedia Commons",
        creatorName: creatorName || null,
        creatorProfileUrl: null,
        downloadLocation: null,
        licenseName: licenseName || null,
        licenseUrl: licenseUrl || null,
        attributionText: attributionText || null,
        altText: description || fileName,
        captureDate: metadataValue(metadata, "DateTimeOriginal") || null,
        uploadDate: null,
        rightsVerified: false,
        verifiedAt: null,
        width: info.width ?? 0,
        height: info.height ?? 0,
        size: info.size ?? 0,
        createdAt: "",
      };
    })
    .filter((image): image is NonNullable<typeof image> => image !== null);
}

async function searchUnsplash(query: string, limit: number) {
  const accessKey = process.env.UNSPLASH_ACCESS_KEY;
  if (!accessKey) {
    throw new Error("مفتاح Unsplash غير مضبوط على الخادم.");
  }

  const params = new URLSearchParams({
    query,
    per_page: String(Math.min(limit, 30)),
    content_filter: "high",
    order_by: "latest",
  });

  const response = await fetch(
    `https://api.unsplash.com/search/photos?${params.toString()}`,
    {
      headers: {
        Authorization: `Client-ID ${accessKey}`,
        "Accept-Version": "v1",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
    },
  );

  if (!response.ok) {
    const errorBody = await response.text();
    console.error("Unsplash API error:", response.status, errorBody);
    throw new Error(`Unsplash HTTP ${response.status}`);
  }

  const data = await response.json();
  const photos = Array.isArray(data?.results) ? data.results : [];

  return photos
    .map((photo: any) => {
      const imageUrl = photo?.urls?.regular;
      const sourcePageUrl = photo?.links?.html;
      const downloadLocation = photo?.links?.download_location;

      if (
        typeof imageUrl !== "string" ||
        typeof sourcePageUrl !== "string" ||
        typeof downloadLocation !== "string"
      ) {
        return null;
      }

      const withAttribution = (value: unknown) => {
        if (typeof value !== "string") return null;

        try {
          const url = new URL(value);
          url.searchParams.set("utm_source", "nafedat_alalam");
          url.searchParams.set("utm_medium", "referral");
          return url.toString();
        } catch {
          return null;
        }
      };

      const creatorName =
        typeof photo?.user?.name === "string"
          ? photo.user.name
          : null;

      return {
        id: `unsplash-${photo.id}`,
        name:
          photo.description ||
          photo.alt_description ||
          `Unsplash photo ${photo.id}`,
        imageUrl,
        origin: "EXTERNAL" as const,
        originalImageUrl: photo?.urls?.full || imageUrl,
        sourcePageUrl: withAttribution(sourcePageUrl),
        sourceName: "Unsplash",
        creatorName,
        creatorProfileUrl: withAttribution(photo?.user?.links?.html),
        downloadLocation,
        licenseName: "Unsplash License",
        licenseUrl: "https://unsplash.com/license",
        attributionText: creatorName
          ? `Photo by ${creatorName}`
          : "Photo from Unsplash",
        altText: photo.alt_description || photo.description || null,
        captureDate: null,
        uploadDate: typeof photo.created_at === "string" ? photo.created_at : null,
        rightsVerified: false,
        verifiedAt: null,
        width: Number(photo.width) || 0,
        height: Number(photo.height) || 0,
        size: 0,
        createdAt: "",
      };
    })
    .filter((image: any) => image !== null);
}
export async function GET(request: NextRequest) {
  await connection();

  try {
    await requireAdmin();

    const query = request.nextUrl.searchParams.get("q")?.trim();

    if (!query || query.length < 2) {
      return jsonResponse({ error: "اكتب عبارة بحث لا تقل عن حرفين." }, 400);
    }
    if (query.length > 150) {
      return jsonResponse({ error: "عبارة البحث طويلة جداً." }, 400);
    }

    const requestedLimit = Number(
      request.nextUrl.searchParams.get("limit") || 12,
    );
    const limit = Number.isFinite(requestedLimit)
      ? Math.min(Math.max(Math.floor(requestedLimit), 1), 30)
      : 12;

    const searchTerms = buildSearchTerms(query);
    const optimizedQuery = searchTerms.join(" ") || query;

    const results = await Promise.allSettled([
      searchCommons(optimizedQuery, limit),
      searchUnsplash(optimizedQuery, limit),
    ]);

    const images: any[] = [];
    const errors: string[] = [];

    if (results[0].status === "fulfilled") {
      images.push(...results[0].value);
    } else {
      console.error("Wikimedia search failed:", results[0].reason);
      errors.push("Wikimedia");
    }

    if (results[1].status === "fulfilled") {
      images.push(...results[1].value);
    } else {
      console.error("Unsplash search failed:", results[1].reason);
      errors.push("Unsplash");
    }

    console.info("[Media search diagnostics]", {
      wikimedia: results[0].status === "fulfilled" ? results[0].value.length : "failed",
      unsplash: results[1].status === "fulfilled" ? results[1].value.length : "failed",
      unavailableSources: errors,
      totalBeforeRanking: images.length,
    });
    if (images.length === 0 && errors.length === 2) {
      return jsonResponse(
        { error: "تعذر البحث في مصدري الصور حالياً. حاول مرة أخرى." },
        502,
      );
    }

    const rankedImages = rankAndDeduplicateImages(images, searchTerms);

    return jsonResponse({
      images: rankedImages,
      total: rankedImages.length,
      sources: ["Wikimedia Commons", "Unsplash"],
      unavailableSources: errors,
    });
  } catch (error) {
    if (isRedirectError(error)) throw error;

    console.error("External media search error:", error);
    return jsonResponse({ error: "حدث خطأ أثناء البحث عن الصور." }, 500);
  }
}

export async function POST(request: NextRequest) {
  await connection();

  try {
    await requireAdmin();

    const body = await request.json();
    const sourceName = safeString(body.sourceName, 200) || "Wikimedia Commons";
    const isUnsplash = sourceName === "Unsplash";

    const imageUrl = validHttpsUrl(
      body.imageUrl,
      isUnsplash
        ? ["images.unsplash.com"]
        : ["thumb.wikimedia.org", "upload.wikimedia.org"],
    );

    const originalImageUrl = validHttpsUrl(
      body.originalImageUrl,
      isUnsplash
        ? ["images.unsplash.com"]
        : ["upload.wikimedia.org"],
    );

    const sourcePageUrl = validHttpsUrl(
      body.sourcePageUrl,
      isUnsplash
        ? ["unsplash.com"]
        : ["commons.wikimedia.org"],
    );

    if (!imageUrl || !originalImageUrl || !sourcePageUrl) {
      return jsonResponse({ error: "رابط الصورة أو مصدرها غير صالح." }, 400);
    }

    if (isUnsplash) {
      const downloadLocation = validHttpsUrl(
        body.downloadLocation,
        ["api.unsplash.com"],
      );

      if (
        !downloadLocation ||
        !/^\/photos\/[A-Za-z0-9_-]+\/download$/.test(
          new URL(downloadLocation).pathname,
        )
      ) {
        return jsonResponse(
          { error: "تعذر التحقق من رابط تسجيل اختيار صورة Unsplash." },
          400,
        );
      }

      const accessKey = process.env.UNSPLASH_ACCESS_KEY;
      if (!accessKey) {
        return jsonResponse({ error: "مفتاح Unsplash غير مضبوط على الخادم." }, 503);
      }

      const trackingResponse = await fetch(downloadLocation, {
        headers: {
          Authorization: `Client-ID ${accessKey}`,
          "Accept-Version": "v1",
        },
        cache: "no-store",
        signal: AbortSignal.timeout(12000),
      });

      if (!trackingResponse.ok) {
        console.error("Unsplash download tracking failed:", trackingResponse.status);
        return jsonResponse(
          { error: "تعذر تسجيل اختيار الصورة لدى Unsplash. حاول الحفظ مرة أخرى." },
          502,
        );
      }
    }

    const creatorName = safeString(body.creatorName, 500);
    const licenseName = safeString(body.licenseName, 200);
    const licenseUrl = safeString(body.licenseUrl, 1000);
    const attributionText = safeString(body.attributionText, 1000);
    const altText = safeString(body.altText, 500);

    const width =
      Number.isInteger(body.width) && body.width > 0 && body.width <= 100000
        ? body.width
        : null;
    const height =
      Number.isInteger(body.height) && body.height > 0 && body.height <= 100000
        ? body.height
        : null;
    const sizeBytes =
      Number.isInteger(body.size) && body.size > 0 ? body.size : null;

    const existing = await prisma.mediaAsset.findUnique({
      where: { imageUrl },
    });

    const asset =
      existing ??
      (await prisma.mediaAsset.create({
        data: {
          origin: "EXTERNAL",
          imageUrl,
          originalImageUrl,
          sourcePageUrl,
          sourceName,
          creatorName,
          licenseName,
          licenseUrl,
          attributionText,
          altText,
          width,
          height,
          sizeBytes,
          rightsVerified: false,
        },
      }));

    return jsonResponse({
      success: true,
      image: {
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
      },
    });
  } catch (error) {
    if (isRedirectError(error)) throw error;

    console.error("Save external media error:", error);
    return jsonResponse(
      { error: "تعذر حفظ الصورة في مكتبة الوسائط." },
      500,
    );
  }
}
