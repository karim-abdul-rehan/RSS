import fs from "node:fs/promises";
import path from "node:path";

const DATA_PATH = path.resolve("data/news.json");
const DIST_DIR = path.resolve("dist");

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function safeHref(url) {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" || parsed.protocol === "https:" ? parsed.href : "#";
  } catch {
    return "#";
  }
}

function formatDate(isoString) {
  if (!isoString) return "";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "";
  return date.toUTCString().replace(":00 GMT", " UTC");
}

async function main() {
  const raw = await fs.readFile(DATA_PATH, "utf8");
  const data = JSON.parse(raw);
  const items = Array.isArray(data.items) ? data.items : [];

  const sourceCounts = new Map();
  for (const item of items) {
    const src = item.source || "Unknown Source";
    sourceCounts.set(src, (sourceCounts.get(src) || 0) + 1);
  }

  const filterButtonsHtml = [
    `<button type="button" class="filter-btn active" data-source="all">All (${items.length})</button>`,
    ...Array.from(sourceCounts.entries()).map(
      ([source, count]) =>
        `<button type="button" class="filter-btn" data-source="${escapeHtml(source)}">${escapeHtml(source)} (${count})</button>`
    ),
  ].join("\n        ");

  const listItemsHtml = items
    .map((item, idx) => {
      const source = item.source || "Unknown Source";
      const dateText = formatDate(item.publishedAt);
      const searchBlob = `${item.title || ""} ${item.summary || ""} ${source}`.toLowerCase();
      const itemKey = item.guid || item.link || `${source}-${idx}`;

      return `
        <button
          type="button"
          class="feed-item"
          data-index="${idx}"
          data-key="${escapeHtml(itemKey)}"
          data-source="${escapeHtml(source)}"
          data-search="${escapeHtml(searchBlob)}"
        >
          <div class="item-meta">
            <span class="unread-dot" aria-hidden="true"></span>
            <span class="source-tag">${escapeHtml(source)}</span>
            ${dateText ? `<span class="item-date">${escapeHtml(dateText)}</span>` : ""}
          </div>
          <div class="item-title">${escapeHtml(item.title)}</div>
          ${item.summary ? `<div class="item-snippet">${escapeHtml(item.summary)}</div>` : ""}
        </button>`;
    })
    .join("\n");

  // Safely embed JSON data for the client-side reader pane
  const embeddedItems = items.map((item) => ({
    title: item.title || "Untitled",
    link: safeHref(item.link),
    source: item.source || "Unknown Source",
    author: item.author || "",
    publishedAt: formatDate(item.publishedAt),
    contentHtml: item.contentHtml || (item.summary ? `<p>${escapeHtml(item.summary)}</p>` : "<p>No content provided in this RSS feed.</p>"),
  }));
  const safeJson = JSON.stringify(embeddedItems).replace(/</g, "\\u003c");

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(data.siteTitle)}</title>
  <style>
    :root {
      color-scheme: light dark;
      --bg: #f1f5f9;
      --panel: #ffffff;
      --panel-alt: #f8fafc;
      --text: #0f172a;
      --muted: #64748b;
      --border: #e2e8f0;
      --accent: #2563eb;
      --accent-soft: rgba(37, 99, 235, 0.12);
    }
    @media (prefers-color-scheme: dark) {
      :root {
        --bg: #090d16;
        --panel: #111827;
        --panel-alt: #0f172a;
        --text: #f1f5f9;
        --muted: #94a3b8;
        --border: #1e293b;
        --accent: #60a5fa;
        --accent-soft: rgba(96, 165, 250, 0.16);
      }
    }
    * { box-sizing: border-box; }
    html, body { height: 100%; margin: 0; font-family: system-ui, -apple-system, sans-serif; background: var(--bg); color: var(--text); }

    .app { display: grid; grid-template-columns: 390px 1fr; height: 100vh; overflow: hidden; }

    /* Left Feed List */
    .sidebar { display: flex; flex-direction: column; background: var(--panel); border-right: 1px solid var(--border); height: 100vh; overflow: hidden; }
    .sidebar-header { padding: 1rem; border-bottom: 1px solid var(--border); background: var(--panel-alt); }
    .sidebar-header h1 { margin: 0 0 0.2rem; font-size: 1.15rem; }
    .updated { font-size: 0.75rem; color: var(--muted); margin-bottom: 0.65rem; }
    .search-input {
      width: 100%; padding: 0.5rem 0.75rem; font-size: 0.88rem;
      border-radius: 8px; border: 1px solid var(--border); background: var(--panel); color: var(--text);
    }
    .search-input:focus { outline: 2px solid var(--accent); outline-offset: 1px; }
    .filters { display: flex; gap: 0.35rem; overflow-x: auto; padding-top: 0.6rem; scrollbar-width: thin; }
    .filter-btn {
      padding: 0.25rem 0.6rem; font-size: 0.75rem; border-radius: 999px;
      border: 1px solid var(--border); background: var(--panel); color: var(--muted);
      cursor: pointer; white-space: nowrap;
    }
    .filter-btn.active { background: var(--accent-soft); border-color: var(--accent); color: var(--accent); font-weight: 600; }

    .feed-list { flex: 1; overflow-y: auto; }
    .feed-item {
      display: block; width: 100%; text-align: left; background: transparent; color: inherit;
      border: 0; border-bottom: 1px solid var(--border); padding: 0.85rem 1rem; cursor: pointer;
    }
    .feed-item:hover { background: var(--panel-alt); }
    .feed-item.selected { background: var(--accent-soft); border-left: 3px solid var(--accent); }
    .feed-item[hidden] { display: none; }
    .feed-item.read .item-title { font-weight: 400; color: var(--muted); }
    .feed-item.read .unread-dot { opacity: 0; }

    .item-meta { display: flex; align-items: center; gap: 0.45rem; font-size: 0.74rem; color: var(--muted); margin-bottom: 0.25rem; }
    .unread-dot { width: 7px; height: 7px; border-radius: 50%; background: var(--accent); flex-shrink: 0; }
    .source-tag { font-weight: 600; color: var(--accent); }
    .item-date { margin-left: auto; }
    .item-title { font-size: 0.93rem; font-weight: 600; line-height: 1.35; margin-bottom: 0.25rem; }
    .item-snippet { font-size: 0.8rem; color: var(--muted); display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }

    /* Right Reader Pane */
    .reader { display: flex; flex-direction: column; height: 100vh; overflow-y: auto; background: var(--panel); }
    .reader-toolbar {
      position: sticky; top: 0; z-index: 10; display: flex; align-items: center; gap: 0.5rem;
      padding: 0.65rem 1.25rem; background: var(--panel-alt); border-bottom: 1px solid var(--border);
    }
    .tool-btn {
      padding: 0.35rem 0.7rem; font-size: 0.8rem; border-radius: 6px;
      border: 1px solid var(--border); background: var(--panel); color: var(--text); cursor: pointer; text-decoration: none;
    }
    .tool-btn:hover { border-color: var(--accent); color: var(--accent); }
    .back-btn { display: none; }
    .open-orig { margin-left: auto; background: var(--accent); color: #fff; border-color: var(--accent); font-weight: 500; }
    .open-orig:hover { opacity: 0.9; color: #fff; }

    .reader-body { max-width: 720px; width: 100%; margin: 0 auto; padding: 2rem 1.5rem 5rem; }
    .article-meta { font-size: 0.82rem; color: var(--muted); margin-bottom: 0.5rem; }
    .article-title { margin: 0 0 1.5rem; font-size: 1.65rem; line-height: 1.25; }
    .article-content { font-size: 1.02rem; line-height: 1.72; word-wrap: break-word; }
    .article-content img { max-width: 100%; height: auto; border-radius: 8px; margin: 1rem 0; }
    .article-content pre { background: var(--panel-alt); border: 1px solid var(--border); padding: 0.9rem; border-radius: 8px; overflow-x: auto; }
    .article-content blockquote { border-left: 3px solid var(--accent); margin: 1rem 0; padding-left: 1rem; color: var(--muted); }
    .article-content a { color: var(--accent); }
    .placeholder { margin: auto; text-align: center; color: var(--muted); padding: 2rem; }

    /* Mobile layout: slide between list and full-article reader */
    @media (max-width: 820px) {
      .app { grid-template-columns: 1fr; }
      .reader { display: none; }
      .app.reading .sidebar { display: none; }
      .app.reading .reader { display: flex; }
      .back-btn { display: inline-block; }
    }
  </style>
</head>
<body>
  <div id="app" class="app">
    <aside class="sidebar">
      <div class="sidebar-header">
        <h1>${escapeHtml(data.siteTitle)}</h1>
        <div class="updated">Updated ${escapeHtml(formatDate(data.updatedAt))} · ${items.length} posts</div>
        <input id="search-input" class="search-input" type="search" placeholder="Search articles… (/)" autocomplete="off" />
        <div class="filters">${filterButtonsHtml}</div>
      </div>
      <div id="feed-list" class="feed-list">
        ${listItemsHtml || '<p style="padding:1rem;color:var(--muted)">No articles yet.</p>'}
      </div>
    </aside>

    <main id="reader" class="reader">
      <div class="reader-toolbar">
        <button id="back-btn" class="tool-btn back-btn" type="button">← Back</button>
        <button id="prev-btn" class="tool-btn" type="button" title="Previous (k)">↑ Prev</button>
        <button id="next-btn" class="tool-btn" type="button" title="Next (j)">↓ Next</button>
        <button id="unread-btn" class="tool-btn" type="button">Mark Unread</button>
        <a id="open-orig" class="tool-btn open-orig" href="#" target="_blank" rel="noopener noreferrer">Open Original ↗</a>
      </div>
      <div id="reader-placeholder" class="placeholder">Select an article from the feed to read it here.</div>
      <article id="reader-body" class="reader-body" hidden>
        <div id="article-meta" class="article-meta"></div>
        <h2 id="article-title" class="article-title"></h2>
        <div id="article-content" class="article-content"></div>
      </article>
    </main>
  </div>

  <script id="feed-data" type="application/json">${safeJson}</script>
  <script>
    (() => {
      const items = JSON.parse(document.getElementById("feed-data").textContent);
      const app = document.getElementById("app");
      const feedButtons = Array.from(document.querySelectorAll(".feed-item"));
      const filterButtons = Array.from(document.querySelectorAll(".filter-btn"));
      const searchInput = document.getElementById("search-input");
      const reader = document.getElementById("reader");
      const placeholder = document.getElementById("reader-placeholder");
      const readerBody = document.getElementById("reader-body");
      const articleMeta = document.getElementById("article-meta");
      const articleTitle = document.getElementById("article-title");
      const articleContent = document.getElementById("article-content");
      const openOrig = document.getElementById("open-orig");
      const unreadBtn = document.getElementById("unread-btn");

      const STORAGE_KEY = "rss_reader_read_keys_v1";
      const readSet = new Set(JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]"));

      let activeSource = "all";
      let currentIndex = -1;

      function saveReadState() {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(Array.from(readSet).slice(-500)));
      }

      // Restore read markers
      for (const btn of feedButtons) {
        if (readSet.has(btn.dataset.key)) btn.classList.add("read");
      }

      function openArticle(index, pushMobileView = true) {
        const item = items[index];
        const btn = feedButtons[index];
        if (!item || !btn) return;

        currentIndex = index;
        for (const b of feedButtons) b.classList.toggle("selected", b === btn);

        readSet.add(btn.dataset.key);
        btn.classList.add("read");
        saveReadState();

        articleMeta.textContent = [item.source, item.author, item.publishedAt].filter(Boolean).join(" · ");
        articleTitle.textContent = item.title;
        articleContent.innerHTML = item.contentHtml;
        openOrig.href = item.link;

        placeholder.hidden = true;
        readerBody.hidden = false;
        reader.scrollTop = 0;
        btn.scrollIntoView({ block: "nearest" });

        if (pushMobileView) app.classList.add("reading");
      }

      function getVisibleIndices() {
        return feedButtons
          .filter((btn) => !btn.hidden)
          .map((btn) => Number(btn.dataset.index));
      }

      function stepArticle(delta) {
        const visible = getVisibleIndices();
        if (!visible.length) return;
        const pos = visible.indexOf(currentIndex);
        const nextPos = pos === -1 ? 0 : Math.min(Math.max(pos + delta, 0), visible.length - 1);
        openArticle(visible[nextPos]);
      }

      function applyFilters() {
        const q = searchInput.value.trim().toLowerCase();
        for (const btn of feedButtons) {
          const matchSrc = activeSource === "all" || btn.dataset.source === activeSource;
          const matchQ = !q || btn.dataset.search.includes(q);
          btn.hidden = !(matchSrc && matchQ);
        }
      }

      for (const btn of feedButtons) {
        btn.addEventListener("click", () => openArticle(Number(btn.dataset.index)));
      }

      for (const btn of filterButtons) {
        btn.addEventListener("click", () => {
          activeSource = btn.dataset.source;
          for (const other of filterButtons) other.classList.toggle("active", other === btn);
          applyFilters();
        });
      }

      searchInput.addEventListener("input", applyFilters);
      document.getElementById("back-btn").addEventListener("click", () => app.classList.remove("reading"));
      document.getElementById("prev-btn").addEventListener("click", () => stepArticle(-1));
      document.getElementById("next-btn").addEventListener("click", () => stepArticle(1));

      unreadBtn.addEventListener("click", () => {
        const btn = feedButtons[currentIndex];
        if (!btn) return;
        readSet.delete(btn.dataset.key);
        btn.classList.remove("read");
        saveReadState();
      });

      document.addEventListener("keydown", (e) => {
        if (document.activeElement === searchInput) {
          if (e.key === "Escape") { searchInput.value = ""; applyFilters(); searchInput.blur(); }
          return;
        }
        if (e.key === "/") { e.preventDefault(); searchInput.focus(); }
        else if (e.key === "j") stepArticle(1);
        else if (e.key === "k") stepArticle(-1);
      });

      // Automatically open the newest post on desktop load
      if (items.length > 0 && window.innerWidth > 820) {
        openArticle(0, false);
      }
    })();
  </script>
</body>
</html>`;

  await fs.mkdir(DIST_DIR, { recursive: true });
  await fs.writeFile(path.join(DIST_DIR, "index.html"), html, "utf8");
  await fs.writeFile(path.join(DIST_DIR, "news.json"), raw, "utf8");
  console.log(`Built Feeder-style reader app in ${DIST_DIR}`);
}

main().catch((err) => {
  console.error("Build error:", err);
  process.exit(1);
});
    
