import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildGuideStatic } from "../../design-system/scripts/sync-guide-static.mjs";

const SITE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SOURCE_DIR = path.join(SITE_ROOT, "docs");
const OUTPUT_DIR = path.join(SITE_ROOT, "build");
const STATIC_DIR = path.join(SITE_ROOT, "static");
const DOCS_MEDIA_IMG_DIR = path.join(SITE_ROOT, "docs", "media", "img");

function copyDirectoryContents(fromDir, toDir, { skipNames = new Set() } = {}) {
  if (!existsSync(fromDir)) return 0;
  let copied = 0;
  mkdirSync(toDir, { recursive: true });
  for (const entry of readdirSync(fromDir, { withFileTypes: true })) {
    if (skipNames.has(entry.name)) continue;
    const src = path.join(fromDir, entry.name);
    const dest = path.join(toDir, entry.name);
    if (entry.isDirectory()) {
      cpSync(src, dest, { recursive: true, force: true });
    } else if (entry.isFile()) {
      cpSync(src, dest, { force: true });
    }
    copied += 1;
  }
  return copied;
}

function rewriteRootAssetLinksInChapters(outputDir) {
  let rewrittenCount = 0;
  for (const entry of readdirSync(outputDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const chapterHtmlPath = path.join(outputDir, entry.name, "index.html");
    if (!existsSync(chapterHtmlPath)) continue;
    const html = readFileSync(chapterHtmlPath, "utf8");
    const nextHtml = html.replace(/\bsrc="\/([^/"?#]+\.(?:webp|png|jpg|jpeg|avif|svg))"/gi, (match, filename) => {
      const candidate = path.join(outputDir, filename);
      if (!existsSync(candidate)) return match;
      rewrittenCount += 1;
      return `src="../${filename}"`;
    });
    if (nextHtml !== html) {
      writeFileSync(chapterHtmlPath, nextHtml, "utf8");
    }
  }
  return rewrittenCount;
}

const ECOSYSTEM_HEADER_NAV_HTML = [
  `<nav aria-label="Навигация BUFF IT" class="buffit-guide-static-header__nav">`,
  `<a href="https://yokhan.xyz/programs.html">Программы</a>`,
  `<a class="buffit-guide-static-header__home-nav" href="https://yokhan.xyz/coaching.html">Ведение</a>`,
  `<a class="buffit-guide-static-header__home-nav" href="https://yokhan.xyz/nutrition.html">Еда</a>`,
  `<a class="buffit-guide-static-header__home-nav" href="https://yokhan.xyz/app.html">Приложение</a>`,
  `<a href="https://yokhan.xyz/account.html">Войти</a>`,
  `</nav>`,
].join("");

function upgradeStaticHeaderInOutput(outputDir) {
  const htmlFiles = [path.join(outputDir, "index.html")];
  for (const entry of readdirSync(outputDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const chapterHtmlPath = path.join(outputDir, entry.name, "index.html");
    if (existsSync(chapterHtmlPath)) htmlFiles.push(chapterHtmlPath);
  }
  const navPattern = /<nav aria-label="Навигация BUFF IT" class="buffit-guide-static-header__nav">[\s\S]*?<\/nav>/;
  let updatedCount = 0;
  for (const htmlPath of htmlFiles) {
    if (!existsSync(htmlPath)) continue;
    const html = readFileSync(htmlPath, "utf8");
    if (!navPattern.test(html)) {
      throw new Error(`Missing buffit-guide-static-header nav in ${htmlPath}`);
    }
    const nextHtml = html.replace(navPattern, ECOSYSTEM_HEADER_NAV_HTML);
    if (nextHtml !== html) {
      writeFileSync(htmlPath, nextHtml, "utf8");
      updatedCount += 1;
    }
  }
  return updatedCount;
}

rmSync(OUTPUT_DIR, { recursive: true, force: true });

const result = await buildGuideStatic({
  sourceDir: SOURCE_DIR,
  outputRoot: OUTPUT_DIR,
});

const staticCopied = copyDirectoryContents(STATIC_DIR, OUTPUT_DIR, {
  skipNames: new Set(["index.html"]),
});
const mediaCopied = copyDirectoryContents(DOCS_MEDIA_IMG_DIR, OUTPUT_DIR);
const rewrittenLinks = rewriteRootAssetLinksInChapters(OUTPUT_DIR);
const upgradedHeaders = upgradeStaticHeaderInOutput(OUTPUT_DIR);

console.log(JSON.stringify({
  status: "native-guide-built",
  outputRoot: result.outputRoot,
  pages: result.pages,
  chapters: result.chapters,
  contentDigest: result.contentDigest,
  css: result.css,
  js: result.js,
  staticCopied,
  mediaCopied,
  rewrittenLinks,
  upgradedHeaders,
}));
