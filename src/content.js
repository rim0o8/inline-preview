// GitHub Inline Preview — file pages (github.com/<owner>/<repo>/blob/...).
// GitHub's page CSP blocks <video>/<audio> pointing at raw files and we must not
// run repository HTML in github.com's context, so every preview is the
// extension's own page embedded in an iframe (see ui.js).

(() => {
  function pageKind() {
    const path = decodeURIComponent(location.pathname);
    return /^\/[^/]+\/[^/]+\/blob\//.test(path) ? givKindOf(path) : null;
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
      if (el.getAttribute("data-giv-src") === keepSrc) continue;
      if (el.classList.contains("giv-html-panel")) {
        el.remove();
      } else {
        el.querySelectorAll("iframe.giv-player").forEach((f) => f.remove());
        el.removeAttribute("data-giv-src");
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

    const iframe = givFrame(kind, rawUrl);
    iframe.style.margin = "0 auto 8px";
    holder.setAttribute("data-giv-src", rawUrl);
    holder.style.textAlign = "center";
    holder.insertBefore(iframe, link);
  }

  function injectHtml() {
    const raw = document.querySelector('a[data-testid="raw-button"][href*="/raw/"]');
    const section = document.querySelector("section[aria-labelledby]");
    if (!raw || !section) return cleanup(null);
    const rawUrl = raw.href;
    cleanup(rawUrl);
    if (document.querySelector('.giv-html-panel[data-giv-src="' + CSS.escape(rawUrl) + '"]')) return;

    const body = document.createElement("div");
    Object.assign(body.style, { height: "600px", resize: "vertical", overflow: "hidden", background: "#fff" });
    body.append(givFrame("html", rawUrl));

    const previewUrl = givPlayerUrl("html", rawUrl);
    const panel = givPanel("Preview", body, [
      givButton("Open in new tab", () => window.open(previewUrl, "_blank", "noopener")),
    ]);
    panel.classList.add("giv-html-panel");
    panel.setAttribute("data-giv-src", rawUrl);
    // Inside the file body, above the code: GitHub's file header overlaps the
    // top of the wrapper around this section.
    section.prepend(panel);
  }

  givOnPageChange(() => {
    const kind = pageKind();
    if (!kind) return cleanup(null);
    if (kind === "html") injectHtml();
    else injectMedia(kind);
  });
})();
