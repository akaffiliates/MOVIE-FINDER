import { ArrowUpRight, Film } from 'lucide-react';
import type { FeaturedExample } from '../types.ts';

interface SampleShowcaseProps {
  items: FeaturedExample[];
  loading: boolean;
  disabled: boolean;
  onRunExample: (example: FeaturedExample) => void;
}

export function SampleShowcase({ items, loading, disabled, onRunExample }: SampleShowcaseProps) {
  return (
    <section
      id="examples"
      className="mx-auto max-w-[1280px] px-4 sm:px-6 py-16 sm:py-20 border-t border-line"
    >
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
        <div>
          <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-ink">
            Try a real movie trailer lookup
          </h2>
          <p className="mt-2 max-w-xl text-sm text-ink-muted">
            Select any real film below to test live YouTube video and audio analysis with verified posters, cast, and scene evidence.
          </p>
        </div>
      </div>

      <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 items-stretch">
        {loading && items.length === 0
          ? Array.from({ length: 4 }).map((_, idx) => (
              <div
                key={idx}
                className="ct-card flex flex-col overflow-hidden rounded-2xl"
              >
                <div className="aspect-video w-full animate-pulse bg-surface-soft" />
                <div className="space-y-2 p-4">
                  <div className="h-3 w-24 animate-pulse rounded bg-surface-soft" />
                  <div className="h-5 w-3/4 animate-pulse rounded bg-surface-soft" />
                </div>
              </div>
            ))
          : items.map((item) => {
              const previewSrc = item.backdropDataUrl || item.posterDataUrl;
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => onRunExample(item)}
                  className="ct-card-interactive group flex flex-col overflow-hidden rounded-2xl text-left disabled:opacity-60 cursor-pointer"
                >
                  <div className="relative aspect-video w-full overflow-hidden bg-surface-soft">
                    {previewSrc ? (
                      <img
                        src={previewSrc}
                        alt={`${item.title} (${item.year}) official trailer still`}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-ink-soft">
                        <Film className="h-7 w-7" />
                      </div>
                    )}
                  </div>
                  <div className="flex flex-1 flex-col justify-between p-4">
                    <div>
                      <p className="text-xs font-medium text-ink-soft">{item.category}</p>
                      <h3 className="mt-1 font-display text-lg font-semibold leading-snug text-ink group-hover:text-accent transition-colors">
                        {item.title} ({item.year})
                      </h3>
                    </div>
                    <div className="mt-4 flex items-center justify-between border-t border-line pt-3 text-xs font-semibold text-verified">
                      <span>Analyze trailer video</span>
                      <ArrowUpRight className="h-4 w-4 text-accent" />
                    </div>
                  </div>
                </button>
              );
            })}
      </div>
    </section>
  );
}
