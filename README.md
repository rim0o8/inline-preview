# GitHub Inline Preview

A small Chrome extension that previews files **inline on GitHub file pages**:

- **Video** (`.mp4`, `.webm`, `.mov`, `.m4v`, `.ogv`) and **audio** (`.mp3`, `.wav`, `.m4a`, `.aac`, `.ogg`, `.oga`, `.opus`, `.flac`) play in place of the "View raw" link.
- **HTML** (`.html`, `.htm`) is rendered in a sandboxed preview above the source, with the CSS, scripts, images and fonts it references from the same repository.

GitHub のファイル画面（blob）で、動画・音声をその場で再生し、HTML をレンダリングして表示する Chrome 拡張です。

- Works on public **and private** repositories (uses your existing GitHub login).
- No external servers, no analytics, no data collection.
- Handles GitHub's in-page navigation (no reload needed).

(Formerly "GitHub Inline Video". The repository keeps its name.)

## Install / インストール

1. Download the latest `github-inline-video-*.zip` from [Releases](../../releases) and unzip it  
   (or clone this repo and use the `src/` folder).
2. Open `chrome://extensions` and turn on **Developer mode** (top right).
3. Click **Load unpacked** and select the unzipped folder (the one containing `manifest.json`).
4. Open a video, audio or HTML file on GitHub, e.g. `https://github.com/<owner>/<repo>/blob/<ref>/path/to/page.html`.

Works in other Chromium browsers too (Dia, Arc, Edge, Brave…).

## How it works / 仕組み

GitHub's Content Security Policy blocks `<video>`/`<audio>` on github.com from loading raw files, and repository HTML must never run in github.com's context. So every preview is one of the extension's own pages, embedded in an iframe by `content.js`:

- **`player.html`** (video/audio) resolves the `github.com/.../raw/...` URL to its final — signed, for private repos — `*.githubusercontent.com` URL and streams it in a normal media element.
- **`preview.html`** (HTML) fetches the file, inlines what it references by relative path from the same repository (stylesheets and the `url()`s inside them, scripts, images, media, icons), and passes the result to **`sandbox.html`**. That page is a [manifest sandbox page](https://developer.chrome.com/docs/extensions/reference/manifest/sandbox): it runs on an opaque origin, with no access to extension APIs, your GitHub session or github.com. Absolute URLs (CDNs, Google Fonts…) load as usual.

If an extension frame's own request comes back without your GitHub session (a private file returning 404), the request is made by the background service worker (`background.js`) instead.

### Permissions

| Permission | Why |
|---|---|
| `https://github.com/*` | Run the content script on file pages and fetch raw files with your session |
| `https://*.githubusercontent.com/*` | Follow the redirect to the raw file |

## Limitations

- Only formats Chrome can decode natively will play (H.264/AAC `.mp4`/`.mov`, VP8/VP9/AV1 `.webm`, MP3, WAV, etc.).
- HTML preview:
  - Only files referenced **in the HTML/CSS source** are inlined. Paths that scripts build at runtime, `fetch()` of repository files, root-relative paths (`/x.png`) and ES module `import`s of local files are not resolved.
  - `localStorage`/`sessionStorage` are in-memory only (reset on reload); cookies are unavailable.
  - Links to other local pages do not navigate inside the preview.
  - Scripts in the previewed HTML run (sandboxed). Only preview HTML you would also be willing to open locally.
- If GitHub changes its file page markup, the selectors in `content.js` may need an update.

## License

MIT
