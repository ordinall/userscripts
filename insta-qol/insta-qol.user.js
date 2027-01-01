// ==UserScript==
// @name         Instagram QoL
// @namespace    https://www.instagram.com/
// @version      1.15.1
// @description  Adds a native-style seek bar and keyboard seeking to Instagram reels/videos, fixes chat reel popups restarting from the beginning when clicked, restores missing music playback on photo/carousel posts, adds one-click DM message emoji reactions + scrollable reel/post navigation inside chat popups, fixes DM chat sudden scroll-up jumps, snaps main reels wheel scrolling, and adds full-resolution HD profile picture viewing.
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
      .insta-qol-audio-ctrl {
        position: absolute;
        right: 16px;
        bottom: 16px;
        z-index: 32;
        display: flex;
        flex-direction: column;
        align-items: center;
        pointer-events: auto;
        user-select: none;
        -webkit-user-select: none;
      }
      .insta-qol-vol-wrap {
        padding-bottom: 8px;
        opacity: 0;
        pointer-events: none;
        transform: translateY(6px) scale(0.95);
        transform-origin: bottom center;
        transition: opacity 0.14s ease, transform 0.14s ease;
      }
      .insta-qol-audio-ctrl:hover .insta-qol-vol-wrap,
      .insta-qol-audio-ctrl.is-dragging-vol .insta-qol-vol-wrap {
        opacity: 1;
        pointer-events: auto;
        transform: translateY(0) scale(1);
      }
      .insta-qol-vol-pill {
        width: 28px;
        height: 100px;
        border-radius: 999px;
        background: rgba(38, 38, 38, 0.88);
        backdrop-filter: blur(8px);
        -webkit-backdrop-filter: blur(8px);
        padding: 12px 0;
        box-sizing: border-box;
        display: flex;
        justify-content: center;
        cursor: pointer;
        touch-action: none;
        box-shadow: 0 2px 10px rgba(0, 0, 0, 0.45);
      }
      .insta-qol-vol-track {
        position: relative;
        width: 4px;
        height: 100%;
        border-radius: 999px;
        background: rgba(255, 255, 255, 0.32);
        pointer-events: none;
      }
      .insta-qol-vol-fill {
        position: absolute;
        left: 0;
        right: 0;
        bottom: 0;
        height: 0%;
        border-radius: 999px;
        background: #ffffff;
        pointer-events: none;
      }
      .insta-qol-vol-thumb {
        position: absolute;
        left: 50%;
        bottom: 0%;
        width: 12px;
        height: 12px;
        border-radius: 50%;
        background: #ffffff;
        box-shadow: 0 0 5px rgba(0, 0, 0, 0.65);
        transform: translate(-50%, 50%);
        pointer-events: none;
      }
      .insta-qol-audio-btn {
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
      .insta-qol-chat-react {
        position: relative;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 6px;
        padding: 8px 16px;
        border-bottom: 1px solid rgba(255, 255, 255, 0.12);
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
        user-select: none;
        -webkit-user-select: none;
        box-sizing: border-box;
      }
      .insta-qol-chat-react-left {
        display: flex;
        align-items: center;
        gap: 4px;
        flex-wrap: nowrap;
        min-width: 0;
      }
      .insta-qol-chat-react-label {
        font-size: 11px;
        font-weight: 600;
        letter-spacing: 0.02em;
        color: rgb(168, 168, 168);
        margin-right: 4px;
        white-space: nowrap;
      }
      .insta-qol-emoji-btn {
        width: 30px;
        height: 30px;
        border: 1px solid transparent;
        border-radius: 50%;
        background: transparent;
        font-size: 17px;
        line-height: 1;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        padding: 0;
        transition: transform 0.12s ease, background-color 0.12s ease, border-color 0.12s ease;
      }
      .insta-qol-emoji-btn:hover {
        background: rgba(255, 255, 255, 0.12);
        transform: scale(1.16);
      }
      .insta-qol-emoji-btn:active {
        transform: scale(0.95);
      }
      .insta-qol-emoji-btn.is-active {
        background: rgba(0, 149, 246, 0.22);
        border-color: rgba(0, 149, 246, 0.78);
      }
      .insta-qol-emoji-more {
        width: 28px;
        height: 28px;
        border: 1px solid rgba(255, 255, 255, 0.18);
        border-radius: 50%;
        background: rgba(255, 255, 255, 0.06);
        color: rgb(220, 220, 220);
        font-size: 16px;
        font-weight: 500;
        line-height: 1;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        padding: 0;
        margin-left: 2px;
        transition: background-color 0.12s ease, transform 0.12s ease;
      }
      .insta-qol-emoji-more:hover {
        background: rgba(255, 255, 255, 0.16);
        transform: scale(1.08);
      }
      .insta-qol-chat-react-badges {
        display: flex;
        align-items: center;
        gap: 4px;
        font-size: 12px;
        color: rgb(168, 168, 168);
        white-space: nowrap;
      }
      .insta-qol-react-pill {
        display: inline-flex;
        align-items: center;
        gap: 3px;
        padding: 2px 7px;
        border-radius: 999px;
        background: rgba(255, 255, 255, 0.1);
        font-size: 13px;
        line-height: 1.3;
      }
      .insta-qol-emoji-popover {
        position: absolute;
        left: 16px;
        top: calc(100% + 6px);
        z-index: 60;
        width: 276px;
        padding: 8px;
        border-radius: 12px;
        background: rgba(28, 28, 30, 0.96);
        border: 1px solid rgba(255, 255, 255, 0.14);
        box-shadow: 0 8px 28px rgba(0, 0, 0, 0.55);
        backdrop-filter: blur(12px);
        -webkit-backdrop-filter: blur(12px);
        display: none;
        flex-wrap: wrap;
        gap: 4px;
      }
      .insta-qol-emoji-popover.is-open {
        display: flex;
      }
      .insta-qol-chat-nav {
        position: fixed;
        right: 10px;
        top: 50%;
        transform: translateY(-50%);
        z-index: 15;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 5px;
        width: 112px;
        max-height: 82vh;
        padding: 6px 4px;
        border-radius: 13px;
        background: #0c1014;
        border: 1px solid rgba(255, 255, 255, 0.13);
        box-shadow: 0 8px 28px rgba(0, 0, 0, 0.55);
        box-sizing: border-box;
        pointer-events: auto;
        user-select: none;
        -webkit-user-select: none;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      }
      @media (max-width: 1380px) {
        .insta-qol-chat-nav { width: 92px; right: 6px; }
        .insta-qol-mc-inner { width: 360px !important; zoom: 0.23 !important; }
        html.insta-qol-live-preview-open [data-insta-qol-live-chat="1"] { right: 126px !important; width: 360px !important; min-width: 360px !important; max-width: 360px !important; }
      }
      .insta-qol-chat-nav-btn {
        width: 32px;
        height: 20px;
        flex-shrink: 0;
        border: 1px solid rgba(255, 255, 255, 0.12);
        border-radius: 7px;
        background: rgba(34, 34, 38, 0.84);
        color: #ffffff;
        display: flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        padding: 0;
        transition: transform 0.12s ease, background-color 0.12s ease, opacity 0.12s ease;
      }
      .insta-qol-chat-nav-btn:hover {
        background: rgba(58, 58, 66, 0.96);
        transform: scale(1.06);
      }
      .insta-qol-chat-nav-btn:active {
        transform: scale(0.94);
      }
      .insta-qol-chat-nav-btn:disabled {
        opacity: 0.35;
        cursor: default;
      }
      .insta-qol-minimap-loader {
        width: 100%;
        padding: 6px 0;
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
      }
      .insta-qol-minimap-spinner {
        width: 14px;
        height: 14px;
        border-radius: 50%;
        border: 1.5px solid rgba(255, 255, 255, 0.18);
        border-top-color: rgba(255, 255, 255, 0.85);
        animation: insta-qol-spin 0.7s linear infinite;
      }
      .insta-qol-minimap-track {
        width: 100%;
        flex: 1 1 auto;
        min-height: 60px;
        max-height: calc(82vh - 60px);
        overflow-y: auto;
        overflow-x: hidden;
        scrollbar-width: none;
        box-sizing: border-box;
        mask-image: linear-gradient(to bottom, transparent 0, #000 10px, #000 calc(100% - 10px), transparent 100%);
        -webkit-mask-image: linear-gradient(to bottom, transparent 0, #000 10px, #000 calc(100% - 10px), transparent 100%);
      }
      .insta-qol-minimap-track::-webkit-scrollbar {
        display: none;
      }
      .insta-qol-mc-inner {
        width: 416px;
        zoom: 0.25;
        display: flex;
        flex-direction: column;
        padding: 8px 0;
        box-sizing: border-box;
      }
      .insta-qol-mc-slot {
        position: relative;
        width: 100%;
        border-radius: 14px;
        box-sizing: border-box;
        transition: background-color 0.12s ease, box-shadow 0.12s ease;
      }
      .insta-qol-mc-slot.is-media {
        cursor: pointer;
      }
      .insta-qol-mc-slot.is-media:hover {
        background: rgba(255, 255, 255, 0.08);
      }
      .insta-qol-mc-slot.is-active {
        background: rgba(255, 255, 255, 0.16);
        box-shadow: inset 8px 0 0 #ffffff;
      }
      .insta-qol-mc-slot.is-active.is-out {
        box-shadow: inset -8px 0 0 #4cb5ff;
      }
      .insta-qol-mc-clone,
      .insta-qol-mc-clone * {
        pointer-events: none !important;
      }
      .insta-qol-mc-placeholder {
        width: 100%;
        min-height: 44px;
        display: flex;
        align-items: center;
        justify-content: center;
        opacity: 0.18;
      }
      .insta-qol-mc-placeholder::after {
        content: "";
        width: 60%;
        height: 28px;
        border-radius: 14px;
        background: rgba(255, 255, 255, 0.25);
      }
      /* Live native Instagram chat elevated cleanly as the zoomed hover preview (no scrollbar, 100% native UI) */
      html.insta-qol-live-preview-open [data-insta-qol-live-ancestor="1"] {
        z-index: auto !important;
      }
      html.insta-qol-live-preview-open [data-insta-qol-live-fixed-anc="1"] {
        position: absolute !important;
        z-index: auto !important;
      }
      html.insta-qol-live-preview-open [data-insta-qol-live-chat="1"] {
        position: fixed !important;
        right: 156px !important;
        left: auto !important;
        top: 50% !important;
        bottom: auto !important;
        transform: translateY(-50%) !important;
        width: 416px !important;
        min-width: 416px !important;
        max-width: 416px !important;
        height: 78vh !important;
        max-height: 78vh !important;
        z-index: 16 !important;
        border-radius: 16px !important;
        background: #0c1014 !important;
        border: 1px solid rgba(120, 200, 255, 0.28) !important;
        box-shadow: 0 16px 48px rgba(0, 0, 0, 0.78) !important;
        overflow: hidden !important;
        pointer-events: auto !important;
      }
      html.insta-qol-live-preview-open [data-insta-qol-live-scroller="1"] {
        scrollbar-width: none !important;
      }
      html.insta-qol-live-preview-open [data-insta-qol-live-scroller="1"]::-webkit-scrollbar {
        display: none !important;
      }
      /* Keep native Instagram reaction pickers / emoji pickers / menus / tooltips triggered from
         the live chat cleanly ABOVE the reel modal (z:3), minimap (z:15), and live chat (z:16).
         (Uses [data-insta-qol-chat-modal="1"] to avoid invalid nested :has() selectors!) */
      html.insta-qol-live-preview-open div:not([data-insta-qol-live-chat="1"]):not(:has([data-insta-qol-live-chat="1"])):not(:has([data-insta-qol-chat-modal="1"])):has([role="dialog"]:not([data-insta-qol-chat-modal="1"])),
      html.insta-qol-live-preview-open div:not([data-insta-qol-live-chat="1"]):not(:has([data-insta-qol-live-chat="1"])):not(:has([data-insta-qol-chat-modal="1"])):has([role="menu"]),
      html.insta-qol-live-preview-open div:not([data-insta-qol-live-chat="1"]):not(:has([data-insta-qol-live-chat="1"])):not(:has([data-insta-qol-chat-modal="1"])):has([role="listbox"]),
      html.insta-qol-live-preview-open [role="menu"],
      html.insta-qol-live-preview-open [role="listbox"],
      html.insta-qol-live-preview-open [role="dialog"]:not([data-insta-qol-chat-modal="1"]) {
        z-index: 40 !important;
      }
      /* Invisible hover bridge spanning the gap between the live chat and the minimap */
      .insta-qol-mc-bridge {
        position: fixed;
        z-index: 14;
        display: none;
        pointer-events: auto;
      }
      /* IntelliJ-style diff viewport lens & curved Bezier connector ribbon */
      .insta-qol-mm-lens {
        position: fixed;
        z-index: 16;
        pointer-events: none;
        display: none;
        background: rgba(76, 181, 255, 0.14);
        border-top: 1.5px solid rgba(120, 200, 255, 0.72);
        border-bottom: 1.5px solid rgba(120, 200, 255, 0.72);
        border-left: 1.5px solid rgba(120, 200, 255, 0.52);
        border-right: 1.5px solid rgba(120, 200, 255, 0.32);
        border-radius: 3px;
        box-sizing: border-box;
      }
      .insta-qol-mm-connector {
        position: fixed;
        z-index: 16;
        pointer-events: none;
        display: none;
        overflow: visible;
      }
      .insta-qol-steady-backdrop {
        position: fixed;
        inset: 0;
        z-index: 2;
        background: rgba(12, 16, 20, 0.7);
        pointer-events: none;
        display: none;
      }
      .insta-qol-ghost-stage {
        position: fixed;
        inset: 0;
        z-index: 4;
        overflow: hidden;
        pointer-events: none;
      }
      .insta-qol-ghost-card {
        position: absolute;
        margin: 0 !important;
        pointer-events: none !important;
        will-change: transform;
      }
      @keyframes insta-qol-spin {
        to { transform: rotate(360deg); }
      }
      .insta-qol-loader-box {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 14px;
        background: #0d0d0f;
        border: 1px solid rgba(255, 255, 255, 0.1);
        box-sizing: border-box;
      }
      .insta-qol-loader-ring {
        width: 34px;
        height: 34px;
        border-radius: 50%;
        border: 2.5px solid rgba(255, 255, 255, 0.16);
        border-top-color: #ffffff;
        animation: insta-qol-spin 0.72s linear infinite;
      }
      .insta-qol-loader-text {
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
        font-size: 13px;
        font-weight: 500;
        color: rgba(255, 255, 255, 0.68);
        letter-spacing: 0.01em;
      }
      /* Sender indicator pill (always sits above reactions & toggle button, outside the popup) */
      .insta-qol-sender-pill {
        display: inline-flex;
        align-items: center;
        gap: 5px;
        max-width: 180px;
        padding: 4px 9px;
        border-radius: 999px;
        background: rgba(24, 24, 26, 0.86);
        border: 1px solid rgba(255, 255, 255, 0.16);
        backdrop-filter: blur(10px);
        -webkit-backdrop-filter: blur(10px);
        color: #f5f5f5;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
        font-size: 11px;
        font-weight: 500;
        line-height: 1.2;
        letter-spacing: 0.01em;
        box-shadow: 0 2px 10px rgba(0, 0, 0, 0.38);
        user-select: none;
        -webkit-user-select: none;
        pointer-events: auto !important;
        cursor: default;
        white-space: nowrap;
        flex-shrink: 0;
      }
      .insta-qol-sender-pill.is-you {
        background: rgba(0, 149, 246, 0.26);
        border-color: rgba(88, 184, 255, 0.5);
      }
      .insta-qol-sender-dot {
        width: 6px;
        height: 6px;
        border-radius: 50%;
        background: #a8a8a8;
        flex-shrink: 0;
      }
      .insta-qol-sender-pill.is-you .insta-qol-sender-dot {
        background: #4cb5ff;
      }
      .insta-qol-sender-text {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      /* Zero-width right-edge rail anchor on the popup flex row so media stays pixel-exact centered */
      .insta-qol-side-toggle-anchor {
        position: relative;
        width: 0 !important;
        min-width: 0 !important;
        flex: 0 0 0px !important;
        align-self: center;
        overflow: visible !important;
        order: 10;
        z-index: 30;
        pointer-events: none;
      }
      .insta-qol-side-rail {
        position: absolute;
        left: 12px;
        top: 50%;
        transform: translateY(-50%);
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        gap: 10px;
        pointer-events: none;
      }
      .insta-qol-side-controls {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 10px;
        pointer-events: none;
      }
      .insta-qol-side-toggle {
        width: 36px;
        height: 36px;
        border: 1px solid rgba(255, 255, 255, 0.18);
        border-radius: 50%;
        background: rgba(24, 24, 26, 0.86);
        backdrop-filter: blur(10px);
        -webkit-backdrop-filter: blur(10px);
        color: #ffffff;
        display: flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        padding: 0;
        pointer-events: auto !important;
        box-shadow: 0 4px 16px rgba(0, 0, 0, 0.45);
        transition: transform 0.14s ease, background-color 0.14s ease, border-color 0.14s ease;
      }
      .insta-qol-side-toggle svg {
        pointer-events: none;
      }
      .insta-qol-side-toggle:hover {
        background: rgba(46, 46, 52, 0.96);
        border-color: rgba(255, 255, 255, 0.34);
        transform: scale(1.08);
      }
      .insta-qol-side-toggle:active {
        transform: scale(0.95);
      }
      .insta-qol-side-toggle.is-active {
        background: rgba(255, 255, 255, 0.2);
        border-color: rgba(255, 255, 255, 0.44);
      }
      .insta-qol-side-toggle.is-liked {
        color: #ff3040;
        background: rgba(255, 48, 64, 0.16);
        border-color: rgba(255, 48, 64, 0.48);
      }
      .insta-qol-side-toggle.is-liked:hover {
        background: rgba(255, 48, 64, 0.26);
        border-color: rgba(255, 48, 64, 0.68);
      }
      .insta-qol-chat-react {
        pointer-events: auto !important;
      }
      .insta-qol-emoji-popover {
        pointer-events: auto !important;
      }
      .insta-qol-chat-react.is-floating {
        position: relative;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 4px;
        padding: 8px 6px;
        border-radius: 999px;
        background: rgba(24, 24, 26, 0.86);
        border: 1px solid rgba(255, 255, 255, 0.16);
        backdrop-filter: blur(10px);
        -webkit-backdrop-filter: blur(10px);
        box-shadow: 0 6px 20px rgba(0, 0, 0, 0.45);
        pointer-events: auto !important;
      }
      .insta-qol-chat-react.is-floating .insta-qol-chat-react-left {
        flex-direction: column;
        gap: 3px;
      }
      .insta-qol-chat-react.is-floating .insta-qol-chat-react-label {
        margin-right: 0;
        margin-bottom: 2px;
        font-size: 9px;
        text-transform: uppercase;
        letter-spacing: 0.05em;
      }
      .insta-qol-chat-react.is-floating .insta-qol-emoji-more {
        margin-left: 0;
        margin-top: 2px;
      }
      .insta-qol-chat-react.is-floating .insta-qol-chat-react-badges {
        flex-direction: column;
        gap: 3px;
        margin-top: 2px;
      }
      .insta-qol-chat-react.is-floating .insta-qol-emoji-popover {
        left: auto;
        right: calc(100% + 10px);
        top: 50%;
        transform: translateY(-50%);
      }
      /* Collapsible Caption & Comments Sidebar (applies on Frame 0 so scrolling never flashes) */
      html.insta-qol-in-chat-modal.insta-qol-comments-collapsed [role="dialog"] article > div > div:nth-child(2):not([data-insta-qol]),
      html.insta-qol-in-chat-modal.insta-qol-comments-collapsed [data-insta-qol-side-col="1"] {
        flex: 0 0 0px !important;
        width: 0px !important;
        min-width: 0px !important;
        max-width: 0px !important;
        opacity: 0 !important;
        overflow: hidden !important;
        pointer-events: none !important;
        border-width: 0 !important;
        padding: 0 !important;
        margin: 0 !important;
      }
      html.insta-qol-in-chat-modal.insta-qol-comments-collapsed [role="dialog"] article > div > div:first-child:not([data-insta-qol]),
      html.insta-qol-in-chat-modal.insta-qol-comments-collapsed [data-insta-qol-media-col="1"] {
        border-radius: 16px !important;
      }
      /* Smooth width & centering transition ONLY when user clicks the toggle button */
      html.insta-qol-comments-animating [role="dialog"] article > div > div:nth-child(2):not([data-insta-qol]),
      html.insta-qol-comments-animating [data-insta-qol-side-col="1"] {
        transition: flex-basis 240ms cubic-bezier(0.22, 1, 0.36, 1),
                    max-width 240ms cubic-bezier(0.22, 1, 0.36, 1),
                    min-width 240ms cubic-bezier(0.22, 1, 0.36, 1),
                    opacity 170ms ease !important;
      }
      html.insta-qol-comments-animating [role="dialog"] article > div > div:first-child:not([data-insta-qol]),
      html.insta-qol-comments-animating [data-insta-qol-media-col="1"] {
        transition: border-radius 220ms ease !important;
      }
      /* Suppress Instagram's native 0.1s fade-in/zoom-out modal animation (x1saec3i-B)
         for the entire lifetime of a chat modal so it NEVER plays on mount or re-triggers later! */
      html.insta-qol-in-chat-modal [role="dialog"],
      html.insta-qol-in-chat-modal [role="dialog"] div:not([class*="insta-qol"]) {
        animation: none !important;
      }
      @keyframes insta-qol-bounce-up {
        0%, 100% { transform: translate3d(0, 0, 0); }
        40% { transform: translate3d(0, 26px, 0); }
      }
      @keyframes insta-qol-bounce-down {
        0%, 100% { transform: translate3d(0, 0, 0); }
        40% { transform: translate3d(0, -26px, 0); }
      }
      .insta-qol-anim-bounce-older {
        animation: insta-qol-bounce-up 0.26s cubic-bezier(0.22, 1, 0.36, 1) !important;
      }
      .insta-qol-anim-bounce-newer {
        animation: insta-qol-bounce-down 0.26s cubic-bezier(0.22, 1, 0.36, 1) !important;
      }
      .insta-qol-nav-toast {
        position: fixed;
        left: 50%;
        top: 22px;
        transform: translateX(-50%);
        z-index: 99995;
        padding: 7px 14px;
        border-radius: 999px;
        background: rgba(22, 22, 24, 0.92);
        border: 1px solid rgba(255, 255, 255, 0.14);
        color: #ffffff;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
        font-size: 13px;
        font-weight: 500;
        box-shadow: 0 6px 20px rgba(0, 0, 0, 0.45);
        pointer-events: none;
        opacity: 0;
        transition: opacity 0.18s ease;
      }
      .insta-qol-nav-toast.is-visible {
        opacity: 1;
      }
      /* Profile Picture Viewer */
      .insta-qol-pfp-host { position: relative !important; }
      .insta-qol-pfp-direct { cursor: pointer !important; }
      .insta-qol-pfp-trigger {
        position: absolute;
        right: 4px;
        bottom: 4px;
        z-index: 6;
        width: 30px;
        height: 30px;
        border-radius: 50%;
        border: 1px solid rgba(255, 255, 255, 0.22);
        background: rgba(18, 18, 20, 0.82);
        color: #fff;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 0;
        cursor: pointer;
        pointer-events: auto !important;
        opacity: 0;
        transition: opacity 0.14s ease, transform 0.14s ease;
      }
      .insta-qol-pfp-host:hover .insta-qol-pfp-trigger,
      .insta-qol-pfp-host.is-hovered .insta-qol-pfp-trigger,
      .insta-qol-pfp-trigger:focus-visible { opacity: 1; }
      .insta-qol-pfp-trigger:hover { transform: scale(1.08); }
      .insta-qol-pfp-overlay {
        position: fixed;
        inset: 0;
        z-index: 100020;
        display: flex;
        align-items: center;
        justify-content: center;
        background: rgba(0, 0, 0, 0.85);
        pointer-events: auto !important;
      }
      .insta-qol-pfp-overlay img {
        max-width: 90vw;
        max-height: 90vh;
        border-radius: 10px;
        object-fit: contain;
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

  function saveIgVolume(vol) {
    if (!Number.isFinite(vol)) return;
    const clamped = Math.min(1, Math.max(0, vol));
    try {
      let obj = {};
      const raw = localStorage.getItem('ig_volume_settings');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') obj = parsed;
      }
      obj.volume = Number(clamped.toFixed(3));
      localStorage.setItem('ig_volume_settings', JSON.stringify(obj));
    } catch {}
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
    if (
      (ev.target instanceof Element && ev.target.closest('[data-insta-qol-live-chat="1"]')) ||
      (chatMinimapShell?.liveChatBox && chatMinimapShell.liveChatBox.contains(document.activeElement))
    ) {
      return;
    }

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
    let lastNonZeroVol = getSavedIgVolume();
    audio.volume = lastNonZeroVol;
    audio.muted = false;

    let segStart = track.startSec || 0;
    let segDur = track.durSec || 30;
    let segEnd = segStart + segDur;
    let userPaused = false;
    let destroyed = false;

    const ctrl = document.createElement('div');
    ctrl.className = 'insta-qol-audio-ctrl';

    const volWrap = document.createElement('div');
    volWrap.className = 'insta-qol-vol-wrap';

    const volPill = document.createElement('div');
    volPill.className = 'insta-qol-vol-pill';
    volPill.setAttribute('role', 'slider');
    volPill.setAttribute('aria-label', 'Volume');
    volPill.setAttribute('aria-orientation', 'vertical');
    volPill.setAttribute('aria-valuemin', '0');
    volPill.setAttribute('aria-valuemax', '100');

    const volTrack = document.createElement('div');
    volTrack.className = 'insta-qol-vol-track';

    const volFill = document.createElement('div');
    volFill.className = 'insta-qol-vol-fill';

    const volThumb = document.createElement('div');
    volThumb.className = 'insta-qol-vol-thumb';

    volTrack.append(volFill, volThumb);
    volPill.appendChild(volTrack);
    volWrap.appendChild(volPill);

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'insta-qol-audio-btn';
    btn.setAttribute('aria-label', 'Toggle audio');

    ctrl.append(volWrap, btn);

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

    const updateAudioUi = () => {
      const effectiveVol = (audio.muted || audio.paused) ? 0 : audio.volume;
      const playingSound = effectiveVol > 0.001;
      btn.innerHTML = playingSound ? SVG_SPEAKER_ON : SVG_SPEAKER_OFF;
      btn.setAttribute('aria-label', playingSound ? 'Audio is playing' : 'Audio is muted');
      const pct = `${(effectiveVol * 100).toFixed(1)}%`;
      volFill.style.height = pct;
      volThumb.style.bottom = pct;
      volPill.setAttribute('aria-valuenow', String(Math.round(effectiveVol * 100)));
    };

    const setVolumeFromRatio = (ratio) => {
      const clamped = Math.min(1, Math.max(0, ratio));
      if (clamped <= 0.005) {
        audio.muted = true;
        audio.volume = 0;
      } else {
        lastNonZeroVol = clamped;
        audio.muted = false;
        audio.volume = clamped;
        saveIgVolume(clamped);
        if (audio.paused) {
          userPaused = false;
          audio.play().catch(() => {});
        }
      }
      updateAudioUi();
    };

    let draggingVol = false;
    const ratioFromVolPointer = (ev) => {
      const r = volTrack.getBoundingClientRect();
      if (r.height <= 0) return lastNonZeroVol;
      return Math.min(1, Math.max(0, (r.bottom - ev.clientY) / r.height));
    };

    const onVolPointerDown = (ev) => {
      if (ev.button !== 0) return;
      ev.preventDefault();
      ev.stopPropagation();
      draggingVol = true;
      ctrl.classList.add('is-dragging-vol');
      try { volPill.setPointerCapture(ev.pointerId); } catch {}
      setVolumeFromRatio(ratioFromVolPointer(ev));
    };

    const onVolPointerMove = (ev) => {
      if (!draggingVol) return;
      ev.preventDefault();
      ev.stopPropagation();
      setVolumeFromRatio(ratioFromVolPointer(ev));
    };

    const onVolPointerEnd = (ev) => {
      if (!draggingVol) return;
      ev.preventDefault();
      ev.stopPropagation();
      draggingVol = false;
      ctrl.classList.remove('is-dragging-vol');
      try { volPill.releasePointerCapture(ev.pointerId); } catch {}
    };

    const onVolWheel = (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      const base = (audio.muted || audio.paused) ? 0 : audio.volume;
      const step = ev.deltaY < 0 ? 0.06 : -0.06;
      setVolumeFromRatio(base + step);
    };

    volPill.addEventListener('pointerdown', onVolPointerDown);
    volPill.addEventListener('pointermove', onVolPointerMove);
    volPill.addEventListener('pointerup', onVolPointerEnd);
    volPill.addEventListener('pointercancel', onVolPointerEnd);
    ctrl.addEventListener('wheel', onVolWheel, { passive: false });

    const toggleMute = (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      if (audio.paused) {
        userPaused = false;
        audio.muted = false;
        audio.volume = lastNonZeroVol > 0.01 ? lastNonZeroVol : getSavedIgVolume();
        audio.play().then(updateAudioUi).catch(updateAudioUi);
      } else if (audio.muted || audio.volume <= 0.005) {
        audio.muted = false;
        audio.volume = lastNonZeroVol > 0.01 ? lastNonZeroVol : getSavedIgVolume();
        updateAudioUi();
      } else {
        audio.muted = true;
        updateAudioUi();
      }
    };

    btn.addEventListener('click', toggleMute);
    pill.addEventListener('click', toggleMute);
    for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click', 'dblclick']) {
      ctrl.addEventListener(type, stopNativePropagation);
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
          audio.play().then(updateAudioUi).catch(updateAudioUi);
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
        audio.play().then(updateAudioUi).catch(() => {
          updateAudioUi();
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
    audio.addEventListener('play', updateAudioUi);
    audio.addEventListener('pause', updateAudioUi);
    audio.addEventListener('volumechange', updateAudioUi);

    updateAudioUi();
    host.append(audio, pill, ctrl, seekUi.bar);
    audio.src = track.url;

    const destroy = () => {
      destroyed = true;
      audio.removeEventListener('loadedmetadata', onLoadedMetadata);
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('play', updateAudioUi);
      audio.removeEventListener('pause', updateAudioUi);
      audio.removeEventListener('volumechange', updateAudioUi);
      try {
        audio.pause();
        audio.removeAttribute('src');
        audio.load();
      } catch {}
      audio.remove();
      pill.remove();
      ctrl.remove();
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
  // 4. Chat Popup: One-Click DM Message Emoji Reactions & Scrollable Chat Media
  // ============================================================================
  const FALLBACK_QUICK_EMOJIS = ['❤️', '😂', '😮', '😢', '😡', '👍'];
  const EXTRA_EMOJIS = [
    '🔥', '💀', '😭', '🙏', '💯', '👀', '🤡', '🫡',
    '🤣', '🤯', '💔', '✨', '🤝', '🎉', '🫶', '😈',
    '🫠', '😤', '👏', '🙌', '😬', '🤨', '😍', '💩',
  ];

  const SVG_CHEVRON_UP = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="18 15 12 9 6 15"/></svg>';
  const SVG_CHEVRON_DOWN = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>';
  const SVG_HEART_OUTLINE = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16.792 3.904A4.989 4.989 0 0 1 21.5 9.122c0 3.072-2.652 4.959-5.197 7.222-2.512 2.243-3.865 3.469-4.303 3.752-.477-.309-2.143-1.823-4.303-3.752C5.141 14.072 2.5 12.167 2.5 9.122a4.989 4.989 0 0 1 4.708-5.218 4.21 4.21 0 0 1 3.675 1.941c.84 1.175.98 1.763 1.12 1.763s.278-.588 1.11-1.766a4.17 4.17 0 0 1 3.679-1.938Z"/></svg>';
  const SVG_HEART_FILLED = '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M34.6 3.1c-4.5 0-7.9 1.8-10.6 5.6-2.7-3.7-6.1-5.5-10.6-5.5C6 3.1 0 9.6 0 17.6c0 7.3 5.4 12 10.6 16.5.6.5 1.3 1.1 1.9 1.7l2.3 2c4.4 3.9 6.6 5.9 7.6 6.5.5.3 1.1.5 1.6.5s1.1-.2 1.6-.5c1-.6 2.8-2.2 7.8-6.8l2-1.8c.7-.6 1.3-1.2 2-1.7C42.7 29.6 48 25 48 17.6c0-8-6-14.5-13.4-14.5z" transform="scale(0.5)"/></svg>';
  const SVG_COMMENT_OUTLINE = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M20.656 17.008a9.993 9.993 0 1 0-3.59 3.615L22 22Z"/></svg>';
  const SVG_COMMENT_FILLED = '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" aria-hidden="true"><path d="M20.656 17.008a9.993 9.993 0 1 0-3.59 3.615L22 22Z"/></svg>';
  const SVG_SHARE_NATIVE = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13.973 20.046 21.77 6.928C22.8 5.195 21.55 3 19.535 3H4.466C2.138 3 .984 5.825 2.646 7.456l4.842 4.752 1.723 7.121c.548 2.266 3.571 2.721 4.762.717Z"/><line x1="7.488" y1="12.208" x2="15.515" y2="7.641"/></svg>';

  const COMMENTS_OPEN_STORAGE_KEY = 'insta_qol_comments_open';
  let commentsAnimTimer = null;

  function getSavedCommentsOpen() {
    try {
      return localStorage.getItem(COMMENTS_OPEN_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  }

  function setSavedCommentsOpen(isOpen, animate = false) {
    try {
      localStorage.setItem(COMMENTS_OPEN_STORAGE_KEY, isOpen ? '1' : '0');
    } catch {}
    const root = document.documentElement;
    if (animate) {
      root.classList.add('insta-qol-comments-animating');
      clearTimeout(commentsAnimTimer);
      commentsAnimTimer = setTimeout(() => {
        root.classList.remove('insta-qol-comments-animating');
      }, 270);
    }
    root.classList.toggle('insta-qol-comments-collapsed', !isOpen);
  }

  function syncCommentsCollapseClass(inChatModal) {
    const root = document.documentElement;
    root.classList.toggle('insta-qol-in-chat-modal', !!inChatModal);
    root.classList.toggle('insta-qol-comments-collapsed', !getSavedCommentsOpen());
  }

  function getFiberName(f) {
    if (!f || !f.type) return '';
    if (typeof f.type === 'function') return f.type.displayName || f.type.name || '';
    if (typeof f.type === 'object') return f.type.displayName || f.type.render?.name || '';
    return '';
  }

  function safeRequire(name) {
    if (typeof window.require !== 'function') return null;
    try { return window.require(name); } catch { return null; }
  }

  function emojiToIgdCodePoints(emoji) {
    const igdEmoji = safeRequire('IGDEmojiUtils');
    const unicodeUtils = safeRequire('UnicodeUtils');
    let cps;
    if (unicodeUtils && typeof unicodeUtils.getCodePoints === 'function') {
      cps = unicodeUtils.getCodePoints(emoji);
    } else {
      cps = Array.from(emoji, (ch) => ch.codePointAt(0));
    }
    if (igdEmoji && typeof igdEmoji.maybeConvertHeartEmojiForIGD === 'function') {
      cps = igdEmoji.maybeConvertHeartEmojiForIGD(cps);
    }
    return cps;
  }

  function normalizeEmojiDisplay(emoji) {
    if (!emoji) return '';
    const igdEmoji = safeRequire('IGDEmojiUtils');
    if (igdEmoji && typeof igdEmoji.maybeConvertHeartEmojiForIGDUnicode === 'function') {
      try { return igdEmoji.maybeConvertHeartEmojiForIGDUnicode(emoji); } catch {}
    }
    return emoji === '❤' ? '❤️' : emoji;
  }

  function codePointsToEmoji(cp) {
    if (!cp) return '';
    if (typeof cp === 'string') return normalizeEmojiDisplay(cp);
    if (!Array.isArray(cp) || !cp.length) return '';
    const emojiFormat = safeRequire('EmojiFormat.bs');
    if (emojiFormat && typeof emojiFormat.codeArrayToUnicode === 'function') {
      try { return normalizeEmojiDisplay(emojiFormat.codeArrayToUnicode(cp)); } catch {}
    }
    try { return normalizeEmojiDisplay(String.fromCodePoint(...cp)); } catch { return ''; }
  }

  function getQuickReactionEmojis() {
    const igdEmoji = safeRequire('IGDEmojiUtils');

    // 1. User's configured custom DM quick reactions (`igd_custom_reactions` in localStorage)
    try {
      const storageKey = igdEmoji?.REACTIONS_STORAGE_KEY || 'igd_custom_reactions';
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length) {
          const list = parsed.map(codePointsToEmoji).filter(Boolean);
          if (list.length) return list.slice(0, 6);
        }
      }
    } catch {}

    // 2. Fallback: per-account synced reaction tray (`igd_reaction_emoji_sync_*`)
    try {
      let bestTray = null;
      let bestTs = -1;
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (!k || !k.startsWith('igd_reaction_emoji_sync_')) continue;
        const parsed = JSON.parse(localStorage.getItem(k) || 'null');
        if (Array.isArray(parsed?.tray) && parsed.tray.length) {
          const ts = Number(parsed.updatedAtMs || 0);
          if (ts >= bestTs) {
            bestTs = ts;
            bestTray = parsed.tray;
          }
        }
      }
      if (bestTray) {
        const list = bestTray.map(codePointsToEmoji).filter(Boolean);
        if (list.length) return list.slice(0, 6);
      }
    } catch {}

    // 3. Fallback: Instagram's default quick reactions
    if (igdEmoji && typeof igdEmoji.getDefaultReactions === 'function') {
      try {
        const list = igdEmoji.getDefaultReactions().map(codePointsToEmoji).filter(Boolean);
        if (list.length) return list.slice(0, 6);
      } catch {}
    }
    return FALLBACK_QUICK_EMOJIS.slice();
  }

  function getRecentReactionEmojis() {
    const igdEmoji = safeRequire('IGDEmojiUtils');
    if (igdEmoji && typeof igdEmoji.getRecentlyUsedEmojis === 'function') {
      try {
        return igdEmoji.getRecentlyUsedEmojis().map(codePointsToEmoji).filter(Boolean);
      } catch {}
    }
    try {
      const raw = localStorage.getItem('igd_recent_emojis');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed.map(codePointsToEmoji).filter(Boolean);
      }
    } catch {}
    return [];
  }

  function findChatModalContext(dialog) {
    if (!dialog) return null;
    const fk = getReactPropKey(dialog, '__reactFiber$');
    if (!fk) return null;

    let f = dialog[fk];
    let xmaFiber = null;
    let doubleTapFiber = null;
    let boundaryFiber = null;
    let originBtn = null;
    let outgoing = null;
    let msgRefId = null;
    let threadRefId = null;

    for (let i = 0; i < 160 && f; i++, f = f.return) {
      const name = getFiberName(f);
      if (!xmaFiber && name.includes('IGDMessageListXMAPressableDesktopOffMsys')) {
        xmaFiber = f;
        let c = f.child;
        while (c && c.tag !== 5) c = c.child;
        if (c?.stateNode instanceof Element) originBtn = c.stateNode;
      }
      if (!doubleTapFiber && name.includes('IGDDoubleTappableMessageContainerOffMsys')) {
        doubleTapFiber = f;
      }
      if (
        name.includes('IGDMessageListXMAMessageOffMsys') ||
        name.includes('IGDMessageListPortraitXMAOffMsys') ||
        name.includes('IGDMessageListStandardXMAOffMsys')
      ) {
        if (outgoing === null && typeof f.memoizedProps?.outgoing === 'boolean') {
          outgoing = f.memoizedProps.outgoing;
        }
        if (!msgRefId && f.memoizedProps?.slideMessageRef?.__id) {
          msgRefId = f.memoizedProps.slideMessageRef.__id;
        }
        if (!threadRefId && f.memoizedProps?.viewerThreadRef?.__id) {
          threadRefId = f.memoizedProps.viewerThreadRef.__id;
        }
      }
      if (name.includes('IGDMessageListRowOffMsys')) {
        if (!msgRefId && f.memoizedProps?.currentMessageRef?.__id) {
          msgRefId = f.memoizedProps.currentMessageRef.__id;
        }
        if (!threadRefId && f.memoizedProps?.viewerThreadRef?.__id) {
          threadRefId = f.memoizedProps.viewerThreadRef.__id;
        }
      }
      if (!boundaryFiber && name.includes('IGDMessageListBoundaryScrollTriggers')) {
        boundaryFiber = f;
        break;
      }
    }

    if (!xmaFiber && !doubleTapFiber) return null;

    // Find the scrollable chat list ancestor of originBtn
    let scroller = null;
    if (originBtn) {
      let p = originBtn.parentElement;
      while (p && p !== document.body) {
        const cs = getComputedStyle(p);
        if (cs.overflowY === 'auto' || cs.overflowY === 'scroll') {
          scroller = p;
          break;
        }
        p = p.parentElement;
      }
    }

    // Resolve sender info ("You" / "Them" / group member name) from Relay
    let senderInfo = null;
    try {
      const { relayEnv } = extractXmaRuntime(xmaFiber);
      const source = relayEnv?.getStore?.()?.getSource?.();
      const msgRec = source && msgRefId ? source.get(msgRefId) : null;
      const threadRec = source && threadRefId ? source.get(threadRefId) : null;
      const senderRec = source && msgRec?.sender?.__ref ? source.get(msgRec.sender.__ref) : null;
      const userDict = source && senderRec?.user_dict?.__ref ? source.get(senderRec.user_dict.__ref) : null;

      const isGroup = Boolean(threadRec?.is_group) || (threadRec?.users?.__refs?.length || 0) > 1;
      let isOutgoing = outgoing;
      if (isOutgoing === null && senderRec?.igid && threadRec?.viewer_id) {
        isOutgoing = String(senderRec.igid) === String(threadRec.viewer_id);
      }
      const fullName = senderRec?.name || userDict?.full_name || userDict?.username || null;
      const username = userDict?.username || null;

      if (isOutgoing === true) {
        senderInfo = {
          isOutgoing: true,
          isGroup,
          label: 'Sent by You',
          tooltip: 'Sent by you in this chat',
        };
      } else if (isOutgoing === false) {
        if (isGroup) {
          const displayName = fullName || username || 'Member';
          senderInfo = {
            isOutgoing: false,
            isGroup: true,
            label: `Sent by ${displayName}`,
            tooltip: username && displayName !== username ? `Sent by ${displayName} (@${username})` : `Sent by ${displayName}`,
          };
        } else {
          senderInfo = {
            isOutgoing: false,
            isGroup: false,
            label: 'Sent by Them',
            tooltip: fullName ? `Sent by ${fullName}` : 'Sent by them in this chat',
          };
        }
      }
    } catch {}

    const xmaProps = xmaFiber?.memoizedProps || null;
    const msgId = getMessageIdFromDoubleTapFiber(doubleTapFiber);
    return {
      dialog,
      xmaFiber,
      doubleTapFiber,
      boundaryFiber,
      originBtn,
      scroller,
      msgId,
      senderInfo,
      shortCode: xmaProps?.shortCode || null,
      targetId: xmaProps?.targetId || null,
      timestampMs: xmaProps?.sharedInThread?.timestampMs ?? null,
      contentY: (originBtn && scroller) ? (originBtn.getBoundingClientRect().top + scroller.scrollTop) : null,
    };
  }

  function findChatMediaDialog() {
    const dlgs = document.querySelectorAll('[role="dialog"]');
    for (let i = 0; i < dlgs.length; i++) {
      if (dlgs[i].querySelector('article') && findChatModalContext(dlgs[i])) {
        return dlgs[i];
      }
    }
    return null;
  }

  function getMessageIdFromDoubleTapFiber(doubleTapFiber) {
    if (!doubleTapFiber) return null;
    let h = doubleTapFiber.memoizedState;
    let guard = 0;
    while (h && guard < 120) {
      const d = h.memoizedState?.snapshot?.data;
      if (d && typeof d === 'object' && typeof d.id === 'string' && 'reactions' in d) {
        return d.id;
      }
      h = h.next;
      guard++;
    }
    return null;
  }

  function readReactionStateFromFiber(doubleTapFiber) {
    if (!doubleTapFiber) return null;

    // Always inspect the current active fiber (in case React swapped current <-> alternate)
    const candidates = [doubleTapFiber, doubleTapFiber.alternate].filter(Boolean);
    let action = null;
    let reactions = [];
    let viewerFbid = null;

    for (const fib of candidates) {
      if (!action) {
        const mcData = fib.updateQueue?.memoCache?.data;
        if (Array.isArray(mcData)) {
          for (let i = 0; i < mcData.length && !action; i++) {
            const slot = mcData[i];
            if (!Array.isArray(slot)) continue;
            for (let j = 0; j < slot.length; j++) {
              const item = slot[j];
              if (item && typeof item === 'object' && typeof item.sendReaction === 'function' && 'canReact' in item) {
                action = item;
                break;
              }
            }
          }
        }
      }

      if (!viewerFbid || reactions.length === 0) {
        let h = fib.memoizedState;
        let guard = 0;
        while (h && guard < 120) {
          const d = h.memoizedState?.snapshot?.data;
          if (d && typeof d === 'object') {
            if (!viewerFbid && d.viewer?.interop_messaging_user_fbid) {
              viewerFbid = d.viewer.interop_messaging_user_fbid;
            }
            if (Array.isArray(d.reactions) && 'id' in d && reactions.length === 0) {
              reactions = d.reactions;
            }
          }
          h = h.next;
          guard++;
        }
      }
    }

    // Parse reactions via readIGDSlideReaction
    const readSlide = safeRequire('readIGDSlideReaction');
    const parsedReactions = [];
    let myReaction = null;

    if (readSlide && typeof readSlide.readIGDSlideReaction === 'function') {
      for (const r of reactions) {
        try {
          const info = readSlide.readIGDSlideReaction(r);
          if (!info?.reaction) continue;
          const norm = normalizeEmojiDisplay(info.reaction);
          parsedReactions.push({ emoji: norm, senderFbid: info.sender_fbid });
          if (viewerFbid && info.sender_fbid === viewerFbid) {
            myReaction = norm;
          }
        } catch {}
      }
    }

    return {
      canReact: action ? !!action.canReact : false,
      sendReaction: action?.sendReaction || null,
      myReaction,
      parsedReactions,
    };
  }

  let activeChatModalUi = null; // { dialog, scroller, bar, refreshState, destroy }
  let chatMinimapShell = null; // Persistent 1:1 scaled mini-chat mirror across reel transitions
  let lastChatXmaClickTs = 0;

  function findChatRowListContainer(scroller, fallbackBoundaryFiber) {
    if (!scroller) return null;
    const isRowEl = (el) => {
      if (!el) return false;
      const fk = getReactPropKey(el, '__reactFiber$');
      if (!fk) return false;
      for (let f = el[fk], d = 0; d < 4 && f; d++, f = f.return) {
        if (getFiberName(f).includes('IGDMessageListRowOffMsys')) return true;
      }
      return false;
    };
    const divs = scroller.querySelectorAll('div');
    for (let i = 0; i < divs.length; i++) {
      const d = divs[i];
      if (d.children.length < 2) continue;
      for (let c = 0; c < Math.min(6, d.children.length); c++) {
        if (isRowEl(d.children[c])) return d;
      }
    }
    if (fallbackBoundaryFiber) {
      for (let f = fallbackBoundaryFiber.child, d = 0; d < 25 && f; d++, f = f.child) {
        if (f.stateNode instanceof Element && f.stateNode.children.length >= 2) {
          if (isRowEl(f.stateNode.children[0]) || isRowEl(f.stateNode.children[1])) {
            return f.stateNode;
          }
        }
      }
    }
    return null;
  }

  function getRowMessageMeta(rowEl) {
    const fk = getReactPropKey(rowEl, '__reactFiber$');
    if (!fk) return null;
    for (let f = rowEl[fk], d = 0; d < 4 && f; d++, f = f.return) {
      if (getFiberName(f).includes('IGDMessageListRowOffMsys')) {
        const refId = f.memoizedProps?.currentMessageRef?.__id || null;
        if (!refId) return null;
        return { refId, msgId: refId.replace(/^SlideMessage:/, '') };
      }
    }
    return null;
  }

  function isRowDehydrated(rowEl) {
    const vis = rowEl.querySelector('div[style*="opacity"]');
    if (!vis) return false;
    return vis.style.opacity === '0' || vis.childElementCount === 0;
  }

  const lastRowHydrateTs = new WeakMap();

  function dispatchVisibilityAwareShow(visDiv, force = false) {
    if (!visDiv || !visDiv.isConnected) return false;
    if (visDiv.style.opacity !== '0' && visDiv.childElementCount > 0) return false;
    const now = performance.now();
    if (!force && now - (lastRowHydrateTs.get(visDiv) || 0) < 120) return false;
    const fk = getReactPropKey(visDiv, '__reactFiber$');
    if (!fk) return false;
    let visFib = null;
    for (let f = visDiv[fk]?.return, d = 0; f && d < 4; f = f.return, d++) {
      if (getFiberName(f).includes('IGDVisibilityAware')) {
        visFib = f;
        break;
      }
    }
    if (!visFib) return false;
    // IGDVisibilityAware declares 3 boolean useState hooks in order:
    // [0] isPinned, [1] isVisible, [2] isHidden.
    // Note: visDiv[__reactFiber$] can point to the stale `alternate` fiber whose memoizedState
    // is outdated, while `st.queue.dispatch` is shared across current & alternate — so trust
    // the live DOM state (opacity === '0' || childElementCount === 0) instead of memoizedState!
    const boolHooks = [];
    for (let st = visFib.memoizedState, k = 0; st && k < 12; st = st.next, k++) {
      if (typeof st.memoizedState === 'boolean' && typeof st.queue?.dispatch === 'function') {
        boolHooks.push(st);
      }
    }
    if (boolHooks.length >= 3) {
      lastRowHydrateTs.set(visDiv, now);
      try {
        boolHooks[1].queue.dispatch(true);
        boolHooks[2].queue.dispatch(false);
        return true;
      } catch {}
    }
    return false;
  }

  function hydrateVisibilityAwareRow(rowEl) {
    if (!rowEl || !rowEl.isConnected) return false;
    const visDiv = rowEl.querySelector('div[style*="opacity"]');
    return visDiv ? dispatchVisibilityAwareShow(visDiv, true) : false;
  }

  function findLiveChatContainer(scroller) {
    if (!scroller || !scroller.isConnected) return null;
    // 1. Find smallest ancestor containing both the scroller and the message composer
    let box = scroller;
    while (box && box !== document.body) {
      if (box.querySelector('[role="textbox"], [contenteditable="true"]')) break;
      box = box.parentElement;
    }
    if (!box || box === document.body) box = scroller;

    // 2. If inside a floating mini-chat (fixed card <= 520px wide), lift the whole mini-chat card
    let el = box;
    for (let i = 0; i < 6 && el && el !== document.body; i++, el = el.parentElement) {
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      if (cs.position === 'fixed' && r.width >= 260 && r.width <= 540 && r.height >= 260) {
        return el;
      }
    }

    // 3. On full-screen /direct/t/..., step up at most 2 levels to include the thread header
    //    WITHOUT grabbing the left inbox sidebar (which contains the thread list links!)
    let best = box;
    for (let i = 0; i < 3 && best.parentElement && best.parentElement !== document.body; i++) {
      const par = best.parentElement;
      const pr = par.getBoundingClientRect();
      const br = best.getBoundingClientRect();
      // Only step up if width stays essentially the same (meaning we didn't absorb the left inbox sidebar!)
      if (Math.abs(pr.width - br.width) <= 24 && pr.height <= window.innerHeight + 10) {
        best = par;
      } else {
        break;
      }
    }
    return best;
  }

  const patchedDropzoneFibers = new Set(); // { f, orig }

  // Instagram's IGDThreadDetailMainView passes `isDisabled: S || reply != null` to
  // IGDFileDropzoneOffMsys, which swaps its returned root element type between `<y>` and `"div"`.
  // That causes React to unmount & remount the entire message list (destroying the open reel
  // modal and live chat preview!) whenever the user clicks Reply, cancels Reply, or sends a reply.
  // Locking `isDisabled` to preserve the currently mounted child type while a chat modal is open
  // keeps the entire chat tree, open reel modal, and live preview 100% intact across replies/sends!
  function patchDropzoneForLiveReply(scroller) {
    if (!scroller || !scroller.isConnected) return;
    const fk = getReactPropKey(scroller, '__reactFiber$');
    if (!fk) return;
    for (let f = scroller[fk], d = 0; f && d < 80; f = f.return, d++) {
      const nm = getFiberName(f);
      if (!nm.includes('IGDFileDropzoneOffMsys')) continue;
      const orig = f.elementType || f.type;
      if (typeof orig !== 'function') break;
      if (f.type && f.type.__instaQolDropzonePatched) {
        if (f.alternate && f.alternate.type !== f.type) {
          f.alternate.type = f.type;
        }
        break;
      }
      let lockedDisabled = f.child ? (f.child.tag === 5) : Boolean(f.memoizedProps?.isDisabled);
      const wrapped = function IGDFileDropzoneOffMsysPatched(props) {
        const keepMounted = !!(
          isNavigatingChatMedia ||
          (activeChatModalUi && activeChatModalUi.dialog?.isConnected) ||
          document.querySelector('[role="dialog"]')
        );
        if (keepMounted && props && Boolean(props.isDisabled) !== lockedDisabled) {
          return orig({ ...props, isDisabled: lockedDisabled });
        }
        if (!keepMounted && props) {
          lockedDisabled = Boolean(props.isDisabled);
        }
        return orig(props);
      };
      wrapped.__instaQolDropzonePatched = true;
      wrapped.__instaQolOrig = orig;
      try {
        Object.defineProperty(wrapped, 'name', { value: orig.name || 'IGDFileDropzoneOffMsys' });
      } catch {}
      if (orig.displayName) wrapped.displayName = orig.displayName;

      f.type = wrapped;
      if (f.alternate) f.alternate.type = wrapped;
      patchedDropzoneFibers.add({ f, orig });
      break;
    }
  }

  function restorePatchedDropzones() {
    for (const entry of patchedDropzoneFibers) {
      try {
        if (entry.f) {
          entry.f.type = entry.orig;
          if (entry.f.alternate) entry.f.alternate.type = entry.orig;
        }
      } catch {}
    }
    patchedDropzoneFibers.clear();
  }

  function clearLiveChatTags() {
    document.documentElement.classList.remove('insta-qol-live-preview-open');
    document.querySelectorAll('[data-insta-qol-live-chat="1"]').forEach((el) => el.removeAttribute('data-insta-qol-live-chat'));
    document.querySelectorAll('[data-insta-qol-live-scroller="1"]').forEach((el) => el.removeAttribute('data-insta-qol-live-scroller'));
    document.querySelectorAll('[data-insta-qol-live-ancestor="1"]').forEach((el) => el.removeAttribute('data-insta-qol-live-ancestor'));
    document.querySelectorAll('[data-insta-qol-live-fixed-anc="1"]').forEach((el) => el.removeAttribute('data-insta-qol-live-fixed-anc'));
  }

  function cloneRowForMinimap(realRow) {
    const clone = realRow.cloneNode(true);
    clone.classList.add('insta-qol-mc-clone');
    clone.removeAttribute('id');
    clone.querySelectorAll('[id]').forEach((el) => el.removeAttribute('id'));
    clone.querySelectorAll('audio').forEach((el) => el.remove());
    clone.querySelectorAll('svg[aria-label="React"], svg[aria-label="Reply"], svg[aria-label="More"]').forEach((svg) => {
      const btn = svg.closest('[role="button"], button');
      if (btn) btn.remove();
    });
    clone.querySelectorAll('video').forEach((v) => {
      if (v.poster) {
        const img = document.createElement('img');
        img.src = v.poster;
        img.style.cssText = 'width:100%;height:100%;object-fit:cover;display:block;';
        v.replaceWith(img);
      } else {
        v.remove();
      }
    });
    clone.querySelectorAll('div[style*="opacity: 0"]').forEach((d) => {
      if (d.innerHTML.length > 0) d.style.opacity = '1';
    });
    return clone;
  }

  function destroyChatMinimap() {
    if (!chatMinimapShell) return;
    try {
      clearTimeout(chatMinimapShell.popupHideTimer);
      chatMinimapShell.detachLiveChat?.();
      chatMinimapShell.io?.disconnect();
      chatMinimapShell.nav.remove();
      chatMinimapShell.bridge.remove();
      chatMinimapShell.lens.remove();
      chatMinimapShell.connector.remove();
      clearLiveChatTags();
    } catch {}
    chatMinimapShell = null;
  }

  function ensureChatMinimap() {
    if (chatMinimapShell && chatMinimapShell.nav.isConnected) return chatMinimapShell;
    destroyChatMinimap();

    const nav = document.createElement('div');
    nav.className = 'insta-qol-chat-nav';
    nav.setAttribute('data-insta-qol', 'chat-nav');

    const upBtn = document.createElement('button');
    upBtn.type = 'button';
    upBtn.className = 'insta-qol-chat-nav-btn';
    upBtn.title = 'Previous (older) reel/post in chat (Scroll Up / ↑)';
    upBtn.innerHTML = SVG_CHEVRON_UP;
    upBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      navigateChatMedia('older');
    });

    const track = document.createElement('div');
    track.className = 'insta-qol-minimap-track';

    const inner = document.createElement('div');
    inner.className = 'insta-qol-mc-inner';
    track.appendChild(inner);

    const downBtn = document.createElement('button');
    downBtn.type = 'button';
    downBtn.className = 'insta-qol-chat-nav-btn';
    downBtn.title = 'Next (newer) reel/post in chat (Scroll Down / ↓)';
    downBtn.innerHTML = SVG_CHEVRON_DOWN;
    downBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      navigateChatMedia('newer');
    });

    // Transparent hover bridge across the curved ribbon gap between live chat and minimap
    const bridge = document.createElement('div');
    bridge.className = 'insta-qol-mc-bridge';
    bridge.setAttribute('data-insta-qol', 'minimap-bridge');

    // IntelliJ-style diff viewport lens & curved Bezier connector ribbon
    const lens = document.createElement('div');
    lens.className = 'insta-qol-mm-lens';
    lens.setAttribute('data-insta-qol', 'minimap-lens');

    const svgNS = 'http://www.w3.org/2000/svg';
    const connector = document.createElementNS(svgNS, 'svg');
    connector.setAttribute('class', 'insta-qol-mm-connector');
    connector.setAttribute('data-insta-qol', 'minimap-connector');
    const ribbonFill = document.createElementNS(svgNS, 'path');
    ribbonFill.setAttribute('fill', 'rgba(76, 181, 255, 0.13)');
    const ribbonTop = document.createElementNS(svgNS, 'path');
    ribbonTop.setAttribute('fill', 'none');
    ribbonTop.setAttribute('stroke', 'rgba(120, 200, 255, 0.56)');
    ribbonTop.setAttribute('stroke-width', '1.25');
    const ribbonBot = document.createElementNS(svgNS, 'path');
    ribbonBot.setAttribute('fill', 'none');
    ribbonBot.setAttribute('stroke', 'rgba(120, 200, 255, 0.56)');
    ribbonBot.setAttribute('stroke-width', '1.25');
    connector.append(ribbonFill, ribbonTop, ribbonBot);

    for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'dblclick']) {
      nav.addEventListener(type, stopNativePropagation);
    }
    nav.append(upBtn, track, downBtn);
    document.body.append(nav, bridge, lens, connector);

    const shell = {
      nav,
      track,
      inner,
      bridge,
      lens,
      connector,
      io: null,
      scrollerRef: null,
      liveChatBox: null,
      liveScroller: null,
      hasMoreAbove: false,
      isLoadingMore: false,
      popupOpen: false,
      pointerInLiveChat: false,
      pointerInMinimap: false,
      pointerInBridge: false,
      popupHideTimer: null,
      lastDialog: null,
      lastCtx: null,
      slotsByMsgId: new Map(), // msgId -> { slotEl, realRow, hydrated, relayItem, mediaIdx, shortCode }
      mediaEntries: [],
      activeMediaIdx: -1,
      pendingScrollRaf: null,
      detachLiveChat: null,
      attachLiveChat: null,
      closeLivePreview: null,
      updateConnector: null,
    };

    const hideConnector = () => {
      lens.style.display = 'none';
      connector.style.display = 'none';
      bridge.style.display = 'none';
    };

    const isNativeSubPopupOpen = () => {
      // Keep live chat open while user is using Instagram's native emoji picker, More menu,
      // or actively composing a reply / non-empty message draft!
      // Once a reply is sent (textbox empty & no reply banner), moving the cursor away closes
      // the live preview smoothly instead of leaving it stuck open.
      if (shell.liveChatBox && shell.liveChatBox.contains(document.activeElement) && isEditableElement(document.activeElement)) {
        const tbText = (document.activeElement.textContent || '').replace(/\u200B/g, '').trim();
        const hasReplyBar = !!(shell.liveChatBox.innerText && shell.liveChatBox.innerText.includes('Replying to'));
        if (tbText.length > 0 || hasReplyBar) return true;
      }
      if (document.querySelector('[role="menu"], [role="listbox"]')) return true;
      const dlgs = document.querySelectorAll('[role="dialog"]');
      if (dlgs.length > 1) return true;
      return false;
    };

    let liveVisMo = null;
    let liveVisHealRaf = null;
    const stopLiveVisObserver = () => {
      if (liveVisMo) {
        try { liveVisMo.disconnect(); } catch {}
        liveVisMo = null;
      }
      if (liveVisHealRaf !== null) {
        cancelAnimationFrame(liveVisHealRaf);
        liveVisHealRaf = null;
      }
    };
    const startLiveVisObserver = () => {
      stopLiveVisObserver();
      if (!shell.popupOpen || !shell.liveScroller?.isConnected) return;
      const sc = shell.liveScroller;
      liveVisMo = new MutationObserver((mutations) => {
        if (!shell.popupOpen || !sc.isConnected) return;
        let needsHeal = false;
        for (let i = 0; i < mutations.length; i++) {
          const m = mutations[i];
          if (m.type === 'attributes') {
            const t = m.target;
            if (t instanceof HTMLElement && t.style.opacity === '0') {
              needsHeal = true;
              break;
            }
          } else if (m.type === 'childList' && m.removedNodes.length > 0) {
            const t = m.target;
            if (t instanceof HTMLElement && t.childElementCount === 0 && t.style.opacity !== '') {
              needsHeal = true;
              break;
            }
          }
        }
        if (needsHeal && liveVisHealRaf === null) {
          liveVisHealRaf = requestAnimationFrame(() => {
            liveVisHealRaf = null;
            if (shell.popupOpen) syncLiveRowsAnchored();
          });
        }
      });
      liveVisMo.observe(sc, { childList: true, subtree: true, attributes: true, attributeFilter: ['style'] });
    };

    const closeLivePreview = () => {
      clearTimeout(shell.popupHideTimer);
      stopLiveVisObserver();
      shell.popupOpen = false;
      shell.pointerInLiveChat = false;
      shell.pointerInBridge = false;
      if (shell.liveChatBox && shell.liveChatBox.contains(document.activeElement) && document.activeElement instanceof HTMLElement) {
        try { document.activeElement.blur(); } catch {}
      }
      document.documentElement.classList.remove('insta-qol-live-preview-open');
      hideConnector();
    };
    shell.closeLivePreview = closeLivePreview;

    const updateConnector = () => {
      if (!shell.popupOpen || !shell.liveChatBox?.isConnected || !shell.liveScroller?.isConnected || !track.isConnected) {
        hideConnector();
        return;
      }
      const pRect = shell.liveChatBox.getBoundingClientRect();
      const sRect = shell.liveScroller.getBoundingClientRect();
      const trRect = track.getBoundingClientRect();
      const navRect = nav.getBoundingClientRect();
      if (pRect.width < 20 || trRect.height < 20) {
        hideConnector();
        return;
      }

      // Position invisible hover bridge spanning the gap between live chat & minimap
      const gapLeft = pRect.right - 2;
      const gapRight = navRect.left + 2;
      bridge.style.display = 'block';
      bridge.style.left = `${gapLeft}px`;
      bridge.style.top = `${Math.min(pRect.top, navRect.top)}px`;
      bridge.style.width = `${Math.max(8, gapRight - gapLeft)}px`;
      bridge.style.height = `${Math.max(pRect.bottom, navRect.bottom) - Math.min(pRect.top, navRect.top)}px`;

      // Compute exact vertical slice on the minimap corresponding to the messages currently visible in the REAL scroller
      let lTop = null;
      let lBot = null;
      let firstVis = null;
      let lastVis = null;
      const children = inner.children;
      for (let i = 0; i < children.length; i++) {
        const mid = children[i].getAttribute('data-mc-mid');
        const info = mid ? shell.slotsByMsgId.get(mid) : null;
        if (!info?.realRow?.isConnected || !info.slotEl?.isConnected) continue;
        const rr = info.realRow.getBoundingClientRect();
        if (rr.height < 2) continue;
        if (rr.bottom > sRect.top + 1 && rr.top < sRect.bottom - 1) {
          if (!firstVis) firstVis = { info, rr };
          lastVis = { info, rr };
        } else if (firstVis && rr.top >= sRect.bottom) {
          break;
        }
      }

      if (firstVis && lastVis) {
        const mr1 = firstVis.info.slotEl.getBoundingClientRect();
        const mr2 = lastVis.info.slotEl.getBoundingClientRect();
        const topClipRatio = Math.max(0, Math.min(1, (sRect.top - firstVis.rr.top) / Math.max(1, firstVis.rr.height)));
        const botClipRatio = Math.max(0, Math.min(1, (sRect.bottom - lastVis.rr.top) / Math.max(1, lastVis.rr.height)));
        lTop = mr1.top + mr1.height * topClipRatio;
        lBot = mr2.top + mr2.height * botClipRatio;
      }

      if (lTop == null || lBot == null || lBot <= lTop) {
        const sc = shell.liveScroller;
        const maxST = Math.max(1, sc.scrollHeight - sc.clientHeight);
        // column-reverse: scrollTop === 0 is bottom (newest), -maxST is top (oldest)
        const fracFromTop = Math.max(0, Math.min(1, 1 + sc.scrollTop / maxST));
        const ratio = sc.scrollHeight > 0 ? sc.clientHeight / sc.scrollHeight : 0.2;
        const lh = Math.max(18, Math.min(trRect.height, trRect.height * ratio));
        lTop = trRect.top + fracFromTop * (trRect.height - lh);
        lBot = lTop + lh;
      }

      lTop = Math.max(trRect.top, Math.min(trRect.bottom - 10, lTop));
      lBot = Math.max(lTop + 10, Math.min(trRect.bottom, lBot));

      lens.style.display = 'block';
      lens.style.left = `${navRect.left + 3}px`;
      lens.style.width = `${Math.max(20, navRect.width - 6)}px`;
      lens.style.top = `${lTop}px`;
      lens.style.height = `${lBot - lTop}px`;

      // Draw IntelliJ-style smooth curved Bezier ribbon connecting live chat right edge -> minimap lens left edge
      const x1 = pRect.right;
      const x2 = navRect.left + 3;
      const w = Math.max(4, x2 - x1);
      const topY = Math.min(pRect.top, lTop);
      const botY = Math.max(pRect.bottom, lBot);
      const h = Math.max(4, botY - topY);

      const py1 = pRect.top - topY + 12;
      const py2 = pRect.bottom - topY - 12;
      const ly1 = lTop - topY;
      const ly2 = lBot - topY;
      const cx = w * 0.52;

      connector.style.display = 'block';
      connector.style.left = `${x1}px`;
      connector.style.top = `${topY}px`;
      connector.setAttribute('width', String(w));
      connector.setAttribute('height', String(h));
      connector.setAttribute('viewBox', `0 0 ${w} ${h}`);

      ribbonFill.setAttribute('d', `M 0,${py1} C ${cx},${py1} ${w - cx},${ly1} ${w},${ly1} L ${w},${ly2} C ${w - cx},${ly2} ${cx},${py2} 0,${py2} Z`);
      ribbonTop.setAttribute('d', `M 0,${py1} C ${cx},${py1} ${w - cx},${ly1} ${w},${ly1}`);
      ribbonBot.setAttribute('d', `M 0,${py2} C ${cx},${py2} ${w - cx},${ly2} ${w},${ly2}`);
    };
    shell.updateConnector = updateConnector;

    // Attach listeners to Instagram's REAL live chat box & scroller
    let liveSyncFollowupTimer = null;
    const syncLiveRowsAnchored = () => {
      if (!shell.popupOpen || !shell.liveScroller?.isConnected) return;
      const sc = shell.liveScroller;
      const sr = sc.getBoundingClientRect();
      let anchorRow = null;
      let anchorTop = 0;
      const lp = findChatRowListContainer(sc, shell.lastCtx?.boundaryFiber);
      if (lp) {
        for (let i = 0; i < lp.children.length; i++) {
          const r = lp.children[i];
          const rect = r.getBoundingClientRect();
          if (rect.height >= 24 && rect.bottom > sr.top + 8 && rect.top < sr.bottom - 8 && !isRowDehydrated(r)) {
            anchorRow = r;
            anchorTop = rect.top;
            break;
          }
        }
      }
      const fixedCount = syncVisibleChatRows(sc);
      if (fixedCount > 0 && anchorRow && anchorRow.isConnected) {
        requestAnimationFrame(() => {
          if (!anchorRow.isConnected || !sc.isConnected) return;
          const delta = anchorRow.getBoundingClientRect().top - anchorTop;
          if (Math.abs(delta) > 4) {
            dmWheelStates.get(sc)?.cancel();
            sc.scrollTop += delta;
          }
          if (shell.popupOpen) updateConnector();
        });
      }
      updateConnector();
    };

    const onLiveEnter = () => {
      shell.pointerInLiveChat = true;
      clearTimeout(shell.popupHideTimer);
      if (shell.popupOpen) syncLiveRowsAnchored();
    };
    const onLiveLeave = () => {
      shell.pointerInLiveChat = false;
      schedulePopupClose();
    };
    const onLiveScroll = () => {
      if (!shell.popupOpen || !shell.liveScroller) return;
      syncLiveRowsAnchored();
      clearTimeout(liveSyncFollowupTimer);
      liveSyncFollowupTimer = setTimeout(syncLiveRowsAnchored, 160);
    };
    // When clicking a reel/post card inside the live chat while our modal is open,
    // cleanly switch our modal to that reel instead of stacking a second dialog!
    const onLiveXmaClickCapture = (ev) => {
      if (!shell.popupOpen || isNavigatingChatMedia) return;
      const btn = ev.target instanceof Element ? ev.target.closest('div[role="button"]') : null;
      if (!btn || !shell.liveScroller?.contains(btn)) return;
      const fk = getReactPropKey(btn, '__reactFiber$');
      if (!fk) return;
      let isXma = false;
      for (let f = btn[fk], d = 0; f && d < 12; f = f.return, d++) {
        if (getFiberName(f).includes('IGDMessageListXMAPressableDesktopOffMsys')) {
          isXma = true;
          break;
        }
      }
      if (!isXma) return;
      // Find its matching minimap entry
      let rowEl = btn;
      while (rowEl && rowEl !== shell.liveScroller) {
        const meta = getRowMessageMeta(rowEl);
        if (meta) {
          const info = shell.slotsByMsgId.get(meta.msgId);
          if (info?.relayItem) {
            ev.preventDefault();
            ev.stopPropagation();
            ev.stopImmediatePropagation();
            if (shell.activeMediaIdx !== info.mediaIdx) {
              const jumpDir = shell.activeMediaIdx !== -1 && info.mediaIdx < shell.activeMediaIdx ? 'older' : 'newer';
              closeLivePreview();
              navigateChatMedia(jumpDir, info.relayItem);
            }
          }
          return;
        }
        rowEl = rowEl.parentElement;
      }
    };

    const detachLiveChat = () => {
      clearTimeout(liveSyncFollowupTimer);
      stopLiveVisObserver();
      if (shell.liveChatBox) {
        shell.liveChatBox.removeEventListener('pointerenter', onLiveEnter);
        shell.liveChatBox.removeEventListener('pointerleave', onLiveLeave);
        shell.liveChatBox.removeEventListener('click', onLiveXmaClickCapture, true);
      }
      if (shell.liveScroller) {
        shell.liveScroller.removeEventListener('scroll', onLiveScroll);
      }
      shell.liveChatBox = null;
      shell.liveScroller = null;
      clearLiveChatTags();
    };
    shell.detachLiveChat = detachLiveChat;

    const attachLiveChat = (scroller) => {
      if (!scroller || !scroller.isConnected) return;
      const box = findLiveChatContainer(scroller);
      if (!box) return;
      if (shell.liveChatBox === box && shell.liveScroller === scroller) return;

      detachLiveChat();
      shell.liveChatBox = box;
      shell.liveScroller = scroller;

      box.setAttribute('data-insta-qol-live-chat', '1');
      scroller.setAttribute('data-insta-qol-live-scroller', '1');
      patchDropzoneForLiveReply(scroller);

      // Tag stacking-context ancestors (z-index !== auto or position: fixed like #scrollview) along
      // box -> body so ONLY liveChatBox rises cleanly above the modal (z-index: 3) on both /direct/ and mini-chat!
      const dlg = findChatMediaDialog() || document.querySelector('[role="dialog"] article')?.closest?.('[role="dialog"]') || null;
      let anc = box.parentElement;
      while (anc && anc !== document.body && anc !== document.documentElement) {
        if (dlg && anc.contains(dlg)) break;
        const cs = getComputedStyle(anc);
        if (cs.position === 'fixed') {
          anc.setAttribute('data-insta-qol-live-fixed-anc', '1');
        } else if (cs.zIndex !== 'auto') {
          anc.setAttribute('data-insta-qol-live-ancestor', '1');
        }
        anc = anc.parentElement;
      }

      box.addEventListener('pointerenter', onLiveEnter);
      box.addEventListener('pointerleave', onLiveLeave);
      box.addEventListener('click', onLiveXmaClickCapture, true);
      scroller.addEventListener('scroll', onLiveScroll, { passive: true });
    };
    shell.attachLiveChat = attachLiveChat;

    // Hydrate dehydrated real chat rows on demand as their placeholder enters the minimap viewport
    shell.io = new IntersectionObserver((entries) => {
      for (let i = 0; i < entries.length; i++) {
        if (!entries[i].isIntersecting) continue;
        const slotEl = entries[i].target;
        const msgId = slotEl.getAttribute('data-mc-mid');
        const info = msgId ? shell.slotsByMsgId.get(msgId) : null;
        shell.io.unobserve(slotEl);
        if (!info || info.hydrated || !info.realRow?.isConnected) continue;
        if (isRowDehydrated(info.realRow)) {
          hydrateVisibilityAwareRow(info.realRow);
        }
        const pollClone = (triesLeft) => {
          if (!shell.nav.isConnected || !slotEl.isConnected || !info.realRow?.isConnected) return;
          if (!isRowDehydrated(info.realRow)) {
            const prevSH = track.scrollHeight;
            const prevST = track.scrollTop;
            const wasAboveView = slotEl.getBoundingClientRect().bottom < track.getBoundingClientRect().top + 40;
            const rh = info.realRow.getBoundingClientRect().height;
            if (rh < 4 || info.realRow.innerHTML.length <= 80) {
              slotEl.remove();
            } else {
              slotEl.textContent = '';
              slotEl.appendChild(cloneRowForMinimap(info.realRow));
            }
            info.hydrated = true;
            if (wasAboveView) {
              const delta = track.scrollHeight - prevSH;
              if (delta) track.scrollTop = Math.max(0, prevST + delta);
            }
            if (shell.popupOpen) updateConnector();
          } else if (triesLeft > 0) {
            setTimeout(() => pollClone(triesLeft - 1), 60);
          }
        };
        setTimeout(() => pollClone(6), 45);
      }
    }, { root: track, rootMargin: '420px 0px' });

    const findNearestMinimapSlotInfo = (mid, clientY) => {
      if (mid) {
        const direct = shell.slotsByMsgId.get(mid);
        if (direct?.realRow?.isConnected && direct?.slotEl?.isConnected) return direct;
      }
      if (clientY == null) return null;
      let best = null;
      let bestDist = Infinity;
      const children = inner.children;
      for (let i = 0; i < children.length; i++) {
        const r = children[i].getBoundingClientRect();
        if (r.height < 2) continue;
        const dist = clientY < r.top ? (r.top - clientY) : (clientY > r.bottom ? (clientY - r.bottom) : 0);
        if (dist < bestDist) {
          const m = children[i].getAttribute('data-mc-mid');
          const info = m ? shell.slotsByMsgId.get(m) : null;
          if (info?.realRow?.isConnected) {
            bestDist = dist;
            best = info;
            if (dist === 0) break;
          }
        }
      }
      return best;
    };

    // Instantly align Instagram's REAL live scroller directly to the hovered minimap slot/cursor Y (0ms, no smooth lag!)
    const snapLiveChatToMinimapPoint = (mid, clientY) => {
      if (!shell.popupOpen || !shell.liveScroller?.isConnected) return;
      const sc = shell.liveScroller;
      dmWheelStates.get(sc)?.cancel();

      const targetInfo = findNearestMinimapSlotInfo(mid, clientY);
      if (targetInfo?.realRow?.isConnected && targetInfo?.slotEl?.isConnected) {
        const wasDehydrated = isRowDehydrated(targetInfo.realRow);
        if (wasDehydrated) {
          hydrateVisibilityAwareRow(targetInfo.realRow);
        }
        const alignToRow = () => {
          if (!shell.popupOpen || shell.pointerInLiveChat || !targetInfo.realRow?.isConnected || !sc.isConnected) return;
          const mr = targetInfo.slotEl.getBoundingClientRect();
          const rr = targetInfo.realRow.getBoundingClientRect();
          const sRect = sc.getBoundingClientRect();
          const frac = (clientY != null && mr.height > 2)
            ? Math.max(0, Math.min(1, (clientY - mr.top) / mr.height))
            : 0.5;
          // Pure scrollTop arithmetic (never scrollIntoView, which breaks on column-reverse & scrolls ancestors!)
          const deltaY = (rr.top + rr.height * frac) - (sRect.top + sRect.height * 0.5);
          if (Math.abs(deltaY) > 2) {
            const minST = -(sc.scrollHeight - sc.clientHeight);
            sc.scrollTop = Math.max(minST, Math.min(0, sc.scrollTop + deltaY));
          }
          syncVisibleChatRows(sc);
          updateConnector();
        };
        alignToRow();
        if (wasDehydrated) {
          setTimeout(alignToRow, 55);
        }
      } else {
        syncVisibleChatRows(sc);
        updateConnector();
      }
    };

    const openLivePreviewAt = (mid, clientY = null) => {
      if (isNavigatingChatMedia) return;
      clearTimeout(shell.popupHideTimer);
      if (shell.lastCtx?.scroller) attachLiveChat(shell.lastCtx.scroller);
      if (!shell.liveChatBox || !shell.liveScroller) return;

      const wasOpen = shell.popupOpen;
      shell.popupOpen = true;
      document.documentElement.classList.add('insta-qol-live-preview-open');
      if (!wasOpen) {
        startLiveVisObserver();
        const activeInfo = shell.activeMediaIdx !== -1 ? shell.mediaEntries[shell.activeMediaIdx] : null;
        snapLiveChatToMinimapPoint(mid || activeInfo?.msgId || null, clientY);
      } else if (!shell.pointerInLiveChat && !shell.pointerInBridge) {
        snapLiveChatToMinimapPoint(mid, clientY);
      }
    };
    shell.syncLiveRowsAnchored = syncLiveRowsAnchored;

    const schedulePopupClose = () => {
      clearTimeout(shell.popupHideTimer);
      shell.popupHideTimer = setTimeout(() => {
        if (shell.pointerInMinimap || shell.pointerInLiveChat || shell.pointerInBridge) return;
        if (isNativeSubPopupOpen()) {
          schedulePopupClose();
          return;
        }
        closeLivePreview();
      }, 170);
    };

    const maybeLoadOlderInMinimap = async () => {
      if (shell.isLoadingMore || !shell.hasMoreAbove || !shell.lastCtx?.scroller) return;
      if (track.scrollTop > 120) return;
      shell.isLoadingMore = true;

      let loaderRow = track.querySelector('.insta-qol-minimap-loader');
      if (!loaderRow) {
        loaderRow = document.createElement('div');
        loaderRow.className = 'insta-qol-minimap-loader';
        const sp = document.createElement('div');
        sp.className = 'insta-qol-minimap-spinner';
        loaderRow.appendChild(sp);
        track.prepend(loaderRow);
      }

      try {
        const freshCtx = (shell.lastDialog?.isConnected && findChatModalContext(shell.lastDialog)) || shell.lastCtx;
        const loaded = await loadOneOlderChatPage(freshCtx.scroller, freshCtx.boundaryFiber, 3500);
        if (loaded && shell.nav.isConnected) {
          updateChatMinimap(shell.lastDialog, freshCtx, false, true);
        }
      } finally {
        shell.isLoadingMore = false;
        track.querySelector('.insta-qol-minimap-loader')?.remove();
        if (shell.popupOpen) updateConnector();
        if (shell.nav.isConnected && shell.hasMoreAbove && track.scrollTop <= 40) {
          setTimeout(() => {
            if (shell.nav.isConnected && shell.hasMoreAbove && track.scrollTop <= 40) {
              maybeLoadOlderInMinimap();
            }
          }, 120);
        }
      }
    };

    // Instant hover tracking over minimap & hover bridge
    nav.addEventListener('pointerenter', () => {
      shell.pointerInMinimap = true;
      clearTimeout(shell.popupHideTimer);
    });
    nav.addEventListener('pointerleave', () => {
      shell.pointerInMinimap = false;
      schedulePopupClose();
    });
    bridge.addEventListener('pointerenter', () => {
      shell.pointerInBridge = true;
      clearTimeout(shell.popupHideTimer);
    });
    bridge.addEventListener('pointerleave', () => {
      shell.pointerInBridge = false;
      schedulePopupClose();
    });
    track.addEventListener('pointermove', (ev) => {
      if (shell.pointerInLiveChat || shell.pointerInBridge) return;
      const slot = ev.target instanceof Element ? ev.target.closest('.insta-qol-mc-slot') : null;
      const mid = slot?.getAttribute('data-mc-mid') || null;
      openLivePreviewAt(mid, ev.clientY);
    });
    track.addEventListener('pointerenter', (ev) => {
      shell.pointerInMinimap = true;
      const slot = ev.target instanceof Element ? ev.target.closest('.insta-qol-mc-slot') : null;
      const mid = slot?.getAttribute('data-mc-mid') || null;
      openLivePreviewAt(mid, ev.clientY);
    });

    track.addEventListener('scroll', () => {
      if (shell.popupOpen) updateConnector();
      if (track.scrollTop <= 120 && shell.hasMoreAbove && !shell.isLoadingMore) {
        maybeLoadOlderInMinimap();
      }
    }, { passive: true });
    track.addEventListener('wheel', (ev) => {
      if (shell.pendingScrollRaf !== null) {
        cancelAnimationFrame(shell.pendingScrollRaf);
        shell.pendingScrollRaf = null;
      }
      if (ev.deltaY < 0 && track.scrollTop <= 120 && shell.hasMoreAbove && !shell.isLoadingMore) {
        maybeLoadOlderInMinimap();
      }
    }, { passive: true });

    chatMinimapShell = shell;
    return shell;
  }

  function applyMinimapActiveState(shell, targetRef, instantScroll = false, skipScroll = false) {
    if (!shell || !shell.mediaEntries.length) return;
    let nextIdx = -1;
    if (targetRef) {
      if (targetRef.msgId) {
        nextIdx = shell.mediaEntries.findIndex((m) => m.msgId === targetRef.msgId);
      }
      if (nextIdx === -1 && targetRef.shortCode) {
        for (let i = shell.mediaEntries.length - 1; i >= 0; i--) {
          if (shell.mediaEntries[i].shortCode === targetRef.shortCode) {
            nextIdx = i;
            break;
          }
        }
      }
    }

    shell.activeMediaIdx = nextIdx;
    let activeSlotEl = null;
    for (let i = 0; i < shell.mediaEntries.length; i++) {
      const m = shell.mediaEntries[i];
      const isCur = i === nextIdx;
      m.slotEl.classList.toggle('is-active', isCur);
      if (isCur) activeSlotEl = m.slotEl;
    }

    if (activeSlotEl && !skipScroll) {
      if (shell.pendingScrollRaf !== null) cancelAnimationFrame(shell.pendingScrollRaf);
      shell.pendingScrollRaf = requestAnimationFrame(() => {
        shell.pendingScrollRaf = null;
        if (!activeSlotEl.isConnected) return;
        try {
          activeSlotEl.scrollIntoView({ block: 'center', behavior: instantScroll ? 'instant' : 'smooth' });
        } catch {}
      });
    }
  }

  function updateChatMinimap(dialog, ctx, forceInstantScroll = false, preserveScroll = false) {
    if (!dialog || !ctx) return;
    const shell = ensureChatMinimap();
    const freshCtx = findChatModalContext(dialog) || ctx;
    shell.lastDialog = dialog;
    shell.lastCtx = freshCtx;
    if (freshCtx.scroller) shell.attachLiveChat(freshCtx.scroller);

    const listParent = findChatRowListContainer(freshCtx.scroller, freshCtx.boundaryFiber);
    if (!listParent) return;

    const runtime = extractXmaRuntime(freshCtx.xmaFiber);
    const { items: mediaItems, bProps } = collectThreadXmasFromRelay(
      freshCtx.scroller,
      runtime.relayEnv,
      freshCtx.boundaryFiber
    );
    shell.hasMoreAbove = !!bProps?.hasMoreAbove;

    const mediaByMsgId = new Map();
    for (let m = 0; m < mediaItems.length; m++) {
      if (mediaItems[m].msgId) mediaByMsgId.set(mediaItems[m].msgId, { item: mediaItems[m], mediaIdx: m });
    }

    const curMediaIdx = findRelayItemIndex(mediaItems, {
      msgId: freshCtx.msgId,
      shortCode: freshCtx.shortCode,
      ts: freshCtx.timestampMs,
    });
    const activeRef = curMediaIdx !== -1
      ? mediaItems[curMediaIdx]
      : { msgId: freshCtx.msgId, shortCode: freshCtx.shortCode };

    const switchedChat = shell.scrollerRef && shell.scrollerRef !== freshCtx.scroller;
    const wasEmpty = shell.slotsByMsgId.size === 0 || switchedChat;
    if (switchedChat) {
      shell.closeLivePreview();
      shell.io?.disconnect();
      shell.inner.textContent = '';
      shell.slotsByMsgId.clear();
      shell.mediaEntries = [];
    }
    shell.scrollerRef = freshCtx.scroller;

    const source = runtime.relayEnv?.getStore?.()?.getSource?.();
    const viewer = safeRequire('PolarisViewer');
    const viewerId = viewer?.id ? String(viewer.id) : null;
    const isMsgOutgoing = (refId) => {
      if (!source || !refId || !viewerId) return false;
      const rec = source.get(refId);
      const sender = rec?.sender?.__ref ? source.get(rec.sender.__ref) : null;
      return sender?.igid != null && String(sender.igid) === viewerId;
    };

    const prevScrollHeight = shell.track.scrollHeight;
    const prevScrollTop = shell.track.scrollTop;
    const prevActive = shell.activeMediaIdx !== -1 ? shell.mediaEntries[shell.activeMediaIdx] : null;
    const activeChanged = !prevActive || (
      (activeRef?.msgId && prevActive.msgId !== activeRef.msgId) ||
      (!activeRef?.msgId && activeRef?.shortCode && prevActive.shortCode !== activeRef.shortCode)
    );

    const realChildren = listParent.children;
    const trackTop = shell.track.getBoundingClientRect().top;
    let prevSlotEl = null;
    let addedAboveView = false;
    let addedCount = 0;

    const buildSlot = (realRow, meta) => {
      const slotEl = document.createElement('div');
      slotEl.className = 'insta-qol-mc-slot';
      slotEl.setAttribute('data-mc-mid', meta.msgId);
      if (isMsgOutgoing(meta.refId)) slotEl.classList.add('is-out');

      const dehydrated = isRowDehydrated(realRow);
      let hydrated = false;
      if (!dehydrated && realRow.innerHTML.length > 80) {
        slotEl.appendChild(cloneRowForMinimap(realRow));
        hydrated = true;
      } else {
        const ph = document.createElement('div');
        ph.className = 'insta-qol-mc-placeholder';
        const rh = Math.round(realRow.getBoundingClientRect().height);
        if (rh > 20) ph.style.minHeight = `${rh}px`;
        slotEl.appendChild(ph);
      }

      const info = {
        slotEl,
        realRow,
        hydrated,
        htmlLen: hydrated ? realRow.innerHTML.length : 0,
        msgId: meta.msgId,
        shortCode: null,
        relayItem: null,
        mediaIdx: -1,
      };

      const mediaMatch = mediaByMsgId.get(meta.msgId);
      if (mediaMatch) {
        info.relayItem = mediaMatch.item;
        info.shortCode = mediaMatch.item.shortCode;
        info.mediaIdx = mediaMatch.mediaIdx;
        slotEl.classList.add('is-media');
        slotEl.addEventListener('click', (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          if (shell.activeMediaIdx === info.mediaIdx) return;
          const jumpDir = shell.activeMediaIdx !== -1 && info.mediaIdx < shell.activeMediaIdx ? 'older' : 'newer';
          shell.closeLivePreview();
          navigateChatMedia(jumpDir, info.relayItem);
        });
      }

      shell.slotsByMsgId.set(meta.msgId, info);
      if (!hydrated) shell.io.observe(slotEl);
      return slotEl;
    };

    for (let i = 0; i < realChildren.length; i++) {
      const realRow = realChildren[i];
      const meta = getRowMessageMeta(realRow);
      if (!meta) continue;
      const rh = realRow.getBoundingClientRect().height;
      const dehydrated = isRowDehydrated(realRow);
      if (rh < 2 && !dehydrated) continue;

      const existing = shell.slotsByMsgId.get(meta.msgId);
      if (existing) {
        existing.realRow = realRow;
        const mm = mediaByMsgId.get(meta.msgId);
        if (mm) {
          existing.mediaIdx = mm.mediaIdx;
          existing.relayItem = mm.item;
          existing.shortCode = mm.item.shortCode;
        }
        if (!existing.hydrated && !dehydrated) {
          shell.io.unobserve(existing.slotEl);
          existing.hydrated = true;
          if (rh < 4 || realRow.innerHTML.length <= 80) {
            existing.slotEl.remove();
          } else {
            existing.slotEl.textContent = '';
            existing.slotEl.appendChild(cloneRowForMinimap(realRow));
            existing.htmlLen = realRow.innerHTML.length;
          }
        } else if (existing.hydrated && !dehydrated && realRow.innerHTML.length > 80) {
          // Keep minimap clone in sync if reactions/images/content updated in the live chat
          const liveLen = realRow.innerHTML.length;
          if (Math.abs(liveLen - (existing.htmlLen || 0)) > 24 && existing.slotEl.isConnected) {
            existing.slotEl.textContent = '';
            existing.slotEl.appendChild(cloneRowForMinimap(realRow));
            existing.htmlLen = liveLen;
          }
        }
        if (existing.slotEl.isConnected && existing.slotEl.parentElement === shell.inner) {
          prevSlotEl = existing.slotEl;
        }
        continue;
      }

      const slotEl = buildSlot(realRow, meta);
      addedCount++;
      if (prevSlotEl && prevSlotEl.parentElement === shell.inner) {
        if (!wasEmpty && prevSlotEl.getBoundingClientRect().bottom <= trackTop + 40) {
          addedAboveView = true;
        }
        prevSlotEl.after(slotEl);
      } else {
        if (!wasEmpty) addedAboveView = true;
        shell.inner.prepend(slotEl);
      }
      prevSlotEl = slotEl;
    }

    shell.mediaEntries = [];
    for (let m = 0; m < mediaItems.length; m++) {
      const info = mediaItems[m].msgId ? shell.slotsByMsgId.get(mediaItems[m].msgId) : null;
      if (info && info.slotEl.isConnected) {
        info.mediaIdx = m;
        info.relayItem = mediaItems[m];
        shell.mediaEntries.push(info);
      }
    }

    if (shell.popupOpen) shell.updateConnector();

    const shouldKeepScroll = preserveScroll || shell.isLoadingMore || (!wasEmpty && !forceInstantScroll && !activeChanged);
    if (addedAboveView && shouldKeepScroll && prevScrollHeight > 0) {
      const delta = shell.track.scrollHeight - prevScrollHeight;
      shell.track.scrollTop = Math.max(0, prevScrollTop + delta);
      applyMinimapActiveState(shell, activeRef, false, true);
    } else if (addedCount > 0 || activeChanged || forceInstantScroll || wasEmpty) {
      applyMinimapActiveState(shell, activeRef, forceInstantScroll || wasEmpty, shouldKeepScroll);
    }
  }

  function destroyChatModalUi() {
    if (!activeChatModalUi) return;
    try { activeChatModalUi.destroy(); } catch {}
    activeChatModalUi = null;
    if (!isNavigatingChatMedia) {
      releasePinnedRow();
    }
  }

  function showNavToast(text) {
    let toast = document.querySelector('.insta-qol-nav-toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.className = 'insta-qol-nav-toast';
      document.body.appendChild(toast);
    }
    toast.textContent = text;
    toast.classList.add('is-visible');
    clearTimeout(toast.__hideTimer);
    toast.__hideTimer = setTimeout(() => {
      toast.classList.remove('is-visible');
    }, 1400);
  }

  function mountChatModalUi(dialog, ctx) {
    const article = dialog.querySelector('article');
    if (!article) return;

    const row = article.firstElementChild;
    const mediaCol = row?.children?.[0] || null;
    const sideCol = row?.children?.[1] || null;
    if (!row || !mediaCol) return;

    destroyChatModalUi();

    const quickEmojis = getQuickReactionEmojis();
    const recentEmojis = getRecentReactionEmojis();

    const bar = document.createElement('div');
    bar.className = 'insta-qol-chat-react is-floating';
    bar.setAttribute('data-insta-qol', 'chat-react');

    const left = document.createElement('div');
    left.className = 'insta-qol-chat-react-left';

    const label = document.createElement('span');
    label.className = 'insta-qol-chat-react-label';
    label.textContent = 'Chat';
    left.appendChild(label);

    const emojiButtons = new Map();
    let customActiveBtn = null;
    let optimisticMyReaction = undefined; // undefined = read from fiber; string | null = optimistic override
    let lastBadgesKey = '';

    const badges = document.createElement('div');
    badges.className = 'insta-qol-chat-react-badges';

    const popover = document.createElement('div');
    popover.className = 'insta-qol-emoji-popover';

    const refreshState = () => {
      const freshCtx = findChatModalContext(dialog) || ctx;
      const state = readReactionStateFromFiber(freshCtx.doubleTapFiber);
      if (!state) return;

      const activeEmoji = optimisticMyReaction !== undefined ? optimisticMyReaction : state.myReaction;

      for (const [em, btn] of emojiButtons.entries()) {
        btn.classList.toggle('is-active', activeEmoji === em);
      }

      // If user reacted with a non-quick emoji, display it as an active removable button
      if (activeEmoji && !emojiButtons.has(activeEmoji)) {
        if (!customActiveBtn) {
          customActiveBtn = document.createElement('button');
          customActiveBtn.type = 'button';
          customActiveBtn.className = 'insta-qol-emoji-btn is-active';
          customActiveBtn.addEventListener('click', (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            if (customActiveBtn?.dataset.emoji) triggerEmoji(customActiveBtn.dataset.emoji);
          });
          moreBtn.before(customActiveBtn);
        }
        customActiveBtn.dataset.emoji = activeEmoji;
        customActiveBtn.textContent = activeEmoji;
        customActiveBtn.title = `Remove ${activeEmoji} from chat message`;
      } else if (customActiveBtn) {
        customActiveBtn.remove();
        customActiveBtn = null;
      }

      // Show existing reactions summary on this DM message (only touch DOM when changed!)
      const counts = new Map();
      for (const r of state.parsedReactions) {
        counts.set(r.emoji, (counts.get(r.emoji) || 0) + 1);
      }
      if (optimisticMyReaction !== undefined && optimisticMyReaction !== state.myReaction) {
        if (state.myReaction) {
          const prev = (counts.get(state.myReaction) || 1) - 1;
          if (prev <= 0) counts.delete(state.myReaction);
          else counts.set(state.myReaction, prev);
        }
        if (optimisticMyReaction) {
          counts.set(optimisticMyReaction, (counts.get(optimisticMyReaction) || 0) + 1);
        }
      }
      const nextBadgesKey = Array.from(counts.entries()).map(([em, c]) => `${em}:${c}`).join('|');
      if (nextBadgesKey !== lastBadgesKey) {
        lastBadgesKey = nextBadgesKey;
        badges.replaceChildren();
        for (const [em, count] of counts.entries()) {
          const pill = document.createElement('span');
          pill.className = 'insta-qol-react-pill';
          pill.textContent = count > 1 ? `${em} ${count}` : em;
          badges.appendChild(pill);
        }
      }
    };

    const triggerEmoji = (emoji) => {
      const freshCtx = findChatModalContext(dialog) || ctx;
      const state = readReactionStateFromFiber(freshCtx.doubleTapFiber);
      if (!state || !state.canReact || typeof state.sendReaction !== 'function') {
        showNavToast('Cannot react to this chat message');
        return;
      }
      const norm = normalizeEmojiDisplay(emoji);
      const currentActive = optimisticMyReaction !== undefined ? optimisticMyReaction : state.myReaction;
      optimisticMyReaction = currentActive === norm ? null : norm;

      try {
        const cps = emojiToIgdCodePoints(norm);
        state.sendReaction(cps);
      } catch (err) {
        console.error('[Instagram QoL] Failed to send chat reaction:', err);
        optimisticMyReaction = undefined;
      }

      popover.classList.remove('is-open');
      refreshState();

      // Clear optimistic override once Relay updates the fragment snapshot
      setTimeout(() => {
        optimisticMyReaction = undefined;
        refreshState();
      }, 450);
    };

    for (const em of quickEmojis) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'insta-qol-emoji-btn';
      btn.textContent = em;
      btn.title = `React ${em} to chat message`;
      btn.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        triggerEmoji(em);
      });
      left.appendChild(btn);
      emojiButtons.set(em, btn);
    }

    const moreBtn = document.createElement('button');
    moreBtn.type = 'button';
    moreBtn.className = 'insta-qol-emoji-more';
    moreBtn.textContent = '+';
    moreBtn.title = 'More reactions';
    moreBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      popover.classList.toggle('is-open');
    });
    left.appendChild(moreBtn);

    // Populate popover with user's recent IG emojis + curated extras (deduplicated)
    const poolSet = new Set();
    for (const em of [...recentEmojis, ...EXTRA_EMOJIS]) {
      if (!em || poolSet.has(em)) continue;
      poolSet.add(em);
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'insta-qol-emoji-btn';
      b.textContent = em;
      b.title = `React ${em} to chat message`;
      b.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        triggerEmoji(em);
      });
      popover.appendChild(b);
      if (poolSet.size >= 28) break;
    }

    bar.append(left, badges, popover);
    for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click', 'dblclick']) {
      bar.addEventListener(type, stopNativePropagation);
    }

    // Close emoji popover when clicking elsewhere
    const onDocClickClosePopover = (ev) => {
      if (!bar.contains(ev.target)) popover.classList.remove('is-open');
    };
    document.addEventListener('click', onDocClickClosePopover, true);

    dialog.setAttribute('data-insta-qol-chat-modal', '1');
    mediaCol.setAttribute('data-insta-qol-media-col', '1');
    if (sideCol) sideCol.setAttribute('data-insta-qol-side-col', '1');

    // Sender indicator pill ("Sent by You" / "Sent by Them" / "Sent by <Name>" in group chats)
    let senderPill = null;
    if (ctx.senderInfo?.label) {
      senderPill = document.createElement('div');
      senderPill.className = `insta-qol-sender-pill${ctx.senderInfo.isOutgoing ? ' is-you' : ''}`;
      senderPill.setAttribute('data-insta-qol', 'sender-pill');
      senderPill.title = ctx.senderInfo.tooltip || ctx.senderInfo.label;

      const dot = document.createElement('span');
      dot.className = 'insta-qol-sender-dot';
      const txt = document.createElement('span');
      txt.className = 'insta-qol-sender-text';
      txt.textContent = ctx.senderInfo.label;
      senderPill.append(dot, txt);
      for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click', 'dblclick']) {
        senderPill.addEventListener(type, stopNativePropagation);
      }
    }

    // Unified right-edge rail outside the popup:
    //   1) Sender pill ("Sent by You" / "Sent by Them" / group member name)
    //   2) Chat quick reaction bar
    //   3) Reel/Post Like button (syncs with & toggles Instagram's native post Like button)
    //   4) Comment icon button (expand/collapse caption & comments)
    //   5) Share button (triggers Instagram's native Share dialog)
    // Always stays outside the popup in one consistent place whether comments are open or closed!
    const toggleAnchor = document.createElement('div');
    toggleAnchor.className = 'insta-qol-side-toggle-anchor';
    toggleAnchor.setAttribute('data-insta-qol', 'side-toggle-anchor');

    const sideRail = document.createElement('div');
    sideRail.className = 'insta-qol-side-rail';

    const sideControls = document.createElement('div');
    sideControls.className = 'insta-qol-side-controls';

    if (senderPill) sideRail.appendChild(senderPill);
    sideControls.appendChild(bar);

    const findNativeLikeButton = () => {
      const svgs = dialog.querySelectorAll('section svg[aria-label="Like"], section svg[aria-label="Unlike"]');
      for (let i = 0; i < svgs.length; i++) {
        const svg = svgs[i];
        if (svg.closest('[data-insta-qol]') || svg.closest('ul')) continue;
        const btn = svg.closest('button, [role="button"]');
        if (btn) return { btn, liked: svg.getAttribute('aria-label') === 'Unlike' };
      }
      const allSvgs = dialog.querySelectorAll('svg[aria-label="Like"], svg[aria-label="Unlike"]');
      for (let i = 0; i < allSvgs.length; i++) {
        const svg = allSvgs[i];
        if (svg.closest('[data-insta-qol]') || svg.closest('ul')) continue;
        if (Number(svg.getAttribute('width') || 0) >= 20) {
          const btn = svg.closest('button, [role="button"]');
          if (btn) return { btn, liked: svg.getAttribute('aria-label') === 'Unlike' };
        }
      }
      return null;
    };

    const likeBtn = document.createElement('button');
    likeBtn.type = 'button';
    likeBtn.className = 'insta-qol-side-toggle';
    likeBtn.setAttribute('data-insta-qol', 'side-like');
    let lastLikedState = null;
    const syncLikeUi = (overrideLiked = null) => {
      const nativeInfo = findNativeLikeButton();
      const liked = overrideLiked !== null ? !!overrideLiked : !!nativeInfo?.liked;
      if (liked === lastLikedState) return;
      lastLikedState = liked;
      likeBtn.innerHTML = liked ? SVG_HEART_FILLED : SVG_HEART_OUTLINE;
      likeBtn.classList.toggle('is-liked', liked);
      likeBtn.title = liked ? 'Unlike' : 'Like';
      likeBtn.setAttribute('aria-label', likeBtn.title);
      likeBtn.setAttribute('aria-pressed', liked ? 'true' : 'false');
    };
    likeBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      popover.classList.remove('is-open');
      const nativeInfo = findNativeLikeButton();
      if (nativeInfo?.btn) {
        syncLikeUi(!nativeInfo.liked);
        nativeInfo.btn.click();
        setTimeout(() => syncLikeUi(), 180);
        setTimeout(() => syncLikeUi(), 500);
      } else {
        showNavToast('Like unavailable for this post');
      }
    });
    for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'dblclick']) {
      likeBtn.addEventListener(type, stopNativePropagation);
    }
    sideControls.appendChild(likeBtn);

    let toggleBtn = null;
    let lastCommentsOpenState = null;
    const syncToggleUi = (commentsOpen) => {
      const open = !!commentsOpen;
      if (toggleBtn && open !== lastCommentsOpenState) {
        lastCommentsOpenState = open;
        toggleBtn.innerHTML = open ? SVG_COMMENT_FILLED : SVG_COMMENT_OUTLINE;
        toggleBtn.classList.toggle('is-active', open);
        toggleBtn.title = open ? 'Hide caption & comments' : 'Show caption & comments';
        toggleBtn.setAttribute('aria-label', toggleBtn.title);
        toggleBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      }
    };

    if (sideCol) {
      toggleBtn = document.createElement('button');
      toggleBtn.type = 'button';
      toggleBtn.className = 'insta-qol-side-toggle';
      toggleBtn.addEventListener('click', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        popover.classList.remove('is-open');
        const nextOpen = !getSavedCommentsOpen();
        setSavedCommentsOpen(nextOpen, true);
        syncToggleUi(nextOpen);
      });
      for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'dblclick']) {
        toggleBtn.addEventListener(type, stopNativePropagation);
      }
      sideControls.appendChild(toggleBtn);
    }

    const findNativeShareButton = () => {
      const labeled = dialog.querySelector('svg[aria-label="Share Post"], svg[aria-label="Share"]');
      if (labeled) {
        const b = labeled.closest('button, [role="button"]');
        if (b && !b.closest('[data-insta-qol]')) return b;
      }
      const candidates = dialog.querySelectorAll('button, [role="button"]');
      for (let i = 0; i < candidates.length; i++) {
        const el = candidates[i];
        if (el.closest('[data-insta-qol]')) continue;
        const fk = getReactPropKey(el, '__reactFiber$');
        if (!fk) continue;
        for (let f = el[fk], d = 0; d < 8 && f; d++, f = f.return) {
          const nm = getFiberName(f);
          if (nm.includes('PolarisPostFastShareButton') || nm.includes('PolarisShareButton')) {
            return el;
          }
        }
      }
      return null;
    };

    const shareBtn = document.createElement('button');
    shareBtn.type = 'button';
    shareBtn.className = 'insta-qol-side-toggle';
    shareBtn.setAttribute('data-insta-qol', 'side-share');
    shareBtn.title = 'Share';
    shareBtn.setAttribute('aria-label', 'Share');
    shareBtn.innerHTML = SVG_SHARE_NATIVE;
    shareBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      popover.classList.remove('is-open');
      const nativeShare = findNativeShareButton();
      if (nativeShare) {
        nativeShare.click();
      } else {
        showNavToast('Share unavailable for this post');
      }
    });
    for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'dblclick']) {
      shareBtn.addEventListener(type, stopNativePropagation);
    }
    sideControls.appendChild(shareBtn);

    sideRail.appendChild(sideControls);
    toggleAnchor.appendChild(sideRail);
    row.appendChild(toggleAnchor);

    const refreshAllState = () => {
      refreshState();
      syncLikeUi();
    };

    syncCommentsCollapseClass(true);
    syncToggleUi(getSavedCommentsOpen());
    refreshAllState();

    // Update persistent right-edge VS Code-style Chat Minimap (never unrenders between reel transitions!)
    updateChatMinimap(dialog, ctx, !chatMinimapShell, false);

    activeChatModalUi = {
      dialog,
      scroller: ctx.scroller,
      bar,
      refreshState: refreshAllState,
      refreshMinimap: () => updateChatMinimap(dialog, ctx, false, true),
      destroy: () => {
        document.removeEventListener('click', onDocClickClosePopover, true);
        bar.remove();
        senderPill?.remove();
        toggleAnchor.remove();
        mediaCol.removeAttribute('data-insta-qol-media-col');
        sideCol?.removeAttribute('data-insta-qol-side-col');
        dialog.removeAttribute('data-insta-qol-chat-modal');
      },
    };
    if (ctx.scroller) {
      lastChatModalScroller = ctx.scroller;
      // Pin the open modal's own row via IGDVisibilityAware.setIsPinned(true) so scrolling the
      // live chat preview far away from the active reel can NEVER unmount the open modal!
      if (!activePinnedUnpin && ctx.originBtn) {
        let rowEl = ctx.originBtn;
        while (rowEl && rowEl !== ctx.scroller) {
          if (getRowMessageMeta(rowEl)) {
            activePinnedUnpin = pinRowForHydration(rowEl);
            break;
          }
          rowEl = rowEl.parentElement;
        }
      }
      syncVisibleChatRows(ctx.scroller);
    }
    pauseBackgroundFeedVideos();
  }

  function scanChatModalUi() {
    const dialog = findChatMediaDialog();
    if (!dialog || !dialog.isConnected) {
      destroyChatModalUi();
      if (!isNavigatingChatMedia) {
        destroyChatMinimap();
        releasePinnedRow();
        syncCommentsCollapseClass(false);
        if (lastChatModalScroller) {
          const sc = lastChatModalScroller;
          syncVisibleChatRows(sc);
          setTimeout(() => syncVisibleChatRows(sc), 80);
          lastChatModalScroller = null;
        }
      }
      return;
    }

    const ctx = findChatModalContext(dialog);
    if (!ctx) {
      if (activeChatModalUi && activeChatModalUi.dialog !== dialog) {
        destroyChatModalUi();
      }
      if (!isNavigatingChatMedia) {
        destroyChatMinimap();
        releasePinnedRow();
        syncCommentsCollapseClass(false);
        if (lastChatModalScroller) {
          const sc = lastChatModalScroller;
          syncVisibleChatRows(sc);
          setTimeout(() => syncVisibleChatRows(sc), 80);
          lastChatModalScroller = null;
        }
      }
      return;
    }

    syncCommentsCollapseClass(true);

    if (activeChatModalUi && activeChatModalUi.dialog === dialog && activeChatModalUi.bar.isConnected) {
      activeChatModalUi.refreshState();
      activeChatModalUi.refreshMinimap?.();
      return;
    }

    mountChatModalUi(dialog, ctx);
    scheduleAdjacentPrefetch(ctx);
  }

  // --- Preloading 2–3 Adjacent Chat Reels & Posts (GraphQL + DASH + Images + Audio) ---
  const PRELOAD_OLDER_COUNT = 3;
  const PRELOAD_NEWER_COUNT = 2;
  const PRELOAD_MAX_IMAGES = 12;
  const PRELOAD_MAX_AUDIO = 4;
  const PRELOAD_MAX_DASH = 8;

  const preloadedImages = new Map(); // url -> HTMLImageElement (LRU)
  const preloadedAudios = new Map(); // url -> HTMLAudioElement (LRU)
  const preloadedCoverUrls = new Map(); // shortCode -> full-res cover URL
  const preloadedPostMeta = new Map(); // shortCode -> { src, width, height, isVideo, username }
  const preloadedDashIds = []; // FIFO of cleanIds we added to CometDASHPrefetchCacheManager
  const inFlightPreloads = new Set(); // cleanIds currently preloading
  let prefetchTimer = null;
  let prefetchStaggerTimers = [];
  let prefetchGeneration = 0;
  let lastBgLoadMoreTs = 0;
  let bgLoadMorePagesForMsg = { msgId: null, pages: 0 };

  function clearPrefetchTimers() {
    clearTimeout(prefetchTimer);
    prefetchTimer = null;
    for (const id of prefetchStaggerTimers) clearTimeout(id);
    prefetchStaggerTimers = [];
  }

  function extractXmaRuntime(xmaFiber) {
    if (!xmaFiber) return { store: null, relayEnv: null, prefetchFn: null };
    let store = null;
    let relayEnv = null;
    let prefetchFn = null;
    const candidates = [xmaFiber, xmaFiber.alternate].filter(Boolean);
    for (const fib of candidates) {
      const mc = fib.updateQueue?.memoCache?.data;
      if (!Array.isArray(mc)) continue;
      for (let i = 0; i < mc.length; i++) {
        const slot = mc[i];
        if (!Array.isArray(slot)) continue;
        for (let j = 0; j < slot.length; j++) {
          const item = slot[j];
          if (!item) continue;
          if (!store && typeof item === 'object' && typeof item.getState === 'function' && typeof item.dispatch === 'function') {
            store = item;
          }
          if (!relayEnv && typeof item === 'object' && typeof item.getStore === 'function') {
            relayEnv = item;
          }
          if (
            !prefetchFn &&
            Array.isArray(item) &&
            item.length === 5 &&
            typeof item[1] === 'function' &&
            typeof item[2] === 'function' &&
            typeof item[3] === 'function'
          ) {
            prefetchFn = item[3];
          }
        }
      }
      if (store && relayEnv && prefetchFn) break;
    }
    return { store, relayEnv, prefetchFn };
  }

  function findLiveBoundaryProps(scroller, fallbackFiber) {
    const pickBest = (fib) => {
      if (!fib) return null;
      const a = fib.memoizedProps || null;
      const b = fib.alternate?.memoizedProps || null;
      const aLen = Array.isArray(a?.elements) ? a.elements.length : -1;
      const bLen = Array.isArray(b?.elements) ? b.elements.length : -1;
      return bLen > aLen ? b : a;
    };

    if (scroller) {
      const sample = scroller.querySelector('div[role="button"]') || scroller.firstElementChild;
      if (sample) {
        const fk = getReactPropKey(sample, '__reactFiber$');
        if (fk) {
          let f = sample[fk];
          for (let i = 0; i < 100 && f; i++, f = f.return) {
            if (getFiberName(f).includes('IGDMessageListBoundaryScrollTriggers')) {
              return pickBest(f);
            }
          }
        }
      }
    }
    return pickBest(fallbackFiber);
  }

  function collectThreadXmasFromRelay(scroller, relayEnv, fallbackBoundaryFiber) {
    const source = relayEnv?.getStore?.()?.getSource?.();
    const bProps = findLiveBoundaryProps(scroller, fallbackBoundaryFiber);
    const elements = bProps?.elements;
    if (!source || !Array.isArray(elements) || !elements.length) {
      return { items: [], bProps };
    }

    // ONLY inspect the message's own `content` (NEVER `replied_to_message`!),
    // otherwise text replies quoting an older reel create phantom duplicate entries!
    const findXmaInContent = (rec, depth = 0, seen = new Set()) => {
      if (!rec || typeof rec !== 'object' || depth > 4) return null;
      if (rec.__id) {
        if (seen.has(rec.__id)) return null;
        seen.add(rec.__id);
      }
      const tn = typeof rec.__typename === 'string' ? rec.__typename : '';
      if (tn.includes('XMA') || ('target_id' in rec && 'target_url' in rec)) {
        if (rec.is_quoted === true) return null;
        const url = rec.target_url || rec.action_url || rec.cta_url;
        if (typeof url === 'string') {
          const m = url.match(/instagram\.com\/(?:p|reel|reels)\/([A-Za-z0-9_-]+)/);
          if (m?.[1]) {
            const rawId = rec.target_id || rec.media_id || shortcodeToMediaId(m[1]);
            if (rawId) {
              return {
                shortCode: m[1],
                targetId: String(rawId).split('_')[0],
                isReel: /\/reel/.test(url),
              };
            }
          }
        }
      }
      for (const [k, v] of Object.entries(rec)) {
        if (k === 'replied_to_message' || k === 'reply' || !v || typeof v !== 'object') continue;
        if (v.__ref) {
          const hit = findXmaInContent(source.get(v.__ref), depth + 1, seen);
          if (hit) return hit;
        } else if (Array.isArray(v.__refs)) {
          for (let j = 0; j < v.__refs.length; j++) {
            const hit = findXmaInContent(source.get(v.__refs[j]), depth + 1, seen);
            if (hit) return hit;
          }
        }
      }
      return null;
    };

    const items = [];
    for (let i = 0; i < elements.length; i++) {
      const ref = elements[i]?.currentMessage;
      const rec = ref?.__id ? source.get(ref.__id) : (ref?.__ref ? source.get(ref.__ref) : null);
      if (!rec || !rec.content?.__ref) continue;
      const contentRec = source.get(rec.content.__ref);
      const hit = findXmaInContent(contentRec);
      if (hit) {
        items.push({
          idx: i,
          msgRefId: ref?.__id || ref?.__ref || null,
          msgId: typeof rec.id === 'string' ? rec.id : null,
          ts: rec.timestamp_ms != null ? Number(rec.timestamp_ms) : null,
          shortCode: hit.shortCode,
          targetId: hit.targetId,
          isReel: hit.isReel,
        });
      }
    }
    return { items, bProps };
  }

  function findRelayItemIndex(items, ref) {
    if (!items.length || !ref) return -1;
    if (ref.msgId) {
      const byId = items.findIndex((x) => x.msgId === ref.msgId);
      if (byId !== -1) return byId;
    }
    if (ref.shortCode) {
      // If the same reel was shared multiple times, prefer matching timestamp
      if (ref.ts != null) {
        const byScTs = items.findIndex((x) => x.shortCode === ref.shortCode && x.ts != null && Math.abs(x.ts - Number(ref.ts)) < 5000);
        if (byScTs !== -1) return byScTs;
      }
      for (let i = items.length - 1; i >= 0; i--) {
        if (items[i].shortCode === ref.shortCode) return i;
      }
    }
    return -1;
  }

  function parseDashManifestForPrefetch(manifestXml) {
    if (!manifestXml || typeof manifestXml !== 'string') return [];
    let doc;
    try {
      doc = new DOMParser().parseFromString(manifestXml, 'application/xml');
    } catch {
      return [];
    }
    const parseRange = (str) => {
      if (!str) return null;
      const m = str.match(/^(\d+)-(\d+)$/);
      return m ? { start: Number(m[1]), end: Number(m[2]) } : null;
    };
    const reps = [];
    const nodes = doc.querySelectorAll('Representation');
    for (let i = 0; i < nodes.length; i++) {
      const r = nodes[i];
      const baseURL = r.querySelector('BaseURL')?.textContent?.trim();
      if (!baseURL) continue;
      const sb = r.querySelector('SegmentBase');
      const init = r.querySelector('Initialization');
      const segments = [
        parseRange(init?.getAttribute('range')),
        parseRange(sb?.getAttribute('indexRange')),
        parseRange(sb?.getAttribute('FBFirstSegmentRange') || sb?.getAttribute('FBPrefetchSegmentRange')),
      ].filter(Boolean);
      if (!segments.length) continue;
      reps.push({
        representationID: r.getAttribute('id') || '',
        mimeType: r.getAttribute('mimeType') || '',
        codecs: r.getAttribute('codecs') || '',
        bandwidth: Number(r.getAttribute('bandwidth') || 0),
        width: Number(r.getAttribute('width') || 0),
        height: Number(r.getAttribute('height') || 0),
        playbackResolutionMOS: r.getAttribute('FBPlaybackResolutionMos') || null,
        playbackResolutionCSVQM: r.getAttribute('FBPlaybackResolutionCsvqm') || null,
        baseURL,
        segments,
      });
    }
    return reps;
  }

  function preloadImageUrl(url) {
    if (!url || typeof url !== 'string') return;
    if (preloadedImages.has(url)) {
      const existing = preloadedImages.get(url);
      preloadedImages.delete(url);
      preloadedImages.set(url, existing);
      return;
    }
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    if (typeof img.decode === 'function') {
      img.decode().catch(() => {});
    }
    preloadedImages.set(url, img);
    while (preloadedImages.size > PRELOAD_MAX_IMAGES) {
      const oldestKey = preloadedImages.keys().next().value;
      preloadedImages.delete(oldestKey);
    }
  }

  function preloadAudioUrl(url) {
    if (!url || typeof url !== 'string') return;
    if (preloadedAudios.has(url)) {
      const existing = preloadedAudios.get(url);
      preloadedAudios.delete(url);
      preloadedAudios.set(url, existing);
      return;
    }
    const audio = document.createElement('audio');
    audio.crossOrigin = 'anonymous';
    audio.preload = 'auto';
    audio.muted = true;
    audio.src = url;
    try { audio.load(); } catch {}
    preloadedAudios.set(url, audio);
    while (preloadedAudios.size > PRELOAD_MAX_AUDIO) {
      const oldestKey = preloadedAudios.keys().next().value;
      const oldAudio = preloadedAudios.get(oldestKey);
      preloadedAudios.delete(oldestKey);
      try {
        oldAudio.pause();
        oldAudio.removeAttribute('src');
        oldAudio.load();
      } catch {}
    }
  }

  function waitForReduxPost(store, selectors, shortCode, cleanId, timeoutMs = 4000) {
    if (!store || !selectors) return Promise.resolve(null);
    const readPost = () => {
      try {
        const st = store.getState();
        const post = selectors.getPostOrNullById?.(st, cleanId);
        if (post && (post.src || post.videoUrl || post.dashInfo || post.sidecarChildren)) {
          return post;
        }
      } catch {}
      return null;
    };
    const immediate = readPost();
    if (immediate) return Promise.resolve(immediate);

    return new Promise((resolve) => {
      let done = false;
      let unsub = null;
      const finish = (val) => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        if (typeof unsub === 'function') {
          try { unsub(); } catch {}
        }
        resolve(val);
      };
      const timer = setTimeout(() => finish(readPost()), timeoutMs);
      try {
        unsub = store.subscribe(() => {
          const post = readPost();
          if (post) finish(post);
        });
      } catch {
        finish(readPost());
      }
    });
  }

  function warmDashSegmentsForPost(cleanId, post, activeKeepSet) {
    const xml = post?.dashInfo?.video_dash_manifest;
    if (!xml) return;
    const dashMgr = safeRequire('CometDASHPrefetchCacheManager');
    if (!dashMgr || typeof dashMgr.fetch !== 'function') return;

    try {
      const existing = dashMgr.get?.(cleanId);
      if (existing?.$1 && existing.$1.size > 0) return; // Already hot in Oz cache

      const reps = parseDashManifestForPrefetch(xml);
      if (!reps.length) return;
      dashMgr.fetch(cleanId, reps);

      const idx = preloadedDashIds.indexOf(cleanId);
      if (idx !== -1) preloadedDashIds.splice(idx, 1);
      preloadedDashIds.push(cleanId);

      // Evict oldest DASH entries outside the active preload window to keep memory lean
      while (preloadedDashIds.length > PRELOAD_MAX_DASH) {
        const evictIdx = preloadedDashIds.findIndex((id) => !activeKeepSet.has(id));
        if (evictIdx === -1) break;
        const evictId = preloadedDashIds.splice(evictIdx, 1)[0];
        try {
          if (typeof dashMgr.releaseUsingNextgendash === 'function') {
            dashMgr.releaseUsingNextgendash(evictId);
          } else {
            const ent = dashMgr.get?.(evictId);
            ent?.clear?.();
            dashMgr.$1?.delete?.(evictId);
          }
        } catch {}
      }
    } catch {}
  }

  async function preloadSinglePopup(item, runtime, activeKeepSet, gen) {
    if (!item?.shortCode || !item?.targetId) return;
    const cleanId = String(item.targetId).split('_')[0];
    if (inFlightPreloads.has(cleanId)) return;
    inFlightPreloads.add(cleanId);

    try {
      const { store, prefetchFn } = runtime;
      const selectors = safeRequire('polarisPostSelectors');

      // 1. Trigger Instagram's GraphQL post + initial comments query into Redux
      const alreadyFetched = !!(store && selectors?.getIsPostDataFetched?.(store.getState(), item.shortCode));
      if (!alreadyFetched && prefetchFn) {
        try { prefetchFn(item.shortCode, cleanId); } catch {}
      }

      // 2. Pre-warm photo/carousel post music metadata & audio bytes in parallel
      if (!item.isReel) {
        fetchPostAudioInfo(cleanId)
          .then((track) => {
            if (track?.url) preloadAudioUrl(track.url);
          })
          .catch(() => {});
      }

      // 3. Once post metadata lands in Redux, pre-warm full-res cover, carousel images & Oz DASH segments
      const post = await waitForReduxPost(store, selectors, item.shortCode, cleanId, 4500);
      if (!post || gen !== prefetchGeneration) return;

      if (post.src) {
        preloadedCoverUrls.set(item.shortCode, post.src);
        preloadImageUrl(post.src);
      }
      preloadedPostMeta.set(item.shortCode, {
        src: post.src || null,
        width: post.dimensions?.width || null,
        height: post.dimensions?.height || null,
        isVideo: !!post.isVideo,
        username: post.owner?.username || null,
      });

      if (Array.isArray(post.sidecarChildren) && post.sidecarChildren.length && store && selectors?.getPostOrNullById) {
        const st = store.getState();
        for (let i = 0; i < Math.min(2, post.sidecarChildren.length); i++) {
          const child = selectors.getPostOrNullById(st, String(post.sidecarChildren[i]).split('_')[0]);
          if (child?.src) preloadImageUrl(child.src);
        }
      }

      if (post.dashInfo?.video_dash_manifest) {
        warmDashSegmentsForPost(cleanId, post, activeKeepSet);
      } else if (!post.isVideo && item.isReel) {
        // Rare edge case where a reel link resolved to a photo post
        fetchPostAudioInfo(cleanId)
          .then((track) => {
            if (track?.url) preloadAudioUrl(track.url);
          })
          .catch(() => {});
      }
    } finally {
      inFlightPreloads.delete(cleanId);
    }
  }

  async function loadOneOlderChatPage(scroller, fallbackBoundaryFiber, timeoutMs = 3500) {
    const bp = findLiveBoundaryProps(scroller, fallbackBoundaryFiber) || findBoundaryPropsFromScroller(scroller);
    if (!bp?.hasMoreAbove) return false;
    const prevLen = Array.isArray(bp.elements) ? bp.elements.length : 0;
    if (!bp.isLoadingAbove && typeof bp.onLoadMoreAboveExternal === 'function') {
      try { bp.onLoadMoreAboveExternal(); } catch {}
    }
    const start = performance.now();
    while (performance.now() - start < timeoutMs) {
      await new Promise((r) => setTimeout(r, 45));
      const cur = findLiveBoundaryProps(scroller, fallbackBoundaryFiber) || findBoundaryPropsFromScroller(scroller);
      if (!cur) return false;
      const curLen = Array.isArray(cur.elements) ? cur.elements.length : 0;
      if (curLen > prevLen && !cur.isLoadingAbove) return true;
      if (!cur.hasMoreAbove && !cur.isLoadingAbove) return curLen > prevLen;
    }
    const endBp = findLiveBoundaryProps(scroller, fallbackBoundaryFiber) || findBoundaryPropsFromScroller(scroller);
    return (endBp?.elements?.length || 0) > prevLen;
  }

  function syncVisibleChatRows(scroller) {
    if (!scroller || !scroller.isConnected) return 0;
    const sr = scroller.getBoundingClientRect();
    if (sr.height < 40) return 0;

    // When a modal ([role="dialog"]) is open, Instagram's HiddenSubtreePassiveContext sets
    // hiddenOrBackgrounded=true, causing IGDVisibilityAware's IntersectionObserver callback
    // to drop updates while scrolling — and queued idle callbacks from brief modal transitions
    // can also leave a row stuck with opacity: 1 + isHidden: true (0px height, empty innerHTML).
    // Re-sync any IGDVisibilityAware row inside the visible viewport that is hidden OR collapsed!
    let fixed = 0;
    const divs = scroller.querySelectorAll('div[style*="opacity"]');
    for (let i = 0; i < divs.length; i++) {
      const d = divs[i];
      if (d.style.opacity !== '0' && d.childElementCount > 0) continue;
      const r = d.getBoundingClientRect();
      // Collapsed 0px-height rows still have full chat width (r.width > 20); only skip display:none (width < 2)
      if (r.width < 2 || r.bottom < sr.top - 220 || r.top > sr.bottom + 220) continue;
      if (dispatchVisibilityAwareShow(d, false)) fixed++;
    }
    return fixed;
  }

  let activePinnedUnpin = null;
  let lastChatModalScroller = null;

  function releasePinnedRow() {
    if (typeof activePinnedUnpin === 'function') {
      try { activePinnedUnpin(); } catch {}
      activePinnedUnpin = null;
    }
  }

  function findVisibilityPinSetter(rowEl) {
    if (!rowEl) return null;
    const fk = getReactPropKey(rowEl, '__reactFiber$');
    if (!fk) return null;
    const visited = new Set();
    let setter = null;
    const walk = (fib, depth = 0) => {
      if (!fib || depth > 10 || setter || visited.has(fib)) return;
      visited.add(fib);
      const nm = getFiberName(fib);
      if (nm.includes('IGDVisibilityAware')) {
        const candidates = [fib, fib.alternate].filter(Boolean);
        for (const cf of candidates) {
          const mc = cf.updateQueue?.memoCache?.data;
          if (!Array.isArray(mc)) continue;
          for (let i = 0; i < mc.length; i++) {
            const slot = mc[i];
            if (!Array.isArray(slot)) continue;
            for (let j = 0; j < slot.length; j++) {
              const item = slot[j];
              if (item && typeof item === 'object' && typeof item.setIsPinned === 'function') {
                setter = item.setIsPinned;
                return;
              }
            }
          }
        }
      }
      walk(fib.child, depth + 1);
      if (depth > 0 && depth < 5) walk(fib.sibling, depth);
    };
    walk(rowEl[fk]);
    return setter;
  }

  function pinRowForHydration(rowEl) {
    const setIsPinned = findVisibilityPinSetter(rowEl);
    if (!setIsPinned) return null;
    try { setIsPinned(true); } catch { return null; }
    return () => {
      try { setIsPinned(false); } catch {}
    };
  }

  function findMessageRowElement(scroller, msgRefId, msgId, fallbackBoundaryFiber) {
    if (!scroller || (!msgRefId && !msgId)) return null;
    const targetRef = msgRefId || (msgId ? `SlideMessage:${msgId}` : null);

    const checkRowEl = (rowEl) => {
      const fk = getReactPropKey(rowEl, '__reactFiber$');
      if (!fk) return false;
      let f = rowEl[fk];
      for (let d = 0; d < 4 && f; d++, f = f.return) {
        if (getFiberName(f).includes('IGDMessageListRowOffMsys')) {
          const refId = f.memoizedProps?.currentMessageRef?.__id || null;
          if (refId && (refId === targetRef || (msgId && refId.endsWith(msgId)))) {
            return true;
          }
          return false;
        }
      }
      return false;
    };

    // 1. Fast path: find the row list container via any mounted row child or boundaryFiber
    let listParent = null;
    const sampleBtn = scroller.querySelector('div[role="button"]') || scroller.firstElementChild;
    if (sampleBtn) {
      let el = sampleBtn;
      while (el && el !== scroller) {
        const fk = getReactPropKey(el, '__reactFiber$');
        if (fk) {
          let f = el[fk];
          for (let d = 0; d < 4 && f; d++, f = f.return) {
            if (getFiberName(f).includes('IGDMessageListRowOffMsys')) {
              listParent = el.parentElement;
              break;
            }
          }
        }
        if (listParent) break;
        el = el.parentElement;
      }
    }

    if (!listParent && fallbackBoundaryFiber) {
      let f = fallbackBoundaryFiber.child;
      for (let d = 0; d < 25 && f; d++, f = f.child) {
        if (f.stateNode instanceof Element && f.stateNode.children.length >= 2) {
          if (checkRowEl(f.stateNode.children[0]) || checkRowEl(f.stateNode.children[1])) {
            listParent = f.stateNode;
            break;
          }
        }
      }
    }

    if (listParent) {
      const children = listParent.children;
      for (let i = 0; i < children.length; i++) {
        if (checkRowEl(children[i])) return children[i];
      }
    }

    // 2. Fallback: scan multi-child containers inside scroller
    const divs = scroller.querySelectorAll('div');
    for (let i = 0; i < divs.length; i++) {
      if (divs[i].children.length >= 5) {
        const kids = divs[i].children;
        for (let j = 0; j < kids.length; j++) {
          if (checkRowEl(kids[j])) return kids[j];
        }
      }
    }
    return null;
  }

  function findXmaCardInsideRow(rowEl, scroller) {
    if (!rowEl) return null;
    const btns = rowEl.querySelectorAll('div[role="button"]');
    const scrollTop = scroller ? scroller.scrollTop : 0;
    for (let i = 0; i < btns.length; i++) {
      const btn = btns[i];
      const rect = btn.getBoundingClientRect();
      if (rect.width < 40 || rect.height < 40 || btn.closest('[hidden]')) continue;
      const fk = getReactPropKey(btn, '__reactFiber$');
      if (!fk) continue;
      let f = btn[fk];
      let xmaProps = null;
      let doubleTapFiber = null;
      for (let d = 0; d < 32 && f; d++, f = f.return) {
        const n = getFiberName(f);
        if (!xmaProps && n.includes('IGDMessageListXMAPressableDesktopOffMsys')) xmaProps = f.memoizedProps;
        if (!doubleTapFiber && n.includes('IGDDoubleTappableMessageContainerOffMsys')) {
          doubleTapFiber = f;
          break;
        }
      }
      if (xmaProps?.shortCode && xmaProps?.targetId) {
        return {
          btn,
          msgId: getMessageIdFromDoubleTapFiber(doubleTapFiber),
          shortCode: xmaProps.shortCode,
          targetId: xmaProps.targetId,
          isReel: !!xmaProps.isReel,
          ts: xmaProps.sharedInThread?.timestampMs ?? null,
          contentY: rect.top + scrollTop,
        };
      }
    }
    return null;
  }

  function scheduleAdjacentPrefetch(ctx, delayMs = 20) {
    if (!ctx?.scroller) return;
    clearPrefetchTimers();
    const gen = ++prefetchGeneration;

    prefetchTimer = setTimeout(() => {
      if (gen !== prefetchGeneration) return;
      // Don't drop prefetch if slide animation is still finishing — reschedule cleanly!
      if (isNavigatingChatMedia) {
        scheduleAdjacentPrefetch(ctx, 90);
        return;
      }

      const activeDialog = findChatMediaDialog();
      if (!activeDialog) return;
      const freshCtx = findChatModalContext(activeDialog) || ctx;
      const runtime = extractXmaRuntime(freshCtx.xmaFiber);

      const { items: relayItems, bProps } = collectThreadXmasFromRelay(
        freshCtx.scroller,
        runtime.relayEnv,
        freshCtx.boundaryFiber
      );

      let olderTargets = [];
      let newerTargets = [];
      const curIdx = findRelayItemIndex(relayItems, {
        msgId: freshCtx.msgId,
        shortCode: freshCtx.shortCode,
        ts: freshCtx.timestampMs,
      });

      if (curIdx !== -1) {
        for (let k = 1; k <= PRELOAD_OLDER_COUNT && curIdx - k >= 0; k++) {
          olderTargets.push(relayItems[curIdx - k]);
        }
        for (let k = 1; k <= PRELOAD_NEWER_COUNT && curIdx + k < relayItems.length; k++) {
          newerTargets.push(relayItems[curIdx + k]);
        }

        // Proactively load older chat pages in the background — even across heavy text stretches
        // (up to 8 pages if 0 older reels are loaded yet, or 4 pages to fill the 3-ahead window).
        const msgKey = freshCtx.msgId || freshCtx.shortCode;
        if (bgLoadMorePagesForMsg.msgId !== msgKey) {
          bgLoadMorePagesForMsg = { msgId: msgKey, pages: 0 };
        }
        const maxBgPages = olderTargets.length === 0 ? 8 : 4;
        const now = performance.now();
        if (
          olderTargets.length < PRELOAD_OLDER_COUNT &&
          bProps?.hasMoreAbove &&
          !bProps?.isLoadingAbove &&
          typeof bProps.onLoadMoreAboveExternal === 'function' &&
          bgLoadMorePagesForMsg.pages < maxBgPages &&
          now - lastBgLoadMoreTs > 300
        ) {
          lastBgLoadMoreTs = now;
          bgLoadMorePagesForMsg.pages++;
          loadOneOlderChatPage(freshCtx.scroller, freshCtx.boundaryFiber, 3000)
            .then((loaded) => {
              if (loaded && gen === prefetchGeneration && findChatMediaDialog()) {
                scheduleAdjacentPrefetch(freshCtx, 30);
              }
            })
            .catch(() => {});
        }
      } else {
        // Fallback to mounted DOM cards if Relay store lookup wasn't available
        const cards = collectMountedXmaCards(freshCtx.scroller);
        const currentRef = {
          originBtn: freshCtx.originBtn,
          msgId: freshCtx.msgId,
          ts: freshCtx.timestampMs,
          shortCode: freshCtx.shortCode,
          contentY: freshCtx.contentY,
        };
        const o1 = pickAdjacentCard(cards, currentRef, 'older');
        const n1 = pickAdjacentCard(cards, currentRef, 'newer');
        if (o1) olderTargets.push(o1);
        if (n1) newerTargets.push(n1);
      }

      // Priority order: immediate neighbors first, then 2nd and 3rd ahead
      const ordered = [];
      const seenIds = new Set();
      const pushUnique = (item) => {
        if (!item?.shortCode || !item?.targetId) return;
        const cid = String(item.targetId).split('_')[0];
        if (seenIds.has(cid)) return;
        seenIds.add(cid);
        ordered.push(item);
      };
      pushUnique(olderTargets[0]);
      pushUnique(newerTargets[0]);
      pushUnique(olderTargets[1]);
      pushUnique(olderTargets[2]);
      pushUnique(newerTargets[1]);

      const activeKeepSet = new Set(seenIds);
      if (freshCtx.targetId) activeKeepSet.add(String(freshCtx.targetId).split('_')[0]);

      // Start immediate neighbors right away; stagger 2nd/3rd ahead slightly so current reel plays smoothly
      ordered.forEach((item, idx) => {
        const stagger = idx < 2 ? 0 : (idx - 1) * 110;
        if (stagger === 0) {
          preloadSinglePopup(item, runtime, activeKeepSet, gen);
        } else {
          const tid = setTimeout(() => {
            if (gen === prefetchGeneration) {
              preloadSinglePopup(item, runtime, activeKeepSet, gen);
            }
          }, stagger);
          prefetchStaggerTimers.push(tid);
        }
      });
    }, delayMs);
  }

  // --- Scrollable Chat Media Navigation ---
  let isNavigatingChatMedia = false;
  let lastChatNavTime = 0;

  function collectMountedXmaCards(scroller) {
    if (!scroller) return [];
    const cards = [];
    const btns = scroller.querySelectorAll('div[role="button"]');
    const scrollTop = scroller.scrollTop;
    for (let i = 0; i < btns.length; i++) {
      const btn = btns[i];
      // Skip hidden/virtualized off-screen nodes (LegacyHidden/CometHidden have 0x0 rects
      // with top === 0, which would corrupt contentY ordering!)
      const rect = btn.getBoundingClientRect();
      if (rect.width < 40 || rect.height < 40) continue;
      if (btn.closest('[hidden]')) continue;

      const fk = getReactPropKey(btn, '__reactFiber$');
      if (!fk) continue;
      let f = btn[fk];
      let xmaProps = null;
      let doubleTapFiber = null;
      let xmaMsgRefId = null;
      let rowMsgRefId = null;
      let isQuotedPreview = false;
      for (let d = 0; d < 72 && f; d++, f = f.return) {
        const n = getFiberName(f);
        if (!xmaProps && n.includes('IGDMessageListXMAPressableDesktopOffMsys')) {
          xmaProps = f.memoizedProps;
        }
        if (!doubleTapFiber && n.includes('IGDDoubleTappableMessageContainerOffMsys')) {
          doubleTapFiber = f;
        }
        if (!isQuotedPreview && /Quoted|RepliedToMessage|MessageReply/i.test(n)) {
          isQuotedPreview = true;
        }
        if (!xmaMsgRefId && (n.includes('IGDMessageListXMAMessageOffMsys') || n.includes('IGDMessageListPortraitXMAOffMsys') || n.includes('IGDMessageListStandardXMAOffMsys'))) {
          xmaMsgRefId = f.memoizedProps?.slideMessageRef?.__id || null;
        }
        if (n.includes('IGDMessageListRowOffMsys')) {
          rowMsgRefId = f.memoizedProps?.currentMessageRef?.__id || null;
          break;
        }
      }
      // Skip quoted reply thumbnails inside text messages (where XMA message ID != row message ID)
      if (isQuotedPreview || (xmaMsgRefId && rowMsgRefId && xmaMsgRefId !== rowMsgRefId)) {
        continue;
      }
      if (xmaProps?.shortCode && xmaProps?.targetId) {
        cards.push({
          btn,
          msgId: getMessageIdFromDoubleTapFiber(doubleTapFiber),
          shortCode: xmaProps.shortCode,
          targetId: xmaProps.targetId,
          isReel: !!xmaProps.isReel,
          ts: xmaProps.sharedInThread?.timestampMs ?? null,
          contentY: rect.top + scrollTop,
        });
      }
    }
    return cards;
  }

  function pickAdjacentCard(cards, current, dir) {
    const filtered = cards.filter((c) => {
      if (current.originBtn && c.btn === current.originBtn) return false;
      if (current.msgId && c.msgId && c.msgId === current.msgId) return false;
      if (current.contentY != null && Math.abs(c.contentY - current.contentY) < 20 && c.shortCode === current.shortCode) {
        return false;
      }
      return true;
    });

    // Use scroll-invariant contentY (works uniformly for both Reels and Photo/Carousel posts)
    if (current.contentY != null) {
      if (dir === 'older') {
        const older = filtered.filter((c) => c.contentY < current.contentY - 15);
        older.sort((a, b) => b.contentY - a.contentY); // closest older above
        if (older.length) return older[0];
      } else {
        const newer = filtered.filter((c) => c.contentY > current.contentY + 15);
        newer.sort((a, b) => a.contentY - b.contentY); // closest newer below
        if (newer.length) return newer[0];
      }
    }

    // Fallback to timestampMs if contentY wasn't available
    if (current.ts != null) {
      const withTs = filtered.filter((c) => c.ts != null);
      if (dir === 'older') {
        const older = withTs.filter((c) => c.ts < current.ts);
        older.sort((a, b) => b.ts - a.ts);
        if (older.length) return older[0];
      } else {
        const newer = withTs.filter((c) => c.ts > current.ts);
        newer.sort((a, b) => a.ts - b.ts);
        if (newer.length) return newer[0];
      }
    }
    return null;
  }

  function findBoundaryPropsFromScroller(scroller) {
    if (!scroller) return null;
    // Any mounted message button inside scroller walks up to IGDMessageListBoundaryScrollTriggers
    const sample = scroller.querySelector('div[role="button"]') || scroller.firstElementChild;
    if (!sample) return null;
    const fk = getReactPropKey(sample, '__reactFiber$');
    if (!fk) return null;
    let f = sample[fk];
    for (let i = 0; i < 90 && f; i++, f = f.return) {
      if (getFiberName(f).includes('IGDMessageListBoundaryScrollTriggers')) {
        return f.memoizedProps || null;
      }
    }
    return null;
  }

  async function waitUntil(pred, timeoutMs = 1200, intervalMs = 35) {
    const first = pred();
    if (first) return first;
    const start = performance.now();
    while (performance.now() - start < timeoutMs) {
      await new Promise((r) => setTimeout(r, intervalMs));
      const val = pred();
      if (val) return val;
    }
    return pred();
  }

  function waitForDomCondition(pred, timeoutMs = 1200) {
    const immediate = pred();
    if (immediate) return Promise.resolve(immediate);
    return new Promise((resolve) => {
      let done = false;
      let mo = null;
      let timer = null;
      let poll = null;
      const finish = (val) => {
        if (done) return;
        done = true;
        if (mo) mo.disconnect();
        clearTimeout(timer);
        clearInterval(poll);
        resolve(val);
      };
      const check = () => {
        const v = pred();
        if (v) finish(v);
      };
      mo = new MutationObserver(check);
      mo.observe(document.body || document.documentElement, { childList: true, subtree: true });
      // Fallback poll catches non-DOM predicates (like location.pathname popstate)
      poll = setInterval(check, 16);
      timer = setTimeout(() => finish(pred()), timeoutMs);
    });
  }

  function triggerBounceAnimation(dialog, dir) {
    const target = dialog?.querySelector('article') || dialog;
    if (!target) return;
    const cls = dir === 'older' ? 'insta-qol-anim-bounce-older' : 'insta-qol-anim-bounce-newer';
    target.classList.remove('insta-qol-anim-bounce-older', 'insta-qol-anim-bounce-newer');
    void target.offsetWidth;
    target.classList.add(cls);
    setTimeout(() => target.classList.remove(cls), 300);
  }

  function createArticleGhost(article) {
    if (!article) return null;
    const rect = article.getBoundingClientRect();
    if (rect.width < 100 || rect.height < 100) return null;

    const liveVideos = Array.from(article.querySelectorAll('video'));
    const clone = article.cloneNode(true);

    // Strip audio elements from ghost so nothing double-plays
    clone.querySelectorAll('audio').forEach((a) => a.remove());

    // Paint each live <video>'s exact current frame onto a matching <canvas>
    // so the sliding outgoing card stays crisp and never turns blank/black!
    const cloneVideos = Array.from(clone.querySelectorAll('video'));
    for (let i = 0; i < cloneVideos.length; i++) {
      const lv = liveVideos[i];
      const cv = cloneVideos[i];
      if (!lv) { cv.remove(); continue; }
      const vr = lv.getBoundingClientRect();
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(vr.width));
      canvas.height = Math.max(1, Math.round(vr.height));
      canvas.className = cv.className;
      canvas.style.cssText = cv.style.cssText;
      canvas.style.width = `${vr.width}px`;
      canvas.style.height = `${vr.height}px`;
      canvas.style.display = 'block';
      canvas.style.objectFit = getComputedStyle(lv).objectFit || 'cover';
      try {
        const ctx2d = canvas.getContext('2d');
        if (ctx2d && lv.videoWidth > 0 && lv.videoHeight > 0) {
          // Match object-fit cover/contain cleanly
          const scaleX = canvas.width / lv.videoWidth;
          const scaleY = canvas.height / lv.videoHeight;
          const fit = getComputedStyle(lv).objectFit;
          const scale = fit === 'contain' ? Math.min(scaleX, scaleY) : Math.max(scaleX, scaleY);
          const dw = lv.videoWidth * scale;
          const dh = lv.videoHeight * scale;
          const dx = (canvas.width - dw) / 2;
          const dy = (canvas.height - dh) / 2;
          ctx2d.fillStyle = '#000';
          ctx2d.fillRect(0, 0, canvas.width, canvas.height);
          ctx2d.drawImage(lv, dx, dy, dw, dh);
        }
      } catch {}
      cv.replaceWith(canvas);
    }

    const stage = document.createElement('div');
    stage.className = 'insta-qol-ghost-stage';
    clone.classList.add('insta-qol-ghost-card');
    clone.style.left = `${rect.left}px`;
    clone.style.top = `${rect.top}px`;
    clone.style.width = `${rect.width}px`;
    clone.style.height = `${rect.height}px`;
    stage.appendChild(clone);
    document.body.appendChild(stage);
    return { stage, card: clone, rect };
  }

  function createIncomingPreviewCard(stage, outRect, coverUrl, meta, isReel) {
    if (!stage || !outRect || !coverUrl) return null;

    const commentsOpen = getSavedCommentsOpen();
    const rowH = outRect.height;
    const rowW = outRect.width;
    const aspect = (meta?.width && meta?.height)
      ? (meta.width / meta.height)
      : (isReel ? (9 / 16) : 1);

    const availW = Math.max(280, rowW - (commentsOpen ? 500 : 0));
    const mediaW = Math.min(availW, rowH * aspect);
    const mediaH = Math.min(rowH, mediaW / aspect);

    const wrap = document.createElement('div');
    wrap.className = 'insta-qol-ghost-card';
    wrap.style.left = `${outRect.left}px`;
    wrap.style.top = `${outRect.top}px`;
    wrap.style.width = `${rowW}px`;
    wrap.style.height = `${rowH}px`;
    wrap.style.display = 'flex';
    wrap.style.flexDirection = 'row';
    wrap.style.justifyContent = 'center';
    wrap.style.alignItems = 'center';

    const mediaBox = document.createElement('div');
    mediaBox.style.width = `${mediaW}px`;
    mediaBox.style.height = `${mediaH}px`;
    mediaBox.style.flex = `0 0 ${mediaW}px`;
    mediaBox.style.background = '#000';
    mediaBox.style.overflow = 'hidden';
    mediaBox.style.borderRadius = commentsOpen ? '16px 0 0 16px' : '16px';
    mediaBox.style.display = 'flex';
    mediaBox.style.alignItems = 'center';
    mediaBox.style.justifyContent = 'center';

    const img = document.createElement('img');
    img.src = coverUrl;
    img.decoding = 'sync';
    img.style.width = '100%';
    img.style.height = '100%';
    img.style.objectFit = 'cover';
    img.style.display = 'block';
    mediaBox.appendChild(img);
    wrap.appendChild(mediaBox);

    if (commentsOpen) {
      const sideBox = document.createElement('div');
      sideBox.style.width = '500px';
      sideBox.style.height = `${rowH}px`;
      sideBox.style.flex = '0 0 500px';
      sideBox.style.background = '#000';
      sideBox.style.borderLeft = '1px solid rgba(255, 255, 255, 0.12)';
      sideBox.style.borderRadius = '0 16px 16px 0';
      sideBox.style.boxSizing = 'border-box';
      if (meta?.username) {
        const hdr = document.createElement('div');
        hdr.style.cssText = 'height:60px;padding:0 16px;display:flex;align-items:center;border-bottom:1px solid rgba(255,255,255,0.12);color:#f5f5f5;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;font-size:14px;font-weight:600;';
        hdr.textContent = meta.username;
        sideBox.appendChild(hdr);
      }
      wrap.appendChild(sideBox);
    }

    stage.appendChild(wrap);
    return wrap;
  }

  function createIncomingLoaderCard(stage, outRect, mediaRect, labelText) {
    if (!stage || !outRect) return null;

    const commentsOpen = getSavedCommentsOpen();
    const rowH = outRect.height;
    const rowW = outRect.width;
    const availW = Math.max(280, rowW - (commentsOpen ? 500 : 0));
    const defaultW = mediaRect?.width >= 200 ? Math.min(availW, mediaRect.width) : Math.min(availW, rowH * (9 / 16));
    const defaultH = mediaRect?.height >= 200 ? Math.min(rowH, mediaRect.height) : rowH;

    const wrap = document.createElement('div');
    wrap.className = 'insta-qol-ghost-card';
    wrap.style.left = `${outRect.left}px`;
    wrap.style.top = `${outRect.top}px`;
    wrap.style.width = `${rowW}px`;
    wrap.style.height = `${rowH}px`;
    wrap.style.display = 'flex';
    wrap.style.flexDirection = 'row';
    wrap.style.justifyContent = 'center';
    wrap.style.alignItems = 'center';

    const mediaBox = document.createElement('div');
    mediaBox.className = 'insta-qol-loader-box';
    mediaBox.style.width = `${defaultW}px`;
    mediaBox.style.height = `${defaultH}px`;
    mediaBox.style.flex = `0 0 ${defaultW}px`;
    mediaBox.style.borderRadius = commentsOpen ? '16px 0 0 16px' : '16px';

    const ring = document.createElement('div');
    ring.className = 'insta-qol-loader-ring';
    const label = document.createElement('div');
    label.className = 'insta-qol-loader-text';
    label.textContent = labelText || 'Loading…';
    mediaBox.append(ring, label);
    wrap.appendChild(mediaBox);

    if (commentsOpen) {
      const sideBox = document.createElement('div');
      sideBox.style.width = '500px';
      sideBox.style.height = `${rowH}px`;
      sideBox.style.flex = '0 0 500px';
      sideBox.style.background = '#000';
      sideBox.style.borderLeft = '1px solid rgba(255, 255, 255, 0.12)';
      sideBox.style.borderRadius = '0 16px 16px 0';
      sideBox.style.boxSizing = 'border-box';
      wrap.appendChild(sideBox);
    }

    stage.appendChild(wrap);
    return wrap;
  }

  async function openCardAndVerify(scroller, card) {
    if (!card) return null;
    let btn = card.btn;
    if (!btn || !btn.isConnected || btn.getBoundingClientRect().height < 40) {
      const fresh = collectMountedXmaCards(scroller).find(
        (c) => (card.msgId && c.msgId === card.msgId) ||
          (card.shortCode && c.shortCode === card.shortCode && (card.contentY == null || Math.abs(c.contentY - card.contentY) < 60))
      );
      btn = fresh?.btn || null;
    }
    if (!btn || !btn.isConnected) return null;

    // Only scroll into view if the card is off-screen — avoids an extra 35ms layout wait on mounted cards!
    const br = btn.getBoundingClientRect();
    const sr = scroller.getBoundingClientRect();
    const inView = br.bottom > sr.top + 10 && br.top < sr.bottom - 10;
    if (!inView) {
      try { btn.scrollIntoView({ block: 'center', behavior: 'instant' }); } catch {}
      await new Promise((r) => setTimeout(r, 20));
      if (!btn.isConnected || btn.getBoundingClientRect().height < 40) {
        const fresh = collectMountedXmaCards(scroller).find(
          (c) => (card.msgId && c.msgId === card.msgId) || c.shortCode === card.shortCode
        );
        btn = fresh?.btn || null;
      }
      if (!btn || !btn.isConnected) return null;
    }

    btn.click();
    const dlg = await waitForDomCondition(() => {
      const a = document.querySelector('[role="dialog"] article');
      return a ? a.closest('[role="dialog"]') : null;
    }, 1500);
    return dlg;
  }

  function findModalPortalRoot(dialog) {
    if (!dialog) return null;
    let root = dialog;
    while (root.parentElement && root.parentElement !== document.body && getComputedStyle(root).zIndex !== '3') {
      root = root.parentElement;
    }
    return root;
  }

  function findModalCloseButton(dialog) {
    // 1. Prefer the Close button inside this modal's own portal root so we NEVER accidentally
    //    click the floating mini-chat's Close button (which sits lower down on the page)!
    const root = findModalPortalRoot(dialog);
    if (root) {
      const inRoot = root.querySelector('[aria-label="Close"]')?.closest?.('[role="button"], button');
      if (inRoot) return inRoot;
    }
    // 2. Fallback: pick the top-most visible Close button (modal X sits near top-right, top < 80px)
    const all = Array.from(document.querySelectorAll('[aria-label="Close"]'))
      .map((el) => el.closest?.('[role="button"], button'))
      .filter((b) => b && b.isConnected && b.getBoundingClientRect().width > 0);
    all.sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top);
    return all[0] || null;
  }

  function getInstagramBackdropColor(dialog) {
    if (!dialog) return 'rgba(12, 16, 20, 0.7)';
    const root = findModalPortalRoot(dialog) || dialog;
    const divs = root.querySelectorAll('div');
    for (let i = 0; i < divs.length; i++) {
      const el = divs[i];
      const cs = getComputedStyle(el);
      if (cs.backgroundColor === 'rgba(0, 0, 0, 0)') continue;
      const r = el.getBoundingClientRect();
      if (r.width >= window.innerWidth - 40 && r.height >= window.innerHeight - 40) {
        return cs.backgroundColor;
      }
    }
    return 'rgba(12, 16, 20, 0.7)';
  }

  async function waitForModalMediaReady(dialog, timeoutMs = 45) {
    if (!dialog) return;
    const isReady = () => {
      const vid = dialog.querySelector('article video');
      if (vid) return vid.readyState >= 2 && vid.videoWidth > 0;
      const imgs = dialog.querySelectorAll('article img');
      for (let i = 0; i < imgs.length; i++) {
        const img = imgs[i];
        const r = img.getBoundingClientRect();
        if (r.width >= 200 && r.height >= 200 && img.complete && img.naturalWidth > 0) return true;
      }
      return false;
    };
    if (isReady()) return;
    const start = performance.now();
    while (performance.now() - start < timeoutMs) {
      await new Promise((r) => requestAnimationFrame(r));
      if (isReady()) return;
    }
  }

  async function navigateChatMedia(dir, explicitRelayTarget = null) {
    const now = performance.now();
    if (isNavigatingChatMedia || now - lastChatNavTime < 60) return;

    const dialog = findChatMediaDialog();
    const ctx = findChatModalContext(dialog);
    if (!ctx || !ctx.scroller) return;

    const { scroller, originBtn, msgId, timestampMs: currentTs, shortCode: currentShortCode, contentY } = ctx;
    const currentRef = { originBtn, msgId, ts: currentTs, shortCode: currentShortCode, contentY };

    // Resolve the exact target from Relay (includes unmounted virtualized cards!) BEFORE closing
    const runtime = extractXmaRuntime(ctx.xmaFiber);
    const { items: relayItems, bProps: liveBProps } = collectThreadXmasFromRelay(scroller, runtime.relayEnv, ctx.boundaryFiber);
    const curRelayIdx = findRelayItemIndex(relayItems, currentRef);
    const relayTarget = explicitRelayTarget || (curRelayIdx !== -1
      ? (dir === 'older' ? (relayItems[curRelayIdx - 1] || null) : (relayItems[curRelayIdx + 1] || null))
      : null);

    const mountedCards = collectMountedXmaCards(scroller);
    const matchRelayInMounted = (cards) => {
      if (!relayTarget) return null;
      return cards.find(
        (c) => (relayTarget.msgId && c.msgId === relayTarget.msgId) ||
          (relayTarget.shortCode && c.shortCode === relayTarget.shortCode && c.btn !== originBtn)
      ) || null;
    };

    // When Relay already knows the exact next reel/post, NEVER fall back to pickAdjacentCard
    // (which would skip dehydrated intermediate rows and grab a wrong card!).
    const preMountedTarget = relayTarget
      ? matchRelayInMounted(mountedCards)
      : pickAdjacentCard(mountedCards, currentRef, dir);

    // Fast boundary checks in BOTH directions — bounce cleanly in place without closing!
    if (dir === 'newer' && !preMountedTarget && !relayTarget && scroller.scrollTop >= -5) {
      const bProps = liveBProps || findBoundaryPropsFromScroller(scroller);
      if (!bProps?.hasMoreBelow) {
        lastChatNavTime = now;
        triggerBounceAnimation(dialog, dir);
        showNavToast('Latest reel/post in this chat');
        return;
      }
    }
    if (dir === 'older' && !preMountedTarget && !relayTarget && curRelayIdx !== -1) {
      const bProps = liveBProps || findBoundaryPropsFromScroller(scroller);
      if (bProps && !bProps.hasMoreAbove) {
        lastChatNavTime = now;
        triggerBounceAnimation(dialog, dir);
        showNavToast('No older reels/posts in this chat');
        return;
      }
    }

    isNavigatingChatMedia = true;
    lastChatNavTime = now;
    pauseBackgroundFeedVideos();

    const savedScrollTop = scroller.scrollTop;
    const outArticle = dialog.querySelector('article');
    const slideMs = 240;
    const slideEasing = 'cubic-bezier(0.22, 1, 0.36, 1)';
    const outTravel = dir === 'older' ? '104vh' : '-104vh';
    const inStart = dir === 'older' ? '-104vh' : '104vh';

    // Check if we already have preloaded metadata/cover for the known target -> enables 0ms INSTANT slide!
    const knownTarget = relayTarget || preMountedTarget;
    if (knownTarget && chatMinimapShell) {
      applyMinimapActiveState(chatMinimapShell, knownTarget, false, false);
    }
    let targetMeta = knownTarget?.shortCode ? (preloadedPostMeta.get(knownTarget.shortCode) || null) : null;
    if (!targetMeta && knownTarget?.targetId && runtime.store) {
      try {
        const selectors = safeRequire('polarisPostSelectors');
        const cleanTid = String(knownTarget.targetId).split('_')[0];
        const post = selectors?.getPostOrNullById?.(runtime.store.getState(), cleanTid);
        if (post?.src) {
          targetMeta = {
            src: post.src,
            width: post.dimensions?.width || null,
            height: post.dimensions?.height || null,
            isVideo: !!post.isVideo,
            username: post.owner?.username || null,
          };
          preloadedPostMeta.set(knownTarget.shortCode, targetMeta);
          preloadedCoverUrls.set(knownTarget.shortCode, post.src);
        }
      } catch {}
    }
    const instantCoverUrl = targetMeta?.src ||
      (knownTarget?.shortCode ? preloadedCoverUrls.get(knownTarget.shortCode) : null) ||
      preMountedTarget?.btn?.querySelector?.('img')?.src ||
      null;

    // 1. Zero-overlap backdrop guard: stays hidden while Instagram's own modal backdrop is
    //    mounted, turns on ONLY during the exact milliseconds no [role="dialog"] is in DOM,
    //    and turns off the exact microtask the new [role="dialog"] mounts.
    const steadyBackdrop = document.createElement('div');
    steadyBackdrop.className = 'insta-qol-steady-backdrop';
    steadyBackdrop.style.background = getInstagramBackdropColor(dialog);
    document.body.appendChild(steadyBackdrop);

    const syncBackdrop = () => {
      const hasDlg = !!document.querySelector('[role="dialog"] article');
      steadyBackdrop.style.display = hasDlg ? 'none' : 'block';
    };
    const backdropMo = new MutationObserver(syncBackdrop);
    backdropMo.observe(document.body, { childList: true, subtree: true });

    // 2. Capture pixel-identical Ghost A (with live video frame painted to canvas) inside
    //    a viewport-clipped fixed stage.
    const outMediaRect = outArticle?.querySelector('[data-insta-qol-media-col="1"]')?.getBoundingClientRect() || null;
    const ghostObj = createArticleGhost(outArticle);
    if (ghostObj && outArticle) {
      outArticle.style.visibility = 'hidden';
    }

    // 3. ALWAYS launch the 0ms slide immediately:
    //    - If target is known & preloaded -> slide in crisp full-res Preview B!
    //    - If still searching older pages / not yet preloaded -> slide in a sleek Loader Card
    //      so the user gets immediate motion + clear spinner feedback while it loads!
    const previewCard = (ghostObj && knownTarget && instantCoverUrl)
      ? createIncomingPreviewCard(ghostObj.stage, ghostObj.rect, instantCoverUrl, targetMeta, !!knownTarget.isReel)
      : (ghostObj
          ? createIncomingLoaderCard(
              ghostObj.stage,
              ghostObj.rect,
              outMediaRect,
              knownTarget ? 'Loading…' : (dir === 'older' ? 'Finding older reel…' : 'Loading…')
            )
          : null);

    const hideIncomingStyle = document.createElement('style');
    hideIncomingStyle.id = 'insta-qol-hide-incoming';
    hideIncomingStyle.textContent = `
      [role="dialog"] article { opacity: 0 !important; pointer-events: none !important; }
      [role="dialog"] div:has(article) { overflow: hidden !important; }
    `;

    const parkStyle = document.createElement('style');
    parkStyle.id = 'insta-qol-park-incoming';
    parkStyle.textContent = `
      [role="dialog"] > * { transform: translate3d(0, ${inStart}, 0) !important; }
      [role="dialog"] div:has(article) { overflow: hidden !important; }
    `;

    const clipStyle = document.createElement('style');
    clipStyle.id = 'insta-qol-clip-dialog';
    clipStyle.textContent = `[role="dialog"] div:has(article) { overflow: hidden !important; }`;
    (document.head || document.documentElement).appendChild(clipStyle);

    let instantSlidePromise = null;
    if (previewCard && ghostObj) {
      // Hide real incoming <article> until both the 0ms slide AND Real Modal B are ready to swap seamlessly
      (document.head || document.documentElement).appendChild(hideIncomingStyle);
      previewCard.style.transform = `translate3d(0, ${inStart}, 0)`;
      const inAnim = previewCard.animate(
        [
          { transform: `translate3d(0, ${inStart}, 0)` },
          { transform: 'translate3d(0, 0, 0)' },
        ],
        { duration: slideMs, easing: slideEasing, fill: 'forwards' }
      );
      ghostObj.card.animate(
        [
          { transform: 'translate3d(0, 0, 0)' },
          { transform: `translate3d(0, ${outTravel}, 0)` },
        ],
        { duration: slideMs, easing: slideEasing, fill: 'forwards' }
      );
      instantSlidePromise = Promise.race([
        inAnim.finished.catch(() => {}),
        new Promise((r) => setTimeout(r, slideMs + 30)),
      ]);
    }

    try {
      let target = preMountedTarget;
      let resolvedRelayTarget = relayTarget;
      let pendingUnpin = null;

      const matchTargetInCards = (cards, rTarget) => {
        if (!rTarget) return null;
        return cards.find(
          (c) => (rTarget.msgId && c.msgId === rTarget.msgId) ||
            (rTarget.shortCode && c.shortCode === rTarget.shortCode && c.btn !== originBtn)
        ) || null;
      };

      const hydrateRowAndFindCard = async (rTarget) => {
        if (!rTarget) return null;
        const rowEl = findMessageRowElement(scroller, rTarget.msgRefId, rTarget.msgId, ctx.boundaryFiber);
        if (!rowEl) return null;

        // Force-hydrate dehydrated IGDVisibilityAware rows (height: 0) via Instagram's own setIsPinned(true)!
        const unpin = pinRowForHydration(rowEl);
        try { rowEl.scrollIntoView({ block: 'center', behavior: 'instant' }); } catch {}

        // Wait microtask-fast for React to commit the hydrated XMA button inside rowEl
        const card = await waitForDomCondition(() => {
          const direct = findXmaCardInsideRow(rowEl, scroller);
          if (direct) return direct;
          return matchTargetInCards(collectMountedXmaCards(scroller), rTarget);
        }, 420);

        if (card) {
          if (pendingUnpin) {
            try { pendingUnpin(); } catch {}
          }
          pendingUnpin = unpin;
          return card;
        }
        // Not a clickable XMA (e.g. deleted / unavailable reel) — unpin cleanly
        if (unpin) {
          try { unpin(); } catch {}
        }
        return null;
      };

      // Close current modal cleanly (strictly THIS modal's X button, never the mini-chat's Close button!)
      const closeBtn = findModalCloseButton(dialog);
      if (closeBtn) closeBtn.click();
      await waitForDomCondition(
        () => !document.querySelector('[role="dialog"] article'),
        400
      );

      // Phase 1 (Heavy-message chats): if scrolling UP and no older reel is loaded in Relay yet,
      // load older pages cleanly until Relay finds the next reel/post (up to 12 pages / ~240 messages).
      if (dir === 'older' && !target && !resolvedRelayTarget && runtime.relayEnv) {
        for (let pageTry = 0; pageTry < 12; pageTry++) {
          const loaded = await loadOneOlderChatPage(scroller, ctx.boundaryFiber, 3500);
          const freshRelay = collectThreadXmasFromRelay(scroller, runtime.relayEnv, ctx.boundaryFiber);
          const freshCurIdx = findRelayItemIndex(freshRelay.items, currentRef);
          if (freshCurIdx > 0) {
            resolvedRelayTarget = freshRelay.items[freshCurIdx - 1];
            break;
          }
          if (!loaded || !freshRelay.bProps?.hasMoreAbove) break;
        }
      }

      // Phase 2: Hydrate & locate target row via IGDVisibilityAware.setIsPinned(true) + scrollIntoView!
      // If a candidate row turns out to be deleted/unavailable (no XMA button), automatically skip
      // to the next older/newer item in Relay instead of shutting off the popup!
      if (!target || !target.btn.isConnected || target.btn.getBoundingClientRect().height < 40) {
        if (resolvedRelayTarget) {
          target = await hydrateRowAndFindCard(resolvedRelayTarget);

          if (!target && runtime.relayEnv) {
            const freshRelay = collectThreadXmasFromRelay(scroller, runtime.relayEnv, ctx.boundaryFiber);
            let skipIdx = findRelayItemIndex(freshRelay.items, resolvedRelayTarget);
            for (let tries = 0; tries < 5 && !target; tries++) {
              skipIdx = dir === 'older' ? skipIdx - 1 : skipIdx + 1;
              if (skipIdx < 0 || skipIdx >= freshRelay.items.length) break;
              const nextCand = freshRelay.items[skipIdx];
              target = matchTargetInCards(collectMountedXmaCards(scroller), nextCand) ||
                await hydrateRowAndFindCard(nextCand);
              if (target) resolvedRelayTarget = nextCand;
            }
          }

          // Final fallback step scan if row wasn't found via Relay container
          if (!target) {
            const stepPx = dir === 'older' ? -440 : 440;
            for (let step = 0; step < 50; step++) {
              const prevST = scroller.scrollTop;
              scroller.scrollTop += stepPx;
              await new Promise((r) => setTimeout(r, 32));
              target = matchTargetInCards(collectMountedXmaCards(scroller), resolvedRelayTarget);
              if (target || Math.abs(scroller.scrollTop - prevST) < 1) break;
            }
          }
        } else {
          // Pure DOM fallback when Relay wasn't available
          let loadMoreTries = 0;
          const stepPx = dir === 'older' ? -440 : 440;
          for (let step = 0; step < 60; step++) {
            const prevScroll = scroller.scrollTop;
            scroller.scrollTop += stepPx;
            await new Promise((r) => setTimeout(r, 32));

            const curCards = collectMountedXmaCards(scroller);
            target = pickAdjacentCard(curCards, { ...currentRef, originBtn: null }, dir);
            if (target) break;

            if (Math.abs(scroller.scrollTop - prevScroll) < 2) {
              if (dir === 'older' && loadMoreTries < 8) {
                loadMoreTries++;
                const loaded = await loadOneOlderChatPage(scroller, ctx.boundaryFiber, 3500);
                const loadedCards = collectMountedXmaCards(scroller);
                target = pickAdjacentCard(loadedCards, { ...currentRef, originBtn: null }, dir);
                if (target || !loaded) break;
              } else {
                break;
              }
            }
          }
        }
      }

      // Pin target's row BEFORE opening so IGDVisibilityAware can NEVER dehydrate it mid-scroll/click!
      if (target && !pendingUnpin) {
        const targetRow = findMessageRowElement(
          scroller,
          resolvedRelayTarget?.msgRefId || null,
          target.msgId || resolvedRelayTarget?.msgId || null,
          ctx.boundaryFiber
        );
        if (targetRow) {
          pendingUnpin = pinRowForHydration(targetRow);
        }
      }

      // If we didn't run the 0ms parallel slide, park the incoming modal off-screen before clicking
      if (!instantSlidePromise) {
        (document.head || document.documentElement).appendChild(parkStyle);
      }

      let openedDialog = null;
      if (target) {
        const preloadedCover = preloadedCoverUrls.get(target.shortCode) || null;
        const thumbSrc = preloadedCover || target.btn?.querySelector?.('img')?.src || null;
        openedDialog = await openCardAndVerify(scroller, target);

        // Safety net: if button detached right before click, force-hydrate its row and retry once!
        if (!openedDialog && resolvedRelayTarget) {
          const retryCard = await hydrateRowAndFindCard(resolvedRelayTarget);
          if (retryCard) {
            target = retryCard;
            openedDialog = await openCardAndVerify(scroller, retryCard);
          }
        }

        if (openedDialog) {
          // Now that the new modal is open, release the PREVIOUS row's pin and keep the NEW row pinned!
          releasePinnedRow();
          if (pendingUnpin) {
            activePinnedUnpin = pendingUnpin;
            pendingUnpin = null;
          }
          if (thumbSrc) {
            const vid = openedDialog.querySelector('article video');
            if (vid && !vid.poster) vid.poster = thumbSrc;
          }
          await waitForModalMediaReady(openedDialog, 60);
          // Attach chat reaction bar & seekbar BEFORE revealing so it appears complete!
          scanVideos();
          scanPostAudio();
          scanChatModalUi();
        }
      }

      if (!openedDialog && pendingUnpin) {
        try { pendingUnpin(); } catch {}
        pendingUnpin = null;
      }

      if (openedDialog) {
        if (instantSlidePromise) {
          // Wait for the 0ms slide to finish (usually already done or < 40ms remaining!), then
          // atomically swap Preview B -> Real Modal B in ONE single animation frame!
          await instantSlidePromise;
          await new Promise((resolve) => {
            requestAnimationFrame(() => {
              hideIncomingStyle.remove();
              ghostObj?.stage?.remove();
              resolve();
            });
          });
        } else {
          const inArticle = openedDialog.querySelector('article') || openedDialog;
          inArticle.style.willChange = 'transform';

          await new Promise((resolve) => {
            requestAnimationFrame(() => {
              parkStyle.remove();
              const inAnim = inArticle.animate(
                [
                  { transform: `translate3d(0, ${inStart}, 0)` },
                  { transform: 'translate3d(0, 0, 0)' },
                ],
                { duration: slideMs, easing: slideEasing }
              );
              if (ghostObj) {
                ghostObj.card.animate(
                  [
                    { transform: 'translate3d(0, 0, 0)' },
                    { transform: `translate3d(0, ${outTravel}, 0)` },
                  ],
                  { duration: slideMs, easing: slideEasing, fill: 'forwards' }
                );
              }
              Promise.race([
                inAnim.finished.catch(() => {}),
                new Promise((r) => setTimeout(r, slideMs + 35)),
              ]).then(() => {
                inArticle.style.willChange = '';
                resolve();
              });
            });
          });
        }
      } else {
        // Reached the very end of shared reels/posts in chat — restore previous item cleanly
        // behind the stage, then slide Ghost A back in smoothly if we had slid a Loader Card in!
        scroller.scrollTop = savedScrollTop;
        await new Promise((r) => setTimeout(r, 85));
        const origRow = findMessageRowElement(scroller, null, msgId, ctx.boundaryFiber);
        const origUnpin = origRow ? pinRowForHydration(origRow) : null;
        if (origRow) {
          try { origRow.scrollIntoView({ block: 'center', behavior: 'instant' }); } catch {}
          await new Promise((r) => setTimeout(r, 40));
        }
        const orig = (origRow && findXmaCardInsideRow(origRow, scroller)) || collectMountedXmaCards(scroller).find(
          (c) => (msgId && c.msgId === msgId) || (currentTs != null && c.ts === currentTs) || c.shortCode === currentShortCode
        );
        let restored = null;
        if (orig) {
          restored = await openCardAndVerify(scroller, orig);
          if (restored && origUnpin) {
            releasePinnedRow();
            activePinnedUnpin = origUnpin;
          } else if (origUnpin) {
            try { origUnpin(); } catch {}
          }
        } else if (origUnpin) {
          try { origUnpin(); } catch {}
        }

        if (instantSlidePromise && previewCard && ghostObj) {
          await instantSlidePromise;
          const backAnim = ghostObj.card.animate(
            [
              { transform: `translate3d(0, ${outTravel}, 0)` },
              { transform: 'translate3d(0, 0, 0)' },
            ],
            { duration: 200, easing: slideEasing, fill: 'forwards' }
          );
          previewCard.animate(
            [
              { transform: 'translate3d(0, 0, 0)' },
              { transform: `translate3d(0, ${inStart}, 0)` },
            ],
            { duration: 200, easing: slideEasing, fill: 'forwards' }
          );
          await Promise.race([
            backAnim.finished.catch(() => {}),
            new Promise((r) => setTimeout(r, 230)),
          ]);
        }

        hideIncomingStyle.remove();
        parkStyle.remove();
        ghostObj?.stage?.remove();
        if (restored && !instantSlidePromise) triggerBounceAnimation(restored, dir);
        showNavToast(dir === 'older' ? 'No older reels/posts in this chat' : 'Latest reel/post in this chat');
      }
    } finally {
      hideIncomingStyle.remove();
      parkStyle.remove();
      clipStyle.remove();
      backdropMo.disconnect();
      steadyBackdrop.remove();
      ghostObj?.stage?.remove();
      lastChatNavTime = performance.now();
      isNavigatingChatMedia = false;
      const healRows = () => {
        if (chatMinimapShell?.popupOpen) chatMinimapShell.syncLiveRowsAnchored?.();
        else syncVisibleChatRows(scroller);
      };
      healRows();
      setTimeout(healRows, 90);
      setTimeout(healRows, 320);
      scheduleScan();
      // Immediately advance the 2–3 ahead preload window for the newly opened popup!
      const curDlg = findChatMediaDialog();
      const nextCtx = curDlg ? findChatModalContext(curDlg) : null;
      if (nextCtx) scheduleAdjacentPrefetch(nextCtx, 10);
    }
  }

  function isInsideScrollableDialogChild(target, dialog) {
    let el = target instanceof Element ? target : null;
    while (el && el !== dialog) {
      if (el.classList?.contains('insta-qol-emoji-popover') || el.classList?.contains('insta-qol-audio-ctrl')) {
        return true;
      }
      const cs = getComputedStyle(el);
      if (
        (cs.overflowY === 'auto' || cs.overflowY === 'scroll') &&
        el.scrollHeight > el.clientHeight + 4
      ) {
        return true;
      }
      el = el.parentElement;
    }
    return false;
  }

  function onChatPopupWheel(ev) {
    if (ev.ctrlKey || ev.metaKey) return;

    // Swallow all wheel ticks mid-transition (including the brief close->open gap) so
    // inertia / rapid wheel ticks NEVER leak through to the main Reels feed behind the popup!
    if (isNavigatingChatMedia) {
      ev.preventDefault();
      ev.stopImmediatePropagation();
      return;
    }

    const dialogs = document.querySelectorAll('[role="dialog"]');
    if (dialogs.length !== 1) return; // Yield to nested dialogs (e.g. Share / More Options)
    const dialog = dialogs[0];
    if (!findChatModalContext(dialog)) return;

    // Never hijack scrolling inside comments, emoji popover, audio volume control, chat minimap, or live chat preview
    if (ev.target instanceof Element && ev.target.closest('.insta-qol-chat-nav, [data-insta-qol-live-chat="1"]')) return;
    if (isInsideScrollableDialogChild(ev.target, dialog)) return;

    // Always block wheel from reaching the background feed (even small inertia ticks)
    ev.preventDefault();
    ev.stopImmediatePropagation();

    if (Math.abs(ev.deltaY) < 12 || Math.abs(ev.deltaX) > Math.abs(ev.deltaY)) return;

    const dir = ev.deltaY < 0 ? 'older' : 'newer';
    navigateChatMedia(dir);
  }

  function onChatPopupKeyNav(ev) {
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;

    const liveBox = chatMinimapShell?.liveChatBox;
    const activeInLive = !!(liveBox && liveBox.isConnected && liveBox.contains(document.activeElement));
    const targetInLive = !!(ev.target instanceof Element && ev.target.closest('[data-insta-qol-live-chat="1"]'));

    // Keep Escape inside the live chat preview from closing the open reel modal:
    // cancel the active reply bar first, otherwise just blur the composer.
    if (ev.key === 'Escape' && chatMinimapShell?.popupOpen && (activeInLive || targetInLive)) {
      const hasSubMenu = !!document.querySelector('[role="menu"], [role="listbox"]');
      const dlgs = document.querySelectorAll('[role="dialog"]');
      if (!hasSubMenu && dlgs.length === 1) {
        ev.preventDefault();
        ev.stopImmediatePropagation();
        const cancelBtn = Array.from(liveBox.querySelectorAll('[role="button"], button')).find((b) => {
          const aria = b.getAttribute('aria-label') || b.querySelector('svg[aria-label]')?.getAttribute('aria-label') || '';
          const r = b.getBoundingClientRect();
          const lr = liveBox.getBoundingClientRect();
          return /close|cancel/i.test(aria) && r.width > 0 && r.top > lr.top + lr.height * 0.55;
        });
        if (cancelBtn) {
          cancelBtn.click();
        } else if (document.activeElement instanceof HTMLElement) {
          document.activeElement.blur();
        }
        return;
      }
    }

    if (ev.key !== 'ArrowUp' && ev.key !== 'ArrowDown') return;
    if (isEditableElement(document.activeElement) || isEditableElement(ev.target) || activeInLive || targetInLive) return;

    if (isNavigatingChatMedia) {
      ev.preventDefault();
      ev.stopImmediatePropagation();
      return;
    }

    const dialogs = document.querySelectorAll('[role="dialog"]');
    if (dialogs.length !== 1 || !findChatModalContext(dialogs[0])) return;

    ev.preventDefault();
    ev.stopImmediatePropagation();
    navigateChatMedia(ev.key === 'ArrowUp' ? 'older' : 'newer');
  }

  function shouldSuppressBackgroundFeedVideos() {
    if (isNavigatingChatMedia) return true;
    if (activeChatModalUi && activeChatModalUi.dialog?.isConnected) return true;
    return !!findChatMediaDialog();
  }

  function pauseBackgroundFeedVideos() {
    const videos = document.querySelectorAll('video');
    for (let i = 0; i < videos.length; i++) {
      const v = videos[i];
      if (v.closest('[role="dialog"]')) continue;
      if (!v.paused) {
        try { v.pause(); } catch {}
      }
    }
  }

  function onBackgroundVideoPlay(ev) {
    const target = ev.target;
    if (!(target instanceof HTMLVideoElement)) return;
    if (target.closest('[role="dialog"]')) return;
    if (!shouldSuppressBackgroundFeedVideos()) return;
    try { target.pause(); } catch {}
  }

  function installChatPopupEnhancements() {
    window.addEventListener('wheel', onChatPopupWheel, { capture: true, passive: false });
    window.addEventListener('keydown', onChatPopupKeyNav, true);
    document.addEventListener('play', onBackgroundVideoPlay, true);
    document.addEventListener('playing', onBackgroundVideoPlay, true);
    addCleanup(() => {
      clearPrefetchTimers();
      clearTimeout(commentsAnimTimer);
      releasePinnedRow();
      restorePatchedDropzones();
      document.documentElement.classList.remove('insta-qol-in-chat-modal', 'insta-qol-comments-collapsed', 'insta-qol-comments-animating');
      prefetchGeneration++;
      preloadedImages.clear();
      for (const a of preloadedAudios.values()) {
        try { a.pause(); a.removeAttribute('src'); a.load(); } catch {}
      }
      preloadedAudios.clear();
      window.removeEventListener('wheel', onChatPopupWheel, true);
      window.removeEventListener('keydown', onChatPopupKeyNav, true);
      document.removeEventListener('play', onBackgroundVideoPlay, true);
      document.removeEventListener('playing', onBackgroundVideoPlay, true);
      destroyChatModalUi();
      document.querySelectorAll('.insta-qol-ghost-stage, .insta-qol-ghost-card, .insta-qol-steady-backdrop').forEach((el) => el.remove());
      const toast = document.querySelector('.insta-qol-nav-toast');
      if (toast) toast.remove();
    });
  }

  // ============================================================================
  // 5. Fix: Instagram DM Chat Sudden Scroll-Up Jump Bug
  // ============================================================================
  // Instagram's DM message list uses `flex-direction: column-reverse` (`scrollTop <= 0`).
  // On Chromium (especially Windows with native mouse-wheel smooth scrolling), when
  // older messages prepend above (`scrollHeight` jumps by +4000..+9000px) right in the
  // middle of an active compositor-thread smooth-scroll animation, Chromium's in-flight
  // ScrollOffsetAnimationCurve still targets the pre-prepend positive ScrollOffset and
  // yanks the chat 10–20+ messages upward.
  //
  // Fix: intercept vertical wheel scrolling on `column-reverse` DM chat scrollers and
  // drive smooth scrolling on the main thread directly in bottom-anchored `scrollTop`
  // coordinates (which stay 100% invariant when older messages prepend above).
  const dmWheelStates = new WeakMap(); // scroller -> { rafId, targetST, lastInputTs, cancel }

  function findReverseDmScroller(target) {
    let el = target instanceof Element ? target : null;
    while (el && el !== document.body && el !== document.documentElement) {
      const cs = getComputedStyle(el);
      if (
        cs.flexDirection === 'column-reverse' &&
        (cs.overflowY === 'auto' || cs.overflowY === 'scroll') &&
        el.scrollHeight > el.clientHeight + 2
      ) {
        return el;
      }
      el = el.parentElement;
    }
    return null;
  }

  function getOrCreateDmWheelState(scroller) {
    let state = dmWheelStates.get(scroller);
    if (state) return state;

    state = {
      rafId: null,
      targetST: scroller.scrollTop,
      lastInputTs: 0,
      cancel() {
        if (this.rafId !== null) {
          cancelAnimationFrame(this.rafId);
          this.rafId = null;
        }
        this.targetST = scroller.scrollTop;
      },
    };

    const cancelOnManual = () => state.cancel();
    scroller.addEventListener('pointerdown', cancelOnManual, { passive: true });
    scroller.addEventListener('touchstart', cancelOnManual, { passive: true });
    dmWheelStates.set(scroller, state);
    return state;
  }

  function normalizeWheelDeltaY(ev, scroller) {
    let dy = ev.deltaY;
    if (ev.deltaMode === 1) dy *= 32; // DOM_DELTA_LINE
    else if (ev.deltaMode === 2) dy *= scroller.clientHeight * 0.85; // DOM_DELTA_PAGE
    // Clamp absurd single-event spikes so no single wheel tick can jump 10+ messages
    const maxSingle = Math.max(260, scroller.clientHeight * 0.45);
    return Math.max(-maxSingle, Math.min(maxSingle, dy));
  }

  function isPrecisionTrackpadEvent(ev) {
    // Trackpads emit frequent small non-notched pixel deltas (deltaMode === 0);
    // discrete Windows mouse wheels typically emit ±100 / ±120 or line-mode deltas.
    if (ev.deltaMode !== 0) return false;
    const absY = Math.abs(ev.deltaY);
    if (absY === 0) return true;
    const isStandardWheelNotch = absY >= 50 && (absY % 20 === 0 || absY % 25 === 0 || absY === 53);
    return !isStandardWheelNotch && absY < 60;
  }

  function onDmChatWheel(ev) {
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    if (Math.abs(ev.deltaY) < 0.5 || Math.abs(ev.deltaX) > Math.abs(ev.deltaY)) return;
    if (ev.defaultPrevented) return;
    if (document.querySelector('[role="dialog"]') && !(ev.target instanceof Element && ev.target.closest('[data-insta-qol-live-chat="1"]'))) return;

    const scroller = findReverseDmScroller(ev.target);
    if (!scroller) return;

    ev.preventDefault();

    const dy = normalizeWheelDeltaY(ev, scroller);
    const minST = -(scroller.scrollHeight - scroller.clientHeight);
    const maxST = 0;
    const clampST = (v) => Math.max(minST, Math.min(maxST, v));

    const state = getOrCreateDmWheelState(scroller);
    const now = performance.now();

    // Precision trackpads feel best with direct 1:1 immediate scrollTop updates
    if (isPrecisionTrackpadEvent(ev)) {
      state.cancel();
      scroller.scrollTop = clampST(scroller.scrollTop + dy);
      state.targetST = scroller.scrollTop;
      state.lastInputTs = now;
      return;
    }

    // Discrete mouse wheel: smooth exponential ease-out directly in bottom-anchored
    // `scrollTop` space (invariant to scrollHeight prepends above!).
    const currentST = scroller.scrollTop;
    const base = (state.rafId !== null && now - state.lastInputTs < 220)
      ? state.targetST
      : currentST;

    // Cap accumulated lead distance so rapid wheel spins stay controllable & never slingshot
    const maxLead = Math.max(600, scroller.clientHeight * 1.1);
    const rawTarget = base + dy;
    const boundedTarget = Math.max(currentST - maxLead, Math.min(currentST + maxLead, rawTarget));
    state.targetST = clampST(boundedTarget);
    state.lastInputTs = now;

    if (state.rafId === null) {
      let lastFrame = performance.now();
      const step = (ts) => {
        if (!scroller.isConnected || (document.querySelector('[role="dialog"]') && !document.documentElement.classList.contains('insta-qol-live-preview-open'))) {
          state.cancel();
          return;
        }
        const dt = Math.min(40, Math.max(4, ts - lastFrame));
        lastFrame = ts;

        // Recompute bounds live in case older messages just prepended (scrollHeight grew)
        const liveMin = -(scroller.scrollHeight - scroller.clientHeight);
        state.targetST = Math.max(liveMin, Math.min(0, state.targetST));

        const cur = scroller.scrollTop;
        const diff = state.targetST - cur;
        if (Math.abs(diff) <= 0.75) {
          scroller.scrollTop = state.targetST;
          state.rafId = null;
          return;
        }

        // Frame-rate independent smooth decay (~120ms feel, crisp and responsive)
        const alpha = 1 - Math.exp(-dt / 42);
        const next = cur + diff * alpha;
        scroller.scrollTop = next;

        // Stop if hit exact boundary and couldn't move further
        if (Math.abs(scroller.scrollTop - cur) < 0.05 && Math.abs(diff) > 2) {
          state.cancel();
          return;
        }
        state.rafId = requestAnimationFrame(step);
      };
      state.rafId = requestAnimationFrame(step);
    }
  }

  function installDmScrollJumpFix() {
    window.addEventListener('wheel', onDmChatWheel, { capture: false, passive: false });
    addCleanup(() => {
      window.removeEventListener('wheel', onDmChatWheel, false);
    });
  }

  // ============================================================================
  // 6. Snappy Main Reels Mouse-Wheel Scroll (Native scrollTo, Zero Initial Stagger)
  // ============================================================================
  // On `/reels/`, trackpads work cleanly with Instagram's native `scroll-snap-type: y mandatory`
  // + `scroll-snap-stop: always`, but discrete Windows mouse wheel notches (±100 / ±120) cause
  // a two-stage stagger (100px scroll -> pause -> scroll-snap). Leave trackpads 100% native,
  // and turn discrete mouse notches straight into Instagram's native `scroller.scrollTo({ behavior: 'smooth' })`
  // to the exact next/previous reel!
  let mainReelsLastNotchTs = 0;
  let mainReelsMouseAnim = null;

  function cancelMainReelsMouseAnim() {
    if (!mainReelsMouseAnim) return;
    try { mainReelsMouseAnim.cancel(); } catch {}
    mainReelsMouseAnim = null;
  }

  function animateMainReelsNotch(scroller, targetST) {
    cancelMainReelsMouseAnim();
    const startST = scroller.scrollTop;
    const delta = targetST - startST;
    if (Math.abs(delta) < 2) return;

    const durationMs = 220;
    const startTs = performance.now();
    const prevSnap = scroller.style.scrollSnapType;
    scroller.style.scrollSnapType = 'none';

    const state = {
      rafId: null,
      cancel() {
        if (this.rafId !== null) {
          cancelAnimationFrame(this.rafId);
          this.rafId = null;
        }
        if (scroller.isConnected) {
          scroller.style.scrollSnapType = prevSnap;
        }
      },
    };
    mainReelsMouseAnim = state;

    const tick = (now) => {
      if (mainReelsMouseAnim !== state || !scroller.isConnected || document.querySelector('[role="dialog"]')) {
        state.cancel();
        if (mainReelsMouseAnim === state) mainReelsMouseAnim = null;
        return;
      }
      const p = Math.min(1, Math.max(0, (now - startTs) / durationMs));
      const eased = 1 - Math.pow(1 - p, 3.5);
      scroller.scrollTop = startST + delta * eased;
      if (p < 1) {
        state.rafId = requestAnimationFrame(tick);
      } else {
        scroller.scrollTop = targetST;
        state.rafId = null;
        scroller.style.scrollSnapType = prevSnap;
        if (mainReelsMouseAnim === state) mainReelsMouseAnim = null;
      }
    };
    state.rafId = requestAnimationFrame(tick);
  }

  function findMainReelsScroller(target) {
    if (!/^\/reels(?:\/|$)/.test(location.pathname)) return null;
    if (document.querySelector('[role="dialog"]')) return null;

    let el = target instanceof Element ? target : null;
    while (el && el !== document.body && el !== document.documentElement) {
      if (el.classList?.contains('insta-qol-audio-ctrl') || el.classList?.contains('insta-qol-emoji-popover')) {
        return null;
      }
      const cs = getComputedStyle(el);
      const isScrollable =
        (cs.overflowY === 'auto' || cs.overflowY === 'scroll') &&
        el.scrollHeight > el.clientHeight + 20;
      if (isScrollable) {
        const snap = cs.scrollSnapType || '';
        const r = el.getBoundingClientRect();
        const isReelsScroller =
          el.getAttribute('data-insta-qol-reels-scroller') === '1' ||
          (snap.includes('y') && r.width >= 350 && r.height >= 400 && !!el.querySelector('video'));
        if (isReelsScroller) {
          el.setAttribute('data-insta-qol-reels-scroller', '1');
          return el;
        }
        return null;
      }
      el = el.parentElement;
    }
    return null;
  }

  function findNextReelsSnapTop(scroller, dir) {
    const sr = scroller.getBoundingClientRect();
    const curST = scroller.scrollTop;
    const maxST = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
    const snapTops = [];

    const children = scroller.children;
    for (let i = 0; i < children.length; i++) {
      const ch = children[i];
      const cs = getComputedStyle(ch);
      if (cs.scrollSnapAlign && cs.scrollSnapAlign !== 'none') {
        const r = ch.getBoundingClientRect();
        if (r.height >= 300) {
          snapTops.push(Math.round(curST + (r.top - sr.top)));
        }
      }
    }

    if (snapTops.length >= 2) {
      snapTops.sort((a, b) => a - b);
      if (dir > 0) {
        const next = snapTops.find((y) => y > curST + 24);
        if (next != null) return Math.max(0, Math.min(maxST, next));
      } else {
        for (let i = snapTops.length - 1; i >= 0; i--) {
          if (snapTops[i] < curST - 24) return Math.max(0, Math.min(maxST, snapTops[i]));
        }
      }
    }

    const pageH = scroller.clientHeight;
    return Math.max(0, Math.min(maxST, Math.round(curST + dir * pageH)));
  }

  function onMainReelsWheel(ev) {
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    if (ev.defaultPrevented) return;

    // Only intercept pure discrete mouse wheel notches — leave laptop trackpads 100% native!
    const absY = Math.abs(ev.deltaY);
    const isDiscreteMouseNotch =
      ev.deltaX === 0 &&
      (ev.deltaMode !== 0 || (absY >= 95 && (absY % 100 === 0 || absY % 120 === 0)));
    if (!isDiscreteMouseNotch) return;

    const scroller = findMainReelsScroller(ev.target);
    if (!scroller) return;

    ev.preventDefault();
    ev.stopImmediatePropagation();

    const now = performance.now();
    if (mainReelsMouseAnim || now - mainReelsLastNotchTs < 260) return;

    const dir = ev.deltaY > 0 ? 1 : -1;
    const targetST = findNextReelsSnapTop(scroller, dir);
    if (Math.abs(targetST - scroller.scrollTop) < 4) return;

    mainReelsLastNotchTs = now;
    animateMainReelsNotch(scroller, targetST);
  }

  function installMainReelsSmoothScroll() {
    const cancelOnManual = () => cancelMainReelsMouseAnim();
    window.addEventListener('wheel', onMainReelsWheel, { capture: true, passive: false });
    window.addEventListener('pointerdown', cancelOnManual, { passive: true });
    window.addEventListener('touchstart', cancelOnManual, { passive: true });
    addCleanup(() => {
      cancelMainReelsMouseAnim();
      window.removeEventListener('wheel', onMainReelsWheel, true);
      window.removeEventListener('pointerdown', cancelOnManual);
      window.removeEventListener('touchstart', cancelOnManual);
    });
  }

  // ============================================================================
  // 7. Profile Picture Viewer
  // ============================================================================
  let closeActivePfpOverlay = null;
  const attachedPfpHosts = new WeakMap();

  function getHdProfilePicUrl(userId, username) {
    try {
      const source = safeRequire('PolarisRelayEnvironment')?.getStore?.()?.getSource?.();
      if (!source) return null;
      let rec = userId ? source.get(`XDTUserDict:${String(userId).replace(/^XDTUserDict:/, '')}`) : null;
      if (!rec && username) {
        const lower = username.toLowerCase();
        for (const id of source.getRecordIDs?.() || []) {
          if (!id.startsWith('XDTUserDict:')) continue;
          const cand = source.get(id);
          if (cand?.username?.toLowerCase() === lower) {
            rec = cand;
            if (cand.hd_profile_pic_url_info) break;
          }
        }
      }
      if (!rec) return null;
      const hd = rec.hd_profile_pic_url_info;
      return (hd?.__ref ? source.get(hd.__ref)?.url : hd?.url) || rec.profile_pic_url_hd || null;
    } catch {
      return null;
    }
  }

  function getProfileAvatarInfo(img, host) {
    let username = null;
    let userId = null;
    let hasNativeAction = false;

    const fk = getReactPropKey(img, '__reactFiber$');
    for (let f = fk ? img[fk] : null, d = 0; d < 24 && f; d++, f = f.return) {
      const p = f.memoizedProps;
      if (!p || typeof p !== 'object') continue;
      if (!username && typeof p.username === 'string') username = p.username;
      if (p.isOwnProfile) hasNativeAction = true;
      if (p.user && typeof p.user === 'object') {
        if (!userId) userId = p.user.pk || p.user.id || p.user.__id || null;
        if (!username && typeof p.user.username === 'string') username = p.user.username;
        if (Number(p.user.latest_reel_media) > 0 || p.user.live_broadcast_id) hasNativeAction = true;
      }
    }

    const viewerId = safeRequire('PolarisViewer')?.id;
    if (viewerId && userId && String(userId).replace(/^XDTUserDict:/, '') === String(viewerId)) {
      hasNativeAction = true;
    }
    if (!hasNativeAction && host) {
      if (host.querySelector('canvas') || (img.closest('button') && host.contains(img.closest('button')))) {
        hasNativeAction = true;
      }
    }

    const fallback = img.currentSrc || img.src || null;
    return { url: getHdProfilePicUrl(userId, username) || fallback, fallback, hasNativeAction };
  }

  function openProfilePicViewer(img, host) {
    if (closeActivePfpOverlay) closeActivePfpOverlay();
    const { url, fallback } = getProfileAvatarInfo(img, host);
    if (!url && !fallback) return;

    const overlay = document.createElement('div');
    overlay.className = 'insta-qol-pfp-overlay';
    overlay.setAttribute('data-insta-qol', 'pfp-overlay');

    const pic = document.createElement('img');
    pic.src = url || fallback;
    if (url && fallback && url !== fallback) {
      pic.onerror = () => { pic.src = fallback; };
    }
    pic.addEventListener('click', (ev) => ev.stopPropagation());
    overlay.appendChild(pic);

    const onKey = (ev) => {
      if (ev.key === 'Escape') {
        ev.preventDefault();
        ev.stopImmediatePropagation();
        close();
      }
    };
    const close = () => {
      window.removeEventListener('keydown', onKey, true);
      overlay.remove();
      if (closeActivePfpOverlay === close) closeActivePfpOverlay = null;
    };
    closeActivePfpOverlay = close;

    overlay.addEventListener('click', close);
    window.addEventListener('keydown', onKey, true);
    document.body.appendChild(overlay);
  }

  function scanProfileAvatar() {
    for (const img of document.querySelectorAll('header img')) {
      if (img.closest('[role="dialog"]')) continue;
      const r = img.getBoundingClientRect();
      if (r.width < 68 || r.height < 68 || r.width > 260 || Math.abs(r.width - r.height) > 16) continue;

      let host = img.parentElement;
      for (let el = host, i = 0; i < 4 && el && el.tagName !== 'HEADER'; i++, el = el.parentElement) {
        const cs = getComputedStyle(el);
        const er = el.getBoundingClientRect();
        if (cs.overflow !== 'hidden' && er.width <= r.width + 44 && er.height <= r.height + 44) {
          host = el;
          if (cs.position === 'relative') break;
        }
      }
      if (!host) continue;

      const { hasNativeAction } = getProfileAvatarInfo(img, host);
      const existing = attachedPfpHosts.get(host);
      if (existing) {
        existing.img = img;
        img.classList.toggle('insta-qol-pfp-direct', !hasNativeAction);
        if (!existing.btn.isConnected) host.appendChild(existing.btn);
        continue;
      }

      host.classList.add('insta-qol-pfp-host');
      img.classList.toggle('insta-qol-pfp-direct', !hasNativeAction);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'insta-qol-pfp-trigger';
      btn.setAttribute('data-insta-qol', 'pfp-trigger');
      btn.title = 'View profile picture';
      btn.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 3 21 3 21 9"/><polyline points="9 21 3 21 3 15"/><line x1="21" y1="3" x2="14" y2="10"/><line x1="3" y1="21" x2="10" y2="14"/></svg>`;

      const stop = (ev) => { ev.preventDefault(); ev.stopPropagation(); ev.stopImmediatePropagation(); };
      btn.addEventListener('pointerdown', stop);
      btn.addEventListener('click', (ev) => {
        stop(ev);
        const curImg = attachedPfpHosts.get(host)?.img;
        if (curImg?.isConnected) openProfilePicViewer(curImg, host);
      });
      host.appendChild(btn);

      const onEnter = () => host.classList.add('is-hovered');
      const onLeave = () => host.classList.remove('is-hovered');
      const onClick = (ev) => {
        if (ev.button !== 0 || ev.target?.closest?.('[data-insta-qol="pfp-trigger"]')) return;
        const curImg = attachedPfpHosts.get(host)?.img;
        if (!curImg?.isConnected) return;
        const info = getProfileAvatarInfo(curImg, host);
        if (ev.shiftKey || ev.altKey || !info.hasNativeAction) {
          stop(ev);
          openProfilePicViewer(curImg, host);
        }
      };

      host.addEventListener('pointerenter', onEnter);
      host.addEventListener('pointerleave', onLeave);
      host.addEventListener('click', onClick, true);

      const rec = {
        img,
        btn,
        destroy() {
          host.removeEventListener('pointerenter', onEnter);
          host.removeEventListener('pointerleave', onLeave);
          host.removeEventListener('click', onClick, true);
          host.classList.remove('insta-qol-pfp-host', 'is-hovered');
          rec.img?.classList.remove('insta-qol-pfp-direct');
          btn.remove();
          attachedPfpHosts.delete(host);
        },
      };
      attachedPfpHosts.set(host, rec);
      addCleanup(() => rec.destroy());
    }
  }

  function installProfilePicViewer() {
    addCleanup(() => {
      if (closeActivePfpOverlay) closeActivePfpOverlay();
      document.querySelectorAll('[data-insta-qol="pfp-overlay"], [data-insta-qol="pfp-trigger"]').forEach((el) => el.remove());
    });
  }

  // ============================================================================
  // 8. Unified DOM & Navigation Observer
  // ============================================================================
  let scanTimer = null;
  function scheduleScan() {
    if (scanTimer !== null) return;
    scanTimer = setTimeout(() => {
      scanTimer = null;
      scanVideos();
      scanPostAudio();
      scanChatModalUi();
      scanProfileAvatar();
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

    // Track clicks on chat XMA cards (including floating mini-chat on any page) so we can keep the URL unchanged
    const onCaptureXmaClick = (ev) => {
      const btn = ev.target instanceof Element ? ev.target.closest('div[role="button"]') : null;
      if (!btn) return;
      const fk = getReactPropKey(btn, '__reactFiber$');
      if (!fk) return;
      for (let f = btn[fk], d = 0; d < 26 && f; d++, f = f.return) {
        if (getFiberName(f).includes('IGDMessageListXMAPressable')) {
          lastChatXmaClickTs = performance.now();
          return;
        }
      }
    };
    window.addEventListener('click', onCaptureXmaClick, true);

    const rewriteChatModalUrlArgs = (args) => {
      if (args.length < 3 || typeof args[2] !== 'string' || !args[2]) return args;
      let path = args[2];
      try {
        if (/^https?:\/\//i.test(path)) path = new URL(path).pathname;
      } catch {}
      if (!/^\/(?:p|reel)\/[A-Za-z0-9_-]+\/?(?:\?.*)?$/.test(path)) return args;
      const fromChat =
        location.pathname.startsWith('/direct/') ||
        isNavigatingChatMedia ||
        performance.now() - lastChatXmaClickTs < 1200;
      if (!fromChat) return args;
      // Preserve history state & entry so Instagram's Close (history.back) works natively,
      // while keeping the browser address bar on the current chat/page URL!
      const nextArgs = [...args];
      nextArgs[2] = `${location.pathname}${location.search}${location.hash}`;
      return nextArgs;
    };

    // Lightweight check for SPA pushState/replaceState transitions + chat modal URL guard
    const origPushState = history.pushState;
    const origReplaceState = history.replaceState;
    history.pushState = function (...args) {
      const res = origPushState.apply(this, rewriteChatModalUrlArgs(args));
      scheduleScan();
      return res;
    };
    history.replaceState = function (...args) {
      const res = origReplaceState.apply(this, rewriteChatModalUrlArgs(args));
      scheduleScan();
      return res;
    };

    addCleanup(() => {
      mo.disconnect();
      if (scanTimer !== null) clearTimeout(scanTimer);
      window.removeEventListener('popstate', onUrlChange);
      window.removeEventListener('click', onCaptureXmaClick, true);
      history.pushState = origPushState;
      history.replaceState = origReplaceState;
      destroyChatMinimap();
      destroyActivePostAudio();
    });
  }

  // ============================================================================
  // Boot
  // ============================================================================
  injectStyles();
  installPortalClickFix();
  installVideoSeeking();
  installChatPopupEnhancements();
  installDmScrollJumpFix();
  installMainReelsSmoothScroll();
  installProfilePicViewer();
  installObservers();
  scheduleScan();

  window[GLOBAL_CLEANUP] = () => {
    for (let i = cleanups.length - 1; i >= 0; i--) {
      try { cleanups[i](); } catch {}
    }
    cleanups.length = 0;
  };
})();
