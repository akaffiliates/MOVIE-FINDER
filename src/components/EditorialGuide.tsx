import {
  ArrowRight,
  BookOpen,
  ChevronDown,
  Clapperboard,
  Clock,
  Film,
  HelpCircle,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { EDITORIAL_GUIDES } from '../data/guides.ts';

interface EditorialGuideProps {
  onOpenPath?: (path: string) => void;
}

const GUIDE_TIPS = [
  {
    Icon: Film,
    title: 'Multi-frame matching beats single snapshots',
    body: 'For YouTube and direct MP4/WebM links, CineTrace analyzes the actual video and audio stream across the whole clip. For uploaded videos, 10 to 15 non-blank timestamped frames are extracted across start, middle, and end. Even when you upload a single screenshot, 5 real inspection views (full frame, upper faces, clean center crop, subtitle band, and tight subject zoom) are examined together.',
  },
  {
    Icon: Clapperboard,
    title: 'How to get the best result from Reels & TikTok',
    body: 'Many social platforms restrict automated servers from downloading their video streams without logging in. When that happens, pause the clip on a clear shot where an actor’s face, costume, or subtitle line is sharp, take a quick screenshot or 5–10 second screen recording, and upload it in Screenshot / Clip mode for the highest accuracy.',
  },
  {
    Icon: Sparkles,
    title: 'Built for global cinema & edited clips',
    body: 'Social edits often add reaction borders, trending songs, creator watermarks, or color filters. CineTrace focuses on the underlying footage—actors’ faces, expressions, props, lighting, and hardcoded subtitles—across Hollywood, Bollywood (Hindi), South Indian (Tamil, Telugu, Malayalam, Kannada), Korean dramas, Japanese anime, and OTT web series.',
  },
  {
    Icon: ShieldCheck,
    title: 'Verified movie info — never fake guesses',
    body: 'Every identified match is cross-checked against real film databases including TMDB (when configured), Apple TV / iTunes, TVMaze, MyAnimeList, and Wikipedia. When a video is blocked or a frame lacks recognizable clues, CineTrace clearly says "Movie not identified" and surfaces any plausible candidates instead of fabricating a movie title.',
  },
];

const FAQ_ITEMS = [
  {
    q: 'Is CineTrace free to use without registration?',
    a: 'Yes. CineTrace requires no account, login, or subscription. Your recent searches, saved watchlist, and region preference stay privately in your browser’s local storage on your own device.',
  },
  {
    q: 'Why does CineTrace ask for a screenshot on some Facebook or Instagram links?',
    a: 'Instagram, Facebook, and private TikTok posts frequently block automated access behind login walls. When a platform does not expose a public video stream, CineTrace checks any public preview clues and asks you to upload a screenshot or short clip so identification uses real visual evidence.',
  },
  {
    q: 'Does CineTrace analyze just 1 frame or multiple frames?',
    a: 'Public YouTube and direct video URLs use full video and audio analysis. Uploaded videos extract 10 to 15 non-blank timestamped frames across the clip (plus full inline video when under 12 MB). Single screenshots are automatically inspected across 5 real zoomed views—full image, face focus, border-free center crop, subtitle band, and tight subject zoom.',
  },
  {
    q: 'Are my uploaded screenshots or video clips stored on your servers?',
    a: 'No. Uploaded files are processed in memory strictly for the identification request and are not permanently stored in any account database. Your search history is saved only inside your own browser and can be cleared anytime from the Library page.',
  },
  {
    q: 'What cinema languages and formats are supported?',
    a: 'CineTrace identifies feature films, TV series, OTT web series, anime, K-dramas, documentaries, and short films across English, Hindi, Tamil, Telugu, Malayalam, Kannada, Bengali, Marathi, Punjabi, Korean, Japanese, and international cinema.',
  },
  {
    q: 'How do I control cookies and ad preferences?',
    a: 'Click "Manage Cookies" in the footer at any time to switch between Essential Only (non-personalized ads) and Accept All. You can also manage personalized ads directly in Google Ads Settings.',
  },
];

export function EditorialGuide({ onOpenPath }: EditorialGuideProps) {
  const handleLinkClick = (e: React.MouseEvent<HTMLAnchorElement>, path: string) => {
    if (!onOpenPath || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onOpenPath(path);
  };

  return (
    <section
      id="guide"
      className="mx-auto max-w-[1280px] px-4 sm:px-6 py-16 sm:py-20 border-t border-line"
    >
      <div className="max-w-2xl">
        <p className="text-xs font-semibold text-verified">Practical Identification Guide</p>
        <h2 className="mt-2 font-display text-3xl sm:text-4xl font-semibold tracking-tight text-ink">
          Tips for finding any movie accurately
        </h2>
        <p className="mt-3 text-sm leading-relaxed text-ink-muted">
          Learn how multi-frame scene matching works, why social media clips sometimes hide original details, and how to turn any short clip into a verified movie match.
        </p>
      </div>

      <div className="mt-10 grid grid-cols-1 md:grid-cols-2 gap-5">
        {GUIDE_TIPS.map(({ Icon, title, body }) => (
          <article key={title} className="ct-card rounded-2xl p-6">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent">
                <Icon className="h-5 w-5" />
              </span>
              <h3 className="font-display text-lg font-semibold text-ink">{title}</h3>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-ink-muted">{body}</p>
          </article>
        ))}
      </div>

      {/* In-depth Featured Guides Hub with real crawlable anchor links */}
      <div className="mt-16">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl">
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-verified">
              <BookOpen className="h-3.5 w-3.5" />
              In-Depth Articles
            </p>
            <h2 className="mt-1.5 font-display text-2xl sm:text-3xl font-semibold text-ink">
              Movie identification guides
            </h2>
          </div>
          <a
            href="/guides"
            onClick={(e) => handleLinkClick(e, '/guides')}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-accent hover:underline whitespace-nowrap"
          >
            View all guides
            <ArrowRight className="h-4 w-4" />
          </a>
        </div>

        <div className="mt-6 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {EDITORIAL_GUIDES.map((guide) => {
            const href = `/guides/${guide.slug}`;
            return (
              <article
                key={guide.slug}
                className="ct-card-interactive flex flex-col justify-between rounded-2xl p-5"
              >
                <div>
                  <div className="flex items-center gap-2.5 text-xs text-ink-soft">
                    <span className="font-semibold text-verified">{guide.category}</span>
                    <span>·</span>
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Clock className="h-3 w-3" />
                      {guide.readMinutes} min
                    </span>
                  </div>
                  <h3 className="mt-2.5 font-display text-base font-semibold leading-snug text-ink">
                    <a
                      href={href}
                      onClick={(e) => handleLinkClick(e, href)}
                      className="hover:text-accent transition-colors"
                    >
                      {guide.title}
                    </a>
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-ink-muted line-clamp-3">
                    {guide.excerpt}
                  </p>
                </div>
                <a
                  href={href}
                  onClick={(e) => handleLinkClick(e, href)}
                  className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline"
                >
                  Read guide
                  <ArrowRight className="h-3.5 w-3.5" />
                </a>
              </article>
            );
          })}
        </div>
      </div>

      <div id="faq" className="mt-16">
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-verified">
              <HelpCircle className="h-3.5 w-3.5" />
              Common Questions
            </p>
            <h2 className="mt-1.5 font-display text-2xl sm:text-3xl font-semibold tracking-tight text-ink">
              Frequently asked questions
            </h2>
          </div>
          <a
            href="/contact"
            onClick={(e) => handleLinkClick(e, '/contact')}
            className="text-xs font-semibold text-accent hover:underline whitespace-nowrap"
          >
            Still have a question? Contact us →
          </a>
        </div>

        <div className="mt-6 grid grid-cols-1 lg:grid-cols-2 gap-3.5 items-start">
          {FAQ_ITEMS.map(({ q, a }, idx) => (
            <details
              key={q}
              className="group ct-card rounded-2xl transition-all duration-200 open:border-amber-400/70 open:shadow-lg open:ring-1 open:ring-amber-400/20"
            >
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3.5 px-5 py-4 text-left select-none">
                <div className="flex items-start gap-3 min-w-0">
                  <span className="mt-0.5 font-mono text-[11px] font-semibold text-accent tabular-nums shrink-0">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <span className="font-display text-[15px] font-semibold leading-snug text-ink group-open:text-accent-strong transition-colors">
                    {q}
                  </span>
                </div>
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-amber-500/20 bg-amber-50 text-accent transition-all duration-200 group-open:rotate-180 group-open:bg-gradient-to-br group-open:from-amber-400 group-open:to-orange-500 group-open:text-white group-open:border-transparent">
                  <ChevronDown className="h-4 w-4" />
                </span>
              </summary>
              <div className="border-t border-line/80 mx-5 mb-4 pt-3 text-sm leading-relaxed text-ink-muted">
                {a}
              </div>
            </details>
          ))}
        </div>
      </div>

      {/* Balanced bottom CTA connecting FAQ smoothly into the footer */}
      <div className="ct-card mt-12 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-5 rounded-2xl border-amber-400/35 bg-gradient-to-br from-amber-50/90 via-white to-emerald-50/60 p-6 sm:p-8">
        <div className="max-w-xl">
          <p className="text-xs font-semibold text-verified">Free · No account needed</p>
          <h3 className="mt-1 font-display text-xl sm:text-2xl font-bold text-ink">
            Ready to find the movie behind your clip?
          </h3>
          <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
            Paste a public video URL or upload a screenshot to get verified cast, poster, and scene proof in seconds.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="ct-btn-amber inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold whitespace-nowrap cursor-pointer"
          >
            <Sparkles className="h-4 w-4" />
            Identify a Clip
          </button>
          <a
            href="/guides"
            onClick={(e) => handleLinkClick(e, '/guides')}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-500/30 bg-white px-4 py-3 text-sm font-semibold text-verified shadow-sm transition-colors hover:border-emerald-500/60 hover:bg-emerald-50/50 whitespace-nowrap"
          >
            All Guides
            <ArrowRight className="h-4 w-4" />
          </a>
        </div>
      </div>
    </section>
  );
}


