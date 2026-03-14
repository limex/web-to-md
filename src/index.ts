import { chromium, Page } from 'playwright';
import TurndownService from 'turndown';
import * as fs from 'fs';
import * as path from 'path';
import { URL } from 'url';

// ─── Configuration ────────────────────────────────────────────────────────────

const CONFIG = {
  outputDir: './output',
  delayMs: 500,          // polite delay between requests (ms)
  timeoutMs: 30_000,     // max time to wait for a page to load (ms)
  waitUntil: 'networkidle' as const, // wait until no network activity for 500ms
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Converts a URL into a safe filename by stripping the protocol
 * and replacing special characters with underscores.
 * e.g. https://example.com/docs/intro → example.com_docs_intro
 */
function urlToFilename(url: string): string {
  const stripped = url.replace(/https?:\/\//, '');
  const safe = stripped.replace(/[^a-z0-9.\-]/gi, '_');
  // Trim trailing underscores and cap length to avoid filesystem issues
  return safe.replace(/_+$/, '').substring(0, 100) + '.md';
}

/**
 * Extracts all same-origin anchor href links from the current page.
 * Runs inside the browser context via page.evaluate().
 */
async function extractLinks(page: Page, origin: string): Promise<string[]> {
  return page.evaluate((origin) => {
    const anchors = Array.from(document.querySelectorAll('a[href]'));
    return anchors
      .map((el) => (el as HTMLAnchorElement).href)
      // Keep only links that belong to the same domain
      .filter((href) => href.startsWith(origin))
      // Strip fragments (#section) so we don't double-crawl the same page
      .map((href) => href.split('#')[0])
      .filter(Boolean);
  }, origin);
}

/**
 * Navigates to a URL, waits for JS to settle, grabs the body HTML,
 * and converts it to Markdown.
 */
async function pageToMarkdown(
  page: Page,
  url: string,
  turndown: TurndownService
): Promise<string> {
  await page.goto(url, {
    waitUntil: CONFIG.waitUntil,
    timeout: CONFIG.timeoutMs,
  });

  // Grab only the body to avoid converting <head> meta tags
  const bodyHtml = await page.innerHTML('body');
  const markdown = turndown.turndown(bodyHtml);

  return `# Source: ${url}\n\n${markdown}`;
}

// ─── Main ─────────────────────────────────────────────────────────────────────

async function main() {
  const seedUrl = process.argv[2];

  if (!seedUrl) {
    console.error('❌  Usage: ts-node src/index.ts <URL>');
    console.error('    Example: ts-node src/index.ts https://example.com');
    process.exit(1);
  }

  // Validate the URL before we do anything
  let parsedSeed: URL;
  try {
    parsedSeed = new URL(seedUrl);
  } catch {
    console.error(`❌  Invalid URL: "${seedUrl}"`);
    process.exit(1);
  }

  // Ensure the output directory exists
  fs.mkdirSync(CONFIG.outputDir, { recursive: true });

  // Configure Turndown (HTML → Markdown)
  const turndown = new TurndownService({
    headingStyle: 'atx',       // Use # style headings
    codeBlockStyle: 'fenced',  // Use ``` style code blocks
    bulletListMarker: '-',
  });

  // Remove script and style blocks entirely — they produce garbage Markdown
  turndown.remove(['script', 'style', 'noscript', 'iframe', 'svg'] as (keyof HTMLElementTagNameMap)[]);

  console.log(`\n🌐  Starting crawl from: ${seedUrl}\n`);

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    // Pretend to be a regular browser to avoid bot detection
    userAgent:
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) ' +
      'AppleWebKit/537.36 (KHTML, like Gecko) ' +
      'Chrome/124.0.0.0 Safari/537.36',
  });
  const page = await context.newPage();

  try {
    // ── Step 1: Load the seed page and collect all links ──────────────────────
    console.log('📡  Loading seed page and extracting links...');
    await page.goto(seedUrl, {
      waitUntil: CONFIG.waitUntil,
      timeout: CONFIG.timeoutMs,
    });

    const rawLinks = await extractLinks(page, parsedSeed.origin);
    // Deduplicate links; always include the seed URL itself
    const urls = [...new Set([seedUrl, ...rawLinks])];

    console.log(`🔗  Found ${urls.length} unique URL(s) to process\n`);
    urls.forEach((u, i) => console.log(`    ${i + 1}. ${u}`));
    console.log();

    // ── Step 2: Visit each URL and save as Markdown ───────────────────────────
    let successCount = 0;
    let failCount = 0;

    for (let i = 0; i < urls.length; i++) {
      const url = urls[i];
      const progress = `[${i + 1}/${urls.length}]`;

      try {
        process.stdout.write(`⬇️   ${progress} ${url} ... `);

        const markdown = await pageToMarkdown(page, url, turndown);
        const filename = urlToFilename(url);
        const filepath = path.join(CONFIG.outputDir, filename);

        fs.writeFileSync(filepath, markdown, 'utf-8');
        console.log(`✅  → ${filename}`);
        successCount++;

        // Polite delay between requests
        if (i < urls.length - 1) {
          await page.waitForTimeout(CONFIG.delayMs);
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        console.log(`❌  Failed — ${message}`);
        failCount++;
      }
    }

    // ── Summary ───────────────────────────────────────────────────────────────
    console.log('\n──────────────────────────────────────');
    console.log(`✅  Success: ${successCount} file(s)`);
    if (failCount > 0) console.log(`❌  Failed:  ${failCount} file(s)`);
    console.log(`📁  Output:  ${path.resolve(CONFIG.outputDir)}`);
    console.log('──────────────────────────────────────\n');
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
