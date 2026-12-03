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

async function resolveRawUrl(url) {
  // github.com/<owner>/<repo>/raw/... redirects to a (signed, for private repos)
  // URL on *.githubusercontent.com that the <video> element can stream directly.
  const ctrl = new AbortController();
  const res = await fetch(url, { credentials: "include", signal: ctrl.signal });
  ctrl.abort(); // we only need the final URL, not the body
  if (!res.ok) throw new Error("HTTP " + res.status);
  return res.url;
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
