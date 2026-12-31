# WhatsApp Web - Send Local GIFs

Userscript for WhatsApp Web that automatically detects local animated `.gif` files and sends them as **real looping WhatsApp GIFs** inside WhatsApp's own native media preview — with zero extra buttons or popups.

## Features
- **Zero UI clutter** — no extra toolbar icons or custom modals
- **Auto-detects `.gif` everywhere** in WhatsApp Web:
  - Attach (`+`) → **Photos & videos**
  - **Add file** (`+`) inside WhatsApp's media preview
  - **Drag & drop** onto any chat
  - **Paste (`Ctrl+V`)** into any chat
- **Native WhatsApp preview & cancel** — captions, replies, multi-file selection, discard/cancel, and scheduling all work natively
- **Document & Sticker safe** — attaching a `.gif` as a **Document** or **New sticker** stays untouched
- **100% local in-browser conversion** using WebCodecs (`ImageDecoder` + H.264 `VideoEncoder`) + pure-JS faststart MP4 muxer — no servers, no external dependencies

## How to Install
1. Install a userscript manager extension for your browser, such as [Tampermonkey](https://www.tampermonkey.net/) or [Violentmonkey](https://violentmonkey.github.io/).
   - On Chromium browsers (Chrome, Edge, Brave), open `chrome://extensions`, click **Details** on the extension, and enable **Allow User Scripts** (or turn on **Developer mode**) if prompted.
2. Open the direct install link below — your userscript manager will detect the `.user.js` file and prompt you to install it:
   - [Install WhatsApp Web - Send Local GIFs (.user.js)](https://raw.githubusercontent.com/ordinall/userscripts/main/whatsapp-web-local-gif/whatsapp-web-local-gif.user.js)
3. Click **Install**, then reload `web.whatsapp.com`.
