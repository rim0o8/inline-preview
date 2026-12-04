// Inline Preview — HTML preview page.
// Fetches the HTML file, inlines the files it references from the same
// repository (CSS, scripts, images, fonts…), and hands the result to the
// sandboxed frame. Relative paths cannot be loaded by the sandbox directly:
// private files need your GitHub session, and raw.githubusercontent.com
// serves CSS/JS as text/plain, which browsers refuse to apply.
//
// ?src=<github raw URL>            a file in a GitHub repository
// ?drive=<file id>&authuser=<n>    a file in Google Drive (no relative files)

const params = new URLSearchParams(location.search);
const src = params.get("src") || "";
const driveId = params.get("drive") || "";
const authuser = params.get("authuser") || "";
const msg = document.getElementById("msg");
const frame = document.getElementById("frame");

// Registered up front: the sandbox may finish loading before the HTML is ready.
const sandboxReady = new Promise((resolve) => {
  window.addEventListener("message", function onMsg(e) {
    if (e.source === frame.contentWindow && e.data === "giv-sandbox-ready") {
      window.removeEventListener("message", onMsg);
      resolve();
    }
  });
});

const MAX_ASSETS = 200;
const MAX_TOTAL_BYTES = 50 * 1024 * 1024;
let assetCount = 0;
let totalBytes = 0;
const skipped = [];

function fail(text) {
  frame.hidden = true;
  msg.hidden = false;
  msg.textContent = text;
}

// Resolve a reference relative to `base` to a raw URL in the same repository,
// or return null for anything we should leave untouched (absolute URLs,
// data:, anchors, root-relative paths…).
function localRawUrl(ref, base) {
  if (!isGitHubRawUrl(src)) return null; // Drive files have no paths to resolve
  ref = (ref || "").trim();
  if (!ref || ref.startsWith("#") || ref.startsWith("/") || /^[a-z][a-z0-9+.-]*:/i.test(ref)) return null;
  let u;
  try {
    u = new URL(ref, base);
  } catch {
    return null;
  }
  // Stay inside the same repository's raw files, or the same release's assets
  // (/<owner>/<repo>/releases/download/<tag>/).
  const parts = new URL(src).pathname.split("/");
  const root = parts.slice(0, parts[3] === "releases" ? 6 : 4).join("/") + "/";
  if (u.origin !== "https://github.com" || !u.pathname.startsWith(root)) return null;
  u.search = "";
  u.hash = "";
  return u.href;
}

const cache = new Map();
function load(url, as) {
  const key = as + " " + url;
  if (!cache.has(key)) {
    cache.set(key, (async () => {
      if (++assetCount > MAX_ASSETS) throw new Error("too many files");
      const value = await fetchRaw(url, as);
      totalBytes += value.length;
      if (totalBytes > MAX_TOTAL_BYTES) throw new Error("too large");
      return value;
    })());
  }
  return cache.get(key);
}

async function inlineOrKeep(ref, base, as) {
  const url = localRawUrl(ref, base);
  if (!url) return null;
  try {
    return await load(url, as);
  } catch (e) {
    skipped.push(ref + " (" + e.message + ")");
    return null;
  }
}

// Rewrite url(...) references inside CSS text to data: URLs.
async function rewriteCss(css, base) {
  const re = /url\(\s*(['"]?)([^'")]+)\1\s*\)/g;
  const refs = [...new Set([...css.matchAll(re)].map((m) => m[2]))];
  const found = new Map();
  await Promise.all(refs.map(async (ref) => {
    const data = await inlineOrKeep(ref, base, "dataUrl");
    if (data) found.set(ref, data);
  }));
  return css.replace(re, (all, q, ref) => (found.has(ref) ? 'url("' + found.get(ref) + '")' : all));
}

const STORAGE_SHIM = `(() => {
  function MemoryStorage() {
    const m = new Map();
    return {
      get length() { return m.size; },
      key: (i) => [...m.keys()][i] ?? null,
      getItem: (k) => (m.has(String(k)) ? m.get(String(k)) : null),
      setItem: (k, v) => { m.set(String(k), String(v)); },
      removeItem: (k) => { m.delete(String(k)); },
      clear: () => m.clear(),
    };
  }
  for (const name of ["localStorage", "sessionStorage"]) {
    try { window[name]; } catch {
      try { Object.defineProperty(window, name, { value: MemoryStorage(), configurable: true }); } catch {}
    }
  }
})();`;

async function buildDocument(html) {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const jobs = [];

  for (const link of doc.querySelectorAll('link[rel~="stylesheet"][href]')) {
    jobs.push((async () => {
      const href = link.getAttribute("href");
      const css = await inlineOrKeep(href, src, "text");
      if (css == null) return;
      const style = doc.createElement("style");
      if (link.media) style.media = link.media;
      style.textContent = await rewriteCss(css, localRawUrl(href, src));
      link.replaceWith(style);
    })());
  }

  for (const script of doc.querySelectorAll("script[src]")) {
    jobs.push((async () => {
      const code = await inlineOrKeep(script.getAttribute("src"), src, "text");
      if (code == null) return;
      script.removeAttribute("src");
      script.textContent = code;
    })());
  }

  const urlAttrs = [
    ["img[src]", "src"], ["source[src]", "src"], ["video[src]", "src"], ["audio[src]", "src"],
    ["track[src]", "src"], ["video[poster]", "poster"], ["input[type=image][src]", "src"],
    ["embed[src]", "src"], ["object[data]", "data"], ['link[rel~="icon"][href]', "href"],
    ["image[href]", "href"],
  ];
  for (const [sel, attr] of urlAttrs) {
    for (const el of doc.querySelectorAll(sel)) {
      jobs.push((async () => {
        const data = await inlineOrKeep(el.getAttribute(attr), src, "dataUrl");
        if (data) el.setAttribute(attr, data);
      })());
    }
  }

  for (const el of doc.querySelectorAll("img[srcset], source[srcset]")) {
    jobs.push((async () => {
      const parts = await Promise.all(el.getAttribute("srcset").split(",").map(async (part) => {
        const [ref, ...rest] = part.trim().split(/\s+/);
        const data = await inlineOrKeep(ref, src, "dataUrl");
        return [data || ref, ...rest].join(" ");
      }));
      el.setAttribute("srcset", parts.join(", "));
    })());
  }

  for (const style of doc.querySelectorAll("style")) {
    jobs.push((async () => { style.textContent = await rewriteCss(style.textContent, src); })());
  }
  for (const el of doc.querySelectorAll("[style]")) {
    jobs.push((async () => { el.setAttribute("style", await rewriteCss(el.getAttribute("style"), src)); })());
  }

  await Promise.all(jobs);

  // The sandbox has an opaque origin, so localStorage/sessionStorage throw.
  // Give the page in-memory stand-ins (cleared when the preview reloads).
  const shim = doc.createElement("script");
  shim.textContent = STORAGE_SHIM;
  (doc.head || doc.documentElement).prepend(shim);

  return "<!DOCTYPE html>\n" + doc.documentElement.outerHTML;
}

// Ask the Drive page (drive.js) for the text of its own source view.
function textFromDrivePage() {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), 5000);
    window.addEventListener("message", function onMsg(e) {
      if (e.source !== parent || e.origin !== "https://drive.google.com" || !e.data || e.data.type !== "giv-text") return;
      window.removeEventListener("message", onMsg);
      clearTimeout(timer);
      resolve(typeof e.data.text === "string" ? e.data.text : null);
    });
    parent.postMessage({ type: "giv-need-text" }, "https://drive.google.com");
  });
}

async function main() {
  let html;
  if (driveId) {
    try {
      html = await fetchDrive(driveId, authuser);
    } catch (e) {
      // Download blocked or failed: use the source text Drive is already showing.
      console.info("[Inline Preview] Drive download failed (" + e.message + "), using the page text");
      html = await textFromDrivePage();
      if (html == null) return fail("Could not load the file (" + e.message + ").");
    }
  } else {
    if (!isGitHubRawUrl(src)) return fail("Only GitHub raw file URLs are supported.");
    try {
      html = await fetchRaw(src, "text");
    } catch (e) {
      return fail("Could not load the file (" + e.message + ").");
    }
  }

  const out = await buildDocument(html);
  if (skipped.length) console.warn("[Inline Preview] not inlined:", skipped);

  await sandboxReady;
  frame.contentWindow.postMessage({ type: "giv-render", html: out }, "*");
  msg.hidden = true;
  frame.hidden = false;
}

main();
