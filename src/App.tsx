import { AlertCircle, Check } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { FinderWorkbench } from './components/FinderWorkbench.tsx';
import { Header } from './components/Header.tsx';
import { LibraryView } from './components/LibraryView.tsx';
import { ResultView } from './components/ResultView.tsx';
import { SampleShowcase } from './components/SampleShowcase.tsx';
import { ScanningState } from './components/ScanningState.tsx';
import {
  SUPPORTED_PLATFORMS,
  type IdentificationResult,
  type IdentifyRequest,
  type InputMode,
} from './types.ts';
import {
  clearLibrary,
  deleteLibraryItem,
  loadLibrary,
  loadRegion,
  saveRegion,
  toggleSaveItem,
  upsertHistoryItem,
} from './utils/storage.ts';

export default function App() {
  const [view, setView] = useState<'home' | 'library'>('home');
  const [mode, setMode] = useState<InputMode>('url');
  const [region, setRegion] = useState<string>(() => loadRegion());
  const [library, setLibrary] = useState<IdentificationResult[]>(() => loadLibrary());
  const [currentResult, setCurrentResult] = useState<IdentificationResult | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [scanFrames, setScanFrames] = useState<string[]>([]);
  const [scanQuery, setScanQuery] = useState('');
  const [lastRequest, setLastRequest] = useState<IdentifyRequest | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const urlInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    saveRegion(region);
  }, [region]);

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((prev) => (prev === message ? null : prev));
    }, 2800);
  }, []);

  const savedCount = library.filter((item) => item.saved).length;

  const runIdentification = useCallback(
    async (request: IdentifyRequest, previewImages: string[], querySummary: string) => {
      setView('home');
      setApiError(null);
      setIsScanning(true);
      setScanFrames(previewImages);
      setScanQuery(querySummary);
      setLastRequest(request);
      setCurrentResult(null);
      window.scrollTo({ top: 0, behavior: 'smooth' });

      try {
        const res = await fetch('/api/identify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(request),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data?.error || 'Could not identify this clip. Please try again.');
        }

        const identified = data as IdentificationResult;
        setCurrentResult(identified);
        const updated = upsertHistoryItem(identified);
        setLibrary(updated);
      } catch (err) {
        setApiError(
          err instanceof Error
            ? err.message
            : 'Unable to reach the identification service. Please try again.'
        );
      } finally {
        setIsScanning(false);
      }
    },
    []
  );

  const handleToggleSave = (id: string) => {
    const updated = toggleSaveItem(id);
    setLibrary(updated);
    setCurrentResult((prev) =>
      prev && prev.id === id ? { ...prev, saved: !prev.saved } : prev
    );
    const nowSaved = updated.find((entry) => entry.id === id)?.saved;
    showToast(nowSaved ? 'Saved to your library' : 'Removed from saved');
  };

  const handleDelete = (id: string) => {
    const updated = deleteLibraryItem(id);
    setLibrary(updated);
    if (currentResult?.id === id) {
      setCurrentResult(null);
    }
    showToast('Removed from library');
  };

  const handleClearUnsaved = () => {
    const updated = clearLibrary(true);
    setLibrary(updated);
    showToast('Unsaved history cleared');
  };

  const handleCopySummary = async (result: IdentificationResult) => {
    const lines = [
      `${result.title}${result.year ? ` (${result.year})` : ''} — ${result.mediaType}`,
      result.seasonEpisode || result.sceneTimestamp
        ? `Scene: ${[result.seasonEpisode, result.sceneTimestamp].filter(Boolean).join(' · ')}`
        : '',
      result.rating ? `Rating: ${result.rating}` : '',
      result.whereToWatch.length
        ? `Watch (${result.region}): ${result.whereToWatch.map((w) => w.platform).join(', ')}`
        : '',
    ].filter(Boolean);

    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      showToast('Match details copied');
    } catch {
      showToast('Could not access clipboard');
    }
  };

  const handleRefine = (refinement: string) => {
    if (!lastRequest || !currentResult) return;
    void runIdentification(
      {
        ...lastRequest,
        previousTitle: currentResult.title,
        refinement,
        region,
      },
      currentResult.analyzedFrames,
      `Refining with clue: ${refinement}`
    );
  };

  const handleSelectAlternative = (title: string, year: string) => {
    void runIdentification(
      {
        mode: 'describe',
        description: `Look up exact details, synopsis, cast, scene overview, and streaming availability in ${region} for "${title}"${year ? ` (${year})` : ''}.`,
        region,
      },
      [],
      `${title}${year ? ` (${year})` : ''}`
    );
  };

  const handleScrollToSection = (sectionId: string) => {
    if (view !== 'home' || currentResult || isScanning) {
      setView('home');
      setCurrentResult(null);
      setIsScanning(false);
      window.setTimeout(() => {
        document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
      }, 60);
    } else {
      document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const handleNavigateHome = () => {
    setView('home');
    setCurrentResult(null);
    setApiError(null);
    setIsScanning(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const recentPreview = library.slice(0, 3);

  return (
    <div className="flex min-h-screen flex-col overflow-x-hidden bg-[#0A0A0B] text-[#F4F4F2]">
      <Header
        activeView={view}
        savedCount={savedCount}
        onNavigateHome={handleNavigateHome}
        onNavigateLibrary={() => {
          setView('library');
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onScrollToSection={handleScrollToSection}
      />

      <main className="flex-1">
        {view === 'library' ? (
          <LibraryView
            items={library}
            onOpenResult={(item) => {
              setCurrentResult(item);
              setView('home');
              setApiError(null);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onToggleSave={handleToggleSave}
            onDelete={handleDelete}
            onClearHistory={handleClearUnsaved}
            onStartNewSearch={handleNavigateHome}
          />
        ) : isScanning ? (
          <div className="mx-auto max-w-[1280px] px-4 sm:px-6 py-10 sm:py-16">
            <ScanningState mode={mode} previewFrames={scanFrames} queryText={scanQuery} />
          </div>
        ) : currentResult ? (
          <div className="mx-auto max-w-[1280px] px-4 sm:px-6 py-8 sm:py-12">
            <ResultView
              result={currentResult}
              onBack={() => {
                setCurrentResult(null);
                setApiError(null);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onToggleSave={handleToggleSave}
              onCopySummary={handleCopySummary}
              onRefine={handleRefine}
              onSwitchToUpload={() => {
                setCurrentResult(null);
                setMode('upload');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onSelectAlternative={handleSelectAlternative}
              onNotify={showToast}
              isRefining={isScanning}
            />
          </div>
        ) : (
          <>
            {/* Hero Split Section */}
            <section className="mx-auto max-w-[1280px] px-4 sm:px-6 pt-8 pb-14 lg:pt-16 lg:pb-20">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
                {/* Left Column: Headline + Working Finder */}
                <div className="min-w-0 lg:col-span-7 flex flex-col justify-center">
                  <p className="text-xs font-semibold text-[#F5A623]">
                    Instant clip recognition · No account required
                  </p>
                  <h1 className="mt-3 font-display text-4xl sm:text-5xl lg:text-[56px] font-bold leading-[1.06] tracking-tight text-[#F4F4F2]">
                    Find any movie from a single clip.
                  </h1>
                  <p className="mt-4 max-w-xl text-base leading-relaxed text-[#9B9BA3]">
                    Paste a link from TikTok, Instagram Reels, YouTube Shorts, or X—or drop a short video or screenshot—to uncover the exact film, episode, timestamp, and where to watch it.
                  </p>

                  <div className="mt-8">
                    <FinderWorkbench
                      mode={mode}
                      onModeChange={setMode}
                      region={region}
                      onRegionChange={setRegion}
                      isSubmitting={isScanning}
                      onSubmit={runIdentification}
                      initialFocusRef={urlInputRef}
                    />
                  </div>

                  {apiError && (
                    <div
                      role="alert"
                      className="mt-4 flex items-start gap-2.5 rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200"
                    >
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                      <span>{apiError}</span>
                    </div>
                  )}
                </div>

                {/* Right Column: Atmospheric Editorial Film Frame */}
                <div className="hidden lg:flex lg:col-span-5 flex-col">
                  <div className="relative h-full min-h-[460px] w-full overflow-hidden rounded-xl border border-white/[0.08] bg-[#131316]">
                    <img
                      src="/src/assets/images/hero_cinema_projector_1798084633453.jpg"
                      alt="Colorist grading a rain-soaked night movie still in a darkroom studio"
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#0A0A0B] via-[#0A0A0B]/30 to-transparent" />
                    <div className="absolute inset-x-0 bottom-0 p-7">
                      <p className="font-mono text-xs text-[#F5A623] tabular-nums">
                        Built for real social clips
                      </p>
                      <p className="mt-2 font-display text-xl font-semibold leading-snug text-[#F4F4F2]">
                        Recognizes edits, cropped vertical Reels, swapped audio, and subtitles across global cinema.
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Full-Width Key Capabilities Strip */}
              <div className="mt-12 grid grid-cols-2 lg:grid-cols-4 gap-6 border-t border-white/[0.08] pt-8">
                <div>
                  <p className="font-display text-lg font-semibold text-[#F4F4F2]">
                    Links &amp; video clips
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[#9B9BA3]">
                    Social URLs, MP4/WebM uploads, or pasted screenshots
                  </p>
                </div>
                <div>
                  <p className="font-display text-lg font-semibold text-[#F4F4F2]">
                    Exact scene timing
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[#9B9BA3]">
                    Season, episode, and approximate timestamp for the clip
                  </p>
                </div>
                <div>
                  <p className="font-display text-lg font-semibold text-[#F4F4F2]">
                    Global cinema
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[#9B9BA3]">
                    Hollywood, Bollywood, K-Drama, Anime, and indie films
                  </p>
                </div>
                <div>
                  <p className="font-display text-lg font-semibold text-[#F4F4F2]">
                    Private local library
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[#9B9BA3]">
                    History stays in your browser with zero sign-up needed
                  </p>
                </div>
              </div>
            </section>

            {/* Recent History Preview (only if user has searched before) */}
            {recentPreview.length > 0 && (
              <section className="mx-auto max-w-[1280px] px-4 sm:px-6 py-12 border-t border-white/[0.08]">
                <div className="flex items-end justify-between gap-4">
                  <h2 className="font-display text-2xl font-semibold text-[#F4F4F2]">
                    Recent discoveries
                  </h2>
                  <button
                    type="button"
                    onClick={() => {
                      setView('library');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="text-sm font-medium text-[#F5A623] hover:underline whitespace-nowrap cursor-pointer"
                  >
                    View all ({library.length})
                  </button>
                </div>
                <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                  {recentPreview.map((item) => {
                    const thumb = item.posterDataUrl || item.analyzedFrames?.[0];
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setCurrentResult(item);
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className="flex gap-4 rounded-xl border border-white/[0.08] bg-[#131316] p-4 text-left transition-colors hover:border-[#F5A623]/40 cursor-pointer"
                      >
                        {thumb && (
                          <img
                            src={thumb}
                            alt={item.title}
                            referrerPolicy="no-referrer"
                            className="h-24 w-16 shrink-0 rounded-md border border-white/[0.08] object-cover"
                          />
                        )}
                        <div className="min-w-0 flex-1 flex flex-col justify-center">
                          <p className="text-xs text-[#9B9BA3] tabular-nums truncate">
                            {item.mediaType}
                            {item.year ? ` · ${item.year}` : ''}
                          </p>
                          <h3 className="mt-1 font-display text-base font-semibold text-[#F4F4F2] line-clamp-2">
                            {item.title}
                          </h3>
                          {item.sceneTimestamp && (
                            <p className="mt-1 font-mono text-xs text-[#F5A623] tabular-nums truncate">
                              {item.sceneTimestamp}
                            </p>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            )}

            {/* Curated Sample Showcase */}
            <SampleShowcase
              disabled={isScanning}
              onRunSample={(clue, label) => {
                setMode('describe');
                void runIdentification(
                  { mode: 'describe', description: clue, region },
                  [],
                  label
                );
              }}
            />

            {/* How It Works */}
            <section
              id="how-it-works"
              className="mx-auto max-w-[1280px] px-6 py-20 border-t border-white/[0.08]"
            >
              <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#F4F4F2]">
                How CineTrace works
              </h2>
              <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-10">
                <div>
                  <p className="font-mono text-sm font-medium text-[#F5A623] tabular-nums">01.</p>
                  <h3 className="mt-2 font-display text-xl font-semibold text-[#F4F4F2]">
                    Share a link or clip
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#9B9BA3]">
                    Paste a social media URL from TikTok, Reels, Shorts, or X—or upload a short video or screenshot directly with Ctrl+V.
                  </p>
                </div>
                <div>
                  <p className="font-mono text-sm font-medium text-[#F5A623] tabular-nums">02.</p>
                  <h3 className="mt-2 font-display text-xl font-semibold text-[#F4F4F2]">
                    Analyze frames &amp; clues
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#9B9BA3]">
                    Key frames are extracted right in your browser alongside public link metadata and verified against live web sources.
                  </p>
                </div>
                <div>
                  <p className="font-mono text-sm font-medium text-[#F5A623] tabular-nums">03.</p>
                  <h3 className="mt-2 font-display text-xl font-semibold text-[#F4F4F2]">
                    Jump straight to the scene
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#9B9BA3]">
                    Get the title, season and episode, approximate scene timestamp, cast, soundtrack notes, and regional streaming platforms.
                  </p>
                </div>
              </div>
            </section>

            {/* Supported Platforms */}
            <section
              id="platforms"
              className="mx-auto max-w-[1280px] px-6 py-20 border-t border-white/[0.08]"
            >
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
                <div className="lg:col-span-5">
                  <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#F4F4F2]">
                    Works across the feeds you already scroll
                  </h2>
                  <p className="mt-3 text-sm leading-relaxed text-[#9B9BA3]">
                    Some platforms like Instagram and Facebook restrict automated preview access for Reels. Whenever a link is private or blocked, attach one quick screenshot or caption line for an instant frame-accurate match.
                  </p>
                </div>
                <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-4 gap-x-6 gap-y-5">
                  {SUPPORTED_PLATFORMS.map((platform) => (
                    <div
                      key={platform.id}
                      className="border-t border-white/[0.1] pt-3"
                    >
                      <p className="text-sm font-semibold text-[#F4F4F2]">{platform.name}</p>
                      <p className="mt-1 text-xs text-[#6C6C75]">{platform.domainHint}</p>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          </>
        )}
      </main>

      {/* Clean quiet footer */}
      <footer className="border-t border-white/[0.08] bg-[#0A0A0B]">
        <div className="mx-auto flex max-w-[1280px] flex-col gap-4 px-6 py-10 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-display text-base font-bold text-[#F4F4F2]">CineTrace</p>
            <p className="mt-1 text-xs text-[#6C6C75]">
              No login or registration. Your history is saved only on this device.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-xs text-[#9B9BA3]">
            <button
              type="button"
              onClick={handleNavigateHome}
              className="hover:text-[#F4F4F2] cursor-pointer"
            >
              Identify
            </button>
            <button
              type="button"
              onClick={() => {
                setView('library');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="hover:text-[#F4F4F2] cursor-pointer"
            >
              Library
            </button>
            <button
              type="button"
              onClick={() => handleScrollToSection('how-it-works')}
              className="hover:text-[#F4F4F2] cursor-pointer"
            >
              How It Works
            </button>
            <button
              type="button"
              onClick={() => handleScrollToSection('platforms')}
              className="hover:text-[#F4F4F2] cursor-pointer"
            >
              Platforms
            </button>
          </div>
        </div>
      </footer>

      {/* Toast notification */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-lg border border-white/[0.12] bg-[#1A1A1F] px-4 py-2.5 text-xs font-medium text-[#F4F4F2] shadow-lg"
        >
          <Check className="h-3.5 w-3.5 text-[#F5A623]" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
