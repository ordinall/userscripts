// ==UserScript==
// @name         WhatsApp Web - Send Local GIFs
// @namespace    https://web.whatsapp.com/
// @version      1.0.0
// @description  Automatically detects local animated .gif files attached via Photos & videos, drag & drop, paste, or Add file in WhatsApp Web and converts them locally to looping WhatsApp GIFs inside WhatsApp's native preview.
// @author       ordinall
// @match        https://web.whatsapp.com/*
// @downloadURL  https://raw.githubusercontent.com/ordinall/userscripts/main/whatsapp-web-local-gif/whatsapp-web-local-gif.user.js
// @updateURL    https://raw.githubusercontent.com/ordinall/userscripts/main/whatsapp-web-local-gif/whatsapp-web-local-gif.user.js
// @grant        none
// @run-at       document-idle
// ==/UserScript==

(function () {
  'use strict';

  const GLOBAL_CLEANUP = '__waLocalGifCleanup__';
  if (typeof window[GLOBAL_CLEANUP] === 'function') {
    try { window[GLOBAL_CLEANUP](); } catch {}
  }

  const pageWin = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window;
  const CONVERTED_SYM = Symbol('waLocalGifConverted');

  // ============================================================================
  // 1. Pure-JS Faststart ISO-BMFF MP4 Muxer (H.264 / avcC, zero dependencies)
  // ============================================================================
  function u32(v) { return [(v >>> 24) & 0xff, (v >>> 16) & 0xff, (v >>> 8) & 0xff, v & 0xff]; }
  function u16(v) { return [(v >>> 8) & 0xff, v & 0xff]; }
  function strBytes(s) { return Array.from(s, (c) => c.charCodeAt(0)); }

  function concatBytes(...arrays) {
    let total = 0;
    for (const a of arrays) total += a.length;
    const out = new Uint8Array(total);
    let off = 0;
    for (const a of arrays) {
      out.set(a, off);
      off += a.length;
    }
    return out;
  }

  function mp4Box(type, ...parts) {
    const body = concatBytes(...parts.map((p) => (p instanceof Uint8Array ? p : new Uint8Array(p))));
    return concatBytes(new Uint8Array([...u32(body.length + 8), ...strBytes(type)]), body);
  }

  function mp4FullBox(type, version, flags, ...parts) {
    return mp4Box(
      type,
      new Uint8Array([version, (flags >>> 16) & 0xff, (flags >>> 8) & 0xff, flags & 0xff]),
      ...parts
    );
  }

  function muxMp4({ width, height, avcC, samples, timescale = 90000 }) {
    const totalDuration = samples.reduce((sum, s) => sum + s.duration, 0);
    const mvhdTimescale = 1000;
    const mvhdDuration = Math.max(1, Math.round((totalDuration / timescale) * mvhdTimescale));

    const ftyp = mp4Box(
      'ftyp',
      strBytes('isom'),
      u32(512),
      strBytes('isom'),
      strBytes('iso2'),
      strBytes('avc1'),
      strBytes('mp41')
    );

    const matrix = [
      ...u32(0x00010000), ...u32(0), ...u32(0),
      ...u32(0), ...u32(0x00010000), ...u32(0),
      ...u32(0), ...u32(0), ...u32(0x40000000),
    ];

    const mvhd = mp4FullBox(
      'mvhd', 0, 0,
      u32(0), u32(0),
      u32(mvhdTimescale), u32(mvhdDuration),
      u32(0x00010000), u16(0x0100), new Uint8Array(10),
      matrix,
      new Uint8Array(24),
      u32(2)
    );

    const tkhd = mp4FullBox(
      'tkhd', 0, 3,
      u32(0), u32(0),
      u32(1), u32(0), u32(mvhdDuration),
      new Uint8Array(8),
      u16(0), u16(0), u16(0), u16(0),
      matrix,
      u32(width << 16), u32(height << 16)
    );

    const mdhd = mp4FullBox(
      'mdhd', 0, 0,
      u32(0), u32(0),
      u32(timescale), u32(totalDuration),
      u16(0x55c4), u16(0)
    );

    const hdlr = mp4FullBox(
      'hdlr', 0, 0,
      u32(0), strBytes('vide'),
      new Uint8Array(12),
      strBytes('VideoHandler\0')
    );

    const vmhd = mp4FullBox('vmhd', 0, 1, new Uint8Array(8));
    const dref = mp4FullBox('dref', 0, 0, u32(1), mp4FullBox('url ', 0, 1));
    const dinf = mp4Box('dinf', dref);

    const avc1 = mp4Box(
      'avc1',
      new Uint8Array(6), u16(1),
      new Uint8Array(16),
      u16(width), u16(height),
      u32(0x00480000), u32(0x00480000),
      u32(0), u16(1),
      new Uint8Array(32),
      u16(0x0018), u16(0xffff),
      mp4Box('avcC', avcC)
    );
    const stsd = mp4FullBox('stsd', 0, 0, u32(1), avc1);

    const sttsEntries = [];
    for (const s of samples) {
      if (sttsEntries.length && sttsEntries[sttsEntries.length - 1].delta === s.duration) {
        sttsEntries[sttsEntries.length - 1].count++;
      } else {
        sttsEntries.push({ count: 1, delta: s.duration });
      }
    }
    const sttsBody = new Uint8Array(4 + sttsEntries.length * 8);
    const sttsView = new DataView(sttsBody.buffer);
    sttsView.setUint32(0, sttsEntries.length);
    sttsEntries.forEach((e, i) => {
      sttsView.setUint32(4 + i * 8, e.count);
      sttsView.setUint32(8 + i * 8, e.delta);
    });
    const stts = mp4FullBox('stts', 0, 0, sttsBody);

    const keyIndices = [];
    samples.forEach((s, i) => { if (s.isKey) keyIndices.push(i + 1); });
    const stssBody = new Uint8Array(4 + keyIndices.length * 4);
    const stssView = new DataView(stssBody.buffer);
    stssView.setUint32(0, keyIndices.length);
    keyIndices.forEach((idx, i) => stssView.setUint32(4 + i * 4, idx));
    const stss = mp4FullBox('stss', 0, 0, stssBody);

    const stsc = mp4FullBox('stsc', 0, 0, u32(1), u32(1), u32(samples.length), u32(1));

    const stszBody = new Uint8Array(8 + samples.length * 4);
    const stszView = new DataView(stszBody.buffer);
    stszView.setUint32(0, 0);
    stszView.setUint32(4, samples.length);
    samples.forEach((s, i) => stszView.setUint32(8 + i * 4, s.data.length));
    const stsz = mp4FullBox('stsz', 0, 0, stszBody);

    function buildMoov(mdatDataOffset) {
      const stco = mp4FullBox('stco', 0, 0, u32(1), u32(mdatDataOffset));
      const stbl = mp4Box('stbl', stsd, stts, stss, stsc, stsz, stco);
      const minf = mp4Box('minf', vmhd, dinf, stbl);
      const mdia = mp4Box('mdia', mdhd, hdlr, minf);
      return mp4Box('moov', mvhd, mp4Box('trak', tkhd, mdia));
    }

    const dummyMoov = buildMoov(0);
    const mdatDataOffset = ftyp.length + dummyMoov.length + 8;
    const moov = buildMoov(mdatDataOffset);
    const mdat = mp4Box('mdat', ...samples.map((s) => s.data));

    return concatBytes(ftyp, moov, mdat);
  }

  // ============================================================================
  // 2. Native WebCodecs GIF -> H.264 MP4 Converter
  // ============================================================================
  async function findSupportedH264Config(width, height, bitrate, framerate) {
    const codecs = ['avc1.42001f', 'avc1.420028', 'avc1.4D001F', 'avc1.64001F'];
    const hwModes = ['no-preference', 'prefer-software'];
    for (const hardwareAcceleration of hwModes) {
      for (const codec of codecs) {
        const cfg = {
          codec,
          width,
          height,
          bitrate,
          framerate,
          hardwareAcceleration,
          avc: { format: 'avc' },
        };
        try {
          const support = await VideoEncoder.isConfigSupported(cfg);
          if (support && support.supported) return cfg;
        } catch {}
      }
    }
    throw new Error('Browser does not support H.264 WebCodecs encoding for these dimensions.');
  }

  async function convertGifToMp4File(file, { bgColor = '#000000', maxDim = 720 } = {}) {
    if (typeof ImageDecoder === 'undefined' || typeof VideoEncoder === 'undefined') {
      throw new Error('WebCodecs (ImageDecoder / VideoEncoder) is required.');
    }

    const arrayBuf = await file.arrayBuffer();
    const decoder = new ImageDecoder({ data: arrayBuf, type: 'image/gif' });

    let encoder = null;
    try {
      await decoder.tracks.ready;
      const track = decoder.tracks.selectedTrack;
      if (!track) throw new Error('No image track found in GIF.');
      const frameCount = Math.max(1, track.frameCount);

      const first = await decoder.decode({ frameIndex: 0, completeFramesOnly: true });
      const rawW = first.image.displayWidth || first.image.codedWidth;
      const rawH = first.image.displayHeight || first.image.codedHeight;
      first.image.close();

      const scale = Math.min(1, maxDim / Math.max(rawW, rawH));
      const width = Math.max(16, Math.ceil((rawW * scale) / 2) * 2);
      const height = Math.max(16, Math.ceil((rawH * scale) / 2) * 2);
      const bitrate = Math.min(2_500_000, Math.max(500_000, width * height * 10));

      const config = await findSupportedH264Config(width, height, bitrate, 25);

      const canvas = typeof OffscreenCanvas !== 'undefined'
        ? new OffscreenCanvas(width, height)
        : Object.assign(document.createElement('canvas'), { width, height });
      const ctx = canvas.getContext('2d');

      const chunks = [];
      let avcC = null;
      let encError = null;

      encoder = new VideoEncoder({
        output: (chunk, meta) => {
          if (meta?.decoderConfig?.description && !avcC) {
            avcC = new Uint8Array(meta.decoderConfig.description);
          }
          const data = new Uint8Array(chunk.byteLength);
          chunk.copyTo(data);
          chunks.push({
            data,
            timestamp: chunk.timestamp,
            duration: chunk.duration,
            isKey: chunk.type === 'key',
          });
        },
        error: (err) => { encError = err; },
      });

      encoder.configure(config);

      let tsUs = 0;
      const durationsUs = [];
      const totalToEncode = frameCount === 1 ? 2 : frameCount;

      for (let i = 0; i < totalToEncode; i++) {
        if (encError) throw encError;
        const srcIdx = Math.min(i, frameCount - 1);
        const { image } = await decoder.decode({ frameIndex: srcIdx, completeFramesOnly: true });
        let durUs = image.duration || 100_000;
        if (frameCount === 1) durUs = 500_000;
        else if (durUs < 20_000) durUs = 100_000;

        ctx.fillStyle = bgColor;
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(image, 0, 0, width, height);
        image.close();

        const vf = new VideoFrame(canvas, { timestamp: tsUs, duration: durUs });
        encoder.encode(vf, { keyFrame: i === 0 || i % 30 === 0 });
        vf.close();

        durationsUs.push(durUs);
        tsUs += durUs;

        if (i % 25 === 24) {
          await new Promise((r) => setTimeout(r, 0));
        }
      }

      await encoder.flush();
      if (encError) throw encError;
      if (!avcC || !chunks.length) {
        throw new Error('H.264 encoder produced no output frames.');
      }

      const samples = chunks.map((c, idx) => {
        const durUs = c.duration || durationsUs[idx] || 100_000;
        return {
          data: c.data,
          duration: Math.max(1, Math.round((durUs / 1_000_000) * 90000)),
          isKey: c.isKey,
        };
      });

      const mp4Bytes = muxMp4({ width, height, avcC, samples });
      const mp4Name = (file.name || 'animation.gif').replace(/\.gif$/i, '.mp4');
      return new File([mp4Bytes], mp4Name, { type: 'video/mp4' });
    } finally {
      try { decoder.close(); } catch {}
      try { if (encoder && encoder.state !== 'closed') encoder.close(); } catch {}
    }
  }

  // ============================================================================
  // 3. Seamless Native Hook into WhatsApp Web's AttachMediaCollection
  // ============================================================================
  function isGifFile(file) {
    if (!file || typeof file !== 'object') return false;
    const name = (file.name || '').toLowerCase();
    return file.type === 'image/gif' || name.endsWith('.gif');
  }

  function shouldConvertItem(item) {
    if (!item || typeof item !== 'object' || item[CONVERTED_SYM]) return false;
    // Leave explicit Document and Sticker attachments untouched
    if (item.type === 'document' || item.asDocument || item.asSticker || item.stickerMaker) {
      return false;
    }
    return isGifFile(item.file);
  }

  function transformResolvedItem(item) {
    if (!shouldConvertItem(item)) return item;
    return convertGifToMp4File(item.file)
      .then((mp4File) => ({
        ...item,
        file: mp4File,
        filename: mp4File.name,
        mimetype: 'video/mp4',
        type: 'video',
        isGif: true,
        [CONVERTED_SYM]: true,
      }))
      .catch((err) => {
        console.error('[WA Local GIF] Failed to convert GIF, falling back to original file:', err);
        return item;
      });
  }

  function transformAttachmentItem(item) {
    if (!item || typeof item !== 'object') return item;
    if (typeof item.then === 'function') {
      return item.then((resolved) => transformResolvedItem(resolved));
    }
    return transformResolvedItem(item);
  }

  function mapAttachments(items) {
    return Array.isArray(items) ? items.map(transformAttachmentItem) : items;
  }

  let hookedAMC = null;
  let origProcessForChat = null;
  let origProcess = null;
  let pollTimer = null;

  function tryInstallHook() {
    if (hookedAMC) return true;
    if (typeof pageWin.require !== 'function') return false;

    let AMC;
    try {
      AMC = pageWin.require('WAWebAttachMediaCollection');
    } catch {
      return false;
    }
    if (!AMC || !AMC.prototype) return false;

    hookedAMC = AMC;

    if (typeof AMC.prototype.processAttachmentsForChat === 'function') {
      origProcessForChat = AMC.prototype.processAttachmentsForChat;
      AMC.prototype.processAttachmentsForChat = function (items, ...rest) {
        return origProcessForChat.call(this, mapAttachments(items), ...rest);
      };
    }

    if (typeof AMC.prototype.processAttachments === 'function') {
      origProcess = AMC.prototype.processAttachments;
      AMC.prototype.processAttachments = function (items, ...rest) {
        return origProcess.call(this, mapAttachments(items), ...rest);
      };
    }

    return true;
  }

  if (!tryInstallHook()) {
    pollTimer = setInterval(() => {
      if (tryInstallHook()) {
        clearInterval(pollTimer);
        pollTimer = null;
      }
    }, 500);
  }

  window[GLOBAL_CLEANUP] = () => {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
    if (hookedAMC && hookedAMC.prototype) {
      if (origProcessForChat) hookedAMC.prototype.processAttachmentsForChat = origProcessForChat;
      if (origProcess) hookedAMC.prototype.processAttachments = origProcess;
    }
    hookedAMC = null;
  };
})();
