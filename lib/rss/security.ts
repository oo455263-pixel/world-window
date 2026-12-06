
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import * as ipaddr from "ipaddr.js";

export type ValidatedRssUrl = {
  url: URL;
  address: string;
};

function isPublicIPv4(value: string): boolean {
  try {
    if (isIP(value) !== 4) {
      return false;
    }

    const address = ipaddr.parse(value);

    return (
      address.kind() === "ipv4" &&
      address.range() === "unicast"
    );
  } catch {
    return false;
  }
}

export async function validateRssUrl(
  value: string,
): Promise<ValidatedRssUrl> {
  let url: URL;

  try {
    url = new URL(value);
  } catch {
    throw new Error("رابط مصدر RSS غير صالح.");
  }

  if (url.protocol !== "https:") {
    throw new Error("يسمح بروابط HTTPS فقط.");
  }

  if (url.username || url.password) {
    throw new Error(
      "لا يسمح ببيانات تسجيل الدخول داخل الرابط.",
    );
  }

  if (url.port && url.port !== "443") {
    throw new Error("منفذ الاتصال غير مسموح.");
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
    hostname.endsWith(".internal")
  ) {
    throw new Error("هذا العنوان غير مسموح.");
  }

  const ipVersion = isIP(hostname);

  if (ipVersion === 6) {
    throw new Error(
      "عناوين IPv6 غير مدعومة لمصادر RSS حالياً.",
    );
  }

  if (ipVersion === 4) {
    if (!isPublicIPv4(hostname)) {
      throw new Error(
        "عنوان IP خاص أو محلي أو محجوز وغير مسموح.",
      );
    }

    return {
      url,
      address: hostname,
    };
  }

  let addresses;

  try {
    addresses = await lookup(hostname, {
      all: true,
      family: 4,
      verbatim: true,
    });
  } catch {
    throw new Error(
      "تعذر التحقق من عنوان مصدر RSS.",
    );
  }

  if (
    addresses.length === 0 ||
    addresses.some(
      (entry) => !isPublicIPv4(entry.address),
    )
  ) {
    throw new Error(
      "المصدر يشير إلى عنوان شبكة غير مسموح.",
    );
  }

  return {
    url,
    address: addresses[0].address,
  };
}
