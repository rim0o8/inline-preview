# GitHub Inline Video

A tiny Chrome extension that plays video files (`.mp4`, `.webm`, `.mov`, `.m4v`, `.ogv`) **inline on GitHub file pages**, instead of the default "View raw" link.

GitHub のファイル画面（blob）で mp4 などの動画を「View raw」ではなく、その場で再生できるようにする Chrome 拡張です。

- Works on public **and private** repositories (uses your existing GitHub login).
- No external servers, no analytics, no data collection. ~100 lines of code you can read in a minute.
- Handles GitHub's in-page navigation (no reload needed).

## Install / インストール

1. Download the latest `github-inline-video-*.zip` from [Releases](../../releases) and unzip it  
   (or clone this repo and use the `src/` folder).
2. Open `chrome://extensions` and turn on **Developer mode** (top right).
3. Click **Load unpacked** and select the unzipped folder (the one containing `manifest.json`).
4. Open any video file on GitHub, e.g. `https://github.com/<owner>/<repo>/blob/<ref>/path/to/video.mp4`.

## How it works / 仕組み

GitHub's Content Security Policy (`media-src`) blocks `<video>` elements on github.com from loading raw files, so a content script can't simply add a video tag. Instead:

1. `content.js` detects a video blob page and finds the "View raw" link.
2. It embeds the extension's own `player.html` in an iframe there. Extension pages are not subject to GitHub's CSP.
3. `player.js` resolves the `github.com/.../raw/...` URL (following the redirect to the — signed, for private repos — `*.githubusercontent.com` URL) and streams it in a normal `<video>` element. If the iframe's own request comes back without your GitHub session (e.g. a private repo returning 404), it asks the background service worker (`background.js`) to resolve the URL instead.

### Permissions

| Permission | Why |
|---|---|
| `https://github.com/*` | Run the content script on file pages and resolve raw URLs with your session |
| `https://*.githubusercontent.com/*` | Stream the redirected raw file |

## Limitations

- Only formats Chrome can decode natively will play (H.264/AAC `.mp4`/`.mov`, VP8/VP9/AV1 `.webm`, etc.).
- If GitHub changes the "View raw" markup, the selector in `content.js` may need an update.

## License

MIT
