// GitHub Inline Video — content script
// GitHub's page CSP (media-src) blocks <video> elements pointing at raw files,
// so we embed the extension's own player page in an iframe instead.

(() => {
  const VIDEO_RE = /\.(mp4|m4v|webm|mov|ogv)$/i;
  const MARK = "data-giv-src";
  const EXT_ORIGIN = new URL(chrome.runtime.getURL("")).origin;

  function isVideoBlobPage() {
    const path = decodeURIComponent(location.pathname);
    return /^\/[^/]+\/[^/]+\/blob\//.test(path) && VIDEO_RE.test(path);
  }

  function findViewRawLink() {
    for (const a of document.querySelectorAll('a[href*="/raw/"]')) {
      if (a.textContent.trim().toLowerCase() === "view raw") return a;
    }
    return null;
  }

  function inject() {
    if (!isVideoBlobPage()) return;
    const link = findViewRawLink();
    if (!link) return;

    const rawUrl = link.href;
    const holder = link.parentElement;
    if (!holder || holder.getAttribute(MARK) === rawUrl) return;

    // Remove a player left over from a previous file (GitHub navigates without reloads).
    holder.querySelectorAll("iframe.giv-player").forEach((el) => el.remove());

    const iframe = document.createElement("iframe");
    iframe.className = "giv-player";
    iframe.src = chrome.runtime.getURL("player.html") + "?src=" + encodeURIComponent(rawUrl);
    iframe.allow = "fullscreen; picture-in-picture";
    iframe.allowFullscreen = true;
    Object.assign(iframe.style, {
      display: "block",
      width: "100%",
      height: "360px",
      border: "0",
      margin: "0 auto 8px",
    });

    holder.setAttribute(MARK, rawUrl);
    holder.style.textAlign = "center";
    holder.insertBefore(iframe, link);
  }

  // The player reports its rendered height so the iframe fits the video.
  window.addEventListener("message", (e) => {
    if (e.origin !== EXT_ORIGIN || !e.data || e.data.type !== "giv-size") return;
    for (const f of document.querySelectorAll("iframe.giv-player")) {
      if (f.contentWindow === e.source) f.style.height = Math.ceil(e.data.height) + "px";
    }
  });

  let scheduled = false;
  const schedule = () => {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      inject();
    });
  };

  new MutationObserver(schedule).observe(document.documentElement, {
    childList: true,
    subtree: true,
  });
  document.addEventListener("turbo:load", schedule);
  window.addEventListener("popstate", schedule);
  schedule();
})();
