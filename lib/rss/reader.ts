
import Parser from "rss-parser";
import { request as httpRequest } from "node:http";
import { request as httpsRequest } from "node:https";
import type { LookupFunction } from "node:net";
import { isIP } from "node:net";
import { validateRssUrl } from "./security";

const parser = new Parser({
  timeout: 15000,
  customFields: {
    item: [
      "media:content",
      "media:group",
      "media:thumbnail",
      "content:encoded",
      "dc:date",
      "published",
      "date",
      "datePublished",
      "updated",
      "modified",
      "lastBuildDate",
    ],
  },
});

const MAX_RESPONSE_SIZE = 2 * 1024 * 1024;
const REQUEST_TIMEOUT = 15000;

export type RssArticle = {
  title: string;
  link: string;
  content: string;
  summary: string;
  publishedAt: Date | null;
  updatedAt: Date | null;
  imageUrl: string | null;
};

function getObjectUrl(value: unknown): string | null {
  if (typeof value === "string") {
    return value.trim() || null;
  }

  if (!value || typeof value !== "object") {
    return null;
  }

  const record = value as Record<string, unknown>;

  if (typeof record.url === "string") {
    return record.url.trim() || null;
  }

  if (typeof record.href === "string") {
    return record.href.trim() || null;
  }

  if (record.$ && typeof record.$ === "object") {
    const attributes = record.$ as Record<string, unknown>;

    if (typeof attributes.url === "string") {
      return attributes.url.trim() || null;
    }

    if (typeof attributes.href === "string") {
      return attributes.href.trim() || null;
    }
  }

  return null;
}

function getImageUrlsFromHtml(value: unknown): string[] {
  if (typeof value !== "string" || !value) {
    return [];
  }

  const urls: string[] = [];
  const imageTags = value.match(/<img\b[^>]*>/gi) ?? [];

  for (const tag of imageTags) {
    const attributes = [
      /\bsrc\s*=\s*["']([^"']+)["']/i,
      /\bdata-src\s*=\s*["']([^"']+)["']/i,
      /\bdata-original\s*=\s*["']([^"']+)["']/i,
      /\bdata-lazy-src\s*=\s*["']([^"']+)["']/i,
      /\bsrcset\s*=\s*["']([^"']+)["']/i,
    ];

    for (const pattern of attributes) {
      const match = tag.match(pattern);

      if (match?.[1]) {
        const candidate = match[1]
          .split(",")[0]
          .trim()
          .split(/\s+/)[0]
          .replace(/&amp;/gi, "&");

        if (candidate) {
          urls.push(candidate);
        }
      }
    }
  }

  return urls;
}

function normalizeImageUrl(
  value: string,
  articleLink: string,
): string | null {
  try {
    const url = new URL(value, articleLink);

    if (url.protocol !== "https:") {
      return null;
    }

    if (url.username || url.password) {
      return null;
    }

    if (url.port && url.port !== "443") {
      return null;
    }

    const hostname = url.hostname
      .toLowerCase()
      .replace(/^\[|\]$/g, "")
      .replace(/\.$/, "");

    if (
      !hostname ||
      hostname === "localhost" ||
      hostname.endsWith(".localhost") ||
      hostname.endsWith(".local") ||
      hostname.endsWith(".internal") ||
      isIP(hostname) !== 0
    ) {
      return null;
    }

    return url.toString();
  } catch {
    return null;
  }
}

function extractImageUrl(
  item: Record<string, unknown>,
  articleLink: string,
): string | null {
  const candidates: string[] = [];

  const addCandidate = (value: unknown) => {
    const candidate = getObjectUrl(value);

    if (candidate) {
      candidates.push(candidate);
    }
  };

  addCandidate(item.enclosure);
  addCandidate(item["media:content"]);
  addCandidate(item["media:thumbnail"]);
  addCandidate(item.image);

  const mediaGroup = item["media:group"];

  if (mediaGroup && typeof mediaGroup === "object") {
    const group = mediaGroup as Record<string, unknown>;
    addCandidate(group["media:content"]);
    addCandidate(group["media:thumbnail"]);
  }

  for (const field of [
    "content:encoded",
    "content",
    "summary",
    "description",
  ]) {
    candidates.push(...getImageUrlsFromHtml(item[field]));
  }

  for (const candidate of candidates) {
    const safeUrl = normalizeImageUrl(candidate, articleLink);

    if (safeUrl) {
      return safeUrl;
    }
  }

  return null;
}

function parseDateValue(value: unknown): Date | null {
  if (typeof value !== "string" && typeof value !== "number") {
    return null;
  }

  if (typeof value === "string" && !value.trim()) {
    return null;
  }

  const parsed = new Date(value);

  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function getPublishedDate(
  item: Record<string, unknown>,
): Date | null {
  const publicationFields = [
    item.pubDate,
    item.published,
    item["dc:date"],
    item.datePublished,
    item.date,
  ];

  for (const value of publicationFields) {
    const parsed = parseDateValue(value);

    if (parsed) {
      return parsed;
    }
  }

  // لا نستخدم isoDate كبديل تلقائي:
  // بعض مصادر Atom قد تضع فيه تاريخ التحديث بدلاً من النشر.
  return null;
}

function getUpdatedDate(
  item: Record<string, unknown>,
): Date | null {
  const updateFields = [
    item.updated,
    item.modified,
    item.lastBuildDate,
  ];

  for (const value of updateFields) {
    const parsed = parseDateValue(value);

    if (parsed) {
      return parsed;
    }
  }

  return null;
}

function fetchFeed(
  url: URL,
  address: string,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const transport =
      url.protocol === "https:" ? httpsRequest : httpRequest;

    const pinnedLookup: LookupFunction = (
      _hostname,
      options,
      callback,
    ) => {
      if (typeof options === "object" && options.all === true) {
        callback(null, [{ address, family: 4 }]);
      } else {
        callback(null, address, 4);
      }
    };

    const request = transport(
      url,
      {
        method: "GET",
        agent: false,
        family: 4,
        lookup: pinnedLookup,
        headers: {
          "User-Agent": "WorldWindowNews/1.0 RSS Reader",
          Accept: "application/rss+xml, application/xml, text/xml",
          "Accept-Encoding": "identity",
        },
      },
      (response) => {
        const status = response.statusCode ?? 0;

        if (status >= 300 && status < 400) {
          response.destroy();
          reject(new Error("تحويل روابط RSS غير مسموح."));
          return;
        }

        if (status !== 200) {
          response.destroy();
          reject(
            new Error(`تعذر جلب مصدر RSS. رمز الاستجابة: ${status}`),
          );
          return;
        }

        const contentLength = Number(
          response.headers["content-length"] ?? 0,
        );

        if (
          Number.isFinite(contentLength) &&
          contentLength > MAX_RESPONSE_SIZE
        ) {
          response.destroy();
          reject(new Error("حجم مصدر RSS أكبر من الحد المسموح."));
          return;
        }

        const chunks: Buffer[] = [];
        let totalSize = 0;

        response.on("data", (chunk: Buffer | string) => {
          const buffer = Buffer.isBuffer(chunk)
            ? chunk
            : Buffer.from(chunk);

          totalSize += buffer.length;

          if (totalSize > MAX_RESPONSE_SIZE) {
            response.destroy(
              new Error("حجم مصدر RSS أكبر من الحد المسموح."),
            );
            return;
          }

          chunks.push(buffer);
        });

        response.on("end", () => {
          resolve(Buffer.concat(chunks).toString("utf8"));
        });

        response.on("error", (error) => {
          reject(error);
        });
      },
    );

    request.setTimeout(REQUEST_TIMEOUT, () => {
      request.destroy(new Error("انتهت مهلة الاتصال بمصدر RSS."));
    });

    request.on("error", reject);
    request.end();
  });
}

export async function readRssFeed(
  feedUrl: string,
): Promise<RssArticle[]> {
  const validated = await validateRssUrl(feedUrl);

  const xml = await fetchFeed(
    validated.url,
    validated.address,
  );

  const feed = await parser.parseString(xml);

  return feed.items
    .filter((item) => item.title && item.link)
    .map((item) => {
      const rawItem = item as unknown as Record<string, unknown>;
      const title = item.title?.trim() ?? "";
      const link = item.link?.trim() ?? "";

      const content =
        item.contentSnippet ??
        item.content ??
        item.summary ??
        "";

      return {
        title,
        link,
        content,
        summary: item.contentSnippet ?? item.summary ?? "",
        publishedAt: getPublishedDate(rawItem),
        updatedAt: getUpdatedDate(rawItem),
        imageUrl: extractImageUrl(rawItem, link),
      };
    });
}
