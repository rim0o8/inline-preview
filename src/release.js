// Inline Preview — release pages (github.com/<owner>/<repo>/releases...).
// Each video, audio or HTML asset gets a "Preview" button. It opens the same
// extension frames as file pages, pointing at the asset's download URL
// (github.com/<owner>/<repo>/releases/download/<tag>/<name>). Asset lists are
// often loaded only when "Assets" is expanded; givOnPageChange catches that.

(() => {
  const RELEASES_RE = /^\/[^/]+\/[^/]+\/releases(\/|$)/;

  function assetKind(a) {
    const name = decodeURIComponent(new URL(a.href).pathname.split("/").pop() || "");
    return givKindOf(name);
  }

  function addButton(a) {
    const row = a.closest("li") || a.parentElement;
    if (!row || row.hasAttribute("data-giv-release")) return;
    const kind = assetKind(a);
    if (!kind) return;
    const url = a.href;
    row.setAttribute("data-giv-release", url);

    let holder = null; // the row holding the preview, once opened
    const button = givButton("Preview", () => {
      if (holder) {
        const hidden = holder.style.display === "none";
        holder.style.display = hidden ? "" : "none";
        button.textContent = hidden ? "Hide preview" : "Preview";
        return;
      }
      let body;
      const buttons = [];
      if (kind === "html") {
        body = document.createElement("div");
        Object.assign(body.style, { height: "600px", resize: "vertical", overflow: "hidden", background: "#fff" });
        body.append(givFrame("html", url));
        const previewUrl = givPlayerUrl("html", url);
        buttons.push(givButton("Open in new tab", () => window.open(previewUrl, "_blank", "noopener")));
      } else {
        body = document.createElement("div");
        body.style.padding = "8px";
        body.append(givFrame(kind, url));
      }
      const panel = givPanel(a.textContent.trim() || "Preview", body, buttons);
      panel.classList.add("giv-release-panel");
      panel.style.margin = "0";
      // A full-width row under the asset row (the rows are flex items).
      holder = document.createElement(row.tagName === "LI" ? "li" : "div");
      holder.className = "giv-release-holder";
      holder.style.listStyle = "none";
      holder.style.padding = "8px";
      holder.append(panel);
      row.after(holder);
      button.textContent = "Hide preview";
    });
    button.className = "giv-release-button";
    button.style.marginLeft = "8px";
    button.style.flexShrink = "0";
    a.after(button);
  }

  givOnPageChange(() => {
    if (!RELEASES_RE.test(location.pathname)) return;
    for (const a of document.querySelectorAll('a[href*="/releases/download/"]')) {
      if (/^\/[^/]+\/[^/]+\/releases\/download\//.test(new URL(a.href).pathname)) addButton(a);
    }
  });
})();
