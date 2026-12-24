import { Check, Film } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { InputMode } from '../types.ts';

interface ScanningStateProps {
  mode: InputMode;
  previewFrames: string[];
  queryText: string;
}

const STEPS_BY_MODE: Record<InputMode, string[]> = {
  url: [
    'Reading link metadata and preview frame',
    'Matching visual clues and web references',
    'Verifying scene timing and streaming availability',
  ],
  upload: [
    'Preparing extracted video frames',
    'Analyzing faces, lighting, captions, and sets',
    'Verifying title, episode, and where to watch',
  ],
  describe: [
    'Parsing scene details and dialogue clues',
    'Searching film, TV, anime, and regional databases',
    'Verifying exact match and streaming availability',
  ],
};

export function ScanningState({ mode, previewFrames, queryText }: ScanningStateProps) {
  const [stepIndex, setStepIndex] = useState(0);
  const steps = STEPS_BY_MODE[mode];

  useEffect(() => {
    setStepIndex(0);
    const t1 = setTimeout(() => setStepIndex(1), 1600);
    const t2 = setTimeout(() => setStepIndex(2), 4200);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [mode]);

  return (
    <section
      aria-live="polite"
      className="mx-auto max-w-[920px] rounded-xl border border-white/[0.08] bg-[#131316] p-8 md:p-10"
    >
      <div className="flex flex-col gap-8">
        <div>
          <p className="text-xs font-medium text-[#F5A623]">Analyzing clip</p>
          <h2 className="mt-2 font-display text-2xl md:text-3xl font-semibold text-[#F4F4F2]">
            Searching for the exact match
          </h2>
          {queryText && (
            <p className="mt-2 max-w-2xl truncate text-sm text-[#9B9BA3]">{queryText}</p>
          )}
        </div>

        {/* Scanning bar */}
        <div className="relative h-1 w-full overflow-hidden rounded-full bg-white/[0.08]">
          <div className="animate-film-scan absolute inset-y-0 w-2/5 rounded-full bg-[#F5A623]" />
        </div>

        {/* Optional preview filmstrip */}
        {previewFrames.length > 0 ? (
          <div className="grid grid-cols-3 sm:grid-cols-5 gap-3">
            {previewFrames.slice(0, 5).map((src, idx) => (
              <div
                key={idx}
                className="relative aspect-video overflow-hidden rounded-md border border-white/[0.08] bg-[#0A0A0B]"
              >
                <img
                  src={src}
                  alt={`Clip frame ${idx + 1}`}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover opacity-85"
                />
              </div>
            ))}
          </div>
        ) : (
          <div className="flex items-center gap-3 rounded-lg border border-white/[0.06] bg-[#0E0E11] px-4 py-3 text-sm text-[#9B9BA3]">
            <Film className="h-4 w-4 text-[#F5A623] shrink-0" />
            <span>Cross-referencing global movies, TV series, anime, K-dramas, and regional cinema.</span>
          </div>
        )}

        {/* Clear ordered steps */}
        <ol className="flex flex-col gap-3 border-t border-white/[0.08] pt-6">
          {steps.map((label, idx) => {
            const done = idx < stepIndex;
            const active = idx === stepIndex;
            return (
              <li
                key={label}
                className={`flex items-center gap-3 text-sm transition-colors ${
                  done
                    ? 'text-[#F4F4F2]'
                    : active
                    ? 'font-medium text-[#F5A623]'
                    : 'text-[#6C6C75]'
                }`}
              >
                <span
                  className={`flex h-6 w-6 items-center justify-center rounded-full border text-xs tabular-nums shrink-0 ${
                    done
                      ? 'border-[#F5A623] bg-[#F5A623] text-[#0A0A0B]'
                      : active
                      ? 'border-[#F5A623] text-[#F5A623]'
                      : 'border-white/[0.12] text-[#6C6C75]'
                  }`}
                >
                  {done ? <Check className="h-3.5 w-3.5" /> : idx + 1}
                </span>
                <span>{label}</span>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
