import { Check, Clapperboard, Disc3, Globe2, Image, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { InputMode } from '../types.ts';

interface ScanningStateProps {
  mode: InputMode;
  previewFrames: string[];
  queryText: string;
}

const STEPS_BY_MODE: Record<InputMode, string[]> = {
  url: [
    'Connecting to video stream, captions & metadata',
    'Reading subtitles (OCR), audio & ignoring edit overlays',
    'Identifying actors & cross-checking movie databases',
    'Verifying official poster, cast, timestamp & streaming',
  ],
  upload: [
    'Extracting sharp non-blank timestamped frames',
    'Reading subtitles (OCR), faces, costumes & props',
    'Cross-checking candidates against real movie databases',
    'Verifying official poster, cast & streaming links',
  ],
};

const CINEMA_TIPS = [
  'Public YouTube and direct MP4 links are analyzed with full video and audio for higher accuracy.',
  'Tip: Press Ctrl+V (or Cmd+V) anywhere on desktop to paste a screenshot straight from your clipboard.',
  'Supports Hollywood, Bollywood, South Indian films, K-Dramas, Japanese Anime, and Web Series.',
  'If Instagram or Facebook blocks direct video access, 1 clear screenshot gives a much stronger match.',
  'Official movie posters and cast details are verified against real catalog databases.',
];

export function ScanningState({ mode, previewFrames, queryText }: ScanningStateProps) {
  const [stepIndex, setStepIndex] = useState(0);
  const [progress, setProgress] = useState(12);
  const [tipIndex, setTipIndex] = useState(0);
  const [activeFrameIdx, setActiveFrameIdx] = useState(0);

  const steps = STEPS_BY_MODE[mode];

  useEffect(() => {
    setStepIndex(0);
    setProgress(12);
    const timers = [
      setTimeout(() => setStepIndex(1), 1300),
      setTimeout(() => setStepIndex(2), 3400),
      setTimeout(() => setStepIndex(3), 5800),
    ];

    const progInterval = setInterval(() => {
      setProgress((prev) => {
        if (prev >= 94) return 94;
        const bump = prev < 50 ? 4.5 : prev < 75 ? 2.5 : 1;
        return Math.min(94, Math.round((prev + bump) * 10) / 10);
      });
    }, 320);

    const tipInterval = setInterval(() => {
      setTipIndex((prev) => (prev + 1) % CINEMA_TIPS.length);
    }, 3400);

    const frameInterval =
      previewFrames.length > 1
        ? setInterval(() => {
            setActiveFrameIdx((prev) => (prev + 1) % previewFrames.length);
          }, 1100)
        : null;

    return () => {
      timers.forEach(clearTimeout);
      clearInterval(progInterval);
      clearInterval(tipInterval);
      if (frameInterval) clearInterval(frameInterval);
    };
  }, [mode, previewFrames.length]);

  const featuredFrame = previewFrames[activeFrameIdx];

  return (
    <section
      aria-live="polite"
      className="ct-card mx-auto max-w-[920px] overflow-hidden rounded-2xl"
    >
      {/* Top amber-to-emerald animated progress bar */}
      <div className="relative h-1.5 w-full overflow-hidden bg-surface-soft">
        <div
          className="h-full bg-gradient-to-r from-amber-400 via-amber-500 to-emerald-500 transition-all duration-300 ease-out"
          style={{ width: `${progress}%` }}
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-8 p-6 sm:p-8 md:p-10 items-center">
        {/* Left: Animated Viewfinder */}
        <div className="md:col-span-5">
          <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl border border-line bg-surface-soft shadow-inner">
            {featuredFrame ? (
              <>
                <img
                  src={featuredFrame}
                  alt="Frame being analyzed"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover transition-opacity duration-500"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/25 via-transparent to-transparent" />
              </>
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center gap-4 bg-gradient-to-br from-amber-500/10 via-surface-soft to-emerald-500/10 p-6">
                <div className="relative flex h-20 w-20 items-center justify-center">
                  <Disc3 className="animate-reel-spin h-20 w-20 text-amber-500/35" strokeWidth={1.4} />
                  <Clapperboard className="absolute h-8 w-8 text-accent" />
                </div>
                <div className="flex items-end gap-1.5 h-6">
                  {[0, 0.15, 0.3, 0.45, 0.2, 0.38, 0.1].map((delay, i) => (
                    <span
                      key={i}
                      className="animate-eq-bar w-1 h-full rounded-full bg-gradient-to-t from-amber-500 to-emerald-500"
                      style={{ animationDelay: `${delay}s` }}
                    />
                  ))}
                </div>
              </div>
            )}

            <div className="animate-scan-vertical pointer-events-none absolute inset-x-0 top-0 h-full">
              <div className="h-[2.5px] w-full bg-gradient-to-r from-amber-400 via-orange-500 to-emerald-500 shadow-[0_0_16px_2px_rgba(245,158,11,0.6)]" />
            </div>

            <span className="pointer-events-none absolute left-3 top-3 h-4 w-4 border-l-2 border-t-2 border-amber-500" />
            <span className="pointer-events-none absolute right-3 top-3 h-4 w-4 border-r-2 border-t-2 border-amber-500" />
            <span className="pointer-events-none absolute bottom-3 left-3 h-4 w-4 border-b-2 border-l-2 border-emerald-500" />
            <span className="pointer-events-none absolute bottom-3 right-3 h-4 w-4 border-b-2 border-r-2 border-emerald-500" />

            {previewFrames.length > 1 && (
              <div className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-md bg-black/75 px-2.5 py-0.5 font-mono text-[10px] text-white tabular-nums">
                Frame {activeFrameIdx + 1} / {previewFrames.length}
              </div>
            )}
          </div>

          {previewFrames.length > 1 && (
            <div className="mt-3 grid grid-cols-5 gap-1.5">
              {previewFrames.slice(0, 5).map((src, idx) => (
                <div
                  key={idx}
                  className={`aspect-video overflow-hidden rounded-md border transition-all ${
                    idx === activeFrameIdx
                      ? 'border-amber-500 opacity-100 shadow-sm'
                      : 'border-line opacity-50'
                  }`}
                >
                  <img
                    src={src}
                    alt={`Clip thumbnail ${idx + 1}`}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right: Progress & Steps */}
        <div className="md:col-span-7 flex flex-col gap-5 min-w-0">
          <div>
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs font-semibold text-accent">Scanning clip</p>
              <span className="font-mono text-xs font-semibold text-verified tabular-nums">
                {Math.round(progress)}%
              </span>
            </div>
            <h2 className="mt-1.5 font-display text-2xl sm:text-3xl font-bold text-ink">
              Finding the exact movie...
            </h2>
            {queryText && (
              <p className="mt-1.5 truncate text-xs sm:text-sm text-ink-muted">{queryText}</p>
            )}
          </div>

          <ol className="flex flex-col gap-2.5">
            {steps.map((label, idx) => {
              const done = idx < stepIndex;
              const active = idx === stepIndex;
              const StepIcon =
                idx === 0 ? Search : idx === 1 ? Globe2 : idx === 2 ? Clapperboard : Image;
              return (
                <li
                  key={label}
                  className={`flex items-center gap-3 rounded-xl border px-3.5 py-2.5 text-sm transition-colors ${
                    done
                      ? 'border-emerald-500/30 bg-verified-soft text-ink'
                      : active
                      ? 'border-amber-400/50 bg-accent-soft font-semibold text-ink shadow-sm'
                      : 'border-line bg-surface-soft text-ink-soft'
                  }`}
                >
                  <span
                    className={`flex h-6 w-6 items-center justify-center rounded-full shrink-0 ${
                      done
                        ? 'bg-emerald-500 text-white'
                        : active
                        ? 'bg-gradient-to-br from-amber-400 to-orange-500 text-white'
                        : 'bg-surface border border-line text-ink-soft'
                    }`}
                  >
                    {done ? (
                      <Check className="h-3.5 w-3.5" />
                    ) : (
                      <StepIcon className="h-3.5 w-3.5" />
                    )}
                  </span>
                  <span className="truncate">{label}</span>
                </li>
              );
            })}
          </ol>

          <div className="border-t border-line pt-4">
            <p
              key={tipIndex}
              className="animate-fade-slide text-xs leading-relaxed text-ink-muted"
            >
              {CINEMA_TIPS[tipIndex]}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
