import { ChevronDown, Clapperboard, Film, HelpCircle, ShieldCheck, Sparkles } from 'lucide-react';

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

export function EditorialGuide() {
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

      <div id="faq" className="mt-16">
        <div className="flex items-center gap-2.5">
          <HelpCircle className="h-5 w-5 text-accent" />
          <h2 className="font-display text-2xl sm:text-3xl font-semibold text-ink">
            Frequently asked questions
          </h2>
        </div>

        <div className="mt-6 grid grid-cols-1 lg:grid-cols-2 gap-4">
          {FAQ_ITEMS.map(({ q, a }) => (
            <details
              key={q}
              className="group ct-card rounded-2xl px-5 py-4 open:border-amber-400/60"
            >
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-sm font-semibold text-ink">
                <span>{q}</span>
                <ChevronDown className="h-4 w-4 shrink-0 text-accent transition-transform duration-200 group-open:rotate-180" />
              </summary>
              <p className="mt-3 border-t border-line pt-3 text-sm leading-relaxed text-ink-muted">
                {a}
              </p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}
