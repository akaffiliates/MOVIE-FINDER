import {
  AlertCircle,
  ClipboardPaste,
  Film,
  Globe,
  ImagePlus,
  Link2,
  Loader2,
  MessageSquareText,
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
} from '../types.ts';
import {
  compressImageFile,
  extractVideoKeyframes,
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

const QUICK_CLUES = [
  { label: 'Bollywood rain train', text: 'Hindi romantic movie where a girl misses her train at the station and runs alongside it while the guy reaches out his hand.' },
  { label: 'K-Drama red light game', text: 'Korean survival thriller series where contestants play red light green light in front of a giant mechanical doll.' },
  { label: 'Anime rain bus stop', text: 'Japanese animated film scene where a young girl waits at a forest bus stop in the rain beside a giant fluffy spirit holding a leaf.' },
  { label: 'Time loop beach battle', text: 'Sci-fi action movie where a soldier keeps waking up on the same day before an alien beach invasion and gets better each loop.' },
];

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
  const [description, setDescription] = useState('');
  const [frames, setFrames] = useState<ExtractedFrame[]>([]);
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
        const { frames: extracted, durationSeconds } = await extractVideoKeyframes(videoFile, 5);
        setFrames(extracted);
        const mins = Math.floor(durationSeconds / 60);
        const secs = Math.floor(durationSeconds % 60);
        setVideoDurationLabel(
          `${videoFile.name} · ${mins}:${String(secs).padStart(2, '0')} · ${extracted.length} frames extracted`
        );
        return;
      }

      const imageFiles = files.filter((f) => f.type.startsWith('image/'));
      if (imageFiles.length === 0) {
        throw new Error('Unsupported file type. Upload an MP4/WebM/MOV clip or a JPG/PNG/WebP screenshot.');
      }

      const compressed: ExtractedFrame[] = [];
      for (const img of imageFiles.slice(0, 6)) {
        const out = await compressImageFile(img, 'Screenshot');
        compressed.push(out);
      }
      setVideoDurationLabel(null);
      setFrames((prev) => [...prev, ...compressed].slice(0, 6));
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
    }, 600);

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

    if (mode === 'url') {
      const trimmed = url.trim();
      if (!trimmed) {
        setLocalError('Paste a TikTok, Instagram Reel, YouTube Shorts, X, or video URL.');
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
          frames: frames.map((f) => f.payload),
        },
        previewImages,
        previewMeta?.title || trimmed
      );
      return;
    }

    if (mode === 'upload') {
      if (frames.length === 0) {
        setLocalError('Upload a short video clip or paste/drop at least one screenshot.');
        return;
      }
      onSubmit(
        {
          mode: 'upload',
          hint: hint.trim() || undefined,
          region,
          frames: frames.map((f) => f.payload),
        },
        frames.map((f) => f.previewUrl),
        videoDurationLabel || `${frames.length} screenshot${frames.length > 1 ? 's' : ''}`
      );
      return;
    }

    const trimmedDesc = description.trim();
    if (trimmedDesc.length < 8) {
      setLocalError('Describe the scene, dialogue, actor, or plot moment in a few words.');
      return;
    }
    onSubmit(
      {
        mode: 'describe',
        description: trimmedDesc,
        region,
      },
      [],
      trimmedDesc
    );
  };

  return (
    <div className="w-full min-w-0 overflow-hidden rounded-xl border border-white/[0.1] bg-[#131316] p-4 sm:p-6">
      {/* Mode Switcher — strict 3-column grid so nothing ever overflows on mobile */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div
          role="tablist"
          aria-label="Identification method"
          className="grid w-full grid-cols-3 gap-1 rounded-lg border border-white/[0.06] bg-[#0A0A0B] p-1 sm:w-auto sm:inline-flex"
        >
          {(
            [
              { id: 'url', mobileLabel: 'URL', desktopLabel: 'Social URL', Icon: Link2 },
              { id: 'upload', mobileLabel: 'Upload', desktopLabel: 'Upload Clip', Icon: Upload },
              { id: 'describe', mobileLabel: 'Describe', desktopLabel: 'Describe', Icon: MessageSquareText },
            ] as const
          ).map(({ id, mobileLabel, desktopLabel, Icon }) => {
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
                className={`min-w-0 flex items-center justify-center gap-1.5 rounded-md px-2 py-2.5 sm:px-3.5 sm:py-2 text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#222228] text-[#F4F4F2]'
                    : 'text-[#9B9BA3] hover:text-[#F4F4F2]'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span className="sm:hidden truncate">{mobileLabel}</span>
                <span className="hidden sm:inline">{desktopLabel}</span>
              </button>
            );
          })}
        </div>

        {/* Region selector */}
        <label className="flex items-center gap-2 text-xs text-[#9B9BA3] shrink-0">
          <Globe className="h-3.5 w-3.5 shrink-0 text-[#9B9BA3]" />
          <span className="sr-only">Streaming region</span>
          <select
            value={region}
            onChange={(e) => onRegionChange(e.target.value)}
            className="w-full sm:w-auto rounded-md border border-white/[0.1] bg-[#0A0A0B] px-2.5 py-2 sm:py-1.5 text-xs font-medium text-[#F4F4F2] focus:border-[#F5A623] focus:outline-none cursor-pointer"
          >
            {SUPPORTED_REGIONS.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </label>
      </div>

      <form onSubmit={handleSubmit} className="mt-4 sm:mt-5 flex flex-col gap-3.5">
        {mode === 'url' && (
          <>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative min-w-0 w-full sm:flex-1">
                <Link2 className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6C6C75]" />
                <input
                  ref={initialFocusRef}
                  type="text"
                  inputMode="url"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="Paste clip URL (Reels, Shorts, TikTok)..."
                  className="h-12 w-full rounded-lg border border-white/[0.12] bg-[#0A0A0B] pl-10 pr-20 text-sm text-[#F4F4F2] placeholder:text-[#6C6C75] focus:border-[#F5A623] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handlePasteFromClipboard}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium text-[#F4F4F2] bg-white/[0.08] hover:bg-white/[0.14] whitespace-nowrap cursor-pointer transition-colors"
                >
                  <ClipboardPaste className="h-3.5 w-3.5" />
                  <span>Paste</span>
                </button>
              </div>
              <button
                type="submit"
                disabled={isSubmitting || isExtracting}
                className="inline-flex h-12 w-full sm:w-auto items-center justify-center gap-2 rounded-lg bg-[#F5A623] px-6 text-sm font-semibold text-[#0A0A0B] hover:bg-[#FFB840] disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5A623] focus-visible:ring-offset-2 focus-visible:ring-offset-[#131316]"
              >
                {isSubmitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Search className="h-4 w-4" />
                )}
                <span>Identify Clip</span>
              </button>
            </div>

            {isPreviewLoading && (
              <div className="flex items-center gap-2 text-xs text-[#9B9BA3]">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#F5A623]" />
                <span>Checking link preview...</span>
              </div>
            )}

            {previewMeta && !isPreviewLoading && (
              <div className="flex items-start gap-3 rounded-lg border border-white/[0.08] bg-[#0E0E11] p-3">
                {previewMeta.thumbnailDataUrl ? (
                  <img
                    src={previewMeta.thumbnailDataUrl}
                    alt={previewMeta.title || 'Clip thumbnail'}
                    referrerPolicy="no-referrer"
                    className="h-16 w-24 sm:w-28 shrink-0 rounded object-cover border border-white/[0.08]"
                  />
                ) : (
                  <div className="flex h-14 w-16 shrink-0 items-center justify-center rounded border border-white/[0.08] bg-[#18181C] text-[#9B9BA3]">
                    <Film className="h-5 w-5" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-xs text-[#9B9BA3] truncate">
                    {previewMeta.platform}
                    {previewMeta.author ? ` · ${previewMeta.author}` : ''}
                    {previewMeta.thumbnailFetched ? ' · Thumbnail ready' : ''}
                  </p>
                  {previewMeta.title ? (
                    <p className="mt-1 line-clamp-2 text-sm font-medium text-[#F4F4F2]">
                      {previewMeta.title}
                    </p>
                  ) : (
                    <p className="mt-1 text-xs leading-relaxed text-[#9B9BA3]">
                      {previewMeta.accessNote}
                    </p>
                  )}
                </div>
              </div>
            )}

            {/* Optional hint + attach screenshot (fixed mobile vertical height!) */}
            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
              <input
                type="text"
                value={hint}
                onChange={(e) => setHint(e.target.value)}
                placeholder="Optional clue: caption, dialogue, or actor"
                className="h-11 w-full sm:flex-1 rounded-lg border border-white/[0.08] bg-[#0E0E11] px-3.5 text-sm sm:text-xs text-[#F4F4F2] placeholder:text-[#6C6C75] focus:border-[#F5A623] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex h-11 w-full sm:w-auto items-center justify-center gap-1.5 rounded-lg border border-white/[0.1] bg-transparent px-4 text-xs font-medium text-[#C8C8CE] hover:text-[#F4F4F2] hover:border-white/[0.25] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                <ImagePlus className="h-3.5 w-3.5 shrink-0" />
                <span>{frames.length > 0 ? `${frames.length} frame added` : 'Add screenshot'}</span>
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
              className={`flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed px-4 py-8 text-center cursor-pointer transition-colors ${
                isDragging
                  ? 'border-[#F5A623] bg-[#F5A623]/[0.06]'
                  : 'border-white/[0.16] bg-[#0A0A0B] hover:border-white/[0.3]'
              }`}
            >
              {isExtracting ? (
                <>
                  <Loader2 className="h-6 w-6 animate-spin text-[#F5A623]" />
                  <p className="text-sm font-medium text-[#F4F4F2]">Extracting key frames...</p>
                </>
              ) : (
                <>
                  <Upload className="h-6 w-6 text-[#F5A623]" />
                  <p className="text-sm font-medium text-[#F4F4F2]">
                    Tap or drop a video clip or screenshot
                  </p>
                  <p className="text-xs text-[#9B9BA3]">
                    MP4, WebM, MOV, JPG, PNG, WebP · Ctrl+V paste supported
                  </p>
                </>
              )}
            </div>

            {frames.length > 0 && (
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between text-xs text-[#9B9BA3]">
                  <span className="truncate">
                    {videoDurationLabel || `${frames.length} screenshot${frames.length > 1 ? 's' : ''} ready`}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setFrames([]);
                      setVideoDurationLabel(null);
                    }}
                    className="inline-flex items-center gap-1 text-[#9B9BA3] hover:text-[#F4F4F2] whitespace-nowrap cursor-pointer shrink-0 ml-2"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Clear</span>
                  </button>
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                  {frames.map((frame) => (
                    <div
                      key={frame.id}
                      className="group relative aspect-video overflow-hidden rounded-md border border-white/[0.1] bg-[#0A0A0B]"
                    >
                      <img
                        src={frame.previewUrl}
                        alt={frame.timestampLabel || 'Frame preview'}
                        className="h-full w-full object-cover"
                      />
                      {frame.timestampLabel && (
                        <span className="absolute bottom-1 left-1 rounded bg-black/75 px-1.5 py-0.5 font-mono text-[10px] text-[#F4F4F2] tabular-nums">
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
                        className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded bg-black/80 text-[#F4F4F2] sm:hidden sm:group-hover:flex cursor-pointer"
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
                placeholder="Optional hint: language, actor, or dialogue"
                className="h-11 w-full sm:flex-1 rounded-lg border border-white/[0.08] bg-[#0E0E11] px-3.5 text-sm text-[#F4F4F2] placeholder:text-[#6C6C75] focus:border-[#F5A623] focus:outline-none"
              />
              <button
                type="submit"
                disabled={isSubmitting || isExtracting}
                className="inline-flex h-11 w-full sm:w-auto items-center justify-center gap-2 rounded-lg bg-[#F5A623] px-6 text-sm font-semibold text-[#0A0A0B] hover:bg-[#FFB840] disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                {isSubmitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Search className="h-4 w-4" />
                )}
                <span>Identify Frames</span>
              </button>
            </div>
          </>
        )}

        {mode === 'describe' && (
          <>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe the scene, dialogue, setting, or actor (Hollywood, Bollywood, K-Drama, Anime, TV shows)..."
              className="w-full resize-none rounded-lg border border-white/[0.12] bg-[#0A0A0B] px-4 py-3 text-sm leading-relaxed text-[#F4F4F2] placeholder:text-[#6C6C75] focus:border-[#F5A623] focus:outline-none"
            />
            <div className="flex flex-wrap gap-1.5">
              {QUICK_CLUES.map((clue) => (
                <button
                  key={clue.label}
                  type="button"
                  onClick={() => setDescription(clue.text)}
                  className="rounded-md border border-white/[0.08] bg-[#0E0E11] px-2.5 py-1.5 text-[11px] font-medium text-[#9B9BA3] hover:border-[#F5A623]/40 hover:text-[#F4F4F2] cursor-pointer transition-colors"
                >
                  {clue.label}
                </button>
              ))}
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={isSubmitting}
                className="inline-flex h-11 w-full sm:w-auto items-center justify-center gap-2 rounded-lg bg-[#F5A623] px-6 text-sm font-semibold text-[#0A0A0B] hover:bg-[#FFB840] disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                {isSubmitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Search className="h-4 w-4" />
                )}
                <span>Find Movie</span>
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
            className="flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
            <span>{localError}</span>
          </div>
        )}
      </form>

      <p className="mt-4 text-xs leading-relaxed text-[#6C6C75]">
        TikTok · Instagram Reels · YouTube Shorts · X · Facebook · Reddit · Vimeo · Real poster &amp; streaming lookup
      </p>
    </div>
  );
}
