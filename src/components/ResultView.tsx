import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  Bookmark,
  BookmarkCheck,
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
  exact: { label: 'Exact Match', color: 'text-emerald-400', bar: 'bg-emerald-400', Icon: CheckCircle2 },
  strong: { label: 'Strong Match', color: 'text-[#F5A623]', bar: 'bg-[#F5A623]', Icon: CheckCircle2 },
  likely: { label: 'Likely Match', color: 'text-amber-300', bar: 'bg-amber-300', Icon: HelpCircle },
  needs_clues: { label: 'Needs More Clues', color: 'text-rose-300', bar: 'bg-rose-400', Icon: AlertTriangle },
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

  const verdictInfo = VERDICT_META[result.verdict] || VERDICT_META.likely;
  const VerdictIcon = verdictInfo.Icon;

  const trailerUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(
    `${result.title} ${result.year} official trailer`
  )}`;
  const imdbSearchUrl = `https://www.imdb.com/find/?q=${encodeURIComponent(
    `${result.title} ${result.year}`.trim()
  )}`;
  const justWatchUrl = `https://www.justwatch.com/in/search?q=${encodeURIComponent(result.title)}`;

  const heroImage = result.posterDataUrl || result.analyzedFrames?.[0];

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
    result.mediaType,
    result.year,
    result.runtimeOrEpisodes,
    result.language,
    result.contentRating,
  ].filter(Boolean);

  return (
    <article className="animate-fade-slide mx-auto max-w-[1160px] flex flex-col gap-8">
      {/* Top action bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-medium text-[#9B9BA3] hover:text-[#F4F4F2] whitespace-nowrap cursor-pointer transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>New Search</span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onToggleSave(result.id)}
            className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-2 text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
              result.saved
                ? 'border-[#F5A623] bg-[#F5A623] text-[#0A0A0B]'
                : 'border-white/[0.12] bg-[#131316] text-[#F4F4F2] hover:border-white/[0.25]'
            }`}
          >
            {result.saved ? (
              <BookmarkCheck className="h-3.5 w-3.5" />
            ) : (
              <Bookmark className="h-3.5 w-3.5" />
            )}
            <span>{result.saved ? 'Saved' : 'Save'}</span>
          </button>

          {result.verdict !== 'needs_clues' && (
            <button
              type="button"
              onClick={() => void handleDownloadCard()}
              disabled={isExporting}
              className="inline-flex items-center gap-1.5 rounded-md border border-white/[0.12] bg-[#131316] px-3 py-2 text-xs font-medium text-[#F4F4F2] hover:border-[#F5A623]/50 whitespace-nowrap cursor-pointer transition-colors disabled:opacity-60"
            >
              {isExporting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )}
              <span>Share Card</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onCopySummary(result)}
            className="inline-flex items-center gap-1.5 rounded-md border border-white/[0.12] bg-[#131316] px-3 py-2 text-xs font-medium text-[#F4F4F2] hover:border-white/[0.25] whitespace-nowrap cursor-pointer transition-colors"
          >
            <Copy className="h-3.5 w-3.5" />
            <span>Copy</span>
          </button>

          <button
            type="button"
            onClick={() => setShowRefine((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-md border border-white/[0.12] bg-[#131316] px-3 py-2 text-xs font-medium text-[#F4F4F2] hover:border-white/[0.25] whitespace-nowrap cursor-pointer transition-colors"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Not right?</span>
          </button>
        </div>
      </div>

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
          className="flex flex-col gap-3 rounded-xl border border-white/[0.1] bg-[#131316] p-4 sm:p-5 sm:flex-row sm:items-center"
        >
          <input
            type="text"
            value={refineInput}
            onChange={(e) => setRefineInput(e.target.value)}
            placeholder="Add a clue (e.g., It's a Korean drama, released after 2020, actor in red suit)..."
            className="h-11 w-full sm:flex-1 rounded-lg border border-white/[0.12] bg-[#0A0A0B] px-4 text-sm text-[#F4F4F2] placeholder:text-[#6C6C75] focus:border-[#F5A623] focus:outline-none"
          />
          <button
            type="submit"
            disabled={isRefining || !refineInput.trim()}
            className="inline-flex h-11 w-full sm:w-auto items-center justify-center gap-2 rounded-lg bg-[#F5A623] px-5 text-sm font-semibold text-[#0A0A0B] hover:bg-[#FFB840] disabled:opacity-50 whitespace-nowrap cursor-pointer"
          >
            {isRefining && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>Re-check Match</span>
          </button>
        </form>
      )}

      {/* Restricted / Needs More Clues notice */}
      {(result.accessWarning || result.verdict === 'needs_clues') && (
        <div className="flex flex-col gap-4 rounded-xl border border-amber-400/25 bg-amber-500/[0.07] p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#F5A623]" />
            <div className="text-sm leading-relaxed text-[#F4F4F2]">
              <p className="font-semibold">More visual clues needed for a real match</p>
              <p className="mt-1 text-[#C8C8CE]">
                {result.accessWarning ||
                  'This platform restricted direct clip access. Attach a quick screenshot or short screen-recording from the clip for an accurate frame-by-frame match.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onSwitchToUpload}
            className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-md bg-[#F5A623] px-4 py-2.5 text-xs font-semibold text-[#0A0A0B] hover:bg-[#FFB840] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Upload Screenshot</span>
          </button>
        </div>
      )}

      {/* Dramatic Real Movie Poster Hero Banner */}
      <section className="relative overflow-hidden rounded-2xl border border-white/[0.1] bg-[#131316]">
        {heroImage && (
          <img
            src={heroImage}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-20 blur-2xl"
          />
        )}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0D0D10] via-[#0D0D10]/80 to-[#0D0D10]/55" />

        <div className="relative z-10 flex flex-col gap-6 p-5 sm:p-8 md:flex-row md:items-center md:gap-8">
          {/* Official Movie / TV Poster Card */}
          <div className="w-40 sm:w-48 md:w-52 shrink-0 self-center md:self-auto">
            <div className="relative aspect-[2/3] w-full overflow-hidden rounded-xl border border-white/[0.14] bg-[#0A0A0B] shadow-2xl">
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
                <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-[#1A1A22] to-[#0B0B0E] p-4 text-center text-[#6C6C75]">
                  <Film className="h-9 w-9" />
                  <span className="text-xs font-medium text-[#9B9BA3]">{result.mediaType}</span>
                </div>
              )}
            </div>
            {result.posterSource && (
              <p className="mt-2 text-center text-[11px] text-[#6C6C75]">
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
              <span aria-hidden="true" className="text-[#4E4E56]">·</span>
              <span className="tabular-nums text-[#C8C8CE]">{result.confidence}% match</span>
              {result.platform && (
                <>
                  <span aria-hidden="true" className="text-[#4E4E56]">·</span>
                  <span className="text-[#9B9BA3]">From {result.platform}</span>
                </>
              )}
            </div>

            {/* Match confidence bar */}
            <div className="h-1.5 w-full max-w-xs overflow-hidden rounded-full bg-white/[0.1]">
              <div
                className={`h-full rounded-full transition-all duration-700 ease-out ${verdictInfo.bar}`}
                style={{ width: `${Math.max(4, result.confidence)}%` }}
              />
            </div>

            <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold leading-[1.08] tracking-tight text-[#F4F4F2]">
              {result.title}
            </h1>
            {result.originalTitle && result.originalTitle !== result.title && (
              <p className="text-sm sm:text-base text-[#9B9BA3]">{result.originalTitle}</p>
            )}

            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-[#C8C8CE] tabular-nums">
              {metadataParts.map((part, idx) => (
                <span key={`${part}-${idx}`} className="inline-flex items-center gap-2">
                  {idx > 0 && <span aria-hidden="true" className="text-[#4E4E56]">·</span>}
                  <span>{part}</span>
                </span>
              ))}
              {result.rating && (
                <span className="inline-flex items-center gap-1 font-medium text-[#F5A623]">
                  <span aria-hidden="true" className="text-[#4E4E56] mr-1">·</span>
                  <Star className="h-3.5 w-3.5 fill-[#F5A623] text-[#F5A623]" />
                  <span>{result.rating}</span>
                </span>
              )}
            </div>

            {result.genres.length > 0 && (
              <p className="text-xs text-[#9B9BA3]">{result.genres.join(' · ')}</p>
            )}

            {result.verdict !== 'needs_clues' && (
              <div className="mt-2 flex flex-wrap gap-2.5">
                <a
                  href={trailerUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-md bg-[#F5A623] px-4 py-2 text-xs font-semibold text-[#0A0A0B] hover:bg-[#FFB840] whitespace-nowrap transition-colors"
                >
                  <Play className="h-3.5 w-3.5 fill-[#0A0A0B]" />
                  <span>Watch Trailer</span>
                </a>
                <a
                  href={imdbSearchUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-md border border-white/[0.15] bg-white/[0.04] px-3.5 py-2 text-xs font-medium text-[#F4F4F2] hover:bg-white/[0.1] whitespace-nowrap transition-colors"
                >
                  <span>IMDb</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
                <a
                  href={justWatchUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-md border border-white/[0.15] bg-white/[0.04] px-3.5 py-2 text-xs font-medium text-[#F4F4F2] hover:bg-white/[0.1] whitespace-nowrap transition-colors"
                >
                  <span>JustWatch</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
                {result.officialInfoUrl && (
                  <a
                    href={result.officialInfoUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-md border border-white/[0.15] bg-white/[0.04] px-3.5 py-2 text-xs font-medium text-[#F4F4F2] hover:bg-white/[0.1] whitespace-nowrap transition-colors"
                  >
                    <span>{result.posterSource || 'Official Page'}</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Main Content Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-8 flex flex-col gap-8">
          {/* Exact Scene Timestamp Card */}
          {(result.sceneTimestamp || result.seasonEpisode || result.sceneExplanation) && (
            <section className="rounded-xl border border-white/[0.1] bg-[#131316] p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-4">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#F4F4F2]">
                  <Clock className="h-4 w-4 text-[#F5A623]" />
                  <span>Scene Match</span>
                </div>
                <div className="flex flex-wrap items-center gap-2 font-mono text-xs sm:text-sm font-medium text-[#F5A623] tabular-nums">
                  {result.seasonEpisode && <span>{result.seasonEpisode}</span>}
                  {result.seasonEpisode && result.sceneTimestamp && (
                    <span className="text-[#4E4E56]">·</span>
                  )}
                  {result.sceneTimestamp && <span>{result.sceneTimestamp}</span>}
                </div>
              </div>
              {result.sceneTitle && (
                <h2 className="mt-4 font-display text-lg font-semibold text-[#F4F4F2]">
                  {result.sceneTitle}
                </h2>
              )}
              {result.sceneExplanation && (
                <p className="mt-2 text-sm leading-relaxed text-[#C8C8CE]">
                  {result.sceneExplanation}
                </p>
              )}
              {result.soundtrackNote && (
                <p className="mt-4 flex items-start gap-2 border-t border-white/[0.06] pt-3 text-xs leading-relaxed text-[#9B9BA3]">
                  <Music className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#F5A623]" />
                  <span>{result.soundtrackNote}</span>
                </p>
              )}
            </section>
          )}

          {/* Iconic Line + Trivia */}
          {(result.iconicLine || result.trivia) && (
            <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {result.iconicLine && (
                <div className="rounded-xl border border-white/[0.08] bg-[#131316] p-5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#F5A623]">
                    <Quote className="h-3.5 w-3.5" />
                    <span>Memorable line</span>
                  </div>
                  <p className="mt-2.5 text-sm italic leading-relaxed text-[#F4F4F2]">
                    “{result.iconicLine.replace(/^[“”"']+|[“”"']+$/g, '')}”
                  </p>
                </div>
              )}
              {result.trivia && (
                <div className="rounded-xl border border-white/[0.08] bg-[#131316] p-5">
                  <p className="text-xs font-semibold text-[#F5A623]">Behind the scenes</p>
                  <p className="mt-2.5 text-sm leading-relaxed text-[#C8C8CE]">{result.trivia}</p>
                </div>
              )}
            </section>
          )}

          {/* Analyzed Filmstrip with Click-to-Zoom Lightbox */}
          {result.analyzedFrames.length > 0 && (
            <section>
              <h2 className="text-xs font-semibold text-[#9B9BA3]">
                Analyzed clip frames (tap to expand)
              </h2>
              <div className="mt-3 grid grid-cols-2 sm:grid-cols-3 gap-3">
                {result.analyzedFrames.map((src, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setLightboxSrc(src)}
                    className="aspect-video overflow-hidden rounded-lg border border-white/[0.08] bg-[#131316] cursor-pointer hover:border-[#F5A623]/60 transition-colors"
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

          {/* Overview & Credits */}
          <section className="flex flex-col gap-6 border-t border-white/[0.08] pt-6">
            {result.synopsis && (
              <div>
                <h2 className="font-display text-lg font-semibold text-[#F4F4F2]">Overview</h2>
                <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#C8C8CE]">
                  {result.synopsis}
                </p>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              {result.directorOrCreator && (
                <div>
                  <h3 className="text-xs font-medium text-[#9B9BA3]">Director / Creator</h3>
                  <p className="mt-1 text-sm font-medium text-[#F4F4F2]">
                    {result.directorOrCreator}
                  </p>
                </div>
              )}
              {result.country && (
                <div>
                  <h3 className="text-xs font-medium text-[#9B9BA3]">Country</h3>
                  <p className="mt-1 text-sm font-medium text-[#F4F4F2]">{result.country}</p>
                </div>
              )}
            </div>

            {result.cast.length > 0 && (
              <div>
                <h3 className="text-xs font-medium text-[#9B9BA3]">Cast</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-[#F4F4F2]">
                  {result.cast.join(' · ')}
                </p>
              </div>
            )}
          </section>

          {/* Ask About This Scene */}
          {result.verdict !== 'needs_clues' && (
            <section className="border-t border-white/[0.08] pt-6">
              <h2 className="font-display text-lg font-semibold text-[#F4F4F2]">
                Ask about this scene
              </h2>
              <p className="mt-1 text-xs text-[#9B9BA3]">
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
                      className="rounded-md border border-white/[0.1] bg-[#131316] px-3 py-1.5 text-left text-xs text-[#C8C8CE] hover:border-[#F5A623]/50 hover:text-[#F4F4F2] cursor-pointer transition-colors"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              )}

              {qaHistory.length > 0 && (
                <div className="mt-4 flex flex-col gap-3">
                  {qaHistory.map((item, idx) => (
                    <div
                      key={idx}
                      className="rounded-lg border border-white/[0.08] bg-[#131316] p-4 text-sm"
                    >
                      <p className="font-medium text-[#F5A623]">{item.q}</p>
                      <p className="mt-1.5 leading-relaxed text-[#E4E4E7]">{item.a.answer}</p>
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
                  className="h-11 min-w-0 flex-1 rounded-lg border border-white/[0.12] bg-[#0E0E11] px-3.5 text-sm text-[#F4F4F2] placeholder:text-[#6C6C75] focus:border-[#F5A623] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={qaLoading || !question.trim()}
                  className="inline-flex h-11 items-center justify-center gap-1.5 rounded-lg bg-[#222228] px-4 text-sm font-medium text-[#F4F4F2] hover:bg-[#2C2C34] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                >
                  {qaLoading ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                  <span className="hidden sm:inline">Ask</span>
                </button>
              </form>
              {qaError && <p className="mt-2 text-xs text-rose-300">{qaError}</p>}
            </section>
          )}
        </div>

        {/* Right Sidebar */}
        <aside className="lg:col-span-4 flex flex-col gap-6">
          <section className="rounded-xl border border-white/[0.08] bg-[#131316] p-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 font-display text-base font-semibold text-[#F4F4F2]">
                <Tv className="h-4 w-4 text-[#F5A623]" />
                <span>Where to Watch</span>
              </h2>
              <span className="text-xs text-[#9B9BA3]">{result.region}</span>
            </div>

            {result.whereToWatch.length > 0 ? (
              <ul className="mt-4 flex flex-col divide-y divide-white/[0.06]">
                {result.whereToWatch.map((opt, idx) => (
                  <li key={`${opt.platform}-${idx}`} className="flex items-center justify-between py-2.5 text-sm">
                    <div className="min-w-0 pr-3">
                      <p className="truncate font-medium text-[#F4F4F2]">{opt.platform}</p>
                      {opt.note && <p className="truncate text-xs text-[#6C6C75]">{opt.note}</p>}
                    </div>
                    <span className="text-xs text-[#9B9BA3] whitespace-nowrap shrink-0">
                      {opt.availability}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-xs leading-relaxed text-[#9B9BA3]">
                Streaming availability varies by region. Use the JustWatch button above to check live options in {result.region}.
              </p>
            )}
          </section>

          {result.alternatives.length > 0 && (
            <section className="rounded-xl border border-white/[0.08] bg-[#131316] p-5">
              <h2 className="font-display text-base font-semibold text-[#F4F4F2]">
                Other possible matches
              </h2>
              <div className="mt-3 flex flex-col divide-y divide-white/[0.06]">
                {result.alternatives.map((alt, idx) => (
                  <button
                    key={`${alt.title}-${idx}`}
                    type="button"
                    onClick={() => onSelectAlternative(alt.title, alt.year)}
                    className="py-3 text-left group cursor-pointer"
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-sm font-medium text-[#F4F4F2] group-hover:text-[#F5A623] transition-colors">
                        {alt.title}
                      </span>
                      <span className="text-xs text-[#9B9BA3] tabular-nums shrink-0">
                        {alt.confidence}%
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-[#6C6C75]">
                      {alt.mediaType}
                      {alt.year ? ` · ${alt.year}` : ''}
                    </p>
                    {alt.reason && (
                      <p className="mt-1 text-xs leading-relaxed text-[#9B9BA3]">{alt.reason}</p>
                    )}
                  </button>
                ))}
              </div>
            </section>
          )}

          {result.sources.length > 0 && (
            <section className="rounded-xl border border-white/[0.08] bg-[#131316] p-5">
              <h2 className="font-display text-base font-semibold text-[#F4F4F2]">
                Verified sources
              </h2>
              <ul className="mt-3 flex flex-col gap-2">
                {result.sources.map((src) => (
                  <li key={src.url}>
                    <a
                      href={src.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between gap-2 text-xs text-[#9B9BA3] hover:text-[#F5A623] transition-colors"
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

      {/* Similar Titles To Watch Next */}
      {result.similarTitles.length > 0 && result.verdict !== 'needs_clues' && (
        <section className="border-t border-white/[0.08] pt-8">
          <h2 className="font-display text-2xl font-semibold text-[#F4F4F2]">
            Watch next if you liked this
          </h2>
          <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {result.similarTitles.map((sim, idx) => (
              <button
                key={`${sim.title}-${idx}`}
                type="button"
                onClick={() => onSelectAlternative(sim.title, sim.year)}
                className="group flex flex-col justify-between rounded-xl border border-white/[0.08] bg-[#131316] p-5 text-left transition-colors hover:border-[#F5A623]/50 cursor-pointer"
              >
                <div>
                  <p className="text-xs text-[#9B9BA3] tabular-nums">
                    {sim.mediaType}
                    {sim.year ? ` · ${sim.year}` : ''}
                  </p>
                  <h3 className="mt-1 font-display text-lg font-semibold text-[#F4F4F2] group-hover:text-[#F5A623] transition-colors">
                    {sim.title}
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#9B9BA3]">{sim.reason}</p>
                </div>
                <div className="mt-4 flex items-center justify-between text-xs font-medium text-[#C8C8CE]">
                  <span>View details</span>
                  <ArrowUpRight className="h-4 w-4 text-[#F5A623]" />
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Frame Lightbox */}
      {lightboxSrc && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setLightboxSrc(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4"
        >
          <button
            type="button"
            aria-label="Close preview"
            onClick={() => setLightboxSrc(null)}
            className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full bg-white/[0.1] text-[#F4F4F2] hover:bg-white/[0.2] cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
          <img
            src={lightboxSrc}
            alt="Full frame preview"
            referrerPolicy="no-referrer"
            onClick={(e) => e.stopPropagation()}
            className="max-h-[85vh] max-w-full rounded-lg border border-white/[0.12] object-contain"
          />
        </div>
      )}
    </article>
  );
}
