// GitHub Inline Preview — content script.
// GitHub's page CSP blocks <video>/<audio> pointing at raw files and we must not
// run repository HTML in github.com's context, so every preview is the
// extension's own page embedded in an iframe.

(() => {
  const KINDS = [
    { kind: "video", re: /\.(mp4|m4v|webm|mov|ogv)$/i },
    { kind: "audio", re: /\.(mp3|wav|m4a|aac|oga|ogg|opus|flac)$/i },
    { kind: "html", re: /\.html?$/i },
  ];
  const EXT_ORIGIN = new URL(chrome.runtime.getURL("")).origin;

  function pageKind() {
    const path = decodeURIComponent(location.pathname);
    if (!/^\/[^/]+\/[^/]+\/blob\//.test(path)) return null;
    const hit = KINDS.find((k) => k.re.test(path));
    return hit ? hit.kind : null;
  }

  function findViewRawLink() {
    for (const a of document.querySelectorAll('a[href*="/raw/"]')) {
      if (a.textContent.trim().toLowerCase() === "view raw") return a;
    }
    return null;
  }

  // Remove players/previews that belong to another file (GitHub navigates
  // without reloads and may reuse the surrounding DOM).
  function cleanup(keepSrc) {
    for (const el of document.querySelectorAll("[data-giv-src]")) {
      if (el.getAttribute("data-giv-src") !== keepSrc) {
        el.querySelectorAll("iframe.giv-player").forEach((f) => f.remove());
        if (el.classList.contains("giv-html-panel")) el.remove();
        else el.removeAttribute("data-giv-src");
      }
    }
  }

  function injectMedia(kind) {
    const link = findViewRawLink();
    if (!link) return cleanup(null);
    const rawUrl = link.href;
    cleanup(rawUrl);
    const holder = link.parentElement;
    if (!holder || holder.getAttribute("data-giv-src") === rawUrl) return;

    const iframe = document.createElement("iframe");
    iframe.className = "giv-player";
    iframe.src = chrome.runtime.getURL("player.html") + "?kind=" + kind + "&src=" + encodeURIComponent(rawUrl);
    iframe.allow = "fullscreen; picture-in-picture; autoplay";
    Object.assign(iframe.style, {
      display: "block",
      width: "100%",
      height: kind === "audio" ? "60px" : "360px",
      border: "0",
      margin: "0 auto 8px",
    });

    holder.setAttribute("data-giv-src", rawUrl);
    holder.style.textAlign = "center";
    holder.insertBefore(iframe, link);
  }

  function button(label, onClick) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = label;
    Object.assign(b.style, {
      font: "inherit",
      fontSize: "12px",
      padding: "2px 10px",
      border: "1px solid var(--borderColor-default, #d1d9e0)",
      borderRadius: "6px",
      background: "var(--bgColor-default, #fff)",
      color: "var(--fgColor-default, #1f2328)",
      cursor: "pointer",
    });
    b.addEventListener("click", onClick);
    return b;
  }

  function injectHtml() {
    const raw = document.querySelector('a[data-testid="raw-button"][href*="/raw/"]');
    const section = document.querySelector("section[aria-labelledby]");
    if (!raw || !section) return cleanup(null);
    const rawUrl = raw.href;
    cleanup(rawUrl);
    if (document.querySelector('.giv-html-panel[data-giv-src="' + CSS.escape(rawUrl) + '"]')) return;

    const previewUrl = chrome.runtime.getURL("preview.html") + "?src=" + encodeURIComponent(rawUrl);

    const panel = document.createElement("div");
    panel.className = "giv-html-panel";
    panel.setAttribute("data-giv-src", rawUrl);
    Object.assign(panel.style, {
      border: "1px solid var(--borderColor-default, #d1d9e0)",
      borderRadius: "6px",
      margin: "8px",
      overflow: "hidden",
    });

    const bar = document.createElement("div");
    Object.assign(bar.style, {
      display: "flex",
      alignItems: "center",
      gap: "8px",
      padding: "6px 8px 6px 12px",
      background: "var(--bgColor-muted, #f6f8fa)",
      borderBottom: "1px solid var(--borderColor-default, #d1d9e0)",
      fontSize: "12px",
      fontWeight: "600",
    });
    const title = document.createElement("span");
    title.textContent = "Preview";
    title.style.flex = "1";

    const body = document.createElement("div");
    Object.assign(body.style, { height: "600px", resize: "vertical", overflow: "hidden", background: "#fff" });

    const iframe = document.createElement("iframe");
    iframe.className = "giv-player";
    iframe.src = previewUrl;
    iframe.allow = "fullscreen; autoplay";
    Object.assign(iframe.style, { display: "block", width: "100%", height: "100%", border: "0" });
    body.append(iframe);

    const toggle = button("Hide", () => {
      const hidden = body.style.display === "none";
      body.style.display = hidden ? "" : "none";
      bar.style.borderBottom = hidden ? "1px solid var(--borderColor-default, #d1d9e0)" : "0";
      toggle.textContent = hidden ? "Hide" : "Show";
    });
    const open = button("Open in new tab", () => window.open(previewUrl, "_blank", "noopener"));

    bar.append(title, open, toggle);
    panel.append(bar, body);
    // Inside the file body, above the code: GitHub's file header overlaps the
    // top of the wrapper around this section.
    section.prepend(panel);
  }

  function inject() {
    const kind = pageKind();
    if (!kind) return cleanup(null);
    if (kind === "html") injectHtml();
    else injectMedia(kind);
  }

  // The media player reports its rendered height so the iframe fits the video.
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

  new MutationObserver(schedule).observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener("turbo:load", schedule);
  window.addEventListener("popstate", schedule);
  schedule();
})();
