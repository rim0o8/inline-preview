// Inline Preview — helpers shared by the extension's own pages
// (player.html, preview.html). These pages run on the extension origin,
// so GitHub's page CSP does not apply to them.

// Only github.com/<owner>/<repo>/raw/... files and release assets
// (github.com/<owner>/<repo>/releases/download/<tag>/<name>) are ever fetched.
function isGitHubRawUrl(href) {
  try {
    const u = new URL(href);
    return u.protocol === "https:" && u.hostname === "github.com" && /^\/[^/]+\/[^/]+\/(raw|releases\/download)\//.test(u.pathname);
  } catch {
    return false;
  }
}

// When the extension frame's own request goes out without the GitHub login
// cookie (it is a third-party frame inside github.com), private files 404.
// The service worker's request does carry it, so we fall back to that and
// remember the choice for the rest of the page.
let useServiceWorker = false;

async function askServiceWorker(msg) {
  const res = await chrome.runtime.sendMessage(msg);
  if (!res || res.error) throw new Error((res && res.error) || "no response");
  return res;
}

async function viaFrameOrWorker(direct, msg) {
  if (!useServiceWorker) {
    try {
      return await direct();
    } catch (e) {
      console.info("[Inline Preview] direct fetch failed (" + e.message + "), using the service worker");
      useServiceWorker = true;
    }
  }
  return askServiceWorker(msg);
}

// github.com/<owner>/<repo>/raw/... redirects to a (signed, for private repos)
// URL on *.githubusercontent.com that media elements can stream directly.
async function resolveRawUrl(url) {
  const res = await viaFrameOrWorker(async () => {
    const ctrl = new AbortController();
    const r = await fetch(url, { credentials: "include", signal: ctrl.signal });
    ctrl.abort(); // only the final URL is needed, not the body
    if (!r.ok) throw new Error("HTTP " + r.status);
    return { url: r.url };
  }, { type: "giv-resolve", url });
  return res.url;
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => resolve(fr.result);
    fr.onerror = () => reject(fr.error);
    fr.readAsDataURL(blob);
  });
}

// Fetch a raw file as text ("text") or as a data: URL ("dataUrl").
async function fetchRaw(url, as) {
  const res = await viaFrameOrWorker(async () => {
    const r = await fetch(url, { credentials: "include" });
    if (!r.ok) throw new Error("HTTP " + r.status);
    return as === "text" ? { text: await r.text() } : { dataUrl: await blobToDataUrl(await r.blob()) };
  }, { type: "giv-fetch", url, as });
  return as === "text" ? res.text : res.dataUrl;
}

// A Google Drive file's contents, downloaded by the service worker with your
// Google session. `authuser` picks the signed-in account (Drive's /u/<n>/).
async function fetchDrive(id, authuser) {
  const res = await askServiceWorker({ type: "giv-drive", id, authuser });
  return res.text;
}
