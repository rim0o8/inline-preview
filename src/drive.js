// Inline Preview — Google Drive (drive.google.com/file/d/<id>/view).
// Drive shows .html files as source text. We add a rendered preview above it
// (preview.html with ?drive=<id>), and hide the source until asked for.
// Drive files have no paths, so only self-contained HTML (plus absolute URLs
// such as CDNs) renders fully.

(() => {
  const FILE_RE = /\/file\/d\/([\w-]{10,})\/(view|preview|edit)/;

  function authuser() {
    const m = location.pathname.match(/\/u\/(\d+)\//);
    return m ? m[1] : new URLSearchParams(location.search).get("authuser") || "";
  }

  // The source view: <div role="document"><pre>…</pre></div>
  function sourceView() {
    for (const pre of document.querySelectorAll('[role="document"] > pre')) {
      if (/^\s*<(!doctype|html|head|body|meta|!--)/i.test(pre.textContent.slice(0, 200))) return pre;
    }
    return null;
  }

  function isHtmlFile() {
    // The page title is "<file name> - Google Drive".
    return /\.html?(\s+-\s+Google Drive)?$/i.test(document.title.trim());
  }

  function inject() {
    const m = location.pathname.match(FILE_RE);
    const pre = m && isHtmlFile() ? sourceView() : null;
    document.querySelectorAll(".giv-drive-panel").forEach((el) => {
      if (!pre || el.getAttribute("data-giv-drive") !== m[1] || el.nextElementSibling !== pre) el.remove();
    });
    if (!pre || pre.previousElementSibling?.classList.contains("giv-drive-panel")) return;

    const id = m[1];
    const previewUrl = chrome.runtime.getURL("preview.html") + "?drive=" + encodeURIComponent(id) + "&authuser=" + authuser();

    const body = document.createElement("div");
    Object.assign(body.style, { height: "calc(100vh - 200px)", minHeight: "400px", resize: "vertical", overflow: "hidden", background: "#fff" });
    const iframe = document.createElement("iframe");
    iframe.className = "giv-player";
    iframe.src = previewUrl;
    iframe.allow = "fullscreen; autoplay";
    Object.assign(iframe.style, { display: "block", width: "100%", height: "100%", border: "0" });
    body.append(iframe);

    pre.style.display = "none";
    const source = givButton("Show source", () => {
      const showing = pre.style.display !== "none";
      pre.style.display = showing ? "none" : "";
      source.textContent = showing ? "Show source" : "Hide source";
    });
    const open = givButton("Open in new tab", () => window.open(previewUrl, "_blank", "noopener"));

    const panel = givPanel("Preview", body, [open, source]);
    panel.classList.add("giv-drive-panel");
    panel.setAttribute("data-giv-drive", id);
    Object.assign(panel.style, { margin: "0 0 16px", background: "var(--bgColor-default, #fff)", color: "#1f2328" });
    pre.before(panel);
  }

  // ---- Video / audio: play the original file -------------------------------
  // Drive streams videos only after it has processed them ("We're processing
  // this video…"), which can take a long time for large uploads. The original
  // file can be played right away: drive.google.com's CSP does not restrict
  // media, so a plain <video> on the page streams the download URL with your
  // Google session.

  const PROCESSING_RE = /processing this video|still being processed|動画を処理|処理中です/i;

  // The file's MIME type is in Drive's page config ("docs-dm":"video/mp4");
  // fall back to the extension in the file name. Cached per page: this runs on
  // every DOM change.
  let kindCache = { path: null, kind: null };
  function mediaKind() {
    if (kindCache.path === location.pathname) return kindCache.kind;
    let kind = null;
    for (const s of document.scripts) {
      const m = s.textContent.match(/"docs-dm":"(video|audio)\//);
      if (m) { kind = m[1]; break; }
    }
    if (!kind) {
      const k = givKindOf(document.title.replace(/\s+-\s+Google Drive$/i, "").trim());
      if (k === "video" || k === "audio") kind = k;
    }
    kindCache = { path: location.pathname, kind };
    return kind;
  }

  let lastProcessingCheck = 0;
  function isProcessing() {
    if (Date.now() - lastProcessingCheck < 2000) return false;
    lastProcessingCheck = Date.now();
    return PROCESSING_RE.test(document.body.innerText.slice(0, 20000));
  }

  let mediaState = null; // { id, kind, button, overlay, autoOpened }

  function removeMedia() {
    if (!mediaState) return;
    mediaState.button.remove();
    mediaState.overlay?.remove();
    mediaState = null;
  }

  function closeOverlay() {
    if (!mediaState?.overlay) return;
    mediaState.overlay.querySelector("video, audio")?.pause();
    mediaState.overlay.remove();
    mediaState.overlay = null;
  }

  function openOverlay() {
    if (!mediaState || mediaState.overlay) return;
    const { id, kind } = mediaState;

    const overlay = document.createElement("div");
    overlay.className = "giv-drive-media";
    Object.assign(overlay.style, {
      position: "fixed", inset: "0", zIndex: "2147483000", background: "rgba(0,0,0,.92)",
      display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "12px",
      font: "13px/1.4 system-ui, sans-serif", color: "#e8eaed",
    });

    const bar = document.createElement("div");
    Object.assign(bar.style, { display: "flex", alignItems: "center", gap: "12px", maxWidth: "90vw" });
    const status = document.createElement("span");
    status.textContent = "Original file — loading…";
    const close = givButton("Close", closeOverlay);
    bar.append(status, close);

    const media = document.createElement(kind);
    media.controls = true;
    media.preload = "metadata";
    Object.assign(media.style, kind === "video"
      ? { maxWidth: "90vw", maxHeight: "calc(100vh - 120px)", background: "#000" }
      : { width: "min(600px, 90vw)" });
    media.addEventListener("loadedmetadata", () => { status.textContent = "Original file (not Drive's processed stream)"; });
    media.addEventListener("error", () => {
      status.textContent = "This file could not be played in the browser (unsupported format or codec). Download it instead.";
    });

    overlay.append(bar, media);
    overlay.addEventListener("click", (e) => { if (e.target === overlay) closeOverlay(); });
    // Keep Drive's own player shortcuts (space, k, j, l…) out of our player.
    overlay.addEventListener("keydown", (e) => { if (e.key !== "Escape") e.stopPropagation(); });
    document.body.append(overlay);
    mediaState.overlay = overlay;

    chrome.runtime.sendMessage({ type: "giv-drive-media", id, authuser: authuser() }).then((res) => {
      if (mediaState?.overlay !== overlay) return;
      if (!res || !res.url) {
        status.textContent = "Could not load the original file: " + ((res && res.error) || "no response");
        return;
      }
      media.src = res.url;
    }, (e) => { status.textContent = "Could not load the original file: " + e.message; });
  }

  function injectMedia() {
    const m = location.pathname.match(FILE_RE);
    const kind = m ? mediaKind() : null;
    if (!kind || mediaState?.id !== m[1]) removeMedia();
    if (!kind) return;

    if (!mediaState) {
      const button = givButton(kind === "video" ? "▶ Play original file" : "▶ Play original audio", openOverlay);
      button.className = "giv-drive-play";
      button.title = "Inline Preview: play the uploaded file directly, without waiting for Drive to process it";
      Object.assign(button.style, {
        position: "fixed", left: "50%", bottom: "24px", transform: "translateX(-50%)", zIndex: "2147482999",
        padding: "6px 14px", borderRadius: "16px", fontSize: "13px", boxShadow: "0 2px 8px rgba(0,0,0,.3)",
      });
      document.body.append(button);
      mediaState = { id: m[1], kind, button, overlay: null, autoOpened: false };
    }
    // When Drive cannot play it yet, open the original right away (once).
    if (!mediaState.autoOpened && isProcessing()) {
      mediaState.autoOpened = true;
      openOverlay();
    }
  }

  // Esc closes our overlay only (not Drive's file viewer behind it).
  window.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || !mediaState?.overlay) return;
    e.stopPropagation();
    e.preventDefault();
    closeOverlay();
  }, true);

  // preview.html asks for the source text when the download is not available.
  window.addEventListener("message", (e) => {
    if (e.origin !== GIV_EXT_ORIGIN || !e.data || e.data.type !== "giv-need-text") return;
    const pre = sourceView();
    e.source.postMessage({ type: "giv-text", text: pre ? pre.textContent : null }, GIV_EXT_ORIGIN);
  });

  givOnPageChange(() => {
    inject();
    injectMedia();
  });
})();
