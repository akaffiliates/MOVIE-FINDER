import {
  AlertCircle,
  ClipboardPaste,
  Film,
  Globe,
  ImagePlus,
  Link2,
  Loader2,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  SUPPORTED_REGIONS,
  type ClipPreviewMeta,
  type IdentifyRequest,
  type InputMode,
  type VideoPayload,
} from '../types.ts';
import {
  compressImageFile,
  extractVideoKeyframes,
  fileToVideoPayload,
  type ExtractedFrame,
} from '../utils/frameExtractor.ts';

interface FinderWorkbenchProps {
  mode: InputMode;
  onModeChange: (mode: InputMode) => void;
  region: string;
  onRegionChange: (region: string) => void;
  isSubmitting: boolean;
  onSubmit: (request: IdentifyRequest, previewImages: string[], querySummary: string) => void;
  initialFocusRef?: React.RefObject<HTMLInputElement | null>;
}

export function FinderWorkbench({
  mode,
  onModeChange,
  region,
  onRegionChange,
  isSubmitting,
  onSubmit,
  initialFocusRef,
}: FinderWorkbenchProps) {
  const [url, setUrl] = useState('');
  const [hint, setHint] = useState('');
  const [frames, setFrames] = useState<ExtractedFrame[]>([]);
  const [videoPayload, setVideoPayload] = useState<VideoPayload | null>(null);
  const [previewMeta, setPreviewMeta] = useState<ClipPreviewMeta | null>(null);
  const [isPreviewLoading, setIsPreviewLoading] = useState(false);
  const [isExtracting, setIsExtracting] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [videoDurationLabel, setVideoDurationLabel] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const lastPreviewedUrlRef = useRef('');

  const addFiles = useCallback(async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    setLocalError(null);
    setIsExtracting(true);
    try {
      const videoFile = files.find((f) => f.type.startsWith('video/'));
      if (videoFile) {
        if (videoFile.size > 200 * 1024 * 1024) {
          throw new Error('Please choose a video clip smaller than 200 MB.');
        }
        const [{ frames: extracted, durationSeconds }, inlineVideo] = await Promise.all([
          extractVideoKeyframes(videoFile),
          fileToVideoPayload(videoFile),
        ]);
        setFrames(extracted);
        setVideoPayload(inlineVideo ? { ...inlineVideo, durationSeconds } : null);
        const mins = Math.floor(durationSeconds / 60);
        const secs = Math.floor(durationSeconds % 60);
        setVideoDurationLabel(
          `${videoFile.name} · ${mins}:${String(secs).padStart(2, '0')} · ${extracted.length} frames${
            inlineVideo ? ' + audio/video' : ''
          }`
        );
        return;
      }

      const imageFiles = files.filter((f) => f.type.startsWith('image/'));
      if (imageFiles.length === 0) {
        throw new Error('Unsupported file type. Upload an MP4/WebM/MOV clip or a JPG/PNG/WebP screenshot.');
      }

      const compressed: ExtractedFrame[] = [];
      for (const img of imageFiles.slice(0, 15)) {
        const out = await compressImageFile(img, 'Screenshot');
        compressed.push(out);
      }
      setVideoPayload(null);
      setVideoDurationLabel(null);
      setFrames((prev) => [...prev, ...compressed].slice(0, 15));
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Could not read that file.');
    } finally {
      setIsExtracting(false);
    }
  }, []);

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      const imageItems: File[] = [];
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) imageItems.push(file);
        }
      }
      if (imageItems.length > 0) {
        e.preventDefault();
        onModeChange('upload');
        void addFiles(imageItems);
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [addFiles, onModeChange]);

  useEffect(() => {
    const trimmed = url.trim();
    if (mode !== 'url' || !trimmed || trimmed.length < 10 || !trimmed.includes('.')) {
      setPreviewMeta(null);
      lastPreviewedUrlRef.current = '';
      return;
    }
    if (trimmed === lastPreviewedUrlRef.current) return;

    const timer = setTimeout(async () => {
      lastPreviewedUrlRef.current = trimmed;
      setIsPreviewLoading(true);
      try {
        const res = await fetch('/api/preview-url', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: trimmed }),
        });
        if (res.ok) {
          const data = (await res.json()) as ClipPreviewMeta;
          if (lastPreviewedUrlRef.current === trimmed) {
            setPreviewMeta(data);
          }
        } else {
          setPreviewMeta(null);
        }
      } catch {
        setPreviewMeta(null);
      } finally {
        setIsPreviewLoading(false);
      }
    }, 550);

    return () => clearTimeout(timer);
  }, [url, mode]);

  const handlePasteFromClipboard = async () => {
    setLocalError(null);
    try {
      const text = await navigator.clipboard.readText();
      if (text && text.trim()) {
        setUrl(text.trim());
      } else {
        setLocalError('Clipboard does not contain a link yet. Copy a clip URL first.');
      }
    } catch {
      setLocalError('Clipboard access was blocked by your browser. Press Ctrl+V (or Cmd+V) to paste.');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);

    const buildPayloads = () => {
      const out = frames.map((f) => f.payload);
      // When 1–2 screenshots are uploaded, attach zoomed face/center/subtitle crops (up to 5+ views)
      if (frames.length <= 2 && !videoPayload) {
        for (const f of frames) {
          if (f.extraPayloads?.length) out.push(...f.extraPayloads);
        }
      }
      return out.slice(0, 18);
    };

    if (mode === 'url') {
      const trimmed = url.trim();
      if (!trimmed) {
        setLocalError('Paste a YouTube, MP4, Reels, TikTok, Facebook, or X video URL.');
        return;
      }
      const previewImages = previewMeta?.thumbnailDataUrl
        ? [previewMeta.thumbnailDataUrl, ...frames.map((f) => f.previewUrl)].slice(0, 6)
        : frames.map((f) => f.previewUrl).slice(0, 6);

      onSubmit(
        {
          mode: 'url',
          url: trimmed,
          hint: hint.trim() || undefined,
          region,
          frames: buildPayloads(),
        },
        previewImages,
        previewMeta?.title || trimmed
      );
      return;
    }

    if (frames.length === 0) {
      setLocalError('Upload a screenshot or short video clip (MP4, WebM, MOV, JPG, PNG, WebP).');
      return;
    }
    onSubmit(
      {
        mode: 'upload',
        hint: hint.trim() || undefined,
        region,
        frames: buildPayloads(),
        video: videoPayload || undefined,
      },
      frames.slice(0, 6).map((f) => f.previewUrl),
      videoDurationLabel ||
        `${frames.length} screenshot${frames.length > 1 ? 's' : ''} (${
          frames.length <= 2 ? '5-view deep scan' : 'multi-frame scan'
        })`
    );
  };

  return (
    <div className="ct-card w-full min-w-0 overflow-hidden rounded-2xl p-4 sm:p-6">
      {/* Mode Switcher — ONLY URL and Screenshot/Clip */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div
          role="tablist"
          aria-label="Identification method"
          className="grid w-full grid-cols-2 gap-1.5 rounded-xl border border-line bg-surface-soft p-1 sm:w-auto sm:inline-flex"
        >
          {(
            [
              { id: 'url', label: 'Video URL', Icon: Link2 },
              { id: 'upload', label: 'Screenshot / Clip', Icon: Upload },
            ] as const
          ).map(({ id, label, Icon }) => {
            const active = mode === id;
            return (
              <button
                key={id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => {
                  setLocalError(null);
                  onModeChange(id);
                }}
                className={`min-w-0 flex items-center justify-center gap-2 rounded-lg px-3.5 py-2.5 sm:py-2 text-xs sm:text-sm font-semibold whitespace-nowrap cursor-pointer transition-all ${
                  active
                    ? 'bg-gradient-to-r from-amber-400 via-amber-500 to-orange-500 text-white shadow-sm'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{label}</span>
              </button>
            );
          })}
        </div>

        {/* Region selector */}
        <label className="flex items-center gap-2 text-xs text-ink-muted shrink-0">
          <Globe className="h-3.5 w-3.5 shrink-0 text-verified" />
          <span className="sr-only">Streaming region</span>
          <select
            value={region}
            onChange={(e) => onRegionChange(e.target.value)}
            className="w-full sm:w-auto rounded-lg border border-line bg-surface-soft px-3 py-2 sm:py-1.5 text-xs font-semibold text-ink focus:border-amber-500 focus:outline-none cursor-pointer"
          >
            {SUPPORTED_REGIONS.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </label>
      </div>

      <form onSubmit={handleSubmit} className="mt-5 flex flex-col gap-3.5">
        {mode === 'url' && (
          <>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative min-w-0 w-full sm:flex-1">
                <Link2 className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-soft" />
                <input
                  ref={initialFocusRef}
                  type="text"
                  inputMode="url"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="Paste YouTube, MP4, Reels, TikTok, or FB link..."
                  className="h-12 w-full rounded-xl border border-line-strong bg-surface-soft pl-10 pr-20 text-sm text-ink placeholder:text-ink-soft focus:border-amber-500 focus:bg-surface focus:outline-none transition-colors"
                />
                <button
                  type="button"
                  onClick={handlePasteFromClipboard}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex items-center gap-1 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs font-semibold text-ink shadow-sm hover:border-amber-400 hover:text-accent whitespace-nowrap cursor-pointer transition-colors"
                >
                  <ClipboardPaste className="h-3.5 w-3.5" />
                  <span>Paste</span>
                </button>
              </div>
              <button
                type="submit"
                disabled={isSubmitting || isExtracting}
                className="ct-btn-amber inline-flex h-12 w-full sm:w-auto items-center justify-center gap-2 rounded-xl px-6 text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 focus-visible:ring-offset-2"
              >
                {isSubmitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Search className="h-4 w-4" />
                )}
                <span>Identify Movie</span>
              </button>
            </div>

            {isPreviewLoading && (
              <div className="flex items-center gap-2 text-xs text-ink-muted">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-accent" />
                <span>Checking video link...</span>
              </div>
            )}

            {previewMeta && !isPreviewLoading && (
              <div className="flex items-start gap-3 rounded-xl border border-line bg-surface-soft p-3">
                {previewMeta.thumbnailDataUrl ? (
                  <img
                    src={previewMeta.thumbnailDataUrl}
                    alt={previewMeta.title || 'Clip thumbnail'}
                    referrerPolicy="no-referrer"
                    className="h-16 w-24 sm:w-28 shrink-0 rounded-lg object-cover border border-line shadow-sm"
                  />
                ) : (
                  <div className="flex h-14 w-16 shrink-0 items-center justify-center rounded-lg border border-line bg-surface text-accent">
                    <Film className="h-5 w-5" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-medium text-ink-muted truncate">
                    <span>{previewMeta.platform}</span>
                    {previewMeta.author ? ` · ${previewMeta.author}` : ''}
                    {previewMeta.supportsDirectVideoAnalysis && (
                      <span className="font-semibold text-verified"> · Full video &amp; audio ready</span>
                    )}
                    {!previewMeta.supportsDirectVideoAnalysis && previewMeta.thumbnailFetched && (
                      <span className="font-semibold text-accent"> · Thumbnail &amp; metadata only</span>
                    )}
                  </p>
                  {previewMeta.title ? (
                    <p className="mt-1 line-clamp-2 text-sm font-semibold text-ink">
                      {previewMeta.title}
                    </p>
                  ) : (
                    <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                      {previewMeta.accessNote}
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* Attach screenshot button alongside optional URL for blocked platforms */}
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
              <input
                type="text"
                value={hint}
                onChange={(e) => setHint(e.target.value)}
                placeholder="Optional: actor name or spoken line from the clip"
                className="h-11 w-full sm:flex-1 rounded-xl border border-line bg-surface-soft px-3.5 text-sm sm:text-xs text-ink placeholder:text-ink-soft focus:border-amber-500 focus:bg-surface focus:outline-none transition-colors"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex h-11 w-full sm:w-auto items-center justify-center gap-1.5 rounded-xl border border-line-strong bg-surface px-4 text-xs font-semibold text-ink shadow-sm hover:border-amber-400 hover:text-accent whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                <ImagePlus className="h-4 w-4 shrink-0 text-accent" />
                <span>{frames.length > 0 ? `${frames.length} screenshot added` : 'Add screenshot'}</span>
              </button>
            </div>
          </>
        )}

        {mode === 'upload' && (
          <>
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                if (e.dataTransfer.files) void addFiles(e.dataTransfer.files);
              }}
              onClick={() => fileInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              className={`flex flex-col items-center justify-center gap-2.5 rounded-xl border-2 border-dashed px-4 py-9 text-center cursor-pointer transition-all ${
                isDragging
                  ? 'border-amber-500 bg-accent-soft'
                  : 'border-amber-400/50 bg-surface-soft hover:border-amber-500 hover:bg-accent-soft/60'
              }`}
            >
              {isExtracting ? (
                <>
                  <Loader2 className="h-7 w-7 animate-spin text-accent" />
                  <p className="text-sm font-semibold text-ink">Extracting key frames...</p>
                </>
              ) : (
                <>
                  <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 via-amber-500 to-orange-500 text-white shadow-md">
                    <Upload className="h-5 w-5" />
                  </span>
                  <p className="text-sm font-semibold text-ink">
                    Tap or drop a movie screenshot or short video
                  </p>
                  <p className="text-xs text-ink-muted">
                    JPG, PNG, WebP, MP4, WebM, MOV · Ctrl+V paste supported
                  </p>
                </>
              )}
            </div>

            {frames.length > 0 && (
              <div className="flex flex-col gap-2.5">
                <div className="flex items-center justify-between text-xs text-ink-muted">
                  <span className="truncate font-medium">
                    {videoDurationLabel || `${frames.length} screenshot${frames.length > 1 ? 's' : ''} ready`}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setFrames([]);
                      setVideoPayload(null);
                      setVideoDurationLabel(null);
                    }}
                    className="inline-flex items-center gap-1 font-medium text-ink-muted hover:text-rose-600 whitespace-nowrap cursor-pointer shrink-0 ml-2"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Clear</span>
                  </button>
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                  {frames.map((frame) => (
                    <div
                      key={frame.id}
                      className="group relative aspect-video overflow-hidden rounded-lg border border-line bg-surface-soft shadow-sm"
                    >
                      <img
                        src={frame.previewUrl}
                        alt={frame.timestampLabel || 'Frame preview'}
                        className="h-full w-full object-cover"
                      />
                      {frame.timestampLabel && (
                        <span className="absolute bottom-1 left-1 rounded bg-black/75 px-1.5 py-0.5 font-mono text-[10px] text-white tabular-nums">
                          {frame.timestampLabel}
                        </span>
                      )}
                      <button
                        type="button"
                        aria-label="Remove frame"
                        onClick={(e) => {
                          e.stopPropagation();
                          setFrames((prev) => prev.filter((item) => item.id !== frame.id));
                        }}
                        className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/80 text-white sm:hidden sm:group-hover:flex cursor-pointer"
                      >
                        ×
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-col gap-2.5 sm:flex-row">
              <input
                type="text"
                value={hint}
                onChange={(e) => setHint(e.target.value)}
                placeholder="Optional: language or actor visible in the frame"
                className="h-11 w-full sm:flex-1 rounded-xl border border-line bg-surface-soft px-3.5 text-sm text-ink placeholder:text-ink-soft focus:border-amber-500 focus:bg-surface focus:outline-none transition-colors"
              />
              <button
                type="submit"
                disabled={isSubmitting || isExtracting}
                className="ct-btn-amber inline-flex h-11 w-full sm:w-auto items-center justify-center gap-2 rounded-xl px-6 text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isSubmitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Search className="h-4 w-4" />
                )}
                <span>Identify Movie</span>
              </button>
            </div>
          </>
        )}

        <input
          ref={fileInputRef}
          type="file"
          accept="video/mp4,video/webm,video/quicktime,image/jpeg,image/png,image/webp"
          multiple
          onChange={(e) => {
            if (e.target.files) {
              void addFiles(e.target.files);
              e.target.value = '';
            }
          }}
          className="hidden"
        />

        {localError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />
            <span>{localError}</span>
          </div>
        )}
      </form>

      <p className="mt-4 text-xs leading-relaxed text-ink-soft">
        Supports YouTube &amp; Shorts · Direct MP4/WebM · Screenshots · Reels, TikTok, Facebook &amp; X
      </p>
    </div>
  );
}
