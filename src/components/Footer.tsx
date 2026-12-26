import { Clapperboard, Cookie, ShieldCheck } from 'lucide-react';
import { EDITORIAL_GUIDES } from '../data/guides.ts';
import { requestOpenCookieBanner } from '../utils/adsense.ts';

interface FooterProps {
  onNavigatePath: (path: string) => void;
  onScrollToSection: (sectionId: string) => void;
}

export function Footer({ onNavigatePath, onScrollToSection }: FooterProps) {
  const currentYear = Math.max(2026, new Date().getFullYear());

  const handleLink = (e: React.MouseEvent<HTMLAnchorElement>, path: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    onNavigatePath(path);
  };

  const featuredGuides = EDITORIAL_GUIDES.slice(0, 4);

  return (
    <footer className="border-t border-line bg-gradient-to-b from-surface via-surface to-surface-soft/80">
      <div className="mx-auto max-w-[1280px] px-4 sm:px-6 pt-12 pb-10">
        {/* Top Footer Grid */}
        <div className="grid grid-cols-1 gap-10 md:grid-cols-12">
          {/* Brand Column */}
          <div className="md:col-span-4 space-y-4">
            <a
              href="/"
              onClick={(e) => handleLink(e, '/')}
              className="inline-flex items-center gap-2.5 font-display text-xl font-bold tracking-tight text-ink rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-amber-400 via-amber-500 to-orange-500 text-white shadow-sm">
                <Clapperboard className="h-4.5 w-4.5" />
              </span>
              <span>CineTrace</span>
            </a>
            <p className="max-w-xs text-sm leading-relaxed text-ink-muted">
              Free movie, TV series, anime, and K-drama identification from clip links, short videos, and screenshots—verified against real film catalogs.
            </p>
            <div className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/20 bg-emerald-50/70 px-3 py-2 text-xs font-medium text-verified">
              <ShieldCheck className="h-4 w-4 shrink-0" />
              <span>No login required · Private on-device history</span>
            </div>
          </div>

          {/* Navigation Columns */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-8 md:col-span-8">
            {/* Explore */}
            <div>
              <h3 className="font-display text-xs font-bold uppercase tracking-wider text-ink">
                Explore
              </h3>
              <ul className="mt-4 space-y-2.5 text-sm text-ink-muted">
                <li>
                  <a
                    href="/"
                    onClick={(e) => handleLink(e, '/')}
                    className="transition-colors hover:text-accent"
                  >
                    Identify a Movie
                  </a>
                </li>
                <li>
                  <a
                    href="/guides"
                    onClick={(e) => handleLink(e, '/guides')}
                    className="transition-colors hover:text-accent"
                  >
                    Guides &amp; Tips
                  </a>
                </li>
                <li>
                  <a
                    href="/library"
                    onClick={(e) => handleLink(e, '/library')}
                    className="transition-colors hover:text-accent"
                  >
                    Saved Library
                  </a>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onScrollToSection('examples')}
                    className="cursor-pointer transition-colors hover:text-accent"
                  >
                    Trailer Examples
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => onScrollToSection('faq')}
                    className="cursor-pointer transition-colors hover:text-accent"
                  >
                    FAQ
                  </button>
                </li>
              </ul>
            </div>

            {/* Popular Guides */}
            <div className="hidden sm:block">
              <h3 className="font-display text-xs font-bold uppercase tracking-wider text-ink">
                Popular Guides
              </h3>
              <ul className="mt-4 space-y-2.5 text-sm text-ink-muted">
                {featuredGuides.map((g) => (
                  <li key={g.slug}>
                    <a
                      href={`/guides/${g.slug}`}
                      onClick={(e) => handleLink(e, `/guides/${g.slug}`)}
                      className="line-clamp-1 transition-colors hover:text-accent"
                      title={g.title}
                    >
                      {g.seoTitle}
                    </a>
                  </li>
                ))}
                <li>
                  <a
                    href="/guides"
                    onClick={(e) => handleLink(e, '/guides')}
                    className="font-semibold text-accent hover:underline"
                  >
                    View all guides →
                  </a>
                </li>
              </ul>
            </div>

            {/* Legal & Trust */}
            <div>
              <h3 className="font-display text-xs font-bold uppercase tracking-wider text-ink">
                Legal &amp; Trust
              </h3>
              <ul className="mt-4 space-y-2.5 text-sm text-ink-muted">
                <li>
                  <a
                    href="/about"
                    onClick={(e) => handleLink(e, '/about')}
                    className="transition-colors hover:text-accent"
                  >
                    About Us
                  </a>
                </li>
                <li>
                  <a
                    href="/privacy"
                    onClick={(e) => handleLink(e, '/privacy')}
                    className="transition-colors hover:text-accent"
                  >
                    Privacy Policy
                  </a>
                </li>
                <li>
                  <a
                    href="/terms"
                    onClick={(e) => handleLink(e, '/terms')}
                    className="transition-colors hover:text-accent"
                  >
                    Terms &amp; Copyright
                  </a>
                </li>
                <li>
                  <a
                    href="/cookies"
                    onClick={(e) => handleLink(e, '/cookies')}
                    className="transition-colors hover:text-accent"
                  >
                    Cookie Policy
                  </a>
                </li>
                <li>
                  <a
                    href="/dmca"
                    onClick={(e) => handleLink(e, '/dmca')}
                    className="transition-colors hover:text-accent"
                  >
                    DMCA &amp; Removal
                  </a>
                </li>
                <li>
                  <a
                    href="/contact"
                    onClick={(e) => handleLink(e, '/contact')}
                    className="transition-colors hover:text-accent"
                  >
                    Contact
                  </a>
                </li>
              </ul>
            </div>
          </div>
        </div>

        {/* Bottom Copyright & Attribution Bar */}
        <div className="mt-10 border-t border-line pt-6 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-ink">
              &copy; {currentYear} CineTrace. All rights reserved.
            </p>
            <p className="max-w-2xl text-[11px] leading-relaxed text-ink-soft">
              Movie titles, posters, stills, and streaming trademarks belong to their respective copyright owners and are used solely for identification and reference. CineTrace is an independent web app and is not affiliated with TMDB, Google, YouTube, Meta, or TikTok.
            </p>
          </div>

          <button
            type="button"
            onClick={requestOpenCookieBanner}
            className="inline-flex w-fit shrink-0 items-center gap-2 rounded-xl border border-line-strong bg-surface px-3.5 py-2 text-xs font-semibold text-ink shadow-sm transition-colors hover:border-amber-400 hover:text-accent cursor-pointer"
          >
            <Cookie className="h-3.5 w-3.5 text-accent" />
            <span>Manage Cookies</span>
          </button>
        </div>
      </div>
    </footer>
  );
}
