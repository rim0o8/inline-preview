// GitHub Inline Preview — sandbox page (opaque origin, no extension APIs).
// Receives the prepared HTML from preview.html and replaces this document with it.
window.addEventListener("message", (e) => {
  if (e.source !== window.parent || !e.data || e.data.type !== "giv-render") return;
  document.open();
  document.write(e.data.html);
  document.close();
});
window.parent.postMessage("giv-sandbox-ready", "*");
