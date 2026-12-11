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

  // Count articles per source for the filter pills
  const sourceCounts = new Map();
  for (const item of items) {
    const src = item.source || "Unknown Source";
    sourceCounts.set(src, (sourceCounts.get(src) || 0) + 1);
  }

  const filterButtonsHtml = [
    `<button type="button" class="filter-btn active" data-source="all" aria-pressed="true">All (${items.length})</button>`,
    ...Array.from(sourceCounts.entries()).map(
      ([source, count]) =>
        `<button type="button" class="filter-btn" data-source="${escapeHtml(source)}" aria-pressed="false">${escapeHtml(source)} (${count})</button>`
    ),
  ].join("\n        ");

  const cardsHtml = items
    .map((item) => {
      const source = item.source || "Unknown Source";
      const dateText = formatDate(item.publishedAt);
      const searchBlob = `${item.title || ""} ${item.summary || ""} ${source}`.toLowerCase();

      return `
        <article class="card" data-source="${escapeHtml(source)}" data-search="${escapeHtml(searchBlob)}">
          <div class="meta">
            <span class="badge">${escapeHtml(source)}</span>
            ${dateText ? `<time datetime="${escapeHtml(item.publishedAt)}">${escapeHtml(dateText)}</time>` : ""}
          </div>
          <h2><a href="${escapeHtml(safeHref(item.link))}" target="_blank" rel="noopener noreferrer">${escapeHtml(item.title)}</a></h2>
          ${item.summary ? `<p>${escapeHtml(item.summary)}</p>` : ""}
        </article>`;
    })
    .join("\n");

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(data.siteTitle)}</title>
  <style>
    :root {
      color-scheme: light dark;
      --bg: #f8fafc;
      --card: #ffffff;
      --text: #0f172a;
      --muted: #475569;
      --border: #e2e8f0;
      --accent: #2563eb;
      --accent-soft: rgba(37, 99, 235, 0.12);
    }
    @media (prefers-color-scheme: dark) {
      :root {
        --bg: #0b1120;
        --card: #111827;
        --text: #f1f5f9;
        --muted: #94a3b8;
        --border: #1e293b;
        --accent: #60a5fa;
        --accent-soft: rgba(96, 165, 250, 0.16);
      }
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: system-ui, -apple-system, sans-serif;
      background: var(--bg);
      color: var(--text);
      line-height: 1.5;
    }
    main { max-width: 780px; margin: 0 auto; padding: 2rem 1rem 4rem; }
    header { margin-bottom: 1.5rem; border-bottom: 1px solid var(--border); padding-bottom: 1rem; }
    h1 { margin: 0 0 0.25rem; font-size: 1.75rem; }
    .subtitle { margin: 0; color: var(--muted); font-size: 0.95rem; }
    .updated { margin-top: 0.5rem; font-size: 0.8rem; color: var(--muted); }

    .controls { display: flex; flex-direction: column; gap: 0.75rem; margin-bottom: 1.25rem; }
    .search-row { display: flex; gap: 0.5rem; align-items: center; }
    .search-input {
      width: 100%;
      padding: 0.6rem 0.85rem;
      font-size: 0.95rem;
      border-radius: 8px;
      border: 1px solid var(--border);
      background: var(--card);
      color: var(--text);
    }
    .search-input:focus { outline: 2px solid var(--accent); outline-offset: 1px; }
    .clear-btn {
      padding: 0.6rem 0.85rem;
      font-size: 0.85rem;
      border-radius: 8px;
      border: 1px solid var(--border);
      background: var(--card);
      color: var(--muted);
      cursor: pointer;
      white-space: nowrap;
    }
    .clear-btn:hover { color: var(--text); border-color: var(--accent); }
    .clear-btn[hidden] { display: none; }

    .filters { display: flex; flex-wrap: wrap; gap: 0.45rem; }
    .filter-btn {
      padding: 0.35rem 0.75rem;
      font-size: 0.82rem;
      font-weight: 500;
      border-radius: 999px;
      border: 1px solid var(--border);
      background: var(--card);
      color: var(--muted);
      cursor: pointer;
      transition: background 0.15s, color 0.15s, border-color 0.15s;
    }
    .filter-btn:hover { border-color: var(--accent); color: var(--text); }
    .filter-btn.active {
      background: var(--accent-soft);
      border-color: var(--accent);
      color: var(--accent);
      font-weight: 600;
    }

    .status-bar { font-size: 0.82rem; color: var(--muted); margin-bottom: 0.85rem; }
    .card {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 1.1rem 1.25rem;
      margin-bottom: 1rem;
    }
    .card[hidden] { display: none; }
    .meta {
      display: flex;
      flex-wrap: wrap;
      gap: 0.6rem;
      align-items: center;
      font-size: 0.8rem;
      color: var(--muted);
      margin-bottom: 0.4rem;
    }
    .badge { font-weight: 600; color: var(--accent); }
    h2 { margin: 0 0 0.45rem; font-size: 1.1rem; line-height: 1.35; }
    h2 a { color: inherit; text-decoration: none; }
    h2 a:hover { color: var(--accent); text-decoration: underline; }
    p { margin: 0; color: var(--muted); font-size: 0.92rem; }
    .empty-state {
      text-align: center;
      padding: 2.5rem 1rem;
      background: var(--card);
      border: 1px dashed var(--border);
      border-radius: 10px;
      color: var(--muted);
    }
    .empty-state[hidden] { display: none; }
  </style>
</head>
<body>
  <main>
    <header>
      <h1>${escapeHtml(data.siteTitle)}</h1>
      <p class="subtitle">${escapeHtml(data.siteDescription)}</p>
      <p class="updated">Last updated: ${escapeHtml(formatDate(data.updatedAt))} · ${items.length} total articles</p>
    </header>

    <section class="controls" aria-label="Filter articles">
      <div class="search-row">
        <input
          id="search-input"
          class="search-input"
          type="search"
          placeholder="Search headlines, summaries, or sources… (press /)"
          aria-label="Search articles"
          autocomplete="off"
        />
        <button id="clear-btn" class="clear-btn" type="button" hidden>Reset</button>
      </div>
      <div id="filter-bar" class="filters" role="group" aria-label="Filter by source">
        ${filterButtonsHtml}
      </div>
    </section>

    <div id="status-bar" class="status-bar" aria-live="polite">
      Showing ${items.length} of ${items.length} articles
    </div>

    <section id="articles-list">
      ${cardsHtml || "<p>No articles available yet.</p>"}
    </section>

    <div id="empty-state" class="empty-state" hidden>
      No matching articles found. Try clearing your search or selecting "All".
    </div>
  </main>

  <script>
    (() => {
      const searchInput = document.getElementById("search-input");
      const clearBtn = document.getElementById("clear-btn");
      const filterButtons = Array.from(document.querySelectorAll(".filter-btn"));
      const cards = Array.from(document.querySelectorAll(".card"));
      const statusBar = document.getElementById("status-bar");
      const emptyState = document.getElementById("empty-state");

      let activeSource = "all";

      function applyFilters() {
        const query = searchInput.value.trim().toLowerCase();
        let visibleCount = 0;

        for (const card of cards) {
          const matchesSource = activeSource === "all" || card.dataset.source === activeSource;
          const matchesQuery = !query || card.dataset.search.includes(query);
          const show = matchesSource && matchesQuery;

          card.hidden = !show;
          if (show) visibleCount++;
        }

        statusBar.textContent = \`Showing \${visibleCount} of \${cards.length} articles\`;
        emptyState.hidden = visibleCount > 0 || cards.length === 0;
        clearBtn.hidden = !query && activeSource === "all";
      }

      searchInput.addEventListener("input", applyFilters);

      for (const btn of filterButtons) {
        btn.addEventListener("click", () => {
          activeSource = btn.dataset.source;
          for (const other of filterButtons) {
            const isActive = other === btn;
            other.classList.toggle("active", isActive);
            other.setAttribute("aria-pressed", String(isActive));
          }
          applyFilters();
        });
      }

      clearBtn.addEventListener("click", () => {
        searchInput.value = "";
        activeSource = "all";
        for (const btn of filterButtons) {
          const isAll = btn.dataset.source === "all";
          btn.classList.toggle("active", isAll);
          btn.setAttribute("aria-pressed", String(isAll));
        }
        applyFilters();
        searchInput.focus();
      });

      document.addEventListener("keydown", (e) => {
        if (e.key === "/" && document.activeElement !== searchInput && !e.metaKey && !e.ctrlKey) {
          e.preventDefault();
          searchInput.focus();
        } else if (e.key === "Escape" && document.activeElement === searchInput && searchInput.value) {
          searchInput.value = "";
          applyFilters();
        }
      });
    })();
  </script>
</body>
</html>`;

  await fs.mkdir(DIST_DIR, { recursive: true });
  await fs.writeFile(path.join(DIST_DIR, "index.html"), html, "utf8");
  await fs.writeFile(path.join(DIST_DIR, "news.json"), raw, "utf8");
  console.log(`Built static site with search & source filters in ${DIST_DIR}`);
}

main().catch((err) => {
  console.error("Build error:", err);
  process.exit(1);
});
        
