import fs from "node:fs/promises";
import path from "node:path";
import Parser from "rss-parser";

const CONFIG_PATH = path.resolve("feeds.json");
const OUTPUT_PATH = path.resolve("data/news.json");

const parser = new Parser({
  timeout: 15000,
  headers: {
    "User-Agent": "AutomatedStaticRSSSite/1.0",
  },
});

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

  return (feed.items || []).map((item) => ({
    title: (item.title || "Untitled").trim(),
    link: (item.link || "").trim(),
    guid: item.guid ? String(item.guid).trim() : "",
    publishedAt: item.isoDate || item.pubDate || null,
    timestamp: parseTimestamp(item),
    source: sourceTitle,
    summary: (item.contentSnippet || item.summary || "").trim().slice(0, 280),
  }));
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
  console.log(`Saved ${uniqueItems.length} items to ${OUTPUT_PATH}`);
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
       
