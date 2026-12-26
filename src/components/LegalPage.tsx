import { ArrowLeft, CheckCircle2, Send } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { LegalPageId } from '../types.ts';
import { requestOpenCookieBanner } from '../utils/adsense.ts';

interface LegalPageProps {
  page: LegalPageId;
  onBack: () => void;
  onNavigate: (page: LegalPageId) => void;
}

const NAV_ITEMS: Array<{ id: LegalPageId; label: string }> = [
  { id: 'about', label: 'About' },
  { id: 'privacy', label: 'Privacy Policy' },
  { id: 'terms', label: 'Terms of Service' },
  { id: 'cookies', label: 'Cookie Policy' },
  { id: 'dmca', label: 'DMCA' },
  { id: 'contact', label: 'Contact' },
];

export function LegalPage({ page, onBack, onNavigate }: LegalPageProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const [sentNote, setSentNote] = useState('');
  const [contactEmail, setContactEmail] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/site-info')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { contactEmail?: string | null } | null) => {
        if (d?.contactEmail) setContactEmail(d.contactEmail);
      })
      .catch(() => {
        // ignore
      });
  }, []);

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim() || !email.includes('@') || message.trim().length < 10) {
      setError('Please enter your name, a valid email address, and a short message (10+ characters).');
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim(), email: email.trim(), message: message.trim() }),
      });
      const data = (await res.json()) as { ok?: boolean; note?: string; error?: string };
      if (!res.ok) {
        throw new Error(data.error || 'Could not submit your message right now.');
      }
      setSentNote(data.note || 'Your message has been received.');
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send message right now.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-[960px] px-4 sm:px-6 py-10 sm:py-14">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-5">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-semibold text-ink-muted hover:text-accent cursor-pointer transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to CineTrace</span>
        </button>

        <div className="flex flex-wrap gap-1.5">
          {NAV_ITEMS.map((item) => (
            <a
              key={item.id}
              href={`/${item.id}`}
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                e.preventDefault();
                setSent(false);
                setError(null);
                onNavigate(item.id);
              }}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                page === item.id
                  ? 'ct-btn-amber'
                  : 'text-ink-muted hover:bg-surface-soft hover:text-ink'
              }`}
            >
              {item.label}
            </a>
          ))}
        </div>
      </div>

      <article className="ct-card mt-8 space-y-6 rounded-2xl p-6 sm:p-8 text-sm leading-relaxed text-ink-muted">
        {page === 'about' && (
          <>
            <h1 className="font-display text-3xl sm:text-4xl font-bold text-ink">
              About CineTrace
            </h1>
            <p>
              CineTrace is a free, no-login movie and TV series identification web app built for film lovers who come across uncredited clips on YouTube, TikTok, Instagram Reels, Facebook, X, Reddit, and personal screenshots.
            </p>
            <h2 className="font-display text-xl font-semibold text-ink">How we identify scenes</h2>
            <p>
              For supported public video links such as YouTube and direct MP4/WebM files, CineTrace analyzes the actual video and audio stream rather than relying solely on page titles. For uploaded short videos, your browser extracts 10 to 15 timestamped keyframes across the clip and sends them together with optional audio/video data for cross-frame matching.
            </p>
            <h2 className="font-display text-xl font-semibold text-ink">Metadata verification</h2>
            <p>
              Confirmed matches are cross-checked against public film databases including TMDB (when configured), Apple TV / iTunes, TVMaze, MyAnimeList (Jikan), and Wikipedia so titles, years, cast, and posters are grounded in real catalog records. When evidence is insufficient, CineTrace explicitly reports &ldquo;Movie not identified&rdquo; instead of inventing a title.
            </p>
            <p className="text-xs text-ink-soft">
              CineTrace is an independent tool and is not affiliated with TMDB, Google, YouTube, Meta, TikTok, or any streaming provider.
            </p>
          </>
        )}

        {page === 'privacy' && (
          <>
            <h1 className="font-display text-3xl sm:text-4xl font-bold text-ink">
              Privacy Policy
            </h1>
            <p className="text-xs text-ink-soft">Last updated: December 2026</p>
            <p>
              CineTrace respects your privacy. No account, login, or registration is required to use this website.
            </p>
            <h2 className="font-display text-xl font-semibold text-ink">1. Information You Provide</h2>
            <p>
              When you submit a public URL, video clip, or screenshot, that input is transmitted to our server solely to perform the movie identification request. We do not permanently store uploaded videos or screenshots on our servers.
            </p>
            <h2 className="font-display text-xl font-semibold text-ink">2. Local Browser Storage</h2>
            <p>
              Your recent searches, saved watchlist items, preferred streaming region, and cookie preference are stored locally in your browser&rsquo;s <code className="font-mono text-xs text-accent">localStorage</code>. You can clear this data at any time from the Library page or your browser settings.
            </p>
            <h2 className="font-display text-xl font-semibold text-ink">3. Google AdSense &amp; Third-Party Advertising Cookies</h2>
            <p>
              If advertising is enabled on CineTrace, third-party vendors, including Google, use cookies to serve ads based on a user&rsquo;s prior visits to this website or other websites. Google&rsquo;s use of advertising cookies (including the DoubleClick DART cookie) enables it and its partners to serve ads to users based on their visits to CineTrace and/or other sites on the Internet.
            </p>
            <p>
              Users may opt out of personalized advertising by visiting{' '}
              <a
                href="https://adssettings.google.com"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-accent hover:underline"
              >
                Google Ads Settings
              </a>
              . Alternatively, you can opt out of a third-party vendor&rsquo;s use of cookies for personalized advertising by visiting{' '}
              <a
                href="https://www.aboutads.info/choices/"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-accent hover:underline"
              >
                www.aboutads.info
              </a>
              .
            </p>
            <h2 className="font-display text-xl font-semibold text-ink">4. External APIs &amp; Links</h2>
            <p>
              To verify movie metadata and official posters, CineTrace queries external services such as TMDB, Apple TV / iTunes, TVMaze, Jikan (MyAnimeList), Wikipedia, and video-understanding endpoints. Outbound links to IMDb, YouTube, and JustWatch are governed by their respective privacy policies.
            </p>
            <h2 className="font-display text-xl font-semibold text-ink">5. GDPR &amp; CCPA Rights</h2>
            <p>
              If you reside in the European Economic Area (EEA), the United Kingdom, or California, you have the right to request access to, deletion of, or restriction of any personal data we may hold, and to opt out of non-essential cookies via our consent banner or browser controls.
            </p>
            <h2 className="font-display text-xl font-semibold text-ink">6. Children&rsquo;s Privacy (COPPA)</h2>
            <p>
              CineTrace is not directed to children under 13 and does not knowingly collect personal information from children under 13.
            </p>
          </>
        )}

        {page === 'terms' && (
          <>
            <h1 className="font-display text-3xl sm:text-4xl font-bold text-ink">
              Terms of Service
            </h1>
            <p className="text-xs text-ink-soft">Last updated: December 2026</p>
            <p>
              By accessing CineTrace, you agree to use the service lawfully and in compliance with these terms.
            </p>
            <h2 className="font-display text-xl font-semibold text-ink">Permitted Use</h2>
            <p>
              CineTrace is provided for personal, informational movie and TV identification. You agree not to abuse rate limits, attempt unauthorized access to private servers/networks, scrape results automatically, or upload unlawful or infringing content.
            </p>
            <h2 className="font-display text-xl font-semibold text-ink">Accuracy Disclaimer</h2>
            <p>
              Automated video and image identification can produce uncertain or incomplete results, especially for heavily edited clips or low-resolution screenshots. CineTrace is provided &ldquo;as is&rdquo; without warranties of absolute accuracy or availability.
            </p>
            <h2 className="font-display text-xl font-semibold text-ink">Copyright &amp; Intellectual Property</h2>
            <p>
              &copy; {Math.max(2026, new Date().getFullYear())} CineTrace. All rights reserved. The CineTrace brand name, interface design, original editorial guides, and custom code are protected by copyright. Unauthorized copying or republication of our original guides and site assets is prohibited.
            </p>
            <p>
              All movie titles, TV series names, official posters, promotional stills, trailers, and streaming platform trademarks displayed in search results belong solely to their respective copyright holders and are referenced strictly for identification and informational purposes.
            </p>
          </>
        )}

        {page === 'cookies' && (
          <>
            <h1 className="font-display text-3xl sm:text-4xl font-bold text-ink">
              Cookie Policy
            </h1>
            <p className="text-xs text-ink-soft">Last updated: December 2026</p>
            <p>
              CineTrace uses browser storage and may allow cookies from trusted third-party partners to operate smoothly and support free access.
            </p>
            <div className="space-y-4 rounded-xl border border-line bg-surface-soft p-5">
              <div>
                <h2 className="text-sm font-semibold text-ink">Essential Local Storage</h2>
                <p className="mt-1 text-xs text-ink-muted">
                  Stores your selected streaming region, saved library, search history, and cookie consent choice on your own device.
                </p>
              </div>
              <div className="border-t border-line pt-4">
                <h2 className="text-sm font-semibold text-ink">Advertising Cookies (Optional)</h2>
                <p className="mt-1 text-xs text-ink-muted">
                  When Google AdSense is active, cookies may be used to display relevant ads and measure ad performance. Choosing Essential Only switches ads to non-personalized mode.
                </p>
                <button
                  type="button"
                  onClick={requestOpenCookieBanner}
                  className="mt-3 rounded-lg border border-line-strong bg-surface px-3 py-1.5 text-xs font-semibold text-ink hover:border-amber-400 cursor-pointer transition-colors"
                >
                  Change Cookie Preferences
                </button>
              </div>
            </div>
          </>
        )}

        {page === 'dmca' && (
          <>
            <h1 className="font-display text-3xl sm:text-4xl font-bold text-ink">
              DMCA &amp; Content Removal
            </h1>
            <p>
              CineTrace does not host, stream, or distribute full movies or TV episodes. The site operates solely as an identification reference tool linking to official trailers, IMDb, TMDB, Wikipedia, and legitimate streaming availability guides.
            </p>
            <p>
              If you are a copyright owner or authorized agent and believe any thumbnail, poster reference, or example entry displayed on CineTrace should be updated or removed, please reach out through our{' '}
              <a
                href="/contact"
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                  e.preventDefault();
                  onNavigate('contact');
                }}
                className="font-semibold text-accent hover:underline"
              >
                Contact page
              </a>{' '}
              with the following details so we can review and respond promptly:
            </p>
            <ul className="space-y-2 rounded-xl border border-line bg-surface-soft p-5 text-xs sm:text-sm text-ink-muted list-disc list-inside">
              <li>Identification of the copyrighted work you claim has been referenced improperly.</li>
              <li>The exact CineTrace page URL or featured entry title where the reference appears.</li>
              <li>Your full name, role (owner or authorized agent), and a valid reply email address.</li>
              <li>A good-faith statement confirming the accuracy of your notice.</li>
            </ul>
            <p className="text-xs text-ink-soft">
              &copy; {Math.max(2026, new Date().getFullYear())} CineTrace. All rights reserved. Third-party film titles, posters, and trademarks remain the property of their respective owners.
            </p>
          </>
        )}

        {page === 'contact' && (
          <>
            <h1 className="font-display text-3xl sm:text-4xl font-bold text-ink">
              Contact CineTrace
            </h1>
            <p>
              Questions, bug reports, privacy requests, or DMCA inquiries? Send us a note below
              {contactEmail ? (
                <>
                  {' '}
                  or email{' '}
                  <a href={`mailto:${contactEmail}`} className="font-semibold text-accent hover:underline">
                    {contactEmail}
                  </a>
                </>
              ) : null}
              .
            </p>
            {sent ? (
              <div className="flex items-start gap-3 rounded-xl border border-emerald-500/30 bg-verified-soft p-5 text-sm text-ink">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-verified" />
                <div>
                  <p className="font-semibold">Message received</p>
                  <p className="mt-1 text-xs text-ink-muted">
                    Thank you, {name}. {sentNote}
                  </p>
                </div>
              </div>
            ) : (
              <form
                onSubmit={handleContactSubmit}
                className="space-y-4 rounded-xl border border-line bg-surface-soft p-5 sm:p-6"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="flex flex-col gap-1.5 text-xs font-medium text-ink-muted">
                    <span>Your name</span>
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Alex"
                      className="h-11 rounded-xl border border-line-strong bg-surface px-3.5 text-sm text-ink placeholder:text-ink-soft focus:border-amber-500 focus:outline-none"
                    />
                  </label>
                  <label className="flex flex-col gap-1.5 text-xs font-medium text-ink-muted">
                    <span>Email address</span>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="h-11 rounded-xl border border-line-strong bg-surface px-3.5 text-sm text-ink placeholder:text-ink-soft focus:border-amber-500 focus:outline-none"
                    />
                  </label>
                </div>
                <label className="flex flex-col gap-1.5 text-xs font-medium text-ink-muted">
                  <span>Message</span>
                  <textarea
                    rows={4}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Share feedback, a clip URL issue, or a removal request..."
                    className="rounded-xl border border-line-strong bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-soft focus:border-amber-500 focus:outline-none"
                  />
                </label>
                {error && <p className="text-xs text-rose-500">{error}</p>}
                <button
                  type="submit"
                  disabled={submitting}
                  className="ct-btn-amber inline-flex h-11 items-center gap-2 rounded-xl px-5 text-sm font-semibold cursor-pointer disabled:opacity-60"
                >
                  <Send className="h-4 w-4" />
                  <span>{submitting ? 'Sending...' : 'Send Message'}</span>
                </button>
              </form>
            )}
          </>
        )}
      </article>
    </div>
  );
}
