
import { load } from "cheerio";
import { request as httpsRequest } from "node:https";
import type { LookupFunction } from "node:net";
import { validateRssUrl } from "./security";

const MAX_HTML_SIZE = 3 * 1024 * 1024;
const REQUEST_TIMEOUT = 15000;

export type ArticlePageData = {
  url: string;
  title: string;
  description: string;
  content: string;
  imageUrl: string | null;
  siteName: string;
  author: string | null;
  publishedAt: Date | null;
};

function fetchHtml(url: URL, address: string): Promise<string> {
  return new Promise((resolve, reject) => {
    let settled = false;

    const finish = (error?: Error, html?: string) => {
      if (settled) return;
      settled = true;
      clearTimeout(absoluteTimeout);

      if (error) reject(error);
      else resolve(html ?? "");
    };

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

    const request = httpsRequest(
      url,
      {
        method: "GET",
        agent: false,
        family: 4,
        lookup: pinnedLookup,
        headers: {
          "User-Agent": "WorldWindowNews/1.0 Article Reader",
          Accept: "text/html,application/xhtml+xml",
          "Accept-Encoding": "identity",
        },
      },
      (response) => {
        const status = response.statusCode ?? 0;

        if (status >= 300 && status < 400) {
          response.destroy();
          finish(new Error("تحويل صفحات الأخبار غير مسموح."));
          return;
        }

        if (status !== 200) {
          response.destroy();
          finish(
            new Error(`تعذر فتح صفحة الخبر. رمز الاستجابة: ${status}`),
          );
          return;
        }

        const contentType = String(
          response.headers["content-type"] ?? "",
        )
          .split(";")[0]
          .trim()
          .toLowerCase();

        if (
          contentType !== "text/html" &&
          contentType !== "application/xhtml+xml"
        ) {
          response.destroy();
          finish(new Error("رابط المصدر لا يعيد صفحة HTML."));
          return;
        }

        const contentLength = Number(
          response.headers["content-length"] ?? 0,
        );

        if (
          Number.isFinite(contentLength) &&
          contentLength > MAX_HTML_SIZE
        ) {
          response.destroy();
          finish(new Error("حجم صفحة الخبر أكبر من الحد المسموح."));
          return;
        }

        const chunks: Buffer[] = [];
        let totalSize = 0;

        response.on("data", (chunk: Buffer | string) => {
          if (settled) return;

          const buffer = Buffer.isBuffer(chunk)
            ? chunk
            : Buffer.from(chunk);

          totalSize += buffer.length;

          if (totalSize > MAX_HTML_SIZE) {
            response.destroy();
            finish(new Error("تجاوزت صفحة الخبر الحد المسموح للحجم."));
            return;
          }

          chunks.push(buffer);
        });

        response.on("end", () => {
          finish(undefined, Buffer.concat(chunks).toString("utf8"));
        });

        response.on("error", (error) => finish(error));

        response.on("aborted", () => {
          finish(new Error("انقطع الاتصال أثناء قراءة صفحة الخبر."));
        });
      },
    );

    const absoluteTimeout = setTimeout(() => {
      request.destroy(new Error("انتهت مهلة قراءة صفحة الخبر."));
    }, REQUEST_TIMEOUT);

    request.setTimeout(REQUEST_TIMEOUT, () => {
      request.destroy(new Error("انتهت مهلة الاتصال بصفحة الخبر."));
    });

    request.on("error", (error) => finish(error));
    request.end();
  });
}

function cleanText(value: string): string {
  return value.replace(/\s+/g, " ").trim().slice(0, 30000);
}

function parseDate(value: string | undefined): Date | null {
  if (!value) return null;

  const date = new Date(value);

  return Number.isNaN(date.getTime()) ? null : date;
}

export async function readArticlePage(
  articleUrl: string,
): Promise<ArticlePageData> {
  const validated = await validateRssUrl(articleUrl);

  const html = await fetchHtml(
    validated.url,
    validated.address,
  );

  const $ = load(html);

  const title =
    $('meta[property="og:title"]').attr("content")?.trim() ||
    $('meta[name="twitter:title"]').attr("content")?.trim() ||
    $("title").first().text().trim();

  const description =
    $('meta[property="og:description"]').attr("content")?.trim() ||
    $('meta[name="description"]').attr("content")?.trim() ||
    $('meta[name="twitter:description"]').attr("content")?.trim() ||
    "";

  const siteName =
    $('meta[property="og:site_name"]').attr("content")?.trim() ||
    validated.url.hostname;

  const author =
    $('meta[name="author"]').attr("content")?.trim() ||
    $('[rel="author"]').first().text().trim() ||
    null;

  const dateValue =
    $('meta[property="article:published_time"]').attr("content") ||
    $('meta[name="date"]').attr("content") ||
    $('time[datetime]').first().attr("datetime");

  const imageCandidates = [
    $('meta[property="og:image"]').attr("content"),
    $('meta[property="og:image:url"]').attr("content"),
    $('meta[name="twitter:image"]').attr("content"),
    $('meta[itemprop="image"]').attr("content"),
    $('link[rel="image_src"]').attr("href"),
    $("article img").first().attr("src"),
    $("article img").first().attr("data-src"),
  ].filter((value): value is string => Boolean(value?.trim()));

  let imageUrl: string | null = null;

  for (const candidate of imageCandidates) {
    try {
      const absoluteUrl = new URL(candidate, validated.url).toString();
      const safeImage = await validateRssUrl(absoluteUrl);
      imageUrl = safeImage.url.toString();
      break;
    } catch {
      continue;
    }
  }

  const selectors = [
    '[itemprop="articleBody"]',
    "article",
    "main",
  ];

  let content = "";

  for (const selector of selectors) {
    const element = $(selector).first().clone();

    if (!element.length) continue;

    element
      .find(
        "script, style, nav, footer, header, aside, form, button, iframe, noscript",
      )
      .remove();

    const extracted = cleanText(element.text());

    if (extracted.length > content.length) {
      content = extracted;
    }

    if (content.length >= 200) break;
  }

  if (!title) {
    throw new Error("لم نتمكن من استخراج عنوان صفحة الخبر.");
  }

  return {
    url: validated.url.toString(),
    title: title.slice(0, 500),
    description: cleanText(description).slice(0, 3000),
    content: content || cleanText(description),
    imageUrl,
    siteName: siteName.slice(0, 200),
    author: author ? cleanText(author).slice(0, 200) : null,
    publishedAt: parseDate(dateValue),
  };
}
