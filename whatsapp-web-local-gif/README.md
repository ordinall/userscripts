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

## Install
https://raw.githubusercontent.com/ordinall/userscripts/main/whatsapp-web-local-gif/whatsapp-web-local-gif.user.js
