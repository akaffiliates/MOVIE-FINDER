import { AlertCircle, Check, Film } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AdSlot } from './components/AdSlot.tsx';
import { CookieConsentBanner } from './components/CookieConsentBanner.tsx';
import { EditorialGuide } from './components/EditorialGuide.tsx';
import { FinderWorkbench } from './components/FinderWorkbench.tsx';
import { Footer } from './components/Footer.tsx';
import { GuidesPage } from './components/GuidesPage.tsx';
import { Header } from './components/Header.tsx';
import { LegalPage } from './components/LegalPage.tsx';
import { LibraryView } from './components/LibraryView.tsx';
import { ResultView } from './components/ResultView.tsx';
import { SampleShowcase } from './components/SampleShowcase.tsx';
import { ScanningState } from './components/ScanningState.tsx';
import {
  SUPPORTED_PLATFORMS,
  type FeaturedExample,
  type IdentificationResult,
  type IdentifyRequest,
  type InputMode,
  type LegalPageId,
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

const LEGAL_PAGES = new Set<LegalPageId>([
  'privacy',
  'terms',
  'cookies',
  'about',
  'contact',
  'dmca',
]);

type RouteState =
  | { kind: 'home' }
  | { kind: 'library' }
  | { kind: 'guides'; slug: string | null }
  | { kind: 'legal'; page: LegalPageId }
  | { kind: 'notfound' };

function parseLocationRoute(): RouteState {
  const cleanPath = (window.location.pathname || '/').replace(/\/+$/, '') || '/';
  if (cleanPath === '/') {
    const hash = window.location.hash.replace(/^#/, '') as LegalPageId;
    if (LEGAL_PAGES.has(hash)) return { kind: 'legal', page: hash };
    return { kind: 'home' };
  }
  if (cleanPath === '/library') return { kind: 'library' };
  if (cleanPath === '/guides') return { kind: 'guides', slug: null };
  if (cleanPath.startsWith('/guides/')) {
    const slug = cleanPath.slice('/guides/'.length).trim();
    return { kind: 'guides', slug: slug || null };
  }
  const maybeLegal = cleanPath.slice(1) as LegalPageId;
  if (LEGAL_PAGES.has(maybeLegal)) return { kind: 'legal', page: maybeLegal };
  return { kind: 'notfound' };
}

export default function App() {
  const [route, setRoute] = useState<RouteState>(() => parseLocationRoute());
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
  const [featured, setFeatured] = useState<FeaturedExample[]>([]);
  const [featuredLoading, setFeaturedLoading] = useState(true);

  const urlInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    saveRegion(region);
  }, [region]);

  useEffect(() => {
    let active = true;
    fetch('/api/featured-examples')
      .then((r) => (r.ok ? r.json() : { items: [] }))
      .then((data: { items?: FeaturedExample[] }) => {
        if (active && Array.isArray(data.items)) setFeatured(data.items);
      })
      .catch(() => {
        // leave empty fallback gracefully
      })
      .finally(() => {
        if (active) setFeaturedLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const navigatePath = useCallback((rawPath: string, replace = false) => {
    const cleanPath = (rawPath || '/').replace(/\/+$/, '') || '/';
    if (window.location.pathname !== cleanPath || window.location.hash) {
      if (replace) {
        window.history.replaceState(null, '', cleanPath);
      } else {
        window.history.pushState(null, '', cleanPath);
      }
    }
    const nextRoute = parseLocationRoute();
    setRoute(nextRoute);
    if (nextRoute.kind === 'home') {
      setCurrentResult(null);
      setApiError(null);
      setIsScanning(false);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const onPopState = () => {
      const next = parseLocationRoute();
      setRoute(next);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };
    const onHashChange = () => {
      const hash = window.location.hash.replace(/^#/, '') as LegalPageId;
      if (LEGAL_PAGES.has(hash)) {
        navigatePath(`/${hash}`, true);
      }
    };
    // Clean legacy #legal hash on initial load so canonical URLs stay consistent
    const initialHash = window.location.hash.replace(/^#/, '') as LegalPageId;
    if (window.location.pathname === '/' && LEGAL_PAGES.has(initialHash)) {
      window.history.replaceState(null, '', `/${initialHash}`);
      setRoute({ kind: 'legal', page: initialHash });
    }
    window.addEventListener('popstate', onPopState);
    window.addEventListener('hashchange', onHashChange);
    return () => {
      window.removeEventListener('popstate', onPopState);
      window.removeEventListener('hashchange', onHashChange);
    };
  }, [navigatePath]);

  const openLegalPage = useCallback(
    (page: LegalPageId) => {
      navigatePath(`/${page}`);
    },
    [navigatePath]
  );

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((prev) => (prev === message ? null : prev));
    }, 2800);
  }, []);

  const savedCount = library.filter((item) => item.saved).length;

  const runIdentification = useCallback(
    async (request: IdentifyRequest, previewImages: string[], querySummary: string) => {
      if (window.location.pathname !== '/') {
        window.history.pushState(null, '', '/');
      }
      setRoute({ kind: 'home' });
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
        if (identified.verdict !== 'needs_clues') {
          const updated = upsertHistoryItem(identified);
          setLibrary(updated);
        }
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

  // Support Trace-style shared clip links (?url=... or ?text=...)
  const handledShareRef = useRef(false);
  useEffect(() => {
    if (handledShareRef.current) return;
    const params = new URLSearchParams(window.location.search);
    const sharedRaw = params.get('url') || params.get('text') || '';
    const urlMatch = sharedRaw.match(/https?:\/\/[^\s]+/i);
    if (!urlMatch?.[0]) return;
    handledShareRef.current = true;
    const sharedUrl = urlMatch[0];
    window.history.replaceState(null, '', window.location.pathname + window.location.hash);
    setMode('url');
    void runIdentification({ mode: 'url', url: sharedUrl, region }, [], sharedUrl);
  }, [region, runIdentification]);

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
        mode: 'url',
        lookupTitle: title,
        lookupYear: year,
        region,
      },
      [],
      `${title}${year ? ` (${year})` : ''}`
    );
  };

  const handleScrollToSection = (sectionId: string) => {
    if (route.kind !== 'home' || currentResult || isScanning) {
      if (window.location.pathname !== '/') {
        window.history.pushState(null, '', '/');
      }
      setRoute({ kind: 'home' });
      setCurrentResult(null);
      setIsScanning(false);
      window.setTimeout(() => {
        document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
      }, 60);
    } else {
      document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const handleNavigateHome = useCallback(() => {
    navigatePath('/');
  }, [navigatePath]);

  const handleFooterLink = (e: React.MouseEvent<HTMLAnchorElement>, path: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    navigatePath(path);
  };

  const activeHeaderView: 'home' | 'library' | 'guides' | 'legal' =
    route.kind === 'library'
      ? 'library'
      : route.kind === 'guides'
        ? 'guides'
        : route.kind === 'legal'
          ? 'legal'
          : 'home';

  const canShowResultAd = Boolean(
    currentResult &&
      currentResult.verdict !== 'needs_clues' &&
      currentResult.status !== 'uncertain' &&
      currentResult.title.toLowerCase() !== 'movie not identified'
  );

  const recentPreview = library.slice(0, 3);

  return (
    <div className="flex min-h-screen flex-col overflow-x-hidden text-ink">
      <Header
        activeView={activeHeaderView}
        savedCount={savedCount}
        onNavigatePath={navigatePath}
        onScrollToSection={handleScrollToSection}
      />

      <main className="flex-1">
        {route.kind === 'legal' ? (
          <LegalPage
            page={route.page}
            onBack={handleNavigateHome}
            onNavigate={openLegalPage}
          />
        ) : route.kind === 'guides' ? (
          <GuidesPage slug={route.slug} onNavigatePath={navigatePath} />
        ) : route.kind === 'library' ? (
          <LibraryView
            items={library}
            onOpenResult={(item) => {
              if (window.location.pathname !== '/') {
                window.history.pushState(null, '', '/');
              }
              setRoute({ kind: 'home' });
              setCurrentResult(item);
              setApiError(null);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onToggleSave={handleToggleSave}
            onDelete={handleDelete}
            onClearHistory={handleClearUnsaved}
            onStartNewSearch={handleNavigateHome}
          />
        ) : route.kind === 'notfound' ? (
          <div className="mx-auto max-w-xl px-4 sm:px-6 py-20 text-center">
            <div className="ct-card rounded-2xl p-8">
              <p className="font-mono text-xs font-semibold text-accent">404</p>
              <h1 className="mt-2 font-display text-3xl font-bold text-ink">Page not found</h1>
              <p className="mt-3 text-sm leading-relaxed text-ink-muted">
                The page you requested does not exist. Return to the movie finder or browse our original identification guides.
              </p>
              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <a
                  href="/"
                  onClick={(e) => handleFooterLink(e, '/')}
                  className="ct-btn-amber inline-flex items-center justify-center rounded-xl px-5 py-2.5 text-sm font-semibold"
                >
                  Open Movie Finder
                </a>
                <a
                  href="/guides"
                  onClick={(e) => handleFooterLink(e, '/guides')}
                  className="inline-flex items-center justify-center rounded-xl border border-line-strong bg-surface px-5 py-2.5 text-sm font-semibold text-ink hover:border-amber-400"
                >
                  Browse Guides
                </a>
              </div>
            </div>
          </div>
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
            {canShowResultAd && <AdSlot placement="result" className="mt-10 px-0 sm:px-0" />}
          </div>
        ) : (
          <>
            {/* Hero Split Section */}
            <section className="mx-auto max-w-[1280px] px-4 sm:px-6 pt-8 pb-14 lg:pt-14 lg:pb-20">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
                {/* Left Column: Headline + Working Finder */}
                <div className="min-w-0 lg:col-span-7 flex flex-col justify-center">
                  <p className="text-xs font-semibold text-verified">
                    Instant movie finder · Real verified results · No login required
                  </p>
                  <h1 className="mt-3 font-display text-4xl sm:text-5xl lg:text-[54px] font-bold leading-[1.06] tracking-tight text-ink">
                    Find any movie from a{' '}
                    <span className="ct-amber-gradient-text">clip link or screenshot.</span>
                  </h1>
                  <p className="mt-4 max-w-xl text-base leading-relaxed text-ink-muted">
                    Paste a YouTube, MP4, Reels, TikTok, Facebook, or X link—or upload a screenshot or short video—to uncover the real film, verified poster, cast, and where to watch it.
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
                      className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700 shadow-sm"
                    >
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-500" />
                      <span>{apiError}</span>
                    </div>
                  )}
                </div>

                {/* Right Column: Real Movie Poster Editorial Grid */}
                <div className="hidden lg:flex lg:col-span-5 flex-col">
                  <div className="ct-card relative flex h-full min-h-[460px] w-full flex-col justify-between overflow-hidden rounded-2xl p-5">
                    <div className="grid flex-1 grid-cols-2 gap-3.5">
                      {(featured.length > 0 ? featured.slice(0, 4) : Array.from({ length: 4 })).map(
                        (item, idx) => {
                          const realItem = item as FeaturedExample | undefined;
                          const poster = realItem?.posterDataUrl || realItem?.backdropDataUrl;
                          return (
                            <button
                              key={realItem?.id || idx}
                              type="button"
                              disabled={!realItem || isScanning}
                              onClick={() => {
                                if (!realItem) return;
                                setMode('url');
                                void runIdentification(
                                  { mode: 'url', url: realItem.youtubeUrl, region },
                                  realItem.backdropDataUrl ? [realItem.backdropDataUrl] : [],
                                  realItem.label
                                );
                              }}
                              className="group relative aspect-[3/4] w-full overflow-hidden rounded-xl border border-line bg-surface-soft text-left shadow-md cursor-pointer disabled:cursor-default transition-all hover:shadow-xl hover:-translate-y-0.5"
                            >
                              {poster ? (
                                <img
                                  src={poster}
                                  alt={realItem ? `${realItem.title} (${realItem.year}) poster` : ''}
                                  referrerPolicy="no-referrer"
                                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
                                />
                              ) : (
                                <div className="flex h-full w-full items-center justify-center text-ink-soft">
                                  <Film className="h-6 w-6" />
                                </div>
                              )}
                              {realItem && (
                                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent p-2.5">
                                  <p className="truncate text-xs font-semibold text-white">
                                    {realItem.title}
                                  </p>
                                  <p className="text-[10px] text-amber-200">{realItem.year}</p>
                                </div>
                              )}
                            </button>
                          );
                        }
                      )}
                    </div>
                    <div className="mt-4 border-t border-line pt-3.5">
                      <p className="font-mono text-xs font-semibold text-verified">
                        Real video &amp; catalog verification
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                        Full video + audio analysis for YouTube and direct MP4 links, 10–15 timestamped frames for uploads, and real posters.
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Capabilities Strip */}
              <div className="mt-12 grid grid-cols-2 lg:grid-cols-4 gap-5 border-t border-line pt-8">
                <div className="ct-card rounded-2xl p-4">
                  <p className="font-display text-base font-bold text-ink">
                    URL &amp; Screenshots
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                    YouTube, MP4/WebM links, short videos, or pasted screenshots
                  </p>
                </div>
                <div className="ct-card rounded-2xl p-4">
                  <p className="font-display text-base font-bold text-ink">
                    Verified posters
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                    Cross-checked against TMDB, Apple TV, TVMaze &amp; Wikipedia
                  </p>
                </div>
                <div className="ct-card rounded-2xl p-4">
                  <p className="font-display text-base font-bold text-ink">
                    Global cinema
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                    Hollywood, Bollywood, South Indian, K-Drama, and Anime
                  </p>
                </div>
                <div className="ct-card rounded-2xl p-4">
                  <p className="font-display text-base font-bold text-ink">
                    No fake guesses
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                    Honest results—asks for a screenshot when a link is blocked
                  </p>
                </div>
              </div>
            </section>

            {/* Recent History Preview */}
            {recentPreview.length > 0 && (
              <section className="mx-auto max-w-[1280px] px-4 sm:px-6 py-12 border-t border-line">
                <div className="flex items-end justify-between gap-4">
                  <h2 className="font-display text-2xl font-semibold text-ink">
                    Recent discoveries
                  </h2>
                  <a
                    href="/library"
                    onClick={(e) => handleFooterLink(e, '/library')}
                    className="text-sm font-semibold text-accent hover:underline whitespace-nowrap"
                  >
                    View all ({library.length})
                  </a>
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
                        className="ct-card-interactive flex gap-4 rounded-2xl p-4 text-left cursor-pointer"
                      >
                        {thumb && (
                          <img
                            src={thumb}
                            alt={item.title}
                            referrerPolicy="no-referrer"
                            className="h-24 w-16 shrink-0 rounded-lg border border-line object-cover shadow-sm"
                          />
                        )}
                        <div className="min-w-0 flex-1 flex flex-col justify-center">
                          <p className="text-xs font-medium text-ink-soft tabular-nums truncate">
                            {item.mediaType}
                            {item.year ? ` · ${item.year}` : ''}
                          </p>
                          <h3 className="mt-1 font-display text-base font-semibold text-ink line-clamp-2">
                            {item.title}
                          </h3>
                          {item.sceneTimestamp && (
                            <p className="mt-1 font-mono text-xs font-medium text-verified tabular-nums truncate">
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

            {/* AdSense banner placed safely between content sections (renders only when approved/configured) */}
            <AdSlot placement="top" className="py-4" />

            {/* Real Movie Featured Showcase */}
            <SampleShowcase
              items={featured}
              loading={featuredLoading}
              disabled={isScanning}
              onRunExample={(example) => {
                setMode('url');
                void runIdentification(
                  { mode: 'url', url: example.youtubeUrl, region },
                  example.backdropDataUrl ? [example.backdropDataUrl] : [],
                  example.label
                );
              }}
            />

            {/* How It Works */}
            <section
              id="how-it-works"
              className="mx-auto max-w-[1280px] px-4 sm:px-6 py-16 sm:py-20 border-t border-line"
            >
              <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-ink">
                How CineTrace works
              </h2>
              <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="ct-card rounded-2xl p-6">
                  <p className="font-mono text-sm font-semibold text-accent tabular-nums">01.</p>
                  <h3 className="mt-2 font-display text-xl font-semibold text-ink">
                    Paste a link or upload
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-ink-muted">
                    Paste a YouTube, MP4, Reels, TikTok, Facebook, or X URL—or upload a clear screenshot or short clip.
                  </p>
                </div>
                <div className="ct-card rounded-2xl p-6">
                  <p className="font-mono text-sm font-semibold text-accent tabular-nums">02.</p>
                  <h3 className="mt-2 font-display text-xl font-semibold text-ink">
                    Analyze video &amp; frames
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-ink-muted">
                    Public videos use full video + audio analysis, and uploaded clips extract 10–15 timestamped keyframes across the scene.
                  </p>
                </div>
                <div className="ct-card rounded-2xl p-6">
                  <p className="font-mono text-sm font-semibold text-verified tabular-nums">03.</p>
                  <h3 className="mt-2 font-display text-xl font-semibold text-ink">
                    Get verified movie info
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-ink-muted">
                    Receive the verified title, release year, original language, cast, poster, matching evidence, and streaming links.
                  </p>
                </div>
              </div>
            </section>

            {/* Supported Platforms */}
            <section
              id="platforms"
              className="mx-auto max-w-[1280px] px-4 sm:px-6 py-16 sm:py-20 border-t border-line"
            >
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
                <div className="lg:col-span-5">
                  <h2 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-ink">
                    Works across the feeds you already scroll
                  </h2>
                  <p className="mt-3 text-sm leading-relaxed text-ink-muted">
                    YouTube and direct MP4/WebM links support full video &amp; audio analysis. When platforms like Facebook or Instagram block automated video access, upload 1 quick screenshot for an accurate match.
                  </p>
                </div>
                <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-4 gap-4">
                  {SUPPORTED_PLATFORMS.map((platform) => (
                    <div
                      key={platform.id}
                      className="ct-card rounded-xl p-4"
                    >
                      <p className="text-sm font-semibold text-ink">{platform.name}</p>
                      <p className="mt-1 text-xs text-ink-soft">{platform.domainHint}</p>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            {/* Original editorial guide, 6 articles & FAQ */}
            <EditorialGuide onOpenPath={navigatePath} />

            {/* Footer AdSense slot (renders only when approved/configured) */}
            <AdSlot placement="footer" className="pb-12" />
          </>
        )}
      </main>

      <Footer
        onNavigatePath={navigatePath}
        onScrollToSection={handleScrollToSection}
      />

      <CookieConsentBanner onOpenLegal={openLegalPage} />

      {/* Toast notification */}
      {toast && (
        <div
          role="status"
          className="ct-card fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold text-ink shadow-xl"
        >
          <Check className="h-3.5 w-3.5 text-verified" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}

