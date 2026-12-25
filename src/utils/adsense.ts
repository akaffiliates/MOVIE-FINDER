const CONSENT_KEY = 'cinetrace_cookie_consent_v1';
const SCRIPT_ID = 'cinetrace-adsense-script';

export type ConsentLevel = 'all' | 'essential' | null;

declare global {
  interface Window {
    adsbygoogle?: Array<Record<string, unknown>> & {
      requestNonPersonalizedAds?: number;
    };
  }
}

export function getAdSenseClientId(): string {
  const raw = (import.meta.env.VITE_ADSENSE_CLIENT_ID || '').trim();
  return /^ca-pub-\d{10,20}$/.test(raw) ? raw : '';
}

export function getAdSenseSlot(kind: 'top' | 'result' | 'footer'): string {
  const map: Record<'top' | 'result' | 'footer', string> = {
    top: (import.meta.env.VITE_ADSENSE_SLOT_TOP || '').trim(),
    result: (import.meta.env.VITE_ADSENSE_SLOT_RESULT || '').trim(),
    footer: (import.meta.env.VITE_ADSENSE_SLOT_FOOTER || '').trim(),
  };
  const val = map[kind];
  return /^\d{6,20}$/.test(val) ? val : '';
}

export function getSavedConsent(): ConsentLevel {
  try {
    const raw = window.localStorage.getItem(CONSENT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { level?: string };
    if (parsed.level === 'all' || parsed.level === 'essential') return parsed.level;
  } catch {
    // ignore storage errors
  }
  return null;
}

export function saveConsent(level: 'all' | 'essential'): void {
  try {
    window.localStorage.setItem(
      CONSENT_KEY,
      JSON.stringify({ level, savedAt: new Date().toISOString() })
    );
  } catch {
    // ignore storage errors
  }
  applyAdSenseConsent(level);
  window.dispatchEvent(new CustomEvent('cinetrace:consent-updated', { detail: level }));
}

export function applyAdSenseConsent(level: ConsentLevel): void {
  if (typeof window === 'undefined') return;
  const clientId = getAdSenseClientId();
  if (!clientId) return;

  window.adsbygoogle = window.adsbygoogle || [];
  // GDPR / Google AdSense policy: serve non-personalized ads unless full consent is granted
  window.adsbygoogle.requestNonPersonalizedAds = level === 'all' ? 0 : 1;

  if (!document.getElementById(SCRIPT_ID) && level !== null) {
    const script = document.createElement('script');
    script.id = SCRIPT_ID;
    script.async = true;
    script.crossOrigin = 'anonymous';
    script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(
      clientId
    )}`;
    document.head.appendChild(script);
  }
}

export function requestOpenCookieBanner(): void {
  window.dispatchEvent(new CustomEvent('cinetrace:open-cookie-banner'));
}
