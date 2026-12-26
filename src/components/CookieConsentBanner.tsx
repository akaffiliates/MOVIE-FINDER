import { useEffect, useState } from 'react';
import type { LegalPageId } from '../types.ts';
import { applyAdSenseConsent, getSavedConsent, saveConsent } from '../utils/adsense.ts';

interface CookieConsentBannerProps {
  onOpenLegal: (page: LegalPageId) => void;
}

export function CookieConsentBanner({ onOpenLegal }: CookieConsentBannerProps) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const saved = getSavedConsent();
    if (saved) {
      applyAdSenseConsent(saved);
    } else {
      setVisible(true);
    }

    const onReopen = () => setVisible(true);
    window.addEventListener('cinetrace:open-cookie-banner', onReopen);
    return () => window.removeEventListener('cinetrace:open-cookie-banner', onReopen);
  }, []);

  if (!visible) return null;

  const choose = (level: 'all' | 'essential') => {
    saveConsent(level);
    setVisible(false);
  };

  return (
    <div
      role="dialog"
      aria-label="Cookie preferences"
      className="ct-card fixed inset-x-4 bottom-4 z-50 mx-auto max-w-3xl rounded-2xl p-4 sm:p-5"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs leading-relaxed text-ink-muted">
          CineTrace uses browser storage for your local history and preferences, and uses Google AdSense cookies only when ads are active. Choosing &ldquo;Essential Only&rdquo; switches ads to non-personalized mode. Read our{' '}
          <a
            href="/privacy"
            onClick={(e) => {
              if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
              e.preventDefault();
              onOpenLegal('privacy');
            }}
            className="font-semibold text-accent hover:underline"
          >
            Privacy Policy
          </a>{' '}
          and{' '}
          <a
            href="/cookies"
            onClick={(e) => {
              if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
              e.preventDefault();
              onOpenLegal('cookies');
            }}
            className="font-semibold text-accent hover:underline"
          >
            Cookie Policy
          </a>
          .
        </p>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => choose('essential')}
            className="rounded-lg border border-line-strong bg-surface px-3 py-2 text-xs font-semibold text-ink hover:border-amber-400 whitespace-nowrap cursor-pointer transition-colors"
          >
            Essential Only
          </button>
          <button
            type="button"
            onClick={() => choose('all')}
            className="ct-btn-green rounded-lg px-3.5 py-2 text-xs font-semibold whitespace-nowrap cursor-pointer"
          >
            Accept All
          </button>
        </div>
      </div>
    </div>
  );
}
