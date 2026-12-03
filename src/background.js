// GitHub Inline Preview — background service worker.
// Fetches github.com/.../raw/... on behalf of the extension's pages when their
// own request does not carry the GitHub login cookie (private repositories).

function isGitHubRawUrl(href) {
  try {
    const u = new URL(href);
    return u.protocol === "https:" && u.hostname === "github.com" && /^\/[^/]+\/[^/]+\/raw\//.test(u.pathname);
  } catch {
    return false;
  }
}

function blobToDataUrl(blob) {
  // FileReader is not available in service workers.
  return blob.arrayBuffer().then((buf) => {
    const bytes = new Uint8Array(buf);
    let bin = "";
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return "data:" + (blob.type || "application/octet-stream") + ";base64," + btoa(bin);
  });
}

async function handle(msg) {
  if (!isGitHubRawUrl(msg.url)) return { error: "Unsupported URL" };

  if (msg.type === "giv-resolve") {
    const ctrl = new AbortController();
    const res = await fetch(msg.url, { credentials: "include", signal: ctrl.signal });
    ctrl.abort(); // only the final URL is needed, not the body
    return res.ok ? { url: res.url } : { error: "HTTP " + res.status };
  }

  if (msg.type === "giv-fetch") {
    const res = await fetch(msg.url, { credentials: "include" });
    if (!res.ok) return { error: "HTTP " + res.status };
    return msg.as === "text" ? { text: await res.text() } : { dataUrl: await blobToDataUrl(await res.blob()) };
  }

  return { error: "Unknown request" };
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id || !msg || typeof msg.type !== "string") return;
  handle(msg).then(sendResponse, (e) => sendResponse({ error: e.message }));
  return true; // keep the channel open for the async response
});
