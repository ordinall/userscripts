# Instagram QoL

Userscript for Instagram Web that adds reel/video seeking, fixes the chat popup click-to-restart bug, fixes the DM chat sudden scroll-up jump bug, restores missing music playback on photo/carousel posts, and adds one-click DM message emoji reactions + scrollable reel/post navigation inside chat popups.

## Features
- **Reel & video seek bar** — native-looking bottom scrubber on Reels (`/reels/...`), chat popups, and video posts with hover/drag timestamp preview and smooth pointer-capture scrubbing (never conflicts with Instagram's mute button or play/pause click overlay)
- **Keyboard seeking** — `ArrowLeft` / `ArrowRight` (`-5s` / `+5s`, automatically yields to carousel slide arrows), `J` / `L` (`-10s` / `+10s`), and `0`–`9` (`0%`–`90%`) with a brief timestamp toast
- **Fix chat reel popup restarting on click** — stops React portal click/key events inside `PolarisDirectMessagePostModal` from bubbling up to the underlying chat card's `CometPressable.onPress`, preventing `<article>` / `<video>` from remounting back to `0:00`
- **Fix DM chat sudden scroll-up jumps** — replaces Chromium's compositor-thread wheel smooth scroll inside Instagram's `column-reverse` DM message list with bottom-anchored `scrollTop` smooth scrolling so prepending older message batches mid-scroll never yanks the viewport 10+ messages upward
- **Restore audio on photo & carousel posts** — detects photo/carousel posts with attached `music_metadata` (licensed tracks or original audio) that Instagram Web drops on post modals, plays the creator's exact highlight segment at your saved Instagram volume (`ig_volume_settings`), and adds a native-style mute toggle with hover vertical volume slider (synced to `ig_volume_settings`), track pill, and segment scrubber
- **One-click DM message emoji reactions from inside the popup** — adds a compact `Chat` reaction bar right inside chat post/reel popups (`❤️ 😂 😮 😢 😡 👍` + `+` drawer with your recent Instagram emojis) that calls Instagram's own DM reaction mutation on the chat message itself (works on both incoming and your own messages, highlights your active reaction, and toggles off on second click)
- **Scrollable chat reels & posts** — scroll up/down with the mouse wheel over the media/backdrop (without hijacking comment scrolling), use `ArrowUp` / `ArrowDown`, or click the floating `↑` / `↓` buttons to step directly through older/newer reels and posts in the chat without closing the popup (automatically scrolls virtualized chat lists and loads older messages when needed)

## Install
https://raw.githubusercontent.com/ordinall/userscripts/main/insta-qol/insta-qol.user.js
