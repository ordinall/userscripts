# Instagram QoL

Userscript for Instagram Web that adds reel/video seeking, fixes the chat popup click-to-restart bug, and restores missing music playback on photo/carousel posts opened from chat or post modals.

## Features
- **Reel & video seek bar** — native-looking bottom scrubber on Reels (`/reels/...`), chat popups, and video posts with hover/drag timestamp preview and smooth pointer-capture scrubbing (never conflicts with Instagram's mute button or play/pause click overlay)
- **Keyboard seeking** — `ArrowLeft` / `ArrowRight` (`-5s` / `+5s`, automatically yields to carousel slide arrows), `J` / `L` (`-10s` / `+10s`), and `0`–`9` (`0%`–`90%`) with a brief timestamp toast
- **Fix chat reel popup restarting on click** — stops React portal click/key events inside `PolarisDirectMessagePostModal` from bubbling up to the underlying chat card's `CometPressable.onPress`, preventing `<article>` / `<video>` from remounting back to `0:00`
- **Restore audio on photo & carousel posts** — detects photo/carousel posts with attached `music_metadata` (licensed tracks or original audio) that Instagram Web drops on post modals, plays the creator's exact highlight segment at your saved Instagram volume (`ig_volume_settings`), and adds a native-style mute toggle, track pill, and segment scrubber

## Install
https://raw.githubusercontent.com/ordinall/userscripts/main/insta-qol/insta-qol.user.js
