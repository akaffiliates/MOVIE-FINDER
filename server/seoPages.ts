import { EDITORIAL_GUIDES, getGuideBySlug } from '../src/data/guides.ts';

export interface RenderedPageMeta {
  status: number;
  title: string;
  description: string;
  canonicalPath: string;
  ogType: 'website' | 'article';
  jsonLd: Record<string, unknown>;
  fallbackHtml: string;
}

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function siteBaseUrl(reqHost?: string): string {
  const envUrl = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (envUrl && envUrl !== 'MY_APP_URL' && /^https?:\/\//i.test(envUrl)) {
    return envUrl;
  }
  if (reqHost && !reqHost.includes('localhost')) {
    return `https://${reqHost}`;
  }
  return 'https://cinetrace.up.railway.app';
}

function renderNavAndFooter(contentHtml: string): string {
  const guideLinks = EDITORIAL_GUIDES.map(
    (g) =>
      `<li><a href="/guides/${escapeHtml(g.slug)}">${escapeHtml(g.title)}</a> — ${escapeHtml(g.excerpt)}</li>`
  ).join('\n');

  return `<div style="max-width:960px;margin:0 auto;padding:24px;font-family:system-ui,-apple-system,sans-serif;color:#111827;line-height:1.65;">
  <header style="border-bottom:1px solid #e5e7eb;padding-bottom:16px;margin-bottom:24px;">
    <a href="/" style="font-size:22px;font-weight:700;color:#111827;text-decoration:none;">CineTrace</a>
    <nav style="margin-top:8px;display:flex;flex-wrap:wrap;gap:16px;font-size:14px;">
      <a href="/">Identify</a>
      <a href="/guides">Guides</a>
      <a href="/about">About</a>
      <a href="/privacy">Privacy Policy</a>
      <a href="/terms">Terms</a>
      <a href="/contact">Contact</a>
    </nav>
  </header>
  <main>
    ${contentHtml}
  </main>
  <section style="margin-top:32px;border-top:1px solid #e5e7eb;padding-top:20px;">
    <h2>Movie Identification Guides</h2>
    <ul>${guideLinks}</ul>
  </section>
  <footer style="margin-top:32px;border-top:1px solid #e5e7eb;padding-top:16px;font-size:13px;color:#4b5563;">
    <p><strong>CineTrace</strong> — Free, no-login movie and TV series identification tool.</p>
    <p>
      <a href="/about">About</a> ·
      <a href="/privacy">Privacy Policy</a> ·
      <a href="/terms">Terms &amp; Copyright</a> ·
      <a href="/cookies">Cookie Policy</a> ·
      <a href="/dmca">DMCA</a> ·
      <a href="/contact">Contact</a>
    </p>
    <p>&copy; 2026 CineTrace. All rights reserved. Movie titles, posters, stills, and streaming trademarks belong to their respective copyright owners. CineTrace is an independent tool not affiliated with TMDB, Google, YouTube, Meta, or TikTok.</p>
  </footer>
</div>`;
}

export function resolvePageSeo(pathname: string, reqHost?: string): RenderedPageMeta {
  const cleanPath = (pathname || '/').replace(/\/+$/, '') || '/';
  const base = siteBaseUrl(reqHost);

  if (cleanPath === '/') {
    const content = `
      <h1>Find Any Movie From a Clip URL or Screenshot</h1>
      <p>CineTrace is a free, no-login movie, web series, TV show, K-drama, and anime identification website. Paste a public YouTube, MP4/WebM, Instagram Reels, TikTok, Facebook, X, or Reddit video URL—or upload a screenshot or short clip—to discover the real film title, release year, original language, verified poster, cast list, matching scene evidence, and legal streaming availability in your country.</p>
      <h2>How Multi-Frame Movie Identification Works</h2>
      <p>Public YouTube links and direct MP4/WebM videos support full video and audio analysis. For uploaded short videos, your browser extracts 10 to 15 non-blank timestamped frames across start, middle, and end. Even when you upload a single screenshot, CineTrace inspects 5 real pixel views (full frame, upper face focus, clean center crop, subtitle band, and tight subject zoom) to accurately recognize actors, props, costumes, and hardcoded subtitles across Hollywood, Bollywood, South Indian cinema, Korean dramas, and anime.</p>
      <h2>Verified Metadata — Never Fake Guesses</h2>
      <p>Confirmed matches are cross-checked against public entertainment catalogs including TMDB (when configured), Apple TV / iTunes, TVMaze, MyAnimeList, and Wikipedia. When a social platform blocks automated video access behind a login wall or a frame lacks sufficient visual clues, CineTrace honestly reports "Movie not identified" and shows any captured preview or plausible candidates instead of fabricating a movie title.</p>
      <h2>Frequently Asked Questions</h2>
      <h3>Is CineTrace free without registration?</h3>
      <p>Yes. No login, account, or subscription is required. Your recent searches, saved watchlist, and region preference stay privately in your browser's local storage.</p>
      <h3>Why do some Facebook or Instagram links ask for a screenshot?</h3>
      <p>Some social platforms restrict automated servers from downloading private or login-walled clips. Uploading one clear screenshot with a visible face or subtitle line produces a fast, accurate match using real visual evidence.</p>
    `;
    return {
      status: 200,
      title: 'CineTrace — Find Any Movie From a Clip URL or Screenshot',
      description:
        'Identify movies, Bollywood, South Indian films, TV shows, anime, and K-dramas from any video URL or screenshot with verified posters and cast.',
      canonicalPath: '/',
      ogType: 'website',
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'WebApplication',
        name: 'CineTrace',
        url: `${base}/`,
        description:
          'Free movie and TV series identification tool from clip URLs, short videos, or screenshots with verified posters, cast, and streaming availability.',
        applicationCategory: 'EntertainmentApplication',
        operatingSystem: 'Web',
        offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
      },
      fallbackHtml: renderNavAndFooter(content),
    };
  }

  if (cleanPath === '/guides') {
    const cards = EDITORIAL_GUIDES.map(
      (g) =>
        `<article style="margin-bottom:20px;">
          <h2><a href="/guides/${escapeHtml(g.slug)}">${escapeHtml(g.title)}</a></h2>
          <p><strong>${escapeHtml(g.category)}</strong> · ${g.readMinutes} min read · Updated ${escapeHtml(g.updatedDate)}</p>
          <p>${escapeHtml(g.excerpt)}</p>
        </article>`
    ).join('\n');
    return {
      status: 200,
      title: 'Movie Identification Guides & Tips — CineTrace',
      description:
        'Original practical guides on finding movies from Instagram Reels, Facebook clips, screenshots, Bollywood/South Indian scenes, anime, and K-dramas.',
      canonicalPath: '/guides',
      ogType: 'website',
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        name: 'CineTrace Movie Identification Guides',
        url: `${base}/guides`,
        description:
          'Practical guides to identifying movies, TV shows, anime, and K-dramas from social clips and screenshots.',
      },
      fallbackHtml: renderNavAndFooter(
        `<h1>Movie Identification Guides &amp; Tips</h1>
         <p>Step-by-step original guides to finding exact movie titles, seasons, episodes, verified posters, and legal streaming options from social media clips and screenshots.</p>
         ${cards}`
      ),
    };
  }

  if (cleanPath.startsWith('/guides/')) {
    const slug = cleanPath.slice('/guides/'.length);
    const guide = getGuideBySlug(slug);
    if (guide) {
      const body = guide.sections
        .map((s) => {
          const ps = s.paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join('\n');
          const ul = s.bullets
            ? `<ul>${s.bullets.map((b) => `<li>${escapeHtml(b)}</li>`).join('\n')}</ul>`
            : '';
          return `<h2>${escapeHtml(s.heading)}</h2>\n${ps}\n${ul}`;
        })
        .join('\n');
      const takeaways = `<ul>${guide.keyTakeaways.map((k) => `<li>${escapeHtml(k)}</li>`).join('\n')}</ul>`;
      return {
        status: 200,
        title: `${guide.seoTitle} — CineTrace`,
        description: guide.seoDescription,
        canonicalPath: `/guides/${guide.slug}`,
        ogType: 'article',
        jsonLd: {
          '@context': 'https://schema.org',
          '@type': 'Article',
          headline: guide.title,
          description: guide.seoDescription,
          datePublished: guide.publishedDate,
          dateModified: guide.updatedDate,
          author: { '@type': 'Organization', name: 'CineTrace' },
          publisher: { '@type': 'Organization', name: 'CineTrace' },
          mainEntityOfPage: `${base}/guides/${guide.slug}`,
        },
        fallbackHtml: renderNavAndFooter(
          `<article>
            <p><a href="/guides">← All Guides</a> · ${escapeHtml(guide.category)} · ${guide.readMinutes} min read</p>
            <h1>${escapeHtml(guide.title)}</h1>
            <p>${escapeHtml(guide.excerpt)}</p>
            <h2>Key Takeaways</h2>
            ${takeaways}
            ${body}
            <p><a href="/">Try identifying a movie clip now on CineTrace →</a></p>
          </article>`
        ),
      };
    }
  }

  const staticPages: Record<string, { title: string; desc: string; heading: string; html: string }> = {
    '/library': {
      title: 'Your Saved Library — CineTrace',
      desc: 'Browse your private browser-stored movie identification history and saved watchlist on CineTrace.',
      heading: 'Your Library',
      html: '<p>Your recent identified movies, TV series, anime, K-dramas, and saved watchlist are stored privately on this device with no account or login required.</p>',
    },
    '/about': {
      title: 'About CineTrace — Free Movie & Clip Identifier',
      desc: 'Learn how CineTrace identifies movies and TV shows using multi-frame visual analysis, subtitle reading, and real public film catalog verification.',
      heading: 'About CineTrace',
      html: '<p>CineTrace is a free, no-login movie and TV series identification web app built for film lovers who encounter uncredited clips on YouTube, TikTok, Instagram Reels, Facebook, X, Reddit, and personal screenshots.</p><p>Confirmed matches are cross-checked against public film databases including TMDB (when configured), Apple TV / iTunes, TVMaze, MyAnimeList, and Wikipedia. When evidence is insufficient, CineTrace honestly reports "Movie not identified" instead of inventing a title.</p>',
    },
    '/privacy': {
      title: 'Privacy Policy — CineTrace',
      desc: 'Read how CineTrace handles uploaded clips, local browser storage, third-party APIs, Google AdSense cookies, GDPR, CCPA, and COPPA rights.',
      heading: 'Privacy Policy',
      html: '<p>CineTrace respects your privacy. No login or account is required. Submitted URLs, clips, or screenshots are processed solely for identification and are not permanently stored on our servers. Local history and preferences remain in your browser localStorage. When Google AdSense is enabled, third-party vendors including Google may use cookies to serve ads; users may opt out via Google Ads Settings or choose Essential Only in our cookie banner.</p>',
    },
    '/terms': {
      title: 'Terms of Service — CineTrace',
      desc: 'Review the permitted use, accuracy disclaimer, and intellectual property terms for CineTrace.',
      heading: 'Terms of Service',
      html: '<p>CineTrace is provided for personal, informational movie and TV identification. Movie titles, posters, stills, and streaming marks belong to their respective copyright holders and are displayed solely for identification and reference.</p>',
    },
    '/cookies': {
      title: 'Cookie Policy — CineTrace',
      desc: 'Understand essential local storage and optional advertising cookies on CineTrace and how to manage preferences.',
      heading: 'Cookie Policy',
      html: '<p>CineTrace uses essential browser storage to remember your preferred streaming region, saved library, search history, and cookie consent choice. Optional Google AdSense cookies are governed by your consent selection; choosing Essential Only requests non-personalized ads.</p>',
    },
    '/dmca': {
      title: 'DMCA & Content Removal — CineTrace',
      desc: 'CineTrace does not host or stream full movies. Submit copyright or removal inquiries through our Contact page.',
      heading: 'DMCA & Content Removal',
      html: '<p>CineTrace does not host, stream, or distribute full movies or TV episodes. It operates strictly as an identification reference tool linking to official trailers, film databases, and legitimate streaming availability guides. Copyright owners may send removal requests via the <a href="/contact">Contact page</a>.</p>',
    },
    '/contact': {
      title: 'Contact CineTrace — Support & Feedback',
      desc: 'Send bug reports, clip identification feedback, privacy inquiries, or DMCA requests to CineTrace.',
      heading: 'Contact CineTrace',
      html: '<p>Questions, bug reports, privacy requests, or DMCA inquiries? Use the validated contact form on this page to reach CineTrace.</p>',
    },
  };

  if (staticPages[cleanPath]) {
    const p = staticPages[cleanPath];
    return {
      status: 200,
      title: p.title,
      description: p.desc,
      canonicalPath: cleanPath,
      ogType: 'website',
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'WebPage',
        name: p.heading,
        url: `${base}${cleanPath}`,
        description: p.desc,
      },
      fallbackHtml: renderNavAndFooter(`<h1>${escapeHtml(p.heading)}</h1>\n${p.html}`),
    };
  }

  // Real HTTP 404 for unknown routes (prevents soft-404 AdSense / SEO penalties)
  return {
    status: 404,
    title: 'Page Not Found — CineTrace',
    description: 'The requested page could not be found on CineTrace. Return home to identify a movie clip or browse our guides.',
    canonicalPath: cleanPath,
    ogType: 'website',
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: 'Page Not Found',
      description: 'The requested page could not be found.',
    },
    fallbackHtml: renderNavAndFooter(
      `<h1>Page not found</h1><p>That page does not exist. <a href="/">Return to CineTrace</a> or <a href="/guides">browse our movie identification guides</a>.</p>`
    ),
  };
}

export function injectSeoIntoIndexHtml(template: string, meta: RenderedPageMeta, reqHost?: string): string {
  const base = siteBaseUrl(reqHost);
  const canonicalUrl = `${base}${meta.canonicalPath}`;
  const safeTitle = escapeHtml(meta.title);
  const safeDesc = escapeHtml(meta.description);
  const safeUrl = escapeHtml(canonicalUrl);
  const safeJsonLd = JSON.stringify(meta.jsonLd).replace(/</g, '\\u003c');

  let out = template;
  out = out.replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`);
  out = out.replace(
    /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="description" content="${safeDesc}" />`
  );
  out = out.replace(
    /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:title" content="${safeTitle}" />`
  );
  out = out.replace(
    /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:description" content="${safeDesc}" />`
  );
  out = out.replace(
    /<meta\s+property="og:type"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:type" content="${meta.ogType}" />`
  );
  out = out.replace(
    /<script\s+type="application\/ld\+json">[\s\S]*?<\/script>/i,
    `<script type="application/ld+json">${safeJsonLd}</script>`
  );

  // Replace or append canonical, og:url, og:site_name, twitter:title, twitter:description cleanly
  const extraHead: string[] = [];
  if (/<link\s+rel="canonical"/i.test(out)) {
    out = out.replace(/<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i, `<link rel="canonical" href="${safeUrl}" />`);
  } else {
    extraHead.push(`<link rel="canonical" href="${safeUrl}" />`);
  }
  if (/<meta\s+property="og:url"/i.test(out)) {
    out = out.replace(/<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:url" content="${safeUrl}" />`);
  } else {
    extraHead.push(`<meta property="og:url" content="${safeUrl}" />`);
  }
  if (/<meta\s+property="og:site_name"/i.test(out)) {
    out = out.replace(/<meta\s+property="og:site_name"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:site_name" content="CineTrace" />`);
  } else {
    extraHead.push(`<meta property="og:site_name" content="CineTrace" />`);
  }
  if (/<meta\s+name="twitter:title"/i.test(out)) {
    out = out.replace(/<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i, `<meta name="twitter:title" content="${safeTitle}" />`);
  } else {
    extraHead.push(`<meta name="twitter:title" content="${safeTitle}" />`);
  }
  if (/<meta\s+name="twitter:description"/i.test(out)) {
    out = out.replace(/<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i, `<meta name="twitter:description" content="${safeDesc}" />`);
  } else {
    extraHead.push(`<meta name="twitter:description" content="${safeDesc}" />`);
  }
  if (extraHead.length > 0) {
    out = out.replace('</head>', `    ${extraHead.join('\n    ')}\n  </head>`);
  }

  // Inject crawlable publisher content inside #root (cleanly replaced by React on mount)
  out = out.replace('<div id="root"></div>', `<div id="root">${meta.fallbackHtml}</div>`);

  return out;
}
