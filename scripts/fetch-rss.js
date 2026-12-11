import fs from "node:fs/promises";
import path from "node:path";
import Parser from "rss-parser";
import sanitizeHtml from "sanitize-html";

const CONFIG_PATH = path.resolve("feeds.json");
const OUTPUT_PATH = path.resolve("data/news.json");

const parser = new Parser({
  timeout: 15000,
  headers: {
    "User-Agent": "AutomatedStaticRSSSite/1.0",
  },
  customFields: {
    item: [
      ["content:encoded", "contentEncoded"],
      ["description", "description"],
    ],
  },
});

function cleanHtml(rawHtml) {
  if (!rawHtml) return "";
  return sanitizeHtml(rawHtml, {
    allowedTags: [
      "p", "br", "b", "strong", "i", "em", "u", "s", "blockquote",
      "h1", "h2", "h3", "h4", "ul", "ol", "li", "pre", "code",
      "a", "img", "figure", "figcaption", "hr", "table", "thead", "tbody", "tr", "th", "td"
    ],
    allowedAttributes: {
      a: ["href", "title", "target", "rel"],
      img: ["src", "alt", "title", "width", "height"],
    },
    allowedSchemes: ["http", "https"],
    transformTags: {
      a: sanitizeHtml.simpleTransform("a", {
        target: "_blank",
        rel: "noopener noreferrer",
      }),
    },
  });
}

function normalizeUrl(rawUrl) {
  if (!rawUrl) return "";
  try {
    const u = new URL(rawUrl.trim());
    u.hash = "";
    for (const param of ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content"]) {
      u.searchParams.delete(param);
    }
    return u.toString().replace(/\/+$/, "").toLowerCase();
  } catch {
    return rawUrl.trim().toLowerCase();
  }
}

function getDedupeKey(item) {
  const linkKey = normalizeUrl(item.link);
  if (linkKey) return `link:${linkKey}`;

  if (item.guid && String(item.guid).trim()) {
    return `guid:${String(item.guid).trim().toLowerCase()}`;
  }

  const title = (item.title || "").trim().toLowerCase().replace(/\s+/g, " ");
  const datePart = (item.isoDate || item.pubDate || "").slice(0, 10);
  return `title:${title}|${datePart}`;
}

function parseTimestamp(item) {
  const raw = item.isoDate || item.pubDate;
  const ms = raw ? Date.parse(raw) : NaN;
  return Number.isNaN(ms) ? 0 : ms;
}

async function fetchSingleFeed(feedConfig) {
  const feed = await parser.parseURL(feedConfig.url);
  const sourceTitle = feedConfig.name || feed.title?.trim() || "Unknown Source";

  return (feed.items || []).map((item) => {
    const rawBody = item.contentEncoded || item.content || item.description || item.summary || "";
    const contentHtml = cleanHtml(rawBody);

    return {
      title: (item.title || "Untitled").trim(),
      link: (item.link || "").trim(),
      guid: item.guid ? String(item.guid).trim() : "",
      author: (item.creator || item.author || "").trim(),
      publishedAt: item.isoDate || item.pubDate || null,
      timestamp: parseTimestamp(item),
      source: sourceTitle,
      summary: (item.contentSnippet || item.summary || "").trim().slice(0, 220),
      contentHtml,
    };
  });
}

async function main() {
  const rawConfig = await fs.readFile(CONFIG_PATH, "utf8");
  const config = JSON.parse(rawConfig);
  const feeds = Array.isArray(config.feeds) ? config.feeds : [];
  const maxItems = Number(config.maxItems) || 60;

  const results = await Promise.allSettled(feeds.map(fetchSingleFeed));

  const allItems = [];
  for (let i = 0; i < results.length; i++) {
    const result = results[i];
    if (result.status === "fulfilled") {
      allItems.push(...result.value);
    } else {
      console.warn(`Skipped "${feeds[i].name}" (${feeds[i].url}):`, result.reason?.message || result.reason);
    }
  }

  allItems.sort((a, b) => b.timestamp - a.timestamp);

  const seen = new Set();
  const uniqueItems = [];

  for (const item of allItems) {
    const key = getDedupeKey(item);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    uniqueItems.push(item);
    if (uniqueItems.length >= maxItems) break;
  }

  const output = {
    siteTitle: config.siteTitle || "News Feed",
    siteDescription: config.siteDescription || "",
    updatedAt: new Date().toISOString(),
    count: uniqueItems.length,
    items: uniqueItems,
  };

  await fs.mkdir(path.dirname(OUTPUT_PATH), { recursive: true });
  await fs.writeFile(OUTPUT_PATH, `${JSON.stringify(output, null, 2)}\n`, "utf8");
  console.log(`Saved ${uniqueItems.length} full-content items to ${OUTPUT_PATH}`);
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
      
