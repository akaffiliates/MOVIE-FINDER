import { useEffect, useRef, useState } from 'react';
import {
  applyAdSenseConsent,
  getAdSenseClientId,
  getAdSenseSlot,
  getSavedConsent,
  type ConsentLevel,
} from '../utils/adsense.ts';

interface AdSlotProps {
  placement: 'top' | 'result' | 'footer';
  className?: string;
}

/**
 * Policy-compliant Google AdSense unit.
 * - Renders nothing when VITE_ADSENSE_CLIENT_ID / slot IDs are not configured (zero fake/empty boxes).
 * - Respects Cookie Consent (non-personalized ads for "Essential Only").
 * - Clearly labeled "Advertisement" with reserved height to avoid CLS and accidental clicks.
 */
export function AdSlot({ placement, className = '' }: AdSlotProps) {
  const clientId = getAdSenseClientId();
  const slotId = getAdSenseSlot(placement);
  const [consent, setConsent] = useState<ConsentLevel>(() =>
    typeof window !== 'undefined' ? getSavedConsent() : null
  );
  const pushedRef = useRef(false);

  useEffect(() => {
    const onUpdate = (e: Event) => {
      const detail = (e as CustomEvent<ConsentLevel>).detail;
      setConsent(detail ?? getSavedConsent());
    };
    window.addEventListener('cinetrace:consent-updated', onUpdate);
    return () => window.removeEventListener('cinetrace:consent-updated', onUpdate);
  }, []);

  useEffect(() => {
    if (!clientId || !slotId || consent === null || pushedRef.current) return;
    applyAdSenseConsent(consent);
    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
      pushedRef.current = true;
    } catch {
      // ignore duplicate push errors in strict mode
    }
  }, [clientId, slotId, consent]);

  // Never render empty placeholder boxes or unconfigured ads (Google AdSense review requirement)
  if (!clientId || !slotId || consent === null) {
    return null;
  }

  return (
    <aside
      aria-label="Advertisement"
      className={`mx-auto w-full max-w-[1280px] px-4 sm:px-6 ${className}`}
    >
      <div className="rounded-xl border border-line bg-surface/80 p-3 text-center shadow-sm">
        <p className="mb-1.5 text-[10px] font-medium uppercase tracking-wider text-ink-soft">
          Advertisement
        </p>
        <div className="min-h-[90px] w-full overflow-hidden">
          <ins
            className="adsbygoogle block"
            data-ad-client={clientId}
            data-ad-slot={slotId}
            data-ad-format={placement === 'footer' ? 'autorelaxed' : 'auto'}
            data-full-width-responsive="true"
          />
        </div>
      </div>
    </aside>
  );
}
