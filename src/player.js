// GitHub Inline Preview — media player page (video and audio).

const params = new URLSearchParams(location.search);
const src = params.get("src") || "";
const kind = params.get("kind") === "audio" ? "audio" : "video";
const msg = document.getElementById("msg");

const media = document.createElement(kind);
media.controls = true;
media.preload = "metadata";
if (kind === "video") media.playsInline = true;
document.body.insertBefore(media, msg);

function reportSize() {
  parent.postMessage({ type: "giv-size", height: document.body.scrollHeight }, "https://github.com");
}

function fail(text) {
  media.hidden = true;
  msg.hidden = false;
  msg.textContent = text;
  reportSize();
}

async function main() {
  if (!isGitHubRawUrl(src)) return fail("Only GitHub raw file URLs are supported.");

  try {
    media.src = await resolveRawUrl(src);
  } catch (e) {
    return fail("Could not load the file (" + e.message + ").");
  }

  media.addEventListener("loadedmetadata", reportSize);
  media.addEventListener("error", () => fail("This format cannot be played in the browser."));
  new ResizeObserver(reportSize).observe(document.body);
}

main();
