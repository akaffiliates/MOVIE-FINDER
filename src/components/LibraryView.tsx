import { Bookmark, BookmarkCheck, Clock, Film, Search, Star, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { IdentificationResult } from '../types.ts';

interface LibraryViewProps {
  items: IdentificationResult[];
  onOpenResult: (item: IdentificationResult) => void;
  onToggleSave: (id: string) => void;
  onDelete: (id: string) => void;
  onClearHistory: () => void;
  onStartNewSearch: () => void;
}

const FILTER_OPTIONS = ['All', 'Movie', 'TV Series', 'Anime', 'K-Drama', 'Web Series'] as const;

export function LibraryView({
  items,
  onOpenResult,
  onToggleSave,
  onDelete,
  onClearHistory,
  onStartNewSearch,
}: LibraryViewProps) {
  const [tab, setTab] = useState<'all' | 'saved'>('all');
  const [category, setCategory] = useState<string>('All');
  const [search, setSearch] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (tab === 'saved' && !item.saved) return false;
      if (category !== 'All' && item.mediaType !== category) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        (item.originalTitle || '').toLowerCase().includes(q) ||
        item.querySummary.toLowerCase().includes(q) ||
        (item.platform || '').toLowerCase().includes(q)
      );
    });
  }, [items, tab, category, search]);

  const savedCount = items.filter((i) => i.saved).length;

  return (
    <section className="mx-auto max-w-[1200px] px-4 sm:px-6 py-10 sm:py-12">
      <div className="flex flex-col gap-5 border-b border-white/[0.08] pb-8 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#F4F4F2]">
            Your Library
          </h1>
          <p className="mt-2 text-sm text-[#9B9BA3]">
            Stored privately on this device. No account or login needed.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {items.length > 0 && !confirmClear && (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="inline-flex items-center gap-1.5 rounded-md border border-white/[0.12] px-3.5 py-2 text-xs font-medium text-[#9B9BA3] hover:text-[#F4F4F2] hover:border-white/[0.25] whitespace-nowrap cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Clear Unsaved</span>
            </button>
          )}
          {confirmClear && (
            <div className="flex items-center gap-2 rounded-md border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs">
              <span className="text-rose-200">Clear unsaved history?</span>
              <button
                type="button"
                onClick={() => {
                  onClearHistory();
                  setConfirmClear(false);
                }}
                className="font-semibold text-rose-300 hover:underline cursor-pointer"
              >
                Confirm
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="text-[#9B9BA3] hover:text-[#F4F4F2] cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}
          <button
            type="button"
            onClick={onStartNewSearch}
            className="inline-flex items-center justify-center rounded-md bg-[#F5A623] px-4 py-2 text-xs font-semibold text-[#0A0A0B] hover:bg-[#FFB840] whitespace-nowrap cursor-pointer"
          >
            Identify Another Clip
          </button>
        </div>
      </div>

      {/* Controls row */}
      <div className="mt-6 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex rounded-lg border border-white/[0.08] bg-[#131316] p-1">
            <button
              type="button"
              onClick={() => setTab('all')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                tab === 'all' ? 'bg-[#222228] text-[#F4F4F2]' : 'text-[#9B9BA3] hover:text-[#F4F4F2]'
              }`}
            >
              History ({items.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('saved')}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                tab === 'saved' ? 'bg-[#222228] text-[#F4F4F2]' : 'text-[#9B9BA3] hover:text-[#F4F4F2]'
              }`}
            >
              Saved ({savedCount})
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1">
            {FILTER_OPTIONS.map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => setCategory(opt)}
                className={`rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
                  category === opt
                    ? 'bg-[#F5A623]/15 text-[#F5A623]'
                    : 'text-[#9B9BA3] hover:text-[#F4F4F2]'
                }`}
              >
                {opt}
              </button>
            ))}
          </div>
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6C6C75]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter your traced clips..."
            className="h-10 w-full rounded-lg border border-white/[0.1] bg-[#131316] pl-9 pr-3 text-xs text-[#F4F4F2] placeholder:text-[#6C6C75] focus:border-[#F5A623] focus:outline-none"
          />
        </div>
      </div>

      {/* Results grid */}
      {filtered.length === 0 ? (
        <div className="mt-14 flex flex-col items-center justify-center rounded-xl border border-dashed border-white/[0.12] bg-[#101012] px-6 py-16 text-center">
          <Film className="h-8 w-8 text-[#6C6C75]" />
          <h2 className="mt-4 font-display text-lg font-semibold text-[#F4F4F2]">
            {items.length === 0 ? 'No clips traced yet' : 'No matching entries'}
          </h2>
          <p className="mt-1.5 max-w-sm text-sm text-[#9B9BA3]">
            {items.length === 0
              ? 'Every movie, series, or anime clip you identify automatically appears here with its official poster.'
              : 'Try clearing your filter or switching between History and Saved.'}
          </p>
          {items.length === 0 && (
            <button
              type="button"
              onClick={onStartNewSearch}
              className="mt-6 rounded-md bg-[#F5A623] px-5 py-2.5 text-sm font-semibold text-[#0A0A0B] hover:bg-[#FFB840] cursor-pointer"
            >
              Trace Your First Clip
            </button>
          )}
        </div>
      ) : (
        <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 items-stretch">
          {filtered.map((item) => {
            const thumb = item.posterDataUrl || item.analyzedFrames?.[0];
            return (
              <div
                key={item.id}
                className="flex flex-col overflow-hidden rounded-xl border border-white/[0.08] bg-[#131316] transition-colors hover:border-[#F5A623]/40"
              >
                <button
                  type="button"
                  onClick={() => onOpenResult(item)}
                  className="text-left flex-1 flex gap-4 p-4 cursor-pointer"
                >
                  <div className="w-20 shrink-0 overflow-hidden rounded-lg border border-white/[0.08] bg-[#0A0A0B] aspect-[2/3]">
                    {thumb ? (
                      <img
                        src={thumb}
                        alt={item.title}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#18181D] to-[#0E0E11] text-[#4E4E56]">
                        <Film className="h-6 w-6" />
                      </div>
                    )}
                  </div>
                  <div className="min-w-0 flex-1 flex flex-col">
                    <p className="text-[11px] text-[#9B9BA3] tabular-nums truncate">
                      {item.mediaType}
                      {item.year ? ` · ${item.year}` : ''}
                    </p>
                    <h3 className="mt-1 font-display text-base font-semibold leading-snug text-[#F4F4F2] line-clamp-2">
                      {item.title}
                    </h3>
                    {item.rating && (
                      <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-[#F5A623]">
                        <Star className="h-3 w-3 fill-[#F5A623] text-[#F5A623]" />
                        <span className="truncate">{item.rating}</span>
                      </p>
                    )}
                    {(item.sceneTimestamp || item.seasonEpisode) && (
                      <p className="mt-1.5 flex items-center gap-1 font-mono text-[11px] text-[#C8C8CE] tabular-nums truncate">
                        <Clock className="h-3 w-3 shrink-0 text-[#F5A623]" />
                        <span className="truncate">
                          {[item.seasonEpisode, item.sceneTimestamp].filter(Boolean).join(' · ')}
                        </span>
                      </p>
                    )}
                  </div>
                </button>

                <div className="flex items-center justify-between border-t border-white/[0.06] px-4 py-2.5">
                  <button
                    type="button"
                    onClick={() => onToggleSave(item.id)}
                    className={`inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer transition-colors ${
                      item.saved ? 'text-[#F5A623]' : 'text-[#9B9BA3] hover:text-[#F4F4F2]'
                    }`}
                  >
                    {item.saved ? (
                      <BookmarkCheck className="h-3.5 w-3.5" />
                    ) : (
                      <Bookmark className="h-3.5 w-3.5" />
                    )}
                    <span>{item.saved ? 'Saved' : 'Save'}</span>
                  </button>

                  <button
                    type="button"
                    aria-label={`Remove ${item.title}`}
                    onClick={() => onDelete(item.id)}
                    className="inline-flex items-center gap-1 text-xs text-[#6C6C75] hover:text-rose-300 cursor-pointer transition-colors"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Remove</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
