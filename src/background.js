// GitHub Inline Video — background service worker.
// Resolves github.com/.../raw/... to its final *.githubusercontent.com URL.
// Used as a fallback when the player iframe's own fetch does not carry the
// GitHub login cookie (needed for private repositories).

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id || !msg || msg.type !== "giv-resolve") return;

  let url;
  try {
    url = new URL(msg.url);
  } catch {
    sendResponse({ error: "Invalid video URL" });
    return;
  }
  if (url.protocol !== "https:" || url.hostname !== "github.com" || !url.pathname.includes("/raw/")) {
    sendResponse({ error: "Unsupported URL" });
    return;
  }

  const ctrl = new AbortController();
  fetch(url.href, { credentials: "include", signal: ctrl.signal })
    .then((res) => {
      ctrl.abort(); // only the final URL is needed, not the body
      sendResponse(res.ok ? { url: res.url } : { error: "HTTP " + res.status });
    })
    .catch((e) => sendResponse({ error: e.message }));
  return true; // keep the channel open for the async response
});
