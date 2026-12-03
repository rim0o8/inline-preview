// GitHub Inline Preview — Google Drive (drive.google.com/file/d/<id>/view).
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

  // preview.html asks for the source text when the download is not available.
  window.addEventListener("message", (e) => {
    if (e.origin !== GIV_EXT_ORIGIN || !e.data || e.data.type !== "giv-need-text") return;
    const pre = sourceView();
    e.source.postMessage({ type: "giv-text", text: pre ? pre.textContent : null }, GIV_EXT_ORIGIN);
  });

  givOnPageChange(inject);
})();
