// ==UserScript==
// @name         Instagram QoL
// @namespace    https://www.instagram.com/
// @version      1.0.0
// @description  Adds a native-style seek bar and keyboard seeking to Instagram reels/videos, fixes chat reel popups restarting from the beginning when clicked, and restores missing music playback on photo/carousel posts opened from chat or post modals.
// @author       ordinall
// @match        https://www.instagram.com/*
// @downloadURL  https://raw.githubusercontent.com/ordinall/userscripts/main/insta-qol/insta-qol.user.js
// @updateURL    https://raw.githubusercontent.com/ordinall/userscripts/main/insta-qol/insta-qol.user.js
// @grant        none
// @run-at       document-idle
// ==/UserScript==

(function () {
  'use strict';

  const GLOBAL_CLEANUP = '__instaQolCleanup__';
  if (typeof window[GLOBAL_CLEANUP] === 'function') {
    try { window[GLOBAL_CLEANUP](); } catch {}
  }

  const IG_APP_ID = '936619743392459';
  const STYLE_ID = 'insta-qol-styles';
  const SHORTCODE_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

  const cleanups = [];
  const addCleanup = (fn) => cleanups.push(fn);

  // ============================================================================
  // 0. Styles
  // ============================================================================
  function injectStyles() {
    let style = document.getElementById(STYLE_ID);
    if (style) style.remove();
    style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      .insta-qol-seek {
        position: absolute;
        left: 0;
        right: 0;
        bottom: 0;
        height: 15px;
        z-index: 30;
        display: flex;
        align-items: flex-end;
        cursor: pointer;
        user-select: none;
        -webkit-user-select: none;
        touch-action: none;
        pointer-events: auto;
        box-sizing: border-box;
      }
      .insta-qol-seek::before {
        content: "";
        position: absolute;
        left: 0;
        right: 0;
        bottom: 0;
        height: 44px;
        background: linear-gradient(to top, rgba(0, 0, 0, 0.45), transparent);
        opacity: 0;
        transition: opacity 0.16s ease;
        pointer-events: none;
      }
      .insta-qol-seek:hover::before,
      .insta-qol-seek.is-dragging::before {
        opacity: 1;
      }
      .insta-qol-track {
        position: relative;
        width: 100%;
        height: 3px;
        background: rgba(255, 255, 255, 0.28);
        transition: height 0.12s ease, background-color 0.12s ease;
        pointer-events: none;
      }
      .insta-qol-seek:hover .insta-qol-track,
      .insta-qol-seek.is-dragging .insta-qol-track {
        height: 6px;
        background: rgba(255, 255, 255, 0.36);
      }
      .insta-qol-buffered {
        position: absolute;
        left: 0;
        top: 0;
        bottom: 0;
        width: 0%;
        background: rgba(255, 255, 255, 0.35);
        pointer-events: none;
      }
      .insta-qol-fill {
        position: absolute;
        left: 0;
        top: 0;
        bottom: 0;
        width: 0%;
        background: #ffffff;
        pointer-events: none;
      }
      .insta-qol-thumb {
        position: absolute;
        top: 50%;
        left: 0%;
        width: 12px;
        height: 12px;
        border-radius: 50%;
        background: #ffffff;
        box-shadow: 0 0 6px rgba(0, 0, 0, 0.65);
        transform: translate(-50%, -50%) scale(0);
        transition: transform 0.12s ease;
        pointer-events: none;
      }
      .insta-qol-seek:hover .insta-qol-thumb,
      .insta-qol-seek.is-dragging .insta-qol-thumb {
        transform: translate(-50%, -50%) scale(1);
      }
      .insta-qol-tooltip {
        position: absolute;
        bottom: 18px;
        left: 0;
        transform: translateX(-50%);
        padding: 3px 7px;
        border-radius: 6px;
        background: rgba(18, 18, 18, 0.86);
        backdrop-filter: blur(8px);
        -webkit-backdrop-filter: blur(8px);
        color: #ffffff;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
        font-size: 11px;
        font-weight: 600;
        font-variant-numeric: tabular-nums;
        line-height: 1.25;
        white-space: nowrap;
        opacity: 0;
        transition: opacity 0.12s ease;
        pointer-events: none;
        box-shadow: 0 2px 8px rgba(0, 0, 0, 0.4);
      }
      .insta-qol-seek:hover .insta-qol-tooltip,
      .insta-qol-seek.is-dragging .insta-qol-tooltip {
        opacity: 1;
      }
      .insta-qol-toast {
        position: absolute;
        left: 14px;
        bottom: 20px;
        z-index: 31;
        padding: 4px 9px;
        border-radius: 8px;
        background: rgba(18, 18, 18, 0.84);
        backdrop-filter: blur(8px);
        -webkit-backdrop-filter: blur(8px);
        color: #ffffff;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
        font-size: 12px;
        font-weight: 600;
        font-variant-numeric: tabular-nums;
        line-height: 1.3;
        pointer-events: none;
        opacity: 0;
        transition: opacity 0.15s ease;
      }
      .insta-qol-toast.is-visible {
        opacity: 1;
      }
      .insta-qol-audio-btn {
        position: absolute;
        right: 16px;
        bottom: 16px;
        z-index: 32;
        width: 28px;
        height: 28px;
        border: none;
        border-radius: 50%;
        background: rgba(38, 38, 38, 0.88);
        color: #ffffff;
        display: flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        padding: 0;
        pointer-events: auto;
        transition: transform 0.12s ease, background-color 0.12s ease;
      }
      .insta-qol-audio-btn:hover {
        background: rgba(38, 38, 38, 1);
        transform: scale(1.06);
      }
      .insta-qol-audio-pill {
        position: absolute;
        left: 16px;
        bottom: 16px;
        z-index: 32;
        max-width: calc(100% - 76px);
        padding: 5px 10px;
        border: none;
        border-radius: 999px;
        background: rgba(24, 24, 24, 0.78);
        backdrop-filter: blur(8px);
        -webkit-backdrop-filter: blur(8px);
        color: #ffffff;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
        font-size: 12px;
        font-weight: 500;
        line-height: 1.25;
        display: inline-flex;
        align-items: center;
        gap: 6px;
        cursor: pointer;
        pointer-events: auto;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        transition: background-color 0.12s ease;
      }
      .insta-qol-audio-pill:hover {
        background: rgba(38, 38, 38, 0.92);
      }
      .insta-qol-audio-pill-text {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
    `;
    (document.head || document.documentElement).appendChild(style);
    addCleanup(() => style.remove());
  }

  // ============================================================================
  // Helpers
  // ============================================================================
  function formatTime(sec) {
    if (!Number.isFinite(sec) || sec < 0) return '0:00';
    const total = Math.floor(sec);
    const hrs = Math.floor(total / 3600);
    const mins = Math.floor((total % 3600) / 60);
    const secs = total % 60;
    if (hrs > 0) {
      return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    }
    return `${mins}:${String(secs).padStart(2, '0')}`;
  }

  function getReactPropKey(el, prefix) {
    if (!el || typeof el !== 'object') return null;
    const keys = Object.keys(el);
    for (let i = 0; i < keys.length; i++) {
      if (keys[i].startsWith(prefix)) return keys[i];
    }
    return null;
  }

  function getSavedIgVolume() {
    try {
      const raw = localStorage.getItem('ig_volume_settings');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (typeof parsed?.volume === 'number' && Number.isFinite(parsed.volume)) {
          return Math.min(1, Math.max(0.05, parsed.volume));
        }
      }
    } catch {}
    return 0.5;
  }

  function shortcodeToMediaId(code) {
    if (!code || typeof code !== 'string') return null;
    let id = 0n;
    for (let i = 0; i < code.length; i++) {
      const idx = SHORTCODE_ALPHABET.indexOf(code[i]);
      if (idx < 0) return null;
      id = id * 64n + BigInt(idx);
    }
    return id > 0n ? id.toString() : null;
  }

  function isEditableElement(el) {
    if (!el || el.nodeType !== 1) return false;
    const tag = el.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
    if (el.isContentEditable) return true;
    if (el.getAttribute('role') === 'textbox') return true;
    return false;
  }

  function stopNativePropagation(ev) {
    ev.stopPropagation();
  }

  // ============================================================================
  // 1. Fix: Chat Popup Reel/Post Restarts on Click (React Portal Bubbling Bug)
  // ============================================================================
  // Instagram's IGDMessageListXMAPressableDesktopOffMsys renders
  // PolarisDirectMessagePostModal inside <CometPressable onPress={openModal}>.
  // React synthetic events bubble up the fiber tree across createPortal, so
  // clicking anywhere in the popup re-fires CometPressable.onPress -> calls
  // usePolarisPostQueryLoader() with a new queryRef -> suspends & remounts
  // <article> and <video> back to 0:00.
  const dialogIsPortalInsidePressableCache = new WeakMap();

  function isDialogInsideChatPressable(dialog) {
    if (dialogIsPortalInsidePressableCache.has(dialog)) {
      return dialogIsPortalInsidePressableCache.get(dialog);
    }
    const fiberKey = getReactPropKey(dialog, '__reactFiber$');
    if (!fiberKey) return false;

    let f = dialog[fiberKey];
    let found = false;
    for (let i = 0; i < 120 && f; i++, f = f.return) {
      const t = f.type;
      const name = typeof t === 'function'
        ? (t.displayName || t.name || '')
        : (t && typeof t === 'object' ? (t.displayName || t.render?.name || '') : '');

      if (
        name.includes('IGDMessageListXMAPressable') ||
        name.includes('PolarisDirectMessagePostModal')
      ) {
        found = true;
        break;
      }
      // Generic fallback: if the portal dialog's fiber has an ancestor host
      // role="button" that is NOT a DOM ancestor of the dialog, it's a portal
      // nested inside a pressable button.
      if (
        f.tag === 5 &&
        f.stateNode instanceof Element &&
        f.stateNode !== dialog &&
        f.stateNode.getAttribute('role') === 'button' &&
        !f.stateNode.contains(dialog)
      ) {
        found = true;
        break;
      }
    }
    dialogIsPortalInsidePressableCache.set(dialog, found);
    return found;
  }

  function guardDialogPortalEvents(ev) {
    const target = ev.target;
    if (!target || typeof target.closest !== 'function') return;
    const dialog = target.closest('[role="dialog"]');
    if (!dialog) return;

    // Also guard nested dialogs (e.g. More Options / Report / Share) opened
    // while a chat post modal is open, since their portal can share the same
    // React subtree or trigger re-focus/click bubbling.
    const isChatModal = isDialogInsideChatPressable(dialog) ||
      Array.from(document.querySelectorAll('[role="dialog"]')).some(
        (d) => d !== dialog && isDialogInsideChatPressable(d)
      );
    if (!isChatModal) return;

    const propsKey = getReactPropKey(dialog, '__reactProps$');
    if (!propsKey) return;
    const props = dialog[propsKey];
    if (!props || props.__instaQolPortalGuarded) return;

    const origOnClick = props.onClick;
    props.onClick = function (syntheticEvent) {
      try {
        if (typeof origOnClick === 'function') origOnClick.call(this, syntheticEvent);
      } finally {
        if (syntheticEvent && typeof syntheticEvent.stopPropagation === 'function') {
          syntheticEvent.stopPropagation();
        }
      }
    };

    const origOnKeyDown = props.onKeyDown;
    props.onKeyDown = function (syntheticEvent) {
      try {
        if (typeof origOnKeyDown === 'function') origOnKeyDown.call(this, syntheticEvent);
      } finally {
        const key = syntheticEvent?.key;
        if (
          (key === 'Enter' || key === ' ') &&
          typeof syntheticEvent.stopPropagation === 'function'
        ) {
          syntheticEvent.stopPropagation();
        }
      }
    };

    props.__instaQolPortalGuarded = true;
  }

  function installPortalClickFix() {
    window.addEventListener('click', guardDialogPortalEvents, true);
    window.addEventListener('keydown', guardDialogPortalEvents, true);
    addCleanup(() => {
      window.removeEventListener('click', guardDialogPortalEvents, true);
      window.removeEventListener('keydown', guardDialogPortalEvents, true);
    });
  }

  // ============================================================================
  // 2. Reel & Video Seekbar + Keyboard Seeking
  // ============================================================================
  const attachedVideos = new Map(); // video -> controller
  let rafId = null;

  function findSeekHost(video) {
    const group = video.closest('[role="group"][aria-label="Video player"]');
    if (group) return group;

    const vr = video.getBoundingClientRect();
    if (vr.width < 150 || vr.height < 150) return null;

    let best = null;
    let el = video.parentElement;
    for (let i = 0; i < 10 && el && el !== document.body; i++, el = el.parentElement) {
      const r = el.getBoundingClientRect();
      const sameSize = Math.abs(r.width - vr.width) <= 12 && Math.abs(r.height - vr.height) <= 12;
      if (!sameSize) break;
      const pos = getComputedStyle(el).position;
      if (pos !== 'static') {
        best = el;
        // Prefer the level that also hosts Instagram's mute/play overlay siblings
        if (el.children.length > 1) return el;
      }
    }
    if (best) return best;
    const p = video.parentElement;
    if (p) {
      if (getComputedStyle(p).position === 'static') {
        p.style.position = 'relative';
      }
      return p;
    }
    return null;
  }

  function buildSeekBarElement({ getDuration, getCurrentTime, getBufferedRatio, onSeek, onScrubStart, onScrubEnd }) {
    const bar = document.createElement('div');
    bar.className = 'insta-qol-seek';
    bar.setAttribute('data-insta-qol', 'seekbar');

    const track = document.createElement('div');
    track.className = 'insta-qol-track';

    const buffered = document.createElement('div');
    buffered.className = 'insta-qol-buffered';

    const fill = document.createElement('div');
    fill.className = 'insta-qol-fill';

    const thumb = document.createElement('div');
    thumb.className = 'insta-qol-thumb';

    const tooltip = document.createElement('div');
    tooltip.className = 'insta-qol-tooltip';

    track.append(buffered, fill, thumb);
    bar.append(track, tooltip);

    let dragging = false;

    const ratioFromEvent = (ev) => {
      const rect = bar.getBoundingClientRect();
      if (rect.width <= 0) return 0;
      return Math.min(1, Math.max(0, (ev.clientX - rect.left) / rect.width));
    };

    const updateTooltip = (ratio) => {
      const dur = getDuration();
      if (!Number.isFinite(dur) || dur <= 0) return;
      const rect = bar.getBoundingClientRect();
      const targetSec = ratio * dur;
      tooltip.textContent = `${formatTime(targetSec)} / ${formatTime(dur)}`;
      const px = ratio * rect.width;
      const pad = 38;
      const clampedPx = rect.width > pad * 2
        ? Math.min(rect.width - pad, Math.max(pad, px))
        : rect.width / 2;
      tooltip.style.left = `${clampedPx}px`;
    };

    const renderProgress = (overrideRatio) => {
      const dur = getDuration();
      if (!Number.isFinite(dur) || dur <= 0) {
        fill.style.width = '0%';
        thumb.style.left = '0%';
        buffered.style.width = '0%';
        return;
      }
      const ratio = typeof overrideRatio === 'number'
        ? overrideRatio
        : Math.min(1, Math.max(0, getCurrentTime() / dur));
      const pct = `${(ratio * 100).toFixed(3)}%`;
      fill.style.width = pct;
      thumb.style.left = pct;
      if (typeof getBufferedRatio === 'function') {
        const b = Math.min(1, Math.max(0, getBufferedRatio()));
        buffered.style.width = `${(b * 100).toFixed(2)}%`;
      }
    };

    const onPointerDown = (ev) => {
      if (ev.button !== 0) return;
      ev.preventDefault();
      ev.stopPropagation();
      if (isEditableElement(document.activeElement)) {
        try { document.activeElement.blur(); } catch {}
      }
      dragging = true;
      bar.classList.add('is-dragging');
      try { bar.setPointerCapture(ev.pointerId); } catch {}
      const ratio = ratioFromEvent(ev);
      if (onScrubStart) onScrubStart();
      onSeek(ratio);
      renderProgress(ratio);
      updateTooltip(ratio);
    };

    const onPointerMove = (ev) => {
      const ratio = ratioFromEvent(ev);
      updateTooltip(ratio);
      if (!dragging) return;
      ev.preventDefault();
      ev.stopPropagation();
      onSeek(ratio);
      renderProgress(ratio);
    };

    const endDrag = (ev) => {
      if (!dragging) return;
      ev.preventDefault();
      ev.stopPropagation();
      dragging = false;
      bar.classList.remove('is-dragging');
      try { bar.releasePointerCapture(ev.pointerId); } catch {}
      if (onScrubEnd) onScrubEnd();
    };

    bar.addEventListener('pointerdown', onPointerDown);
    bar.addEventListener('pointermove', onPointerMove);
    bar.addEventListener('pointerup', endDrag);
    bar.addEventListener('pointercancel', endDrag);

    // Block all click/mouse/touch events from reaching Instagram's play/pause or like overlays
    for (const type of ['mousedown', 'mouseup', 'click', 'dblclick', 'touchstart', 'touchmove', 'touchend']) {
      bar.addEventListener(type, stopNativePropagation);
    }

    return {
      bar,
      render: () => { if (!dragging) renderProgress(); },
      destroy: () => bar.remove(),
    };
  }

  function showSeekToast(host, text) {
    if (!host) return;
    let toast = host.querySelector(':scope > .insta-qol-toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.className = 'insta-qol-toast';
      host.appendChild(toast);
    }
    toast.textContent = text;
    toast.classList.add('is-visible');
    clearTimeout(toast.__hideTimer);
    toast.__hideTimer = setTimeout(() => {
      toast.classList.remove('is-visible');
    }, 850);
  }

  function attachVideoSeekbar(video) {
    if (attachedVideos.has(video)) return;
    const vr = video.getBoundingClientRect();
    if (vr.width < 150 || vr.height < 150) return;

    const host = findSeekHost(video);
    if (!host) return;

    // Avoid duplicate bars on the same host
    const existing = host.querySelector(':scope > .insta-qol-seek');
    if (existing) existing.remove();

    let wasPlayingBeforeDrag = false;

    const seekUi = buildSeekBarElement({
      getDuration: () => video.duration,
      getCurrentTime: () => video.currentTime,
      getBufferedRatio: () => {
        if (!video.duration || !video.buffered || video.buffered.length === 0) return 0;
        const ct = video.currentTime;
        for (let i = 0; i < video.buffered.length; i++) {
          if (video.buffered.start(i) <= ct && ct <= video.buffered.end(i)) {
            return video.buffered.end(i) / video.duration;
          }
        }
        return video.buffered.end(video.buffered.length - 1) / video.duration;
      },
      onScrubStart: () => {
        wasPlayingBeforeDrag = !video.paused;
        if (wasPlayingBeforeDrag) {
          try { video.pause(); } catch {}
        }
      },
      onSeek: (ratio) => {
        if (!Number.isFinite(video.duration) || video.duration <= 0) return;
        const target = Math.min(Math.max(0, ratio * video.duration), Math.max(0, video.duration - 0.05));
        try { video.currentTime = target; } catch {}
      },
      onScrubEnd: () => {
        if (wasPlayingBeforeDrag) {
          wasPlayingBeforeDrag = false;
          try { video.play().catch(() => {}); } catch {}
        }
      },
    });

    host.appendChild(seekUi.bar);

    const onEvent = () => {
      seekUi.render();
      ensureRafLoop();
    };
    const mediaEvents = ['timeupdate', 'seeked', 'loadedmetadata', 'durationchange', 'play', 'playing', 'pause', 'progress'];
    for (const ev of mediaEvents) video.addEventListener(ev, onEvent);

    seekUi.render();
    ensureRafLoop();

    attachedVideos.set(video, {
      host,
      seekUi,
      destroy: () => {
        for (const ev of mediaEvents) video.removeEventListener(ev, onEvent);
        seekUi.destroy();
        const toast = host.querySelector(':scope > .insta-qol-toast');
        if (toast) toast.remove();
        attachedVideos.delete(video);
      },
    });
  }

  function ensureRafLoop() {
    if (rafId !== null) return;
    const tick = () => {
      let anyPlaying = false;
      for (const [video, ctrl] of attachedVideos.entries()) {
        if (!video.isConnected || !ctrl.host.isConnected) {
          ctrl.destroy();
          continue;
        }
        if (!video.paused && !video.ended) {
          ctrl.seekUi.render();
          anyPlaying = true;
        }
      }
      if (anyPlaying) {
        rafId = requestAnimationFrame(tick);
      } else {
        rafId = null;
      }
    };
    rafId = requestAnimationFrame(tick);
  }

  function scanVideos() {
    // Cleanup detached videos first
    for (const [video, ctrl] of attachedVideos.entries()) {
      if (!video.isConnected || !ctrl.host.isConnected) {
        ctrl.destroy();
      }
    }
    const videos = document.querySelectorAll('video');
    for (let i = 0; i < videos.length; i++) {
      attachVideoSeekbar(videos[i]);
    }
  }

  function findActiveVisibleVideo() {
    const dialogVideos = Array.from(document.querySelectorAll('[role="dialog"] video'));
    const pool = dialogVideos.length
      ? dialogVideos
      : Array.from(document.querySelectorAll('video'));

    const vh = window.innerHeight;
    const vw = window.innerWidth;
    let best = null;
    let bestScore = -Infinity;

    for (const v of pool) {
      if (!v.isConnected || !Number.isFinite(v.duration) || v.duration <= 0) continue;
      const r = v.getBoundingClientRect();
      if (r.width < 150 || r.height < 150) continue;
      const visibleH = Math.max(0, Math.min(r.bottom, vh) - Math.max(r.top, 0));
      const visibleW = Math.max(0, Math.min(r.right, vw) - Math.max(r.left, 0));
      const areaRatio = (visibleH * visibleW) / (r.width * r.height);
      if (areaRatio < 0.35) continue;
      const centerDist = Math.abs((r.top + r.bottom) / 2 - vh / 2);
      const score = areaRatio * 1000 - centerDist + (v.paused ? 0 : 250);
      if (score > bestScore) {
        bestScore = score;
        best = v;
      }
    }
    return best;
  }

  function hasCarouselArrows(video) {
    const article = video.closest('article') || video.closest('[role="dialog"]');
    if (!article) return false;
    return !!(
      article.querySelector('button[aria-label="Next"], button[aria-label="Go back"]') ||
      article.querySelector('[role="button"][aria-label="Next"], [role="button"][aria-label="Go back"]')
    );
  }

  function onKeyboardSeek(ev) {
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    if (isEditableElement(document.activeElement) || isEditableElement(ev.target)) return;

    const key = ev.key;
    let delta = null;
    let ratioTarget = null;

    if (key === 'ArrowLeft') delta = -5;
    else if (key === 'ArrowRight') delta = 5;
    else if (key === 'j' || key === 'J') delta = -10;
    else if (key === 'l' || key === 'L') delta = 10;
    else if (key >= '0' && key <= '9') ratioTarget = Number(key) / 10;
    else return;

    const video = findActiveVisibleVideo();
    if (!video) return;

    if ((key === 'ArrowLeft' || key === 'ArrowRight') && hasCarouselArrows(video)) {
      return;
    }

    ev.preventDefault();
    ev.stopPropagation();

    const dur = video.duration;
    let next;
    if (ratioTarget !== null) {
      next = dur * ratioTarget;
    } else {
      next = video.currentTime + delta;
    }
    next = Math.min(Math.max(0, next), Math.max(0, dur - 0.05));
    try { video.currentTime = next; } catch {}

    const ctrl = attachedVideos.get(video);
    if (ctrl) {
      ctrl.seekUi.render();
      showSeekToast(ctrl.host, `${formatTime(next)} / ${formatTime(dur)}`);
    }
  }

  function installVideoSeeking() {
    window.addEventListener('keydown', onKeyboardSeek, true);
    addCleanup(() => {
      window.removeEventListener('keydown', onKeyboardSeek, true);
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      for (const ctrl of Array.from(attachedVideos.values())) {
        ctrl.destroy();
      }
      attachedVideos.clear();
    });
  }

  // ============================================================================
  // 3. Fix: Restore Missing Music / Audio on Photo & Carousel Posts
  // ============================================================================
  const mediaAudioCache = new Map(); // mediaId -> trackInfo | null | Promise
  let activePostAudio = null; // { mediaId, article, audio, destroy }

  const SVG_SPEAKER_ON = '<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><path d="M16.636 7.028a1.5 1.5 0 1 0-2.395 1.807 5.365 5.365 0 0 1 1.103 3.17 5.378 5.378 0 0 1-1.105 3.176 1.5 1.5 0 1 0 2.395 1.806 8.396 8.396 0 0 0 1.71-4.981 8.39 8.39 0 0 0-1.708-4.978Zm3.73-2.332A1.5 1.5 0 1 0 18.04 6.59 8.823 8.823 0 0 1 20 12.007a8.798 8.798 0 0 1-1.96 5.415 1.5 1.5 0 0 0 2.326 1.894 11.672 11.672 0 0 0 2.635-7.31 11.682 11.682 0 0 0-2.635-7.31Zm-8.963-3.613a1.001 1.001 0 0 0-1.082.187L5.265 6H2a1 1 0 0 0-1 1v10.003a1 1 0 0 0 1 1h3.265l5.01 4.682.02.021a1 1 0 0 0 1.704-.814L12.005 2a1 1 0 0 0-.602-.917Z"/></svg>';
  const SVG_SPEAKER_OFF = '<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><path d="M1.5 13.3c-.8 0-1.5.7-1.5 1.5v1.8c0 .8.7 1.5 1.5 1.5h3.2l4.5 4.2c.6.5 1.6.1 1.6-.7V9.9L1.5 13.3zm21.2 8.2L2.5 1.3a1 1 0 1 0-1.4 1.4l20.2 20.2a1 1 0 0 0 1.4-1.4zM10.8 2.4c0-.8-1-1.2-1.6-.7L6.7 4l4.1 4.1V2.4zm5.8 9.6c0-1.2-.4-2.3-1-3.2l-1.5 1.5c.3.5.5 1.1.5 1.7 0 .3 0 .6-.1.9l1.6 1.6c.3-.8.5-1.6.5-2.5zm3.4 0c0 1.6-.5 3.1-1.3 4.3l1.4 1.4c1.2-1.6 1.9-3.6 1.9-5.7 0-2.9-1.1-5.5-2.9-7.4a1.2 1.2 0 1 0-1.7 1.7A7.95 7.95 0 0 1 20 12z"/></svg>';

  function extractPostMediaId(article) {
    // 1. Prefer React fiber's post.id (exact numeric media PK)
    const fk = getReactPropKey(article, '__reactFiber$');
    if (fk) {
      let f = article[fk];
      for (let i = 0; i < 40 && f; i++, f = f.return) {
        const p = f.memoizedProps;
        if (p?.post?.id) return String(p.post.id).split('_')[0];
        if (p?.postId) return String(p.postId).split('_')[0];
        if (p?.media?.id) return String(p.media.id).split('_')[0];
      }
    }
    // 2. Fallback: decode shortcode from URL (/p/<code>/ or /reel/<code>/)
    const match = location.pathname.match(/\/(?:p|reel|reels)\/([A-Za-z0-9_-]+)/);
    if (match?.[1]) return shortcodeToMediaId(match[1]);
    return null;
  }

  function parseTrackFromMediaItem(item) {
    if (!item || item.media_type === 2) return null; // Native video post already has audio
    const mm = item.music_metadata;
    if (!mm) return null;

    if (mm.music_info?.music_asset_info) {
      const asset = mm.music_info.music_asset_info;
      const cons = mm.music_info.music_consumption_info || {};
      const fullUrl = asset.fast_start_progressive_download_url || asset.progressive_download_url;
      const previewUrl = asset.web_30s_preview_download_url;
      const url = fullUrl || previewUrl;
      if (!url) return null;
      const usingFull = !!fullUrl;
      const startSec = usingFull ? ((cons.audio_asset_start_time_in_ms || 0) / 1000) : 0;
      const durSec = (cons.overlap_duration_in_ms || 30000) / 1000;
      return {
        url,
        startSec,
        durSec: Math.max(1, durSec),
        title: asset.title || 'Music',
        artist: asset.display_artist || '',
      };
    }

    if (mm.original_sound_info?.progressive_download_url) {
      const orig = mm.original_sound_info;
      const durSec = (orig.duration_in_ms || 30000) / 1000;
      return {
        url: orig.progressive_download_url,
        startSec: 0,
        durSec: Math.max(1, durSec),
        title: orig.original_audio_title || 'Original audio',
        artist: orig.ig_artist?.username || '',
      };
    }

    return null;
  }

  async function fetchPostAudioInfo(mediaId) {
    if (mediaAudioCache.has(mediaId)) {
      return mediaAudioCache.get(mediaId);
    }
    const promise = (async () => {
      try {
        const resp = await fetch(`/api/v1/media/${mediaId}/info/`, {
          headers: {
            'x-ig-app-id': IG_APP_ID,
            'x-requested-with': 'XMLHttpRequest',
          },
          credentials: 'include',
        });
        if (!resp.ok) return null;
        const data = await resp.json();
        const item = data?.items?.[0];
        return parseTrackFromMediaItem(item);
      } catch {
        return null;
      }
    })();
    mediaAudioCache.set(mediaId, promise);
    const result = await promise;
    mediaAudioCache.set(mediaId, result);
    return result;
  }

  function findPhotoMediaHost(article) {
    const imgs = Array.from(article.querySelectorAll('img')).filter((img) => {
      const r = img.getBoundingClientRect();
      return r.width >= 200 && r.height >= 200;
    });
    if (!imgs.length) return null;
    imgs.sort((a, b) => {
      const ra = a.getBoundingClientRect();
      const rb = b.getBoundingClientRect();
      return (rb.width * rb.height) - (ra.width * ra.height);
    });
    const mainImg = imgs[0];
    const ir = mainImg.getBoundingClientRect();
    const ar = article.getBoundingClientRect();

    let best = null;
    let el = mainImg.parentElement;
    for (let i = 0; i < 10 && el && el !== article; i++, el = el.parentElement) {
      const r = el.getBoundingClientRect();
      // Stop once we hit the full two-column article wrapper (media + comments)
      if (r.width > ir.width + 60 || r.width >= ar.width - 20) break;
      const pos = getComputedStyle(el).position;
      if (pos !== 'static') best = el;
    }
    if (best) return best;
    const fallback = mainImg.parentElement;
    if (fallback && getComputedStyle(fallback).position === 'static') {
      fallback.style.position = 'relative';
    }
    return fallback;
  }

  function destroyActivePostAudio() {
    if (!activePostAudio) return;
    try { activePostAudio.destroy(); } catch {}
    activePostAudio = null;
  }

  function mountPostAudioPlayer(article, mediaId, track) {
    if (!article.isConnected) return;
    if (article.querySelector('video')) return;

    const host = findPhotoMediaHost(article);
    if (!host) return;

    destroyActivePostAudio();

    const audio = document.createElement('audio');
    audio.setAttribute('data-insta-qol-audio', '1');
    audio.crossOrigin = 'anonymous';
    audio.preload = 'auto';
    audio.volume = getSavedIgVolume();
    audio.muted = false;

    let segStart = track.startSec || 0;
    let segDur = track.durSec || 30;
    let segEnd = segStart + segDur;
    let userPaused = false;
    let destroyed = false;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'insta-qol-audio-btn';
    btn.setAttribute('aria-label', 'Toggle audio');

    const pill = document.createElement('button');
    pill.type = 'button';
    pill.className = 'insta-qol-audio-pill';
    const label = track.artist ? `${track.artist} · ${track.title}` : track.title;
    pill.title = label;
    pill.innerHTML = '<span aria-hidden="true">♪</span>';
    const pillText = document.createElement('span');
    pillText.className = 'insta-qol-audio-pill-text';
    pillText.textContent = label;
    pill.appendChild(pillText);

    const updateButtonIcon = () => {
      const playingSound = !audio.paused && !audio.muted;
      btn.innerHTML = playingSound ? SVG_SPEAKER_ON : SVG_SPEAKER_OFF;
      btn.setAttribute('aria-label', playingSound ? 'Audio is playing' : 'Audio is muted');
    };

    const toggleAudio = (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      if (audio.paused) {
        userPaused = false;
        audio.muted = false;
        audio.volume = getSavedIgVolume();
        audio.play().then(updateButtonIcon).catch(updateButtonIcon);
      } else if (audio.muted) {
        audio.muted = false;
        audio.volume = getSavedIgVolume();
        updateButtonIcon();
      } else {
        userPaused = true;
        audio.pause();
        updateButtonIcon();
      }
    };

    btn.addEventListener('click', toggleAudio);
    pill.addEventListener('click', toggleAudio);
    for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'dblclick']) {
      btn.addEventListener(type, stopNativePropagation);
      pill.addEventListener(type, stopNativePropagation);
    }

    let wasPlayingBeforeDrag = false;
    const seekUi = buildSeekBarElement({
      getDuration: () => Math.max(0.1, segEnd - segStart),
      getCurrentTime: () => Math.max(0, audio.currentTime - segStart),
      onScrubStart: () => {
        wasPlayingBeforeDrag = !audio.paused;
        if (wasPlayingBeforeDrag) audio.pause();
      },
      onSeek: (ratio) => {
        const target = segStart + ratio * Math.max(0.1, segEnd - segStart);
        try { audio.currentTime = Math.min(target, Math.max(segStart, segEnd - 0.05)); } catch {}
      },
      onScrubEnd: () => {
        if (wasPlayingBeforeDrag && !userPaused) {
          wasPlayingBeforeDrag = false;
          audio.play().then(updateButtonIcon).catch(updateButtonIcon);
        }
      },
    });

    const onLoadedMetadata = () => {
      if (destroyed) return;
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        if (segStart >= audio.duration) segStart = 0;
        segEnd = Math.min(audio.duration, segStart + segDur);
        if (segStart > 0) {
          try { audio.currentTime = segStart; } catch {}
        }
      }
      if (!userPaused) {
        audio.play().then(updateButtonIcon).catch(() => {
          updateButtonIcon();
        });
      }
      seekUi.render();
    };

    const onTimeUpdate = () => {
      if (destroyed) return;
      if (audio.currentTime >= segEnd - 0.08) {
        try { audio.currentTime = segStart; } catch {}
      }
      seekUi.render();
    };

    const onEnded = () => {
      if (destroyed || userPaused) return;
      try { audio.currentTime = segStart; } catch {}
      audio.play().catch(() => {});
    };

    audio.addEventListener('loadedmetadata', onLoadedMetadata);
    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('play', updateButtonIcon);
    audio.addEventListener('pause', updateButtonIcon);
    audio.addEventListener('volumechange', updateButtonIcon);

    updateButtonIcon();
    host.append(audio, pill, btn, seekUi.bar);
    audio.src = track.url;

    const destroy = () => {
      destroyed = true;
      audio.removeEventListener('loadedmetadata', onLoadedMetadata);
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('play', updateButtonIcon);
      audio.removeEventListener('pause', updateButtonIcon);
      audio.removeEventListener('volumechange', updateButtonIcon);
      try {
        audio.pause();
        audio.removeAttribute('src');
        audio.load();
      } catch {}
      audio.remove();
      pill.remove();
      btn.remove();
      seekUi.destroy();
    };

    activePostAudio = { mediaId, article, audio, destroy };
  }

  let pendingAudioToken = 0;

  async function scanPostAudio() {
    // Prefer an open post modal dialog; also support standalone /p/<code>/ pages
    const dialogArticle = document.querySelector('[role="dialog"] article');
    const standaloneArticle = !dialogArticle && /^\/p\/[A-Za-z0-9_-]+/.test(location.pathname)
      ? document.querySelector('main article')
      : null;
    const article = dialogArticle || standaloneArticle;

    if (!article || !article.isConnected) {
      pendingAudioToken++;
      destroyActivePostAudio();
      return;
    }

    // If a video is currently mounted in this article, let Instagram handle video audio natively
    if (article.querySelector('video')) {
      pendingAudioToken++;
      destroyActivePostAudio();
      return;
    }

    // If Instagram already rendered a native <audio> inside this article, don't double-play
    const nativeAudio = article.querySelector('audio:not([data-insta-qol-audio])');
    if (nativeAudio) {
      pendingAudioToken++;
      destroyActivePostAudio();
      return;
    }

    const mediaId = extractPostMediaId(article);
    if (!mediaId) return;

    if (activePostAudio && activePostAudio.mediaId === mediaId && activePostAudio.article === article) {
      return;
    }

    // New post opened — stop any previous post audio immediately
    if (activePostAudio && (activePostAudio.mediaId !== mediaId || activePostAudio.article !== article)) {
      destroyActivePostAudio();
    }

    const token = ++pendingAudioToken;
    const track = await fetchPostAudioInfo(mediaId);
    if (token !== pendingAudioToken || !track || !article.isConnected) return;
    if (article.querySelector('video')) return;

    mountPostAudioPlayer(article, mediaId, track);
  }

  // ============================================================================
  // 4. Unified DOM & Navigation Observer
  // ============================================================================
  let scanTimer = null;
  function scheduleScan() {
    if (scanTimer !== null) return;
    scanTimer = setTimeout(() => {
      scanTimer = null;
      scanVideos();
      scanPostAudio();
    }, 120);
  }

  function installObservers() {
    const mo = new MutationObserver(scheduleScan);
    mo.observe(document.body || document.documentElement, {
      childList: true,
      subtree: true,
    });

    const onUrlChange = () => scheduleScan();
    window.addEventListener('popstate', onUrlChange);

    // Lightweight check for SPA pushState/replaceState transitions
    const origPushState = history.pushState;
    const origReplaceState = history.replaceState;
    history.pushState = function (...args) {
      const res = origPushState.apply(this, args);
      scheduleScan();
      return res;
    };
    history.replaceState = function (...args) {
      const res = origReplaceState.apply(this, args);
      scheduleScan();
      return res;
    };

    addCleanup(() => {
      mo.disconnect();
      if (scanTimer !== null) clearTimeout(scanTimer);
      window.removeEventListener('popstate', onUrlChange);
      history.pushState = origPushState;
      history.replaceState = origReplaceState;
      destroyActivePostAudio();
    });
  }

  // ============================================================================
  // Boot
  // ============================================================================
  injectStyles();
  installPortalClickFix();
  installVideoSeeking();
  installObservers();
  scheduleScan();

  window[GLOBAL_CLEANUP] = () => {
    for (let i = cleanups.length - 1; i >= 0; i--) {
      try { cleanups[i](); } catch {}
    }
    cleanups.length = 0;
  };
})();
