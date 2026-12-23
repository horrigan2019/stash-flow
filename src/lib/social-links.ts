/**
 * Helpers for recipe links shared from social apps (Facebook, Instagram, …):
 * unwrap their redirect links, find links in captions or copied comments,
 * and read the caption a public post shares in its meta tags.
 */
import { publicHttpUrl } from "@/lib/public-fetch";

const SOCIAL_HOSTS = [
  "facebook.com",
  "fb.com",
  "fb.watch",
  "instagram.com",
  "threads.net",
  "tiktok.com",
  "pinterest.com",
  "pin.it",
  "x.com",
  "twitter.com",
];

export function isSocialHost(url: URL): boolean {
  const host = url.hostname.toLowerCase().replace(/^www\./, "");
  return SOCIAL_HOSTS.some((social) => host === social || host.endsWith(`.${social}`));
}

const TRACKING_PARAM = /^(fbclid|gclid|igshid|mibextid|utm_[a-z]+|__tn__|__cft__\[?\d*\]?)$/i;

/**
 * Links copied from Facebook comments are wrapped as l.facebook.com/l.php?u=…
 * Unwrap them so we load the recipe site itself, and drop tracking params.
 */
export function unwrapSocialLink(url: URL): URL {
  let current = url;
  for (let i = 0; i < 3; i++) {
    const host = current.hostname.toLowerCase();
    const wrapped =
      /^(l|lm)\.facebook\.com$/.test(host) || /^l\.instagram\.com$/.test(host)
        ? current.searchParams.get("u")
        : null;
    const next = wrapped ? publicHttpUrl(wrapped) : null;
    if (!next) break;
    current = next;
  }
  const clean = new URL(current.toString());
  for (const key of [...clean.searchParams.keys()]) {
    if (TRACKING_PARAM.test(key)) clean.searchParams.delete(key);
  }
  return clean;
}

/** All http(s) links in a block of text, unwrapped, recipe sites first. */
export function linksInText(text: string): URL[] {
  const found = text.match(/https?:\/\/[^\s<>"')\]]+/gi) || [];
  const seen = new Set<string>();
  const links: URL[] = [];
  for (const raw of found) {
    const parsed = publicHttpUrl(raw);
    if (!parsed) continue;
    const url = unwrapSocialLink(parsed);
    if (seen.has(url.toString())) continue;
    seen.add(url.toString());
    links.push(url);
  }
  return links.sort((a, b) => Number(isSocialHost(a)) - Number(isSocialHost(b)));
}

function decodeEntities(value: string): string {
  return value
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(Number(dec)))
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&");
}

/** The post caption a social page shares in its og:/twitter: meta tags, if any. */
export function socialCaption(html: string): { title: string; text: string; image?: string } {
  const meta = (name: string) => {
    const re = new RegExp(
      `<meta[^>]+(?:property|name)=["']${name}["'][^>]*content=["']([^"']*)["']|<meta[^>]+content=["']([^"']*)["'][^>]*(?:property|name)=["']${name}["']`,
      "i"
    );
    const match = html.match(re);
    return match ? decodeEntities(match[1] ?? match[2] ?? "").trim() : "";
  };
  const title = meta("og:title") || meta("twitter:title");
  const text = meta("og:description") || meta("twitter:description") || meta("description");
  const ogImage = meta("og:image");
  const image = /^https:\/\//.test(ogImage) ? ogImage : undefined;
  return { title, text, image };
}

