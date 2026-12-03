// GitHub Inline Preview — helpers shared by the content scripts
// (content.js for file pages, diff.js for pull request diffs).

const GIV_EXT_ORIGIN = new URL(chrome.runtime.getURL("")).origin;

const GIV_KINDS = [
  { kind: "video", re: /\.(mp4|m4v|webm|mov|ogv)$/i },
  { kind: "audio", re: /\.(mp3|wav|m4a|aac|oga|ogg|opus|flac)$/i },
  { kind: "html", re: /\.html?$/i },
];

function givKindOf(path) {
  const hit = GIV_KINDS.find((k) => k.re.test(path));
  return hit ? hit.kind : null;
}

function givPlayerUrl(kind, rawUrl) {
  return kind === "html"
    ? chrome.runtime.getURL("preview.html") + "?src=" + encodeURIComponent(rawUrl)
    : chrome.runtime.getURL("player.html") + "?kind=" + kind + "&src=" + encodeURIComponent(rawUrl);
}

// An iframe showing one file. Media frames size themselves (see the
// "giv-size" listener below); HTML frames fill their container.
function givFrame(kind, rawUrl, { lazy = false } = {}) {
  const iframe = document.createElement("iframe");
  iframe.className = "giv-player";
  iframe.src = givPlayerUrl(kind, rawUrl);
  iframe.allow = "fullscreen; picture-in-picture; autoplay";
  if (lazy) iframe.loading = "lazy";
  Object.assign(iframe.style, {
    display: "block",
    width: "100%",
    height: kind === "html" ? "100%" : kind === "audio" ? "60px" : "360px",
    border: "0",
  });
  return iframe;
}

function givButton(label, onClick) {
  const b = document.createElement("button");
  b.type = "button";
  b.textContent = label;
  Object.assign(b.style, {
    font: "inherit",
    fontSize: "12px",
    fontWeight: "500",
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

// A bordered panel with a title bar, optional buttons and a Hide/Show toggle.
function givPanel(titleText, body, buttons = []) {
  const panel = document.createElement("div");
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
  title.textContent = titleText;
  title.style.flex = "1";

  const toggle = givButton("Hide", () => {
    const hidden = body.style.display === "none";
    body.style.display = hidden ? "" : "none";
    bar.style.borderBottom = hidden ? "1px solid var(--borderColor-default, #d1d9e0)" : "0";
    toggle.textContent = hidden ? "Hide" : "Show";
  });

  bar.append(title, ...buttons, toggle);
  panel.append(bar, body);
  return panel;
}

// Media players report their rendered height so the iframe fits the content.
window.addEventListener("message", (e) => {
  if (e.origin !== GIV_EXT_ORIGIN || !e.data || e.data.type !== "giv-size") return;
  for (const f of document.querySelectorAll("iframe.giv-player")) {
    if (f.contentWindow === e.source) f.style.height = Math.ceil(e.data.height) + "px";
  }
});

// Run `fn` after DOM changes and GitHub's in-page navigations, at most once per frame.
function givOnPageChange(fn) {
  let scheduled = false;
  const schedule = () => {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      fn();
    });
  };
  new MutationObserver(schedule).observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener("turbo:load", schedule);
  window.addEventListener("popstate", schedule);
  schedule();
}
