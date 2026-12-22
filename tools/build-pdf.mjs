#!/usr/bin/env node
// Build the "Company profile" PDFs and their page previews from index.html.
//
// Prints the page with its own print styles, once per language, and writes
//   assets/pdf/LIB-company-profile-<lang>.pdf
//   assets/pdf/preview/<lang>-<page>.webp   (shown in the profile dialog)
//   data-profile-pages, data-profile-version in index.html   (page counts, cache-busting hash)
//
// Run it after every change to the content or styles:  node tools/build-pdf.mjs
// Needs macOS (Quartz renders the previews), Google Chrome, cwebp and Node 22+. No npm packages.
import { execFile, spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const run = promisify(execFile);
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUT = join(ROOT, 'assets/pdf');
const PREVIEW = join(OUT, 'preview');
const LANGS = ['en', 'uk', 'pl', 'es'];
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PREVIEW_WIDTH = 1240; // px, 150 dpi; main.js sets the same size on the images
const TIMEOUT = 45_000;

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.woff2': 'font/woff2',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp',
};

function serve() {
  const server = createServer(async (req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname));
    try {
      const body = await readFile(join(ROOT, path === '/' ? 'index.html' : path));
      res.writeHead(200, { 'Content-Type': TYPES[extname(path)] || 'text/html; charset=utf-8' }).end(body);
    } catch {
      res.writeHead(404).end();
    }
  });
  return new Promise((ok) => server.listen(0, '127.0.0.1', () => ok(server)));
}

function launchChrome(profile) {
  const chrome = spawn(CHROME, [
    '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
    '--no-first-run', '--no-default-browser-check', '--disable-extensions', 'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'] });
  const endpoint = new Promise((ok, fail) => {
    let log = '';
    chrome.stderr.on('data', (chunk) => {
      log += chunk;
      const m = log.match(/DevTools listening on (ws:\S+)/);
      if (m) ok(m[1]);
    });
    chrome.on('exit', () => fail(new Error('Chrome exited early:\n' + log)));
  });
  return { chrome, endpoint };
}

async function connect(url) {
  const ws = new WebSocket(url);
  await new Promise((ok, fail) => { ws.onopen = ok; ws.onerror = () => fail(new Error('No DevTools connection')); });
  const pending = new Map();
  let id = 0;
  ws.onmessage = ({ data }) => {
    const msg = JSON.parse(data);
    const p = pending.get(msg.id);
    if (!p) return;
    pending.delete(msg.id);
    if (msg.error) p.fail(new Error(msg.error.message));
    else p.ok(msg.result);
  };
  const send = (method, params = {}, sessionId) => new Promise((ok, fail) => {
    pending.set(++id, { ok, fail });
    ws.send(JSON.stringify({ id, method, params, sessionId }));
  });
  return { send, close: () => ws.close() };
}

async function printPdf(send, origin, lang) {
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const call = (method, params) => send(method, params, sessionId);
  await call('Page.enable');
  await call('Page.navigate', { url: `${origin}/?lang=${lang}` });
  // Ready = page loaded, fonts loaded, lazy images fetched
  const { result, exceptionDetails } = await call('Runtime.evaluate', {
    awaitPromise: true,
    returnByValue: true,
    expression: `(async () => {
      while (location.protocol === 'about:' || document.readyState !== 'complete') await new Promise((r) => setTimeout(r, 50));
      document.querySelectorAll('img[loading="lazy"]').forEach((img) => { img.loading = 'eager'; });
      await document.fonts.ready;
      await Promise.all([...document.images].filter((i) => !i.complete).map((i) => new Promise((r) => { i.onload = i.onerror = r; })));
      return { lang: document.documentElement.lang, broken: [...document.images].filter((i) => !i.naturalWidth).map((i) => i.src) };
    })()`,
  });
  if (exceptionDetails) throw new Error(exceptionDetails.text);
  if (result.value.lang !== lang) throw new Error(`Expected ${lang}, page is in ${result.value.lang}`);
  if (result.value.broken.length) throw new Error('Broken images: ' + result.value.broken.join(', '));
  const { data } = await call('Page.printToPDF', {
    printBackground: true, preferCSSPageSize: true, generateTaggedPDF: true, generateDocumentOutline: true,
  });
  const file = join(OUT, `LIB-company-profile-${lang}.pdf`);
  await writeFile(file, Buffer.from(data, 'base64'));
  await send('Target.closeTarget', { targetId });
  return file;
}

// Quartz through osascript: ships with macOS, so no PDF tools have to be installed.
const RENDER = `
  ObjC.import('Quartz'); ObjC.import('AppKit');
  function run([pdf, out, width]) {
    const doc = $.PDFDocument.alloc.initWithURL($.NSURL.fileURLWithPath(pdf));
    const n = Number(doc.pageCount);
    for (let i = 0; i < n; i++) {
      const page = doc.pageAtIndex(i), box = page.boundsForBox($.kPDFDisplayBoxMediaBox);
      const w = Number(width), h = Math.round(w * box.size.height / box.size.width);
      const rep = $.NSBitmapImageRep.alloc.initWithBitmapDataPlanesPixelsWidePixelsHighBitsPerSampleSamplesPerPixelHasAlphaIsPlanarColorSpaceNameBytesPerRowBitsPerPixel(
        null, w, h, 8, 4, true, false, $.NSDeviceRGBColorSpace, 0, 0);
      const ctx = $.NSGraphicsContext.graphicsContextWithBitmapImageRep(rep);
      $.NSGraphicsContext.saveGraphicsState;
      $.NSGraphicsContext.setCurrentContext(ctx);
      $.NSColor.whiteColor.set;
      $.NSRectFill($.NSMakeRect(0, 0, w, h));
      $.CGContextScaleCTM(ctx.CGContext, w / box.size.width, h / box.size.height);
      page.drawWithBoxToContext($.kPDFDisplayBoxMediaBox, ctx.CGContext);
      $.NSGraphicsContext.restoreGraphicsState;
      rep.representationUsingTypeProperties($.NSBitmapImageFileTypePNG, $()).writeToFileAtomically(out + '-' + (i + 1) + '.png', true);
    }
    return n;
  }`;

async function renderPreview(pdf, lang, tmp) {
  const { stdout } = await run('osascript', ['-l', 'JavaScript', '-e', RENDER, pdf, join(tmp, lang), String(PREVIEW_WIDTH)]);
  const pages = Number(stdout);
  if (!pages) throw new Error(`No pages in ${pdf}`);
  await Promise.all(Array.from({ length: pages }, (_, i) => run('cwebp', [
    '-quiet', '-q', '78', join(tmp, `${lang}-${i + 1}.png`), '-o', join(PREVIEW, `${lang}-${i + 1}.webp`),
  ])));
  return pages;
}

const tmp = await mkdtemp(join(tmpdir(), 'lib-pdf-'));
const server = await serve();
const { chrome, endpoint } = launchChrome(join(tmp, 'profile'));
const timer = setTimeout(() => { console.error('Timed out'); chrome.kill('SIGKILL'); process.exit(1); }, TIMEOUT);
try {
  await mkdir(PREVIEW, { recursive: true });
  const { send, close } = await connect(await endpoint);
  const origin = `http://127.0.0.1:${server.address().port}`;
  const files = await Promise.all(LANGS.map((lang) => printPdf(send, origin, lang)));
  close();

  // Drop old previews first: a shorter document must not leave extra pages behind
  for (const f of await readdir(PREVIEW)) if (/^[a-z]{2}-\d+\.webp$/.test(f)) await rm(join(PREVIEW, f));
  const counts = await Promise.all(files.map((file, i) => renderPreview(file, LANGS[i], tmp)));

  const pages = LANGS.map((lang, i) => `${lang}:${counts[i]}`).join(' ');
  const index = join(ROOT, 'index.html');
  const html = await readFile(index, 'utf8');
  const hash = createHash('sha256');
  for (const file of files) hash.update(await readFile(file));
  const next = html
    .replace(/data-profile-pages="[^"]*"/, `data-profile-pages="${pages}"`)
    .replace(/data-profile-version="[^"]*"/, `data-profile-version="${hash.digest('hex').slice(0, 8)}"`);
  if (next !== html) await writeFile(index, next);
  console.log(`Pages: ${pages}`);
} finally {
  clearTimeout(timer);
  chrome.removeAllListeners('exit');
  chrome.kill();
  server.close();
  await new Promise((r) => { chrome.once('close', r); setTimeout(r, 3000); });
  await rm(tmp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
