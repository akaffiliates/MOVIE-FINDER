import type { IdentificationResult } from '../types.ts';

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines) {
        const last = lines[maxLines - 1];
        lines[maxLines - 1] = `${last.replace(/[.,;:\s]+$/, '')}...`;
        return lines;
      }
    }
  }
  if (current && lines.length < maxLines) lines.push(current);
  return lines;
}

export async function downloadResultShareCard(result: IdentificationResult): Promise<void> {
  const width = 1080;
  const height = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is unavailable.');

  // Obsidian background
  ctx.fillStyle = '#0A0A0B';
  ctx.fillRect(0, 0, width, height);

  // Subtle warm top glow
  const glow = ctx.createRadialGradient(width * 0.5, 180, 60, width * 0.5, 220, 680);
  glow.addColorStop(0, 'rgba(245, 166, 35, 0.16)');
  glow.addColorStop(1, 'rgba(10, 10, 11, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  // Poster frame
  const posterSrc = result.posterDataUrl || result.analyzedFrames?.[0];
  const posterW = 460;
  const posterH = 660;
  const posterX = (width - posterW) / 2;
  const posterY = 120;

  ctx.save();
  ctx.fillStyle = '#18181D';
  ctx.beginPath();
  ctx.roundRect(posterX, posterY, posterW, posterH, 24);
  ctx.fill();
  ctx.clip();

  if (posterSrc) {
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = reject;
        el.src = posterSrc;
      });
      const scale = Math.max(posterW / img.naturalWidth, posterH / img.naturalHeight);
      const drawW = img.naturalWidth * scale;
      const drawH = img.naturalHeight * scale;
      ctx.drawImage(
        img,
        posterX + (posterW - drawW) / 2,
        posterY + (posterH - drawH) / 2,
        drawW,
        drawH
      );
    } catch {
      // keep clean slate card
    }
  }
  ctx.restore();

  // Poster hairline border
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(posterX, posterY, posterW, posterH, 24);
  ctx.stroke();

  // Brand top mark
  ctx.fillStyle = '#F5A623';
  ctx.font = '700 28px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('CineTrace', width / 2, 74);

  // Metadata line
  const metaLine = [result.mediaType, result.year, result.rating].filter(Boolean).join('  ·  ');
  ctx.fillStyle = '#9B9BA3';
  ctx.font = '500 24px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(metaLine, width / 2, 835);

  // Title
  ctx.fillStyle = '#F4F4F2';
  ctx.font = '700 54px "Bricolage Grotesque", sans-serif';
  const titleLines = wrapLines(ctx, result.title, 900, 2);
  let cursorY = 910;
  for (const line of titleLines) {
    ctx.fillText(line, width / 2, cursorY);
    cursorY += 64;
  }

  // Scene Timestamp
  const sceneBadge = [result.seasonEpisode, result.sceneTimestamp].filter(Boolean).join('  ·  ');
  if (sceneBadge) {
    ctx.fillStyle = '#F5A623';
    ctx.font = '500 28px "JetBrains Mono", monospace';
    ctx.fillText(sceneBadge, width / 2, cursorY + 22);
    cursorY += 66;
  }

  // Cast / Director
  const credit = result.directorOrCreator
    ? `Directed by ${result.directorOrCreator}`
    : result.cast.slice(0, 3).join(' · ');
  if (credit) {
    ctx.fillStyle = '#C8C8CE';
    ctx.font = '400 24px "Plus Jakarta Sans", sans-serif';
    ctx.fillText(credit, width / 2, cursorY + 20);
  }

  // Streaming footer
  if (result.whereToWatch.length > 0) {
    ctx.fillStyle = '#6C6C75';
    ctx.font = '500 21px "Plus Jakarta Sans", sans-serif';
    const platforms = result.whereToWatch
      .slice(0, 4)
      .map((w) => w.platform)
      .join(' · ');
    ctx.fillText(`Watch on: ${platforms}`, width / 2, height - 110);
  }

  ctx.fillStyle = '#6C6C75';
  ctx.font = '400 20px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Found with CineTrace · Clip-to-Movie Finder', width / 2, height - 56);

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('Could not generate share card.');
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safeName = result.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  a.href = url;
  a.download = `cinetrace-${safeName || 'movie'}.png`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
