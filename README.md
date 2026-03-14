# web-to-markdown

Crawls all internal links on a webpage and saves each page as a Markdown file.

---

## TL;DR

```bash
./update-playwright.sh
docker compose run --rm web-to-md https://example.com
# Markdown files appear in ./output/
```

---

## What it does

Starting from a seed URL, the crawler:

1. Loads the page using a headless Chromium browser (JavaScript rendered)
2. Collects all same-origin links
3. Visits each link and converts the page body to Markdown
4. Saves one `.md` file per page into `./output/`

Scripts, styles, iframes, and SVGs are stripped. Each file is prefixed with its source URL.

---

## Requirements

- [Docker](https://docs.docker.com/get-docker/) with Compose V2
- `npm` (only used to check the latest Playwright version during build)

No browser installation needed — everything runs inside the container.

---

## Installation

```bash
git clone https://github.com/your-username/web-to-markdown.git
cd web-to-markdown
./update-playwright.sh
```

This checks for the latest Playwright release, updates the `Dockerfile` if needed, and builds the image (~800 MB download, one-time).

---

## Usage

```bash
docker compose run --rm web-to-md <URL>
```

**Example:**

```bash
docker compose run --rm web-to-md https://stephango.com/
```

Output files are written to `./output/` on your host machine. Filenames are derived from the URL path, e.g.:

```
output/
  stephango.com.md
  stephango.com_about.md
  stephango.com_writing.md
  ...
```

---

## Configuration

Edit the `CONFIG` block at the top of [`src/index.ts`](src/index.ts):

| Key | Default | Description |
|---|---|---|
| `outputDir` | `./output` | Where Markdown files are saved (inside the container) |
| `delayMs` | `500` | Polite delay between requests (ms) |
| `timeoutMs` | `30000` | Page load timeout (ms) |
| `waitUntil` | `networkidle` | Playwright navigation wait condition |

After changing the source, rebuild with:

```bash
./update-playwright.sh
```

---

## Updating Playwright

`./update-playwright.sh` handles this automatically — it checks npm for the latest Playwright version, updates the `Dockerfile` if needed, and rebuilds the image. Run it whenever you want to update:

```bash
./update-playwright.sh
```

To schedule automatic updates (e.g. every Monday at 9am):

```bash
crontab -e
# add: 0 9 * * 1 cd /path/to/web-to-markdown && ./update-playwright.sh
```
