// GitHub Inline Video — player page (runs on the extension's own origin,
// so GitHub's page CSP does not apply here).

const video = document.getElementById("v");
const msg = document.getElementById("msg");
const src = new URLSearchParams(location.search).get("src") || "";

function reportSize() {
  parent.postMessage({ type: "giv-size", height: document.body.scrollHeight }, "https://github.com");
}

function fail(text) {
  video.hidden = true;
  msg.hidden = false;
  msg.textContent = text;
  reportSize();
}

// github.com/<owner>/<repo>/raw/... redirects to a (signed, for private repos)
// URL on *.githubusercontent.com that the <video> element can stream directly.
async function resolveHere(url) {
  const ctrl = new AbortController();
  const res = await fetch(url, { credentials: "include", signal: ctrl.signal });
  ctrl.abort(); // we only need the final URL, not the body
  if (!res.ok) throw new Error("HTTP " + res.status);
  return res.url;
}

// The iframe's request may go out without the GitHub login cookie (it is a
// third-party frame inside github.com), so private files can 404 here.
// The service worker's request does carry it.
async function resolveInBackground(url) {
  const res = await chrome.runtime.sendMessage({ type: "giv-resolve", url });
  if (!res || res.error) throw new Error((res && res.error) || "no response");
  return res.url;
}

async function resolveRawUrl(url) {
  try {
    return await resolveHere(url);
  } catch (e) {
    console.info("[GitHub Inline Video] direct fetch failed (" + e.message + "), retrying via service worker");
    return await resolveInBackground(url);
  }
}

async function main() {
  let url;
  try {
    url = new URL(src);
  } catch {
    return fail("Invalid video URL.");
  }
  if (url.protocol !== "https:" || url.hostname !== "github.com" || !url.pathname.includes("/raw/")) {
    return fail("Only GitHub raw file URLs are supported.");
  }

  try {
    video.src = await resolveRawUrl(url.href);
  } catch (e) {
    return fail("Could not load the video (" + e.message + ").");
  }

  video.addEventListener("loadedmetadata", reportSize);
  video.addEventListener("error", () => fail("This video format cannot be played in the browser."));
  new ResizeObserver(reportSize).observe(document.body);
}

main();
