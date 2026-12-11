# Automated Static RSS Reader

A zero-touch static RSS reader powered by **GitHub Actions** and **GitHub Pages**. It periodically fetches multiple RSS/Atom feeds, deduplicates articles, sanitizes full-text HTML content, and builds a split-pane Feeder-style web app—without requiring a backend server or database.

## Features

- **Automated Hourly Updates:** GitHub Actions fetches feeds and redeploys the site automatically on a cron schedule.
- **Full-Article Reader View:** Split-pane desktop layout and mobile slide-over view display sanitized full-text HTML (`content:encoded` / `description`) inline instead of immediately redirecting away.
- **Read/Unread Tracking:** Tracks read articles locally in the browser (`localStorage`) with unread indicators, **Mark Unread**, and **Open Original** buttons.
- **Instant Search & Source Filters:** Filter posts by source pill or search across titles, summaries, and sources with zero network requests.
- **Keyboard Shortcuts:** Navigate quickly with `/` (search), `J` (next article), `K` (previous article), and `Esc` (clear search).
- **Resilient Feed Parsing:** Handles per-feed timeouts and network errors gracefully so a single broken URL never fails the site build.
- **Static JSON Endpoint:** Publishes the cleaned, deduplicated feed dataset at `/news.json`.

---

### Project Structure

```text
├── .github/
│   └── workflows/
│       └── update-site.yml   # Scheduled build & GitHub Pages deployment
├── data/
│   └── news.json             # Generated feed data (created during build)
├── dist/
│   ├── index.html            # Generated static reader app
│   └── news.json             # Public JSON feed copy
├── scripts/
│   ├── fetch-rss.js          # Fetches, deduplicates, and sanitizes RSS feeds
│   └── build-site.js         # Compiles data/news.json into dist/index.html
├── feeds.json                # Your RSS feed list and site metadata
└── package.json
```

### Quick Start & Deployment
1. Configure Your Feeds
Edit feeds.json to set your site title, article limit, and RSS/Atom feed URLs:
```json
{
  "siteTitle": "My Automated News Hub",
  "siteDescription": "Latest posts and news updated automatically via RSS.",
  "maxItems": 60,
  "feeds": [
    {
      "name": "Hacker News",
      "url": "[https://hnrss.org/frontpage](https://hnrss.org/frontpage)"
    },
    {
      "name": "CSS-Tricks",
      "url": "[https://css-tricks.com/feed/](https://css-tricks.com/feed/)"
    },
    {
      "name": "BBC World News",
      "url": "[https://feeds.bbci.co.uk/news/world/rss.xml](https://feeds.bbci.co.uk/news/world/rss.xml)"
    }
  ]
}
```
3. Enable GitHub Pages
 * Push this repository to GitHub on the main branch.
 * Open your repository on GitHub and go to Settings → Pages.
 * Under Build and deployment → Source, choose GitHub Actions.
3. Run the First Build
 * Go to the Actions tab in your repository.
 * Select Update RSS and Deploy Site and click Run workflow.
 * Once the workflow completes, your site will be live at https://<your-username>.github.io/<repo-name>/.
From this point forward, GitHub Actions automatically fetches new articles and updates your live site every hour.
Local Development
Requires **Node.js 20+**.
```bash
npm install     #Install dependencies

npm run fetch    #Fetch RSS feeds into data/news.json

npm run build    #Build the static HTML site into dist/

npm run update    #Run both fetch and build together

npx serve dist    #To preview the built site locally, serve the dist/ directory with any static server:
```
Customization
Change Update Frequency
Edit the cron expression in .github/workflows/update-site.yml (times are in UTC):
```yaml
on:
  schedule:
    - cron: "0 * * * *" # Every hour
    # - cron: "*/30 * * * *" # Every 30 minutes
    # - cron: "0 */6 * * *"  # Every 6 hours
```
Keyboard Shortcuts
| Key | Action |
|---|---|
| / | Focus the search input |
| J | Open the next article |
| K | Open the previous article |
| Esc | Clear and unfocus the search input |
## Notes & Limitations
 * Excerpt-only feeds: Some publishers only include a short summary in their RSS feed rather than full article HTML. For those entries, the reader displays all content provided by the feed alongside the Open Original ↗ button.
 * GitHub Actions inactivity rule: On public repositories, GitHub disables scheduled workflows if there are no repository commits for 60 consecutive days. If updates pause after two months of inactivity, re-enable the workflow in the Actions tab.


