import { ArrowLeft, ArrowRight, BookOpen, Calendar, CheckCircle2, Clock, Sparkles } from 'lucide-react';
import { EDITORIAL_GUIDES, getGuideBySlug, type EditorialGuideArticle } from '../data/guides.ts';
import { AdSlot } from './AdSlot.tsx';

interface GuidesPageProps {
  slug: string | null;
  onNavigatePath: (path: string) => void;
}

function handleSpaClick(
  e: React.MouseEvent<HTMLAnchorElement>,
  path: string,
  onNavigatePath: (path: string) => void
) {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
  e.preventDefault();
  onNavigatePath(path);
}

function GuideCard({
  guide,
  onNavigatePath,
}: {
  guide: EditorialGuideArticle;
  onNavigatePath: (path: string) => void;
}) {
  const href = `/guides/${guide.slug}`;
  return (
    <article className="ct-card-interactive flex flex-col justify-between rounded-2xl p-6">
      <div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium text-ink-soft">
          <span className="font-semibold text-verified">{guide.category}</span>
          <span>·</span>
          <span className="inline-flex items-center gap-1 tabular-nums">
            <Clock className="h-3.5 w-3.5" />
            {guide.readMinutes} min read
          </span>
        </div>
        <h2 className="mt-3 font-display text-xl font-semibold leading-snug text-ink">
          <a
            href={href}
            onClick={(e) => handleSpaClick(e, href, onNavigatePath)}
            className="hover:text-accent transition-colors"
          >
            {guide.title}
          </a>
        </h2>
        <p className="mt-2.5 text-sm leading-relaxed text-ink-muted">{guide.excerpt}</p>
      </div>
      <div className="mt-5 flex items-center justify-between border-t border-line pt-4">
        <span className="text-xs text-ink-soft tabular-nums">Updated {guide.updatedDate}</span>
        <a
          href={href}
          onClick={(e) => handleSpaClick(e, href, onNavigatePath)}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent hover:underline"
        >
          Read guide
          <ArrowRight className="h-3.5 w-3.5" />
        </a>
      </div>
    </article>
  );
}

export function GuidesPage({ slug, onNavigatePath }: GuidesPageProps) {
  if (!slug) {
    return (
      <div className="mx-auto max-w-[1280px] px-4 sm:px-6 py-10 sm:py-14">
        <nav aria-label="Breadcrumb" className="text-xs font-medium text-ink-soft">
          <a
            href="/"
            onClick={(e) => handleSpaClick(e, '/', onNavigatePath)}
            className="hover:text-accent"
          >
            Home
          </a>
          <span className="mx-2">/</span>
          <span className="text-ink">Guides</span>
        </nav>

        <header className="mt-5 max-w-3xl">
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-verified">
            <BookOpen className="h-3.5 w-3.5" />
            Original Editorial Guides
          </p>
          <h1 className="mt-2 font-display text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-ink">
            Movie Identification <span className="ct-amber-gradient-text">Guides &amp; Tips</span>
          </h1>
          <p className="mt-4 text-base leading-relaxed text-ink-muted">
            Practical, step-by-step guides to finding exact movie, web series, Bollywood, South Indian, anime, and K-drama titles from social clips, trailers, and screenshots—plus how to verify real posters and legal streaming links.
          </p>
        </header>

        <div className="mt-10 grid grid-cols-1 md:grid-cols-2 gap-6">
          {EDITORIAL_GUIDES.map((guide) => (
            <GuideCard key={guide.slug} guide={guide} onNavigatePath={onNavigatePath} />
          ))}
        </div>

        <section className="ct-card mt-12 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-6 rounded-2xl p-6 sm:p-8 border-amber-400/40 bg-gradient-to-br from-amber-50 via-white to-emerald-50/40">
          <div className="max-w-xl">
            <h2 className="font-display text-2xl font-semibold text-ink">
              Have a mystery movie clip right now?
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-ink-muted">
              Paste a public YouTube, MP4, Reels, TikTok, Facebook, X, or Reddit link—or upload a clear screenshot—to get verified cast, poster, and scene evidence with no login.
            </p>
          </div>
          <a
            href="/"
            onClick={(e) => handleSpaClick(e, '/', onNavigatePath)}
            className="ct-btn-amber inline-flex shrink-0 items-center justify-center gap-2 rounded-xl px-6 py-3 text-sm font-semibold whitespace-nowrap"
          >
            <Sparkles className="h-4 w-4" />
            Identify a Movie
          </a>
        </section>

        <AdSlot placement="result" className="mt-10 px-0 sm:px-0" />
      </div>
    );
  }

  const guide = getGuideBySlug(slug);

  if (!guide) {
    return (
      <div className="mx-auto max-w-2xl px-4 sm:px-6 py-16 text-center">
        <div className="ct-card rounded-2xl p-8">
          <h1 className="font-display text-2xl font-bold text-ink">Guide not found</h1>
          <p className="mt-2 text-sm text-ink-muted">
            That article URL does not exist. Explore our complete library of movie identification guides instead.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <a
              href="/guides"
              onClick={(e) => handleSpaClick(e, '/guides', onNavigatePath)}
              className="ct-btn-amber inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm font-semibold"
            >
              Browse All Guides
            </a>
            <a
              href="/"
              onClick={(e) => handleSpaClick(e, '/', onNavigatePath)}
              className="inline-flex items-center gap-2 rounded-xl border border-line-strong bg-surface px-5 py-2.5 text-sm font-semibold text-ink hover:border-amber-400"
            >
              Back to Finder
            </a>
          </div>
        </div>
      </div>
    );
  }

  const related = EDITORIAL_GUIDES.filter((g) => g.slug !== guide.slug).slice(0, 3);

  return (
    <article className="mx-auto max-w-[920px] px-4 sm:px-6 py-10 sm:py-14">
      <nav aria-label="Breadcrumb" className="text-xs font-medium text-ink-soft">
        <a
          href="/"
          onClick={(e) => handleSpaClick(e, '/', onNavigatePath)}
          className="hover:text-accent"
        >
          Home
        </a>
        <span className="mx-2">/</span>
        <a
          href="/guides"
          onClick={(e) => handleSpaClick(e, '/guides', onNavigatePath)}
          className="hover:text-accent"
        >
          Guides
        </a>
        <span className="mx-2">/</span>
        <span className="text-ink">{guide.category}</span>
      </nav>

      <div className="mt-6">
        <a
          href="/guides"
          onClick={(e) => handleSpaClick(e, '/guides', onNavigatePath)}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          All Movie Identification Guides
        </a>

        <h1 className="mt-4 font-display text-3xl sm:text-4xl lg:text-[42px] font-bold leading-[1.12] tracking-tight text-ink">
          {guide.title}
        </h1>

        <p className="mt-4 text-base sm:text-lg leading-relaxed text-ink-muted">{guide.excerpt}</p>

        <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 border-y border-line py-3.5 text-xs font-medium text-ink-soft">
          <span className="font-semibold text-verified">{guide.category}</span>
          <span className="inline-flex items-center gap-1.5 tabular-nums">
            <Clock className="h-3.5 w-3.5" />
            {guide.readMinutes} min read
          </span>
          <span className="inline-flex items-center gap-1.5 tabular-nums">
            <Calendar className="h-3.5 w-3.5" />
            Updated {guide.updatedDate}
          </span>
          <span>By CineTrace Editorial Team</span>
        </div>
      </div>

      {/* Key Takeaways */}
      <aside className="mt-8 rounded-2xl border border-emerald-500/30 border-l-4 border-l-emerald-500 bg-emerald-50/50 p-5 sm:p-6 shadow-sm">
        <h2 className="font-display text-base font-semibold text-ink">Key Takeaways</h2>
        <ul className="mt-3 space-y-2.5 text-sm leading-relaxed text-ink-muted">
          {guide.keyTakeaways.map((item) => (
            <li key={item} className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-verified" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </aside>

      {/* Main Article Body */}
      <div className="mt-10 space-y-9">
        {guide.sections.map((section) => (
          <section key={section.heading} className="space-y-4">
            <h2 className="font-display text-2xl sm:text-[26px] font-semibold tracking-tight text-ink">
              {section.heading}
            </h2>
            {section.paragraphs.map((paragraph, idx) => (
              <p key={idx} className="text-[15px] sm:text-base leading-[1.78] text-ink-muted">
                {paragraph}
              </p>
            ))}
            {section.bullets && section.bullets.length > 0 && (
              <ul className="mt-3 space-y-2.5 rounded-2xl border border-line bg-surface-soft/70 p-5 text-sm sm:text-[15px] leading-relaxed text-ink-muted">
                {section.bullets.map((bullet, idx) => (
                  <li key={idx} className="flex items-start gap-3">
                    <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" />
                    <span>{bullet}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>

      {/* Inline CTA to Finder */}
      <section className="ct-card mt-12 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-5 rounded-2xl p-6 sm:p-7 border-amber-400/40 bg-gradient-to-br from-amber-50 via-white to-orange-50/40">
        <div>
          <h2 className="font-display text-xl font-semibold text-ink">
            Put these tips to work on your clip
          </h2>
          <p className="mt-1.5 text-sm text-ink-muted">
            Paste a link or upload a screenshot for verified multi-frame movie identification—completely free.
          </p>
        </div>
        <a
          href="/"
          onClick={(e) => handleSpaClick(e, '/', onNavigatePath)}
          className="ct-btn-amber inline-flex shrink-0 items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold whitespace-nowrap"
        >
          Try CineTrace Free
          <ArrowRight className="h-4 w-4" />
        </a>
      </section>

      {/* AdSense placement only after full high-value editorial content */}
      <AdSlot placement="result" className="mt-10 px-0 sm:px-0" />

      {/* Related Guides */}
      <section className="mt-14 border-t border-line pt-10">
        <div className="flex items-end justify-between gap-4">
          <h2 className="font-display text-2xl font-semibold text-ink">More helpful guides</h2>
          <a
            href="/guides"
            onClick={(e) => handleSpaClick(e, '/guides', onNavigatePath)}
            className="text-sm font-semibold text-accent hover:underline whitespace-nowrap"
          >
            View all ({EDITORIAL_GUIDES.length})
          </a>
        </div>
        <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-5">
          {related.map((item) => {
            const href = `/guides/${item.slug}`;
            return (
              <article key={item.slug} className="ct-card-interactive flex flex-col justify-between rounded-2xl p-5">
                <div>
                  <p className="text-xs font-semibold text-verified">{item.category}</p>
                  <h3 className="mt-2 font-display text-base font-semibold leading-snug text-ink">
                    <a
                      href={href}
                      onClick={(e) => handleSpaClick(e, href, onNavigatePath)}
                      className="hover:text-accent"
                    >
                      {item.seoTitle}
                    </a>
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-ink-muted line-clamp-3">
                    {item.excerpt}
                  </p>
                </div>
                <a
                  href={href}
                  onClick={(e) => handleSpaClick(e, href, onNavigatePath)}
                  className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline"
                >
                  Read guide
                  <ArrowRight className="h-3.5 w-3.5" />
                </a>
              </article>
            );
          })}
        </div>
      </section>
    </article>
  );
}
