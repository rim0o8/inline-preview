// GitHub Inline Preview — pull request diffs (github.com/<owner>/<repo>/pull/<n>/changes).
// GitHub shows "Binary file not shown." for media and only source for HTML.
// For each such file we add a Before / After panel under the file header.
//
// The base/head commits and each file's change type come from the JSON that
// GitHub embeds in the page (react-app.embeddedData). That script describes
// the URL the document was loaded with, so after an in-page navigation we
// fetch the current URL once and read the same JSON from it.

(() => {
  const PR_RE = /^\/([^/]+)\/([^/]+)\/pull\/(\d+)\/(changes|files)(\/|$)/;
  const loadedAt = location.pathname + location.search;
  const routeCache = new Map();

  function parseRoute(doc) {
    for (const s of doc.querySelectorAll('script[data-target="react-app.embeddedData"]')) {
      try {
        const route = JSON.parse(s.textContent).payload.pullRequestsChangesRoute;
        if (route && route.diffSummaries && route.comparison) return route;
      } catch {}
    }
    return null;
  }

  function routeData() {
    const key = location.pathname + location.search;
    if (key === loadedAt) {
      const route = parseRoute(document);
      if (route) return Promise.resolve(route);
    }
    if (!routeCache.has(key)) {
      routeCache.set(key, fetch(key, { credentials: "same-origin" })
        .then((r) => (r.ok ? r.text() : Promise.reject(new Error("HTTP " + r.status))))
        .then((html) => parseRoute(new DOMParser().parseFromString(html, "text/html")))
        .catch((e) => {
          console.info("[GitHub Inline Preview] could not read PR data:", e.message);
          return null;
        }));
    }
    return routeCache.get(key);
  }

  function rawUrl(owner, repo, oid, path) {
    return "https://github.com/" + owner + "/" + repo + "/raw/" + oid + "/" + path.split("/").map(encodeURIComponent).join("/");
  }

  function column(label, kind, url) {
    const col = document.createElement("div");
    Object.assign(col.style, { flex: "1 1 320px", minWidth: "0", display: "flex", flexDirection: "column" });
    const head = document.createElement("div");
    head.textContent = label;
    Object.assign(head.style, { fontSize: "12px", color: "var(--fgColor-muted, #59636e)", padding: "0 0 6px" });
    const frame = givFrame(kind, url, { lazy: true });
    if (kind === "html") {
      frame.style.flex = "1";
      frame.style.background = "#fff";
      frame.style.border = "1px solid var(--borderColor-muted, #d1d9e0b3)";
    } else {
      frame.style.margin = "0 auto";
    }
    col.append(head, frame);
    return { col, frame };
  }

  function buildPanel(kind, sides) {
    const body = document.createElement("div");
    Object.assign(body.style, { display: "flex", flexWrap: "wrap", gap: "12px", padding: "12px" });
    if (kind === "html") Object.assign(body.style, { height: "560px", resize: "vertical", overflow: "hidden" });

    const frames = [];
    for (const side of sides) {
      const { col, frame } = column(side.label, kind, side.url);
      frames.push(frame);
      body.append(col);
    }

    const buttons = [];
    if (kind !== "html" && frames.length === 2) {
      const send = (cmd) => frames.forEach((f) => f.contentWindow && f.contentWindow.postMessage({ type: "giv-control", cmd }, GIV_EXT_ORIGIN));
      buttons.push(givButton("Play both from start", () => send("restart")), givButton("Pause both", () => send("pause")));
    }
    if (kind === "html") {
      for (const side of sides) {
        buttons.push(givButton("Open " + side.name.toLowerCase(), () => window.open(givPlayerUrl("html", side.url), "_blank", "noopener")));
      }
    }
    return givPanel(sides.length === 2 ? "Preview: before / after" : "Preview", body, buttons);
  }

  async function inject() {
    const m = location.pathname.match(PR_RE);
    if (!m) {
      document.querySelectorAll("[data-giv-diff]").forEach((el) => el.remove());
      return;
    }
    const entries = document.querySelectorAll('[id^="diff-"]');
    if (!entries.length) return;

    const route = await routeData();
    if (!route || location.pathname.match(PR_RE)?.[0] !== m[0]) return;

    const [, owner, repo] = m;
    const c = route.comparison;
    const range = c.selectedRange && c.selectedRange.baseOid && c.selectedRange.headOid ? c.selectedRange : c.fullDiff;
    if (!range || !range.baseOid || !range.headOid) return;

    for (const d of route.diffSummaries) {
      const kind = givKindOf(d.path);
      if (!kind || !d.pathDigest) continue;
      const entry = document.getElementById("diff-" + d.pathDigest);
      if (!entry) continue; // not rendered yet

      const oldPath = d.previousPath || d.oldPath || d.path;
      const key = range.baseOid + ".." + range.headOid + ":" + d.path;
      const existing = [...entry.querySelectorAll("[data-giv-diff]")];
      const current = existing.find((el) => el.getAttribute("data-giv-diff") === key);
      existing.filter((el) => el !== current).forEach((el) => el.remove()); // other range/commit
      if (current) continue;

      const before = { name: "Before", label: "Before · " + range.baseOid.slice(0, 7), url: rawUrl(owner, repo, range.baseOid, oldPath) };
      const after = { name: "After", label: "After · " + range.headOid.slice(0, 7), url: rawUrl(owner, repo, range.headOid, d.path) };
      const type = String(d.changeType || "").toUpperCase();
      const sides = type === "ADDED" ? [after] : type === "REMOVED" || type === "DELETED" ? [before] : [before, after];

      const header = entry.querySelector("[data-diff-header-wrapper]");
      const panel = buildPanel(kind, sides);
      panel.setAttribute("data-giv-diff", key);
      if (header) header.after(panel);
      else entry.prepend(panel);
    }
  }

  let running = false;
  let again = false;
  givOnPageChange(async () => {
    if (running) { again = true; return; }
    running = true;
    try {
      do { again = false; await inject(); } while (again);
    } finally {
      running = false;
    }
  });
})();
