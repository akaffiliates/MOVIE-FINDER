import type { FramePayload } from '../types.ts';

export interface ExtractedFrame {
  id: string;
  previewUrl: string;
  payload: FramePayload;
  timestampLabel?: string;
}

const MAX_DIMENSION = 768;
const JPEG_QUALITY = 0.82;

function formatSeconds(sec: number): string {
  const whole = Math.max(0, Math.floor(sec));
  const m = Math.floor(whole / 60);
  const s = whole % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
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

    const scale = Math.min(1, MAX_DIMENSION / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const width = Math.max(1, Math.round(img.naturalWidth * scale));
    const height = Math.max(1, Math.round(img.naturalHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas is unavailable in this browser.');
    ctx.drawImage(img, 0, 0, width, height);

    const dataUrl = canvas.toDataURL('image/jpeg', JPEG_QUALITY);
    const base64 = dataUrl.split(',')[1] || '';

    return {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      previewUrl: dataUrl,
      payload: { mimeType: 'image/jpeg', data: base64 },
      timestampLabel: label,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function extractVideoKeyframes(
  file: File,
  frameCount = 5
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
    const count = Math.min(6, Math.max(1, duration < 2 ? 2 : frameCount));
    const timestamps: number[] = [];

    for (let i = 0; i < count; i++) {
      const frac = count === 1 ? 0.5 : 0.08 + (0.84 * i) / (count - 1);
      timestamps.push(Math.min(Math.max(0.05, duration * frac), Math.max(0.05, duration - 0.05)));
    }

    const canvas = document.createElement('canvas');
    const vw = video.videoWidth || 640;
    const vh = video.videoHeight || 360;
    const scale = Math.min(1, MAX_DIMENSION / Math.max(vw, vh));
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
      const dataUrl = canvas.toDataURL('image/jpeg', JPEG_QUALITY);
      const base64 = dataUrl.split(',')[1] || '';

      frames.push({
        id: `${Date.now()}-${frames.length}-${Math.random().toString(36).slice(2, 6)}`,
        previewUrl: dataUrl,
        payload: { mimeType: 'image/jpeg', data: base64 },
        timestampLabel: formatSeconds(ts),
      });
    }

    return { frames, durationSeconds: duration };
  } finally {
    video.src = '';
    URL.revokeObjectURL(objectUrl);
  }
}
