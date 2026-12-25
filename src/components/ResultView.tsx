import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  Bookmark,
  BookmarkCheck,
  Braces,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Film,
  HelpCircle,
  Loader2,
  Music,
  Play,
  Quote,
  RefreshCw,
  Send,
  Star,
  Tv,
  Upload,
  X,
} from 'lucide-react';
import { useState } from 'react';
import type { IdentificationResult, SceneAnswer } from '../types.ts';
import { downloadResultShareCard } from '../utils/shareCard.ts';

interface ResultViewProps {
  result: IdentificationResult;
  onBack: () => void;
  onToggleSave: (id: string) => void;
  onCopySummary: (result: IdentificationResult) => void;
  onRefine: (refinement: string) => void;
  onSwitchToUpload: () => void;
  onSelectAlternative: (title: string, year: string) => void;
  onNotify: (msg: string) => void;
  isRefining: boolean;
}

const VERDICT_META = {
  exact: { label: 'Exact Match', color: 'text-verified', bar: 'bg-gradient-to-r from-emerald-400 to-emerald-600', Icon: CheckCircle2 },
  strong: { label: 'Strong Match', color: 'text-accent', bar: 'bg-gradient-to-r from-amber-400 to-orange-500', Icon: CheckCircle2 },
  likely: { label: 'Likely Match', color: 'text-amber-600', bar: 'bg-gradient-to-r from-amber-300 to-amber-500', Icon: HelpCircle },
  needs_clues: { label: 'Needs Screenshot', color: 'text-accent', bar: 'bg-gradient-to-r from-amber-400 to-orange-500', Icon: AlertTriangle },
} as const;

export function ResultView({
  result,
  onBack,
  onToggleSave,
  onCopySummary,
  onRefine,
  onSwitchToUpload,
  onSelectAlternative,
  onNotify,
  isRefining,
}: ResultViewProps) {
  const [refineInput, setRefineInput] = useState('');
  const [showRefine, setShowRefine] = useState(false);
  const [question, setQuestion] = useState('');
  const [qaLoading, setQaLoading] = useState(false);
  const [qaHistory, setQaHistory] = useState<Array<{ q: string; a: SceneAnswer }>>([]);
  const [qaError, setQaError] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState(false);
  const [lightboxSrc, setLightboxSrc] = useState<string | null>(null);
  const [showJson, setShowJson] = useState(false);

  const isUnknown =
    result.verdict === 'needs_clues' ||
    result.status === 'uncertain' ||
    result.title.toLowerCase() === 'unknown' ||
    result.title.toLowerCase() === 'movie not identified';
  const displayTitle =
    result.title.toLowerCase() === 'unknown' ? 'Movie not identified' : result.title;

  const strictPayload = result.strictJson ?? {
    status: isUnknown ? 'uncertain' : 'identified',
    movie_title: isUnknown ? 'unknown' : result.title,
    release_year: result.year,
    type:
      result.mediaType === 'TV Series' ||
      result.mediaType === 'Anime' ||
      result.mediaType === 'K-Drama' ||
      result.mediaType === 'Web Series'
        ? 'series'
        : 'movie',
    season: result.season ?? null,
    episode: result.episode ?? null,
    confidence: result.confidence,
    matching_evidence: result.matchingEvidence ?? [],
    alternative_matches: result.alternatives.map((a) => ({
      movie_title: a.title,
      release_year: a.year,
      type: a.mediaType === 'TV Series' ? 'series' : 'movie',
      confidence: a.confidence,
      reason: a.reason,
    })),
    scene_description: result.sceneExplanation,
    timestamp: result.sceneTimestamp ?? null,
  };

  const verdictInfo = VERDICT_META[result.verdict] || VERDICT_META.likely;
  const VerdictIcon = verdictInfo.Icon;

  const trailerUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(
    `${result.title} ${result.year} official trailer`
  )}`;
  const imdbSearchUrl = `https://www.imdb.com/find/?q=${encodeURIComponent(
    `${result.title} ${result.year}`.trim()
  )}`;
  const regionSlugMap: Record<string, string> = {
    India: 'in',
    'United States': 'us',
    'United Kingdom': 'uk',
    Canada: 'ca',
    Australia: 'au',
    Japan: 'jp',
    'South Korea': 'kr',
    Global: 'us',
  };
  const jwSlug = regionSlugMap[result.region] || 'us';
  const justWatchUrl = `https://www.justwatch.com/${jwSlug}/search?q=${encodeURIComponent(result.title)}`;

  const handleAsk = async (rawQ: string) => {
    const trimmed = rawQ.trim();
    if (!trimmed || qaLoading) return;
    setQaError(null);
    setQaLoading(true);
    try {
      const res = await fetch('/api/ask-scene', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: result.title,
          year: result.year,
          sceneContext: [result.seasonEpisode, result.sceneTimestamp, result.sceneTitle, result.sceneExplanation]
            .filter(Boolean)
            .join(' · '),
          question: trimmed,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Could not answer that question right now.');
      }
      setQaHistory((prev) => [...prev, { q: trimmed, a: data as SceneAnswer }]);
      setQuestion('');
    } catch (err) {
      setQaError(err instanceof Error ? err.message : 'Unable to ask right now.');
    } finally {
      setQaLoading(false);
    }
  };

  const handleDownloadCard = async () => {
    if (isExporting) return;
    setIsExporting(true);
    try {
      await downloadResultShareCard(result);
      onNotify('Share card downloaded');
    } catch {
      onNotify('Could not create share card');
    } finally {
      setIsExporting(false);
    }
  };

  const metadataParts = [
    result.mediaType !== 'Unknown' ? result.mediaType : '',
    result.year,
    result.runtimeOrEpisodes,
    result.language,
    result.contentRating,
  ].filter(Boolean);

  return (
    <article className="animate-fade-slide mx-auto max-w-[1160px] flex flex-col gap-7">
      {/* Top action bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-semibold text-ink-muted hover:text-accent whitespace-nowrap cursor-pointer transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>New Search</span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          {!isUnknown && (
            <>
              <button
                type="button"
                onClick={() => onToggleSave(result.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold whitespace-nowrap cursor-pointer transition-all ${
                  result.saved
                    ? 'ct-btn-green'
                    : 'border border-line-strong bg-surface text-ink shadow-sm hover:border-amber-400'
                }`}
              >
                {result.saved ? (
                  <BookmarkCheck className="h-3.5 w-3.5" />
                ) : (
                  <Bookmark className="h-3.5 w-3.5" />
                )}
                <span>{result.saved ? 'Saved' : 'Save'}</span>
              </button>

              <button
                type="button"
                onClick={() => void handleDownloadCard()}
                disabled={isExporting}
                className="inline-flex items-center gap-1.5 rounded-lg border border-line-strong bg-surface px-3 py-2 text-xs font-medium text-ink shadow-sm hover:border-amber-400 whitespace-nowrap cursor-pointer transition-colors disabled:opacity-60"
              >
                {isExporting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Download className="h-3.5 w-3.5" />
                )}
                <span>Share Card</span>
              </button>

              <button
                type="button"
                onClick={() => onCopySummary(result)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-line-strong bg-surface px-3 py-2 text-xs font-medium text-ink shadow-sm hover:border-amber-400 whitespace-nowrap cursor-pointer transition-colors"
              >
                <Copy className="h-3.5 w-3.5" />
                <span>Copy</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => setShowJson((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
              showJson
                ? 'border-amber-500 bg-accent-soft text-accent'
                : 'border-line-strong bg-surface text-ink shadow-sm hover:border-amber-400'
            }`}
          >
            <Braces className="h-3.5 w-3.5" />
            <span>JSON</span>
          </button>

          {!isUnknown && (
            <button
              type="button"
              onClick={() => setShowRefine((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-line-strong bg-surface px-3 py-2 text-xs font-medium text-ink shadow-sm hover:border-amber-400 whitespace-nowrap cursor-pointer transition-colors"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Not right?</span>
            </button>
          )}
        </div>
      </div>

      {/* Collapsible Structured JSON Output */}
      {showJson && (
        <section className="ct-card rounded-2xl p-4 sm:p-5">
          <div className="flex items-center justify-between gap-3 border-b border-line pb-3">
            <p className="font-mono text-xs font-semibold text-accent">Structured JSON output</p>
            <button
              type="button"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(JSON.stringify(strictPayload, null, 2));
                  onNotify('JSON copied to clipboard');
                } catch {
                  onNotify('Could not access clipboard');
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-line-strong bg-surface-soft px-2.5 py-1 text-xs font-medium text-ink hover:border-amber-400 cursor-pointer"
            >
              <Copy className="h-3 w-3" />
              <span>Copy JSON</span>
            </button>
          </div>
          <pre className="mt-3 max-h-80 overflow-auto font-mono text-xs leading-relaxed text-ink">
            {JSON.stringify(strictPayload, null, 2)}
          </pre>
        </section>
      )}

      {/* Inline refine panel */}
      {showRefine && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!refineInput.trim()) return;
            onRefine(refineInput.trim());
            setShowRefine(false);
            setRefineInput('');
          }}
          className="ct-card flex flex-col gap-3 rounded-2xl p-4 sm:p-5 sm:flex-row sm:items-center"
        >
          <input
            type="text"
            value={refineInput}
            onChange={(e) => setRefineInput(e.target.value)}
            placeholder="Add a correction (e.g., Hindi movie, actor name, released after 2020)..."
            className="h-11 w-full sm:flex-1 rounded-xl border border-line-strong bg-surface-soft px-4 text-sm text-ink placeholder:text-ink-soft focus:border-amber-500 focus:bg-surface focus:outline-none"
          />
          <button
            type="submit"
            disabled={isRefining || !refineInput.trim()}
            className="ct-btn-amber inline-flex h-11 w-full sm:w-auto items-center justify-center gap-2 rounded-xl px-5 text-sm font-semibold disabled:opacity-50 whitespace-nowrap cursor-pointer"
          >
            {isRefining && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>Re-check Match</span>
          </button>
        </form>
      )}

      {/* CLEAN, HELPFUL CARD when blocked / not identified */}
      {isUnknown ? (
        <section className="ct-card mx-auto w-full max-w-[780px] overflow-hidden rounded-2xl">
          <div className="h-1.5 w-full bg-gradient-to-r from-amber-400 via-orange-500 to-emerald-500" />
          <div className="flex flex-col items-center p-6 sm:p-9 text-center">
            {result.analyzedFrames.length > 0 ? (
              <div className="mb-5 w-full max-w-md">
                {result.analyzedFrames.length === 1 ? (
                  <button
                    type="button"
                    onClick={() => setLightboxSrc(result.analyzedFrames[0])}
                    className="group relative mx-auto block w-full overflow-hidden rounded-2xl border border-line bg-surface-soft shadow-lg cursor-pointer"
                  >
                    <img
                      src={result.analyzedFrames[0]}
                      alt="Captured clip preview"
                      referrerPolicy="no-referrer"
                      className="max-h-64 w-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                    />
                    <span className="absolute bottom-2.5 right-2.5 rounded-lg bg-black/70 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-sm">
                      Tap to expand
                    </span>
                  </button>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    {result.analyzedFrames.slice(0, 6).map((src, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setLightboxSrc(src)}
                        className="aspect-video overflow-hidden rounded-xl border border-line bg-surface-soft shadow-sm cursor-pointer hover:border-amber-400 transition-colors"
                      >
                        <img
                          src={src}
                          alt={`Frame ${idx + 1}`}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 via-amber-500 to-orange-500 text-white shadow-lg">
                <Upload className="h-7 w-7" />
              </span>
            )}

            <p className={`${result.analyzedFrames.length > 0 ? '' : 'mt-4'} text-xs font-semibold text-accent`}>
              {result.platform ? `From ${result.platform}` : 'Needs clear visual frames'}
              {result.analysisLabel ? ` · ${result.analysisLabel}` : ''}
            </p>
            <h1 className="mt-2 font-display text-2xl sm:text-3xl font-bold text-ink">
              {displayTitle}
            </h1>
            <p className="mt-3 max-w-lg text-sm leading-relaxed text-ink-muted">
              {result.accessWarning ||
                result.sceneExplanation ||
                'This video could not be accessed automatically. Upload 1 clear screenshot or short screen-recording from the clip to get a real movie match.'}
            </p>

            {result.matchingEvidence && result.matchingEvidence.length > 0 && (
              <div className="mt-5 w-full max-w-xl rounded-xl border border-line bg-surface-soft p-4 text-left">
                <p className="text-xs font-semibold text-ink-soft">What CineTrace observed</p>
                <ul className="mt-2.5 flex flex-col gap-2">
                  {result.matchingEvidence.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-2 text-xs sm:text-sm leading-relaxed text-ink">
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-verified" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {result.alternatives.length > 0 && (
              <div className="mt-5 w-full max-w-xl text-left">
                <p className="text-xs font-semibold text-ink-soft">
                  Possible matches — tap any title to view details
                </p>
                <div className="mt-2.5 flex flex-col gap-2.5">
                  {result.alternatives.map((alt, idx) => (
                    <button
                      key={`${alt.title}-${idx}`}
                      type="button"
                      onClick={() => onSelectAlternative(alt.title, alt.year)}
                      className="ct-card-interactive flex w-full items-start justify-between gap-3 rounded-xl p-3.5 text-left cursor-pointer"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-ink">
                          {alt.title}
                          {alt.year ? (
                            <span className="ml-1.5 font-normal text-ink-soft">({alt.year})</span>
                          ) : null}
                        </p>
                        <p className="mt-0.5 text-[11px] font-medium text-verified">
                          {alt.mediaType}
                        </p>
                        {alt.reason && (
                          <p className="mt-1 text-xs leading-relaxed text-ink-muted">{alt.reason}</p>
                        )}
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5 pt-0.5">
                        {alt.confidence > 0 && (
                          <span className="font-mono text-xs font-semibold text-accent tabular-nums">
                            {alt.confidence}%
                          </span>
                        )}
                        <ArrowUpRight className="h-4 w-4 text-accent" />
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="mt-6 flex flex-col sm:flex-row w-full sm:w-auto items-center justify-center gap-3">
              <button
                type="button"
                onClick={onSwitchToUpload}
                className="ct-btn-amber inline-flex h-12 w-full sm:w-auto items-center justify-center gap-2 rounded-xl px-6 text-sm font-semibold whitespace-nowrap cursor-pointer"
              >
                <Upload className="h-4 w-4" />
                <span>Upload Screenshot / Clip</span>
              </button>
              <button
                type="button"
                onClick={onBack}
                className="inline-flex h-12 w-full sm:w-auto items-center justify-center gap-2 rounded-xl border border-line-strong bg-surface px-5 text-sm font-semibold text-ink shadow-sm hover:border-amber-400 whitespace-nowrap cursor-pointer transition-colors"
              >
                <span>Try Another Link</span>
              </button>
            </div>

            <div className="mt-8 grid w-full grid-cols-1 sm:grid-cols-3 gap-3 border-t border-line pt-6 text-left">
              <div className="rounded-xl border border-line bg-surface-soft p-3.5">
                <p className="font-mono text-xs font-semibold text-accent">Step 1</p>
                <p className="mt-1 text-xs font-medium text-ink">Pause on a clear face or scene</p>
              </div>
              <div className="rounded-xl border border-line bg-surface-soft p-3.5">
                <p className="font-mono text-xs font-semibold text-accent">Step 2</p>
                <p className="mt-1 text-xs font-medium text-ink">Take a screenshot or 5–10s clip</p>
              </div>
              <div className="rounded-xl border border-line bg-surface-soft p-3.5">
                <p className="font-mono text-xs font-semibold text-verified">Step 3</p>
                <p className="mt-1 text-xs font-medium text-ink">Upload for a real verified match</p>
              </div>
            </div>
          </div>
        </section>
      ) : (
        <>
          {/* REAL VERIFIED MATCH HERO */}
          <section className="ct-card relative overflow-hidden rounded-2xl">
            <div className="h-1.5 w-full bg-gradient-to-r from-amber-400 via-orange-500 to-emerald-500" />
            <div className="flex flex-col gap-6 p-5 sm:p-8 md:flex-row md:items-center md:gap-8">
              {/* Official Movie Poster Card */}
              <div className="w-40 sm:w-48 md:w-52 shrink-0 self-center md:self-auto">
                <div className="relative aspect-[2/3] w-full overflow-hidden rounded-xl border border-line bg-surface-soft shadow-xl">
                  {result.posterDataUrl ? (
                    <img
                      src={result.posterDataUrl}
                      alt={`${result.title} official poster`}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  ) : result.analyzedFrames?.[0] ? (
                    <img
                      src={result.analyzedFrames[0]}
                      alt={`${result.title} clip frame`}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-surface-soft p-4 text-center text-ink-soft">
                      <Film className="h-9 w-9 text-accent" />
                      <span className="text-xs font-medium">{result.mediaType}</span>
                    </div>
                  )}
                </div>
                {result.posterSource && (
                  <p className="mt-2 text-center text-[11px] font-medium text-ink-soft">
                    Poster via {result.posterSource}
                  </p>
                )}
              </div>

              {/* Primary Movie Info */}
              <div className="min-w-0 flex-1 flex flex-col gap-3">
                <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                  <span className={`inline-flex items-center gap-1.5 ${verdictInfo.color}`}>
                    <VerdictIcon className="h-4 w-4 shrink-0" />
                    <span>{verdictInfo.label}</span>
                  </span>
                  <span aria-hidden="true" className="text-ink-soft">·</span>
                  <span className="tabular-nums text-ink">{result.confidence}% match</span>
                  {result.analysisLabel && (
                    <>
                      <span aria-hidden="true" className="text-ink-soft">·</span>
                      <span className="font-medium text-ink-muted">{result.analysisLabel}</span>
                    </>
                  )}
                  {result.tmdbVerified && (
                    <>
                      <span aria-hidden="true" className="text-ink-soft">·</span>
                      <span className="font-semibold text-verified">TMDB Verified</span>
                    </>
                  )}
                  {result.platform && (
                    <>
                      <span aria-hidden="true" className="text-ink-soft">·</span>
                      <span className="font-medium text-ink-muted">From {result.platform}</span>
                    </>
                  )}
                </div>

                {/* Confidence bar */}
                <div className="h-2 w-full max-w-xs overflow-hidden rounded-full bg-surface-soft border border-line">
                  <div
                    className={`h-full rounded-full transition-all duration-700 ease-out ${verdictInfo.bar}`}
                    style={{ width: `${Math.max(4, result.confidence)}%` }}
                  />
                </div>

                <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold leading-[1.08] tracking-tight text-ink">
                  {displayTitle}
                </h1>
                {result.originalTitle && result.originalTitle !== result.title && (
                  <p className="text-sm sm:text-base text-ink-muted">{result.originalTitle}</p>
                )}

                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-medium text-ink-muted tabular-nums">
                  {metadataParts.map((part, idx) => (
                    <span key={`${part}-${idx}`} className="inline-flex items-center gap-2">
                      {idx > 0 && <span aria-hidden="true" className="text-ink-soft">·</span>}
                      <span>{part}</span>
                    </span>
                  ))}
                  {result.rating && (
                    <span className="inline-flex items-center gap-1 font-semibold text-accent">
                      <span aria-hidden="true" className="text-ink-soft mr-1">·</span>
                      <Star className="h-3.5 w-3.5 fill-amber-500 text-amber-500" />
                      <span>{result.rating}</span>
                    </span>
                  )}
                </div>

                {result.genres.length > 0 && (
                  <p className="text-xs font-medium text-ink-soft">{result.genres.join(' · ')}</p>
                )}

                <div className="mt-2 flex flex-wrap gap-2.5">
                  <a
                    href={trailerUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="ct-btn-amber inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold whitespace-nowrap"
                  >
                    <Play className="h-3.5 w-3.5 fill-white" />
                    <span>Watch Trailer</span>
                  </a>
                  <a
                    href={imdbSearchUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-line-strong bg-surface px-3.5 py-2.5 text-xs font-semibold text-ink shadow-sm hover:border-amber-400 whitespace-nowrap transition-colors"
                  >
                    <span>IMDb</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                  <a
                    href={justWatchUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="ct-btn-green inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs font-semibold whitespace-nowrap"
                  >
                    <span>JustWatch</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                  {result.officialInfoUrl && (
                    <a
                      href={result.officialInfoUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-xl border border-line-strong bg-surface px-3.5 py-2.5 text-xs font-semibold text-ink shadow-sm hover:border-amber-400 whitespace-nowrap transition-colors"
                    >
                      <span>{result.posterSource || 'Official Page'}</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
              </div>
            </div>
          </section>

          {result.accessWarning && (
            <div className="flex items-start gap-3 rounded-xl border border-amber-400/40 bg-accent-soft p-4 text-xs sm:text-sm text-ink">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
              <span>{result.accessWarning}</span>
            </div>
          )}

          {/* Main Content Split */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
            <div className="lg:col-span-8 flex flex-col gap-7">
              {(result.sceneTimestamp || result.seasonEpisode || result.sceneExplanation) && (
                <section className="ct-card rounded-2xl p-5 sm:p-6">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-4">
                    <div className="flex items-center gap-2 text-sm font-bold text-ink">
                      <Clock className="h-4 w-4 text-accent" />
                      <span>Scene Match</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 font-mono text-xs sm:text-sm font-semibold text-accent tabular-nums">
                      {result.seasonEpisode && <span>{result.seasonEpisode}</span>}
                      {result.seasonEpisode && result.sceneTimestamp && (
                        <span className="text-ink-soft">·</span>
                      )}
                      {result.sceneTimestamp && <span>{result.sceneTimestamp}</span>}
                    </div>
                  </div>
                  {result.sceneTitle && (
                    <h2 className="mt-4 font-display text-lg font-semibold text-ink">
                      {result.sceneTitle}
                    </h2>
                  )}
                  {result.sceneExplanation && (
                    <p className="mt-2 text-sm leading-relaxed text-ink-muted">
                      {result.sceneExplanation}
                    </p>
                  )}
                  {result.matchingEvidence && result.matchingEvidence.length > 0 && (
                    <div className="mt-4 border-t border-line pt-4">
                      <h3 className="text-xs font-semibold text-ink-soft">Matching evidence</h3>
                      <ul className="mt-2.5 flex flex-col gap-2">
                        {result.matchingEvidence.map((item, idx) => (
                          <li
                            key={idx}
                            className="flex items-start gap-2.5 text-xs sm:text-sm leading-relaxed text-ink"
                          >
                            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-verified" />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {result.soundtrackNote && (
                    <p className="mt-4 flex items-start gap-2 border-t border-line pt-3 text-xs leading-relaxed text-ink-muted">
                      <Music className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent" />
                      <span>{result.soundtrackNote}</span>
                    </p>
                  )}
                </section>
              )}

              {(result.iconicLine || result.trivia) && (
                <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {result.iconicLine && (
                    <div className="ct-card rounded-2xl p-5">
                      <div className="flex items-center gap-2 text-xs font-semibold text-accent">
                        <Quote className="h-3.5 w-3.5" />
                        <span>Memorable line</span>
                      </div>
                      <p className="mt-2.5 text-sm italic leading-relaxed text-ink">
                        “{result.iconicLine.replace(/^[“”"']+|[“”"']+$/g, '')}”
                      </p>
                    </div>
                  )}
                  {result.trivia && (
                    <div className="ct-card rounded-2xl p-5">
                      <p className="text-xs font-semibold text-verified">Behind the scenes</p>
                      <p className="mt-2.5 text-sm leading-relaxed text-ink-muted">{result.trivia}</p>
                    </div>
                  )}
                </section>
              )}

              {result.analyzedFrames.length > 0 && (
                <section>
                  <h2 className="text-xs font-semibold text-ink-soft">
                    Analyzed clip frames (tap to expand)
                  </h2>
                  <div className="mt-3 grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {result.analyzedFrames.map((src, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setLightboxSrc(src)}
                        className="ct-card-interactive aspect-video overflow-hidden rounded-xl cursor-pointer"
                      >
                        <img
                          src={src}
                          alt={`Analyzed clip frame ${idx + 1}`}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      </button>
                    ))}
                  </div>
                </section>
              )}

              <section className="flex flex-col gap-6 border-t border-line pt-6">
                {result.synopsis && (
                  <div>
                    <h2 className="font-display text-lg font-semibold text-ink">Overview</h2>
                    <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-muted">
                      {result.synopsis}
                    </p>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
                  {result.directorOrCreator && (
                    <div>
                      <h3 className="text-xs font-medium text-ink-soft">Director / Creator</h3>
                      <p className="mt-1 text-sm font-semibold text-ink">
                        {result.directorOrCreator}
                      </p>
                    </div>
                  )}
                  {result.language && (
                    <div>
                      <h3 className="text-xs font-medium text-ink-soft">Original language</h3>
                      <p className="mt-1 text-sm font-semibold text-ink">{result.language}</p>
                    </div>
                  )}
                  {result.country && (
                    <div>
                      <h3 className="text-xs font-medium text-ink-soft">Country</h3>
                      <p className="mt-1 text-sm font-semibold text-ink">{result.country}</p>
                    </div>
                  )}
                </div>

                {result.cast.length > 0 && (
                  <div>
                    <h3 className="text-xs font-medium text-ink-soft">Cast</h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-ink">
                      {result.cast.join(' · ')}
                    </p>
                  </div>
                )}
              </section>

              <section className="border-t border-line pt-6">
                <h2 className="font-display text-lg font-semibold text-ink">
                  Ask about this scene
                </h2>
                <p className="mt-1 text-xs text-ink-muted">
                  Find the song name, filming location, dialogue meaning, or sequel details.
                </p>

                {result.followUpSuggestions.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {result.followUpSuggestions.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => void handleAsk(s)}
                        disabled={qaLoading}
                        className="rounded-lg border border-line-strong bg-surface px-3 py-1.5 text-left text-xs font-medium text-ink-muted shadow-sm hover:border-amber-400 hover:text-ink cursor-pointer transition-colors"
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                )}

                {qaHistory.length > 0 && (
                  <div className="mt-4 flex flex-col gap-3">
                    {qaHistory.map((item, idx) => (
                      <div key={idx} className="ct-card rounded-xl p-4 text-sm">
                        <p className="font-semibold text-accent">{item.q}</p>
                        <p className="mt-1.5 leading-relaxed text-ink-muted">{item.a.answer}</p>
                      </div>
                    ))}
                  </div>
                )}

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleAsk(question);
                  }}
                  className="mt-4 flex gap-2"
                >
                  <input
                    type="text"
                    value={question}
                    onChange={(e) => setQuestion(e.target.value)}
                    placeholder="Ask a question about this movie or scene..."
                    className="h-11 min-w-0 flex-1 rounded-xl border border-line-strong bg-surface-soft px-3.5 text-sm text-ink placeholder:text-ink-soft focus:border-amber-500 focus:bg-surface focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={qaLoading || !question.trim()}
                    className="ct-btn-amber inline-flex h-11 items-center justify-center gap-1.5 rounded-xl px-4 text-sm font-semibold disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {qaLoading ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Send className="h-4 w-4" />
                    )}
                    <span className="hidden sm:inline">Ask</span>
                  </button>
                </form>
                {qaError && <p className="mt-2 text-xs text-rose-500">{qaError}</p>}
              </section>
            </div>

            {/* Right Sidebar */}
            <aside className="lg:col-span-4 flex flex-col gap-6">
              <section className="ct-card rounded-2xl p-5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="flex items-center gap-2 font-display text-base font-semibold text-ink">
                    <Tv className="h-4 w-4 text-verified" />
                    <span>Where to Watch</span>
                  </h2>
                  <span className="text-xs font-medium text-ink-soft">{result.region}</span>
                </div>

                {result.whereToWatch.length > 0 ? (
                  <ul className="mt-4 flex flex-col divide-y divide-line">
                    {result.whereToWatch.map((opt, idx) => (
                      <li key={`${opt.platform}-${idx}`} className="flex items-center justify-between py-2.5 text-sm">
                        <div className="min-w-0 pr-3">
                          <p className="truncate font-semibold text-ink">{opt.platform}</p>
                          {opt.note && <p className="truncate text-xs text-ink-soft">{opt.note}</p>}
                        </div>
                        <span className="text-xs font-semibold text-verified whitespace-nowrap shrink-0">
                          {opt.availability}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-3 text-xs leading-relaxed text-ink-muted">
                    Streaming availability varies by region. Use the JustWatch button above to check live options in {result.region}.
                  </p>
                )}
              </section>

              {result.alternatives.length > 0 && (
                <section className="ct-card rounded-2xl p-5">
                  <h2 className="font-display text-base font-semibold text-ink">
                    Other possible matches
                  </h2>
                  <div className="mt-3 flex flex-col divide-y divide-line">
                    {result.alternatives.map((alt, idx) => (
                      <button
                        key={`${alt.title}-${idx}`}
                        type="button"
                        onClick={() => onSelectAlternative(alt.title, alt.year)}
                        className="py-3 text-left group cursor-pointer"
                      >
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="text-sm font-semibold text-ink group-hover:text-accent transition-colors">
                            {alt.title}
                          </span>
                          <span className="text-xs font-medium text-ink-soft tabular-nums shrink-0">
                            {alt.confidence}%
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-ink-soft">
                          {alt.mediaType}
                          {alt.year ? ` · ${alt.year}` : ''}
                        </p>
                        {alt.reason && (
                          <p className="mt-1 text-xs leading-relaxed text-ink-muted">{alt.reason}</p>
                        )}
                      </button>
                    ))}
                  </div>
                </section>
              )}

              {result.sources.length > 0 && (
                <section className="ct-card rounded-2xl p-5">
                  <h2 className="font-display text-base font-semibold text-ink">
                    Verified sources
                  </h2>
                  <ul className="mt-3 flex flex-col gap-2">
                    {result.sources.map((src) => (
                      <li key={src.url}>
                        <a
                          href={src.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center justify-between gap-2 text-xs font-medium text-ink-muted hover:text-accent transition-colors"
                        >
                          <span className="truncate">{src.title}</span>
                          <ExternalLink className="h-3 w-3 shrink-0" />
                        </a>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </aside>
          </div>

          {result.similarTitles.length > 0 && (
            <section className="border-t border-line pt-8">
              <h2 className="font-display text-2xl font-semibold text-ink">
                Watch next if you liked this
              </h2>
              <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {result.similarTitles.map((sim, idx) => (
                  <button
                    key={`${sim.title}-${idx}`}
                    type="button"
                    onClick={() => onSelectAlternative(sim.title, sim.year)}
                    className="ct-card-interactive group flex flex-col justify-between rounded-2xl p-5 text-left cursor-pointer"
                  >
                    <div>
                      <p className="text-xs font-medium text-ink-soft tabular-nums">
                        {sim.mediaType}
                        {sim.year ? ` · ${sim.year}` : ''}
                      </p>
                      <h3 className="mt-1 font-display text-lg font-semibold text-ink group-hover:text-accent transition-colors">
                        {sim.title}
                      </h3>
                      <p className="mt-1.5 text-xs leading-relaxed text-ink-muted">{sim.reason}</p>
                    </div>
                    <div className="mt-4 flex items-center justify-between text-xs font-semibold text-verified">
                      <span>View details</span>
                      <ArrowUpRight className="h-4 w-4 text-accent" />
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}
        </>
      )}

      {/* Frame Lightbox */}
      {lightboxSrc && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setLightboxSrc(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
        >
          <button
            type="button"
            aria-label="Close preview"
            onClick={() => setLightboxSrc(null)}
            className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
          <img
            src={lightboxSrc}
            alt="Full frame preview"
            referrerPolicy="no-referrer"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[85vh] max-w-full rounded-xl border border-white/15 object-contain shadow-2xl"
          />
        </div>
      )}
    </article>
  );
}
