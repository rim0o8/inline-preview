# Inline Preview

A small Chrome extension that previews files **inline on GitHub** and in **Google Drive**:

- **Video** (`.mp4`, `.webm`, `.mov`, `.m4v`, `.ogv`) and **audio** (`.mp3`, `.wav`, `.m4a`, `.aac`, `.ogg`, `.oga`, `.opus`, `.flac`) play in place of the "View raw" link.
- **HTML** (`.html`, `.htm`) is rendered in a sandboxed preview above the source, with the CSS, scripts, images and fonts it references from the same repository.
- **Google Drive**:
  - `.html` files opened in Drive (`drive.google.com/file/d/<id>/view`) are rendered instead of shown as source ("Show source" brings the source back).
  - Videos and audio get a **▶ Play original file** button that plays the uploaded file directly — no waiting while Drive says *"We're processing this video"* (the player opens by itself in that case).
- **Releases**: video, audio and `.html` assets of a release get a **Preview** button that plays or renders them under the asset row (an HTML report can use CSS, scripts and images attached to the same release).
- **Pull requests**: in "Files changed", these files get a **Before / After** preview under the file header (only After for added files, only Before for deleted ones). Two videos can be started together with "Play both from start".

GitHub のファイル画面（blob）で、動画・音声をその場で再生し、HTML をレンダリングして表示する Chrome 拡張です。PR の「Files changed」では変更前と変更後を並べて表示し、Release の添付ファイル（動画・音声・HTML）もその場でプレビューできます。Google Drive では HTML ファイルをレンダリングし、「処理中」でまだ再生できない動画も元ファイルからすぐ再生できます。

- Works on public **and private** repositories (uses your existing GitHub login).
- No external servers, no analytics, no data collection.
- Handles GitHub's in-page navigation (no reload needed).

The extension shows up in Chrome as **Inline Preview for GitHub & Drive**. (Formerly "GitHub Inline Video" / "GitHub Inline Preview"; the old repository links redirect here.)

## Install / インストール

1. Download the zip attached to the [latest release](../../releases/latest) and unzip it  
   (or clone this repo and use the `src/` folder).
2. Open `chrome://extensions` and turn on **Developer mode** (top right).
3. Click **Load unpacked** and select the unzipped folder (the one containing `manifest.json`).
4. Open a video, audio or HTML file on GitHub, e.g. `https://github.com/<owner>/<repo>/blob/<ref>/path/to/page.html`.

Works in other Chromium browsers too (Dia, Arc, Edge, Brave…).

## How it works / 仕組み

GitHub's Content Security Policy blocks `<video>`/`<audio>` on github.com from loading raw files, and repository HTML must never run in github.com's context. So every preview is one of the extension's own pages, embedded in an iframe by `content.js`:

- **`player.html`** (video/audio) resolves the `github.com/.../raw/...` URL to its final — signed, for private repos — `*.githubusercontent.com` URL and streams it in a normal media element.
- **`preview.html`** (HTML) fetches the file, inlines what it references by relative path from the same repository (stylesheets and the `url()`s inside them, scripts, images, media, icons), and passes the result to **`sandbox.html`**. That page is a [manifest sandbox page](https://developer.chrome.com/docs/extensions/reference/manifest/sandbox): it runs on an opaque origin, with no access to extension APIs, your GitHub session or github.com. Absolute URLs (CDNs, Google Fonts…) load as usual.

On a release page, `release.js` adds the same frames for assets, pointing at `github.com/<owner>/<repo>/releases/download/<tag>/<name>` (which redirects to `*.githubusercontent.com`, like raw files).

On a pull request's "Files changed" page, `diff.js` reads the base/head commits and each file's change type from the JSON GitHub embeds in the page, and adds a Before / After panel built from the same frames, pointing at `github.com/<owner>/<repo>/raw/<commit>/<path>`.

In Google Drive, `drive.js` adds the same HTML preview above Drive's source view. The service worker downloads the file with your Google session (`drive.google.com/uc?export=download`, honouring `/u/<n>/` for multiple accounts); if the download is not allowed, the source text Drive shows on the page is used instead.

For videos and audio in Drive, the service worker looks up the download URL (`drive.usercontent.google.com/download`; for files too large for Drive's virus scan, the parameters of its "Download anyway" form), and `drive.js` plays it in a normal `<video>`/`<audio>` on the Drive page. drive.google.com's CSP does not restrict media, so the request carries your Google session like Drive's own download button.

If an extension frame's own request comes back without your GitHub session (a private file returning 404), the request is made by the background service worker (`background.js`) instead.

### Permissions

| Permission | Why |
|---|---|
| `https://github.com/*` | Run the content script on file pages and fetch raw files with your session |
| `https://*.githubusercontent.com/*` | Follow the redirect to the raw file |
| `https://drive.google.com/*` | Run the content script on Drive file pages and download HTML / media files with your session |
| `https://drive.usercontent.google.com/*` | Follow the redirect to the Drive download |

## Limitations

- Only formats Chrome can decode natively will play (H.264/AAC `.mp4`/`.mov`, VP8/VP9/AV1 `.webm`, MP3, WAV, etc.).
- HTML preview:
  - Only files referenced **in the HTML/CSS source** are inlined. Paths that scripts build at runtime, `fetch()` of repository files, root-relative paths (`/x.png`) and ES module `import`s of local files are not resolved.
  - `localStorage`/`sessionStorage` are in-memory only (reset on reload); cookies are unavailable.
  - Links to other local pages do not navigate inside the preview.
  - Scripts in the previewed HTML run (sandboxed). Only preview HTML you would also be willing to open locally.
- Google Drive video/audio: the original file is played as uploaded, so only formats Chrome can decode play (e.g. H.264 `.mp4`/`.mov` yes, most `.avi`/`.wmv` no). There is no quality switching, and it is the full-size original.
- Google Drive HTML: only self-contained HTML renders fully (absolute URLs such as CDNs work). Drive has no file paths, so relative CSS, scripts and images are not resolved. Only the file page (`/file/d/<id>/view`) is supported.
- Pull request previews work in GitHub's current "Files changed" view (`/pull/<n>/changes`, which signed-in users get). The classic view shown to signed-out visitors is not supported.
- If GitHub or Drive changes its page markup, the selectors in `content.js` / `diff.js` / `release.js` / `drive.js` may need an update.

## License

MIT
