
type ImageResult = {
  url: string | null;
  source: "rss" | "og:image" | "none";
};

function decodeHtml(value: string): string {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

function isValidImageUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

function getMetaContent(html: string, key: string): string | null {
  const tags = html.match(/<meta\b[^>]*>/gi) || [];

  for (const tag of tags) {
    const attributes: Record<string, string> = {};

    const regex =
      /([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g;

    let match: RegExpExecArray | null;

    while ((match = regex.exec(tag)) !== null) {
      attributes[match[1].toLowerCase()] =
        match[2] ?? match[3] ?? match[4] ?? "";
    }

    const property = attributes.property || attributes.name;

    if (property?.toLowerCase() === key.toLowerCase()) {
      return attributes.content
        ? decodeHtml(attributes.content)
        : null;
    }
  }

  return null;
}

export async function getArticleImage(
  articleUrl: string,
  rssImage?: string | null
): Promise<ImageResult> {
  if (rssImage && isValidImageUrl(rssImage)) {
    return {
      url: rssImage,
      source: "rss",
    };
  }

  try {
    const pageUrl = new URL(articleUrl);

    if (!["http:", "https:"].includes(pageUrl.protocol)) {
      return { url: null, source: "none" };
    }

    const response = await fetch(pageUrl, {
        redirect: "manual",
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; NewsPlatform/1.0)",
      },
      signal: AbortSignal.timeout(15000),
    });

    if (!response.ok) {
      return { url: null, source: "none" };
    }

    const html = await response.text();

    const image =
      getMetaContent(html, "og:image") ||
      getMetaContent(html, "twitter:image");

    if (!image) {
      return { url: null, source: "none" };
    }

    const absoluteUrl = new URL(image, pageUrl).toString();

    if (!isValidImageUrl(absoluteUrl)) {
      return { url: null, source: "none" };
    }

    return {
      url: absoluteUrl,
      source: "og:image",
    };
  } catch (error) {
    console.error("Image extraction failed:", error);
    return { url: null, source: "none" };
  }
}
