import type { FramePayload, VideoPayload } from '../types.ts';

export interface ExtractedFrame {
  id: string;
  previewUrl: string;
  payload: FramePayload;
  extraPayloads?: FramePayload[];
  timestampLabel?: string;
}

const MAX_IMAGE_DIMENSION = 1280;
const IMAGE_JPEG_QUALITY = 0.9;
const MAX_VIDEO_FRAME_DIMENSION = 860;
const VIDEO_FRAME_JPEG_QUALITY = 0.84;
const MAX_INLINE_VIDEO_BYTES = 12 * 1024 * 1024;

function formatSeconds(sec: number): string {
  const whole = Math.max(0, Math.floor(sec));
  const m = Math.floor(whole / 60);
  const s = whole % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export async function fileToVideoPayload(
  file: File,
  durationSeconds?: number
): Promise<VideoPayload | null> {
  if (file.size > MAX_INLINE_VIDEO_BYTES) return null;
  const mimeType = (file.type || 'video/mp4').split(';')[0].trim().toLowerCase();
  if (!['video/mp4', 'video/webm', 'video/quicktime', 'video/ogg'].includes(mimeType)) {
    return null;
  }

  return new Promise<VideoPayload | null>((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const base64 = result.split(',')[1] || '';
      if (!base64) {
        resolve(null);
        return;
      }
      resolve({ mimeType, data: base64, durationSeconds });
    };
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(file);
  });
}

function cropRegionToPayload(
  img: HTMLImageElement,
  rx: number,
  ry: number,
  rw: number,
  rh: number,
  maxDim: number,
  label: string
): FramePayload | null {
  try {
    const natW = img.naturalWidth || 1;
    const natH = img.naturalHeight || 1;
    const sx = Math.max(0, Math.round(natW * rx));
    const sy = Math.max(0, Math.round(natH * ry));
    const sw = Math.max(16, Math.min(natW - sx, Math.round(natW * rw)));
    const sh = Math.max(16, Math.min(natH - sy, Math.round(natH * rh)));

    const scale = Math.min(1, maxDim / Math.max(sw, sh));
    const dw = Math.max(1, Math.round(sw * scale));
    const dh = Math.max(1, Math.round(sh * scale));

    const canvas = document.createElement('canvas');
    canvas.width = dw;
    canvas.height = dh;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, dw, dh);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
    const base64 = dataUrl.split(',')[1] || '';
    if (!base64) return null;
    return { mimeType: 'image/jpeg', data: base64, timestamp: label, role: 'detail' };
  } catch {
    return null;
  }
}

export async function compressImageFile(file: File | Blob, label?: string): Promise<ExtractedFrame> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not read that image file.'));
      el.src = objectUrl;
    });

    const scale = Math.min(1, MAX_IMAGE_DIMENSION / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const width = Math.max(1, Math.round(img.naturalWidth * scale));
    const height = Math.max(1, Math.round(img.naturalHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas is unavailable in this browser.');
    ctx.drawImage(img, 0, 0, width, height);

    const dataUrl = canvas.toDataURL('image/jpeg', IMAGE_JPEG_QUALITY);
    const base64 = dataUrl.split(',')[1] || '';

    // Build 4 extra real zoomed inspection crops (total 5 real pixel views)
    // so Gemini sees faces, clean scene (borders/watermarks removed), and subtitles clearly.
    const extraPayloads: FramePayload[] = [];
    if ((img.naturalWidth || 0) >= 240 && (img.naturalHeight || 0) >= 240) {
      const crops = [
        cropRegionToPayload(img, 0.08, 0.04, 0.84, 0.62, 1024, 'Faces / upper subject zoom'),
        cropRegionToPayload(img, 0.1, 0.12, 0.8, 0.72, 1024, 'Clean center scene (UI cropped)'),
        cropRegionToPayload(img, 0.04, 0.6, 0.92, 0.36, 1024, 'Lower subtitle / text band'),
        cropRegionToPayload(img, 0.2, 0.16, 0.6, 0.6, 900, 'Tight subject & prop focus'),
      ];
      for (const c of crops) {
        if (c) extraPayloads.push(c);
      }
    }

    return {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      previewUrl: dataUrl,
      payload: { mimeType: 'image/jpeg', data: base64, timestamp: label || 'Full frame', role: 'primary' },
      extraPayloads,
      timestampLabel: label,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function extractVideoKeyframes(
  file: File
): Promise<{ frames: ExtractedFrame[]; durationSeconds: number }> {
  const objectUrl = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';

  try {
    await new Promise<void>((resolve, reject) => {
      const onLoaded = () => {
        cleanup();
        resolve();
      };
      const onError = () => {
        cleanup();
        reject(new Error('Could not decode this video clip. Try MP4, WebM, or upload a screenshot.'));
      };
      const cleanup = () => {
        video.removeEventListener('loadedmetadata', onLoaded);
        video.removeEventListener('error', onError);
      };
      video.addEventListener('loadedmetadata', onLoaded);
      video.addEventListener('error', onError);
      video.src = objectUrl;
    });

    const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 1;
    // Extract 10–15 representative frames based on clip duration
    const count = duration < 10 ? 10 : duration <= 45 ? 12 : 15;
    const timestamps: number[] = [];

    for (let i = 0; i < count; i++) {
      const frac = 0.05 + (0.9 * i) / (count - 1);
      timestamps.push(Math.min(Math.max(0.05, duration * frac), Math.max(0.05, duration - 0.05)));
    }

    const canvas = document.createElement('canvas');
    const vw = video.videoWidth || 640;
    const vh = video.videoHeight || 360;
    const scale = Math.min(1, MAX_VIDEO_FRAME_DIMENSION / Math.max(vw, vh));
    canvas.width = Math.max(1, Math.round(vw * scale));
    canvas.height = Math.max(1, Math.round(vh * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas is unavailable in this browser.');

    const frames: ExtractedFrame[] = [];

    for (const ts of timestamps) {
      await new Promise<void>((resolve) => {
        let settled = false;
        const done = () => {
          if (settled) return;
          settled = true;
          video.removeEventListener('seeked', done);
          resolve();
        };
        video.addEventListener('seeked', done);
        setTimeout(done, 1500);
        try {
          video.currentTime = ts;
        } catch {
          done();
        }
      });

      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

      // Skip near-black fade-in/out frames by nudging forward 0.35s once
      try {
        const sample = ctx.getImageData(0, 0, Math.min(64, canvas.width), Math.min(64, canvas.height)).data;
        let lumSum = 0;
        let px = 0;
        for (let p = 0; p < sample.length; p += 16) {
          lumSum += sample[p] * 0.299 + sample[p + 1] * 0.587 + sample[p + 2] * 0.114;
          px++;
        }
        if (px > 0 && lumSum / px < 8 && ts + 0.4 < duration) {
          await new Promise<void>((resolve) => {
            const done = () => {
              video.removeEventListener('seeked', done);
              resolve();
            };
            video.addEventListener('seeked', done);
            setTimeout(done, 800);
            try {
              video.currentTime = Math.min(duration - 0.05, ts + 0.4);
            } catch {
              done();
            }
          });
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        }
      } catch {
        // ignore luminance check errors
      }

      const dataUrl = canvas.toDataURL('image/jpeg', VIDEO_FRAME_JPEG_QUALITY);
      const base64 = dataUrl.split(',')[1] || '';
      const tsLabel = formatSeconds(ts);

      frames.push({
        id: `${Date.now()}-${frames.length}-${Math.random().toString(36).slice(2, 6)}`,
        previewUrl: dataUrl,
        payload: { mimeType: 'image/jpeg', data: base64, timestamp: tsLabel },
        timestampLabel: tsLabel,
      });
    }

    return { frames, durationSeconds: duration };
  } finally {
    video.src = '';
    URL.revokeObjectURL(objectUrl);
  }
}
