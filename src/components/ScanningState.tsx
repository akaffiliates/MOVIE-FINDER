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
    'Reading link metadata & thumbnail',
    'Scanning visual frames & web references',
    'Matching real title, episode & timecode',
    'Fetching official poster & streaming info',
  ],
  upload: [
    'Reading extracted video keyframes',
    'Analyzing faces, costumes, sets & captions',
    'Cross-referencing movies, series & anime',
    'Fetching official poster & streaming info',
  ],
  describe: [
    'Analyzing scene clues & dialogue details',
    'Searching global & regional cinema records',
    'Verifying exact match & scene timing',
    'Fetching official poster & streaming info',
  ],
};

const CINEMA_TIPS = [
  'Fan edits often swap music, flip frames, or crop to 9:16 — CineTrace looks past edits to find the original scene.',
  'Tip: You can press Ctrl+V (or Cmd+V) anywhere to paste a screenshot straight from your clipboard.',
  'Supports Hollywood, Bollywood, South Indian films, K-Dramas, Japanese Anime, and Web Series.',
  'Once matched, you can download a poster share card or ask about the song playing in that scene.',
  'Official movie posters and ratings are fetched from real catalog sources like Apple TV, TVMaze, and MyAnimeList.',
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
      className="mx-auto max-w-[920px] overflow-hidden rounded-2xl border border-white/[0.1] bg-[#131316]"
    >
      {/* Top animated progress hairline */}
      <div className="relative h-1 w-full overflow-hidden bg-white/[0.06]">
        <div
          className="h-full bg-[#F5A623] transition-all duration-300 ease-out"
          style={{ width: `${progress}%` }}
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-8 p-6 sm:p-8 md:p-10 items-center">
        {/* Left: Interactive Animated Cinema Viewfinder */}
        <div className="md:col-span-5">
          <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl border border-white/[0.1] bg-[#0A0A0B]">
            {featuredFrame ? (
              <>
                <img
                  src={featuredFrame}
                  alt="Frame being analyzed"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover opacity-80 transition-opacity duration-500"
                />
                <div className="absolute inset-0 bg-[#0A0A0B]/25" />
              </>
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center gap-4 bg-gradient-to-br from-[#16161B] via-[#0E0E12] to-[#0A0A0B] p-6">
                <div className="relative flex h-20 w-20 items-center justify-center">
                  <Disc3 className="animate-reel-spin h-20 w-20 text-[#F5A623]/25" strokeWidth={1.3} />
                  <Clapperboard className="absolute h-8 w-8 text-[#F5A623]" />
                </div>
                <div className="flex items-end gap-1.5 h-6">
                  {[0, 0.15, 0.3, 0.45, 0.2, 0.38, 0.1].map((delay, i) => (
                    <span
                      key={i}
                      className="animate-eq-bar w-1 h-full rounded-full bg-[#F5A623]"
                      style={{ animationDelay: `${delay}s` }}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* Animated amber viewfinder scanline */}
            <div className="animate-scan-vertical pointer-events-none absolute inset-x-0 top-0 h-full">
              <div className="h-[2px] w-full bg-[#F5A623] shadow-[0_0_16px_2px_rgba(245,166,35,0.65)]" />
            </div>

            {/* Corner viewfinder brackets */}
            <span className="pointer-events-none absolute left-3 top-3 h-4 w-4 border-l-2 border-t-2 border-[#F5A623]" />
            <span className="pointer-events-none absolute right-3 top-3 h-4 w-4 border-r-2 border-t-2 border-[#F5A623]" />
            <span className="pointer-events-none absolute bottom-3 left-3 h-4 w-4 border-b-2 border-l-2 border-[#F5A623]" />
            <span className="pointer-events-none absolute bottom-3 right-3 h-4 w-4 border-b-2 border-r-2 border-[#F5A623]" />

            {previewFrames.length > 1 && (
              <div className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded bg-black/75 px-2 py-0.5 font-mono text-[10px] text-[#F4F4F2] tabular-nums">
                Frame {activeFrameIdx + 1} / {previewFrames.length}
              </div>
            )}
          </div>

          {previewFrames.length > 1 && (
            <div className="mt-3 grid grid-cols-5 gap-1.5">
              {previewFrames.slice(0, 5).map((src, idx) => (
                <div
                  key={idx}
                  className={`aspect-video overflow-hidden rounded border transition-all ${
                    idx === activeFrameIdx
                      ? 'border-[#F5A623] opacity-100'
                      : 'border-white/[0.08] opacity-45'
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

        {/* Right: Progress + Live Steps + Rotating Tip */}
        <div className="md:col-span-7 flex flex-col gap-6 min-w-0">
          <div>
            <div className="flex items-center justify-between gap-3">
              <p className="text-xs font-semibold text-[#F5A623]">Tracing clip</p>
              <span className="font-mono text-xs font-medium text-[#9B9BA3] tabular-nums">
                {Math.round(progress)}%
              </span>
            </div>
            <h2 className="mt-1.5 font-display text-2xl sm:text-3xl font-bold text-[#F4F4F2]">
              Finding the exact movie...
            </h2>
            {queryText && (
              <p className="mt-1.5 truncate text-xs sm:text-sm text-[#9B9BA3]">{queryText}</p>
            )}
          </div>

          <ol className="flex flex-col gap-3">
            {steps.map((label, idx) => {
              const done = idx < stepIndex;
              const active = idx === stepIndex;
              const StepIcon =
                idx === 0 ? Search : idx === 1 ? Globe2 : idx === 2 ? Clapperboard : Image;
              return (
                <li
                  key={label}
                  className={`flex items-center gap-3 rounded-lg border px-3.5 py-2.5 text-sm transition-colors ${
                    done
                      ? 'border-emerald-500/20 bg-emerald-500/[0.05] text-[#F4F4F2]'
                      : active
                      ? 'border-[#F5A623]/40 bg-[#F5A623]/[0.07] font-medium text-[#F4F4F2]'
                      : 'border-white/[0.05] bg-[#0E0E11] text-[#6C6C75]'
                  }`}
                >
                  <span
                    className={`flex h-6 w-6 items-center justify-center rounded-full shrink-0 ${
                      done
                        ? 'bg-emerald-500 text-[#0A0A0B]'
                        : active
                        ? 'bg-[#F5A623] text-[#0A0A0B]'
                        : 'bg-white/[0.06] text-[#6C6C75]'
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

          <div className="border-t border-white/[0.08] pt-4">
            <p
              key={tipIndex}
              className="animate-fade-slide text-xs leading-relaxed text-[#9B9BA3]"
            >
              {CINEMA_TIPS[tipIndex]}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
