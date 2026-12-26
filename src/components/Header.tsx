import { Clapperboard, Menu, X } from 'lucide-react';
import { useState } from 'react';

interface HeaderProps {
  activeView: 'home' | 'library' | 'guides' | 'legal';
  savedCount: number;
  onNavigatePath: (path: string) => void;
  onScrollToSection: (sectionId: string) => void;
}

export function Header({
  activeView,
  savedCount,
  onNavigatePath,
  onScrollToSection,
}: HeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLink = (fn: () => void) => {
    setMobileOpen(false);
    fn();
  };

  const handleSpaClick = (e: React.MouseEvent<HTMLAnchorElement>, path: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    setMobileOpen(false);
    onNavigatePath(path);
  };

  return (
    <header className="ct-header sticky top-0 z-40 border-b border-line">
      <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between gap-8 px-4 sm:px-6">
        {/* Zone 1: Brand mark */}
        <a
          href="/"
          onClick={(e) => handleSpaClick(e, '/')}
          className="inline-flex items-center gap-2.5 font-display text-xl font-bold tracking-tight text-ink whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 rounded-md"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-amber-400 via-amber-500 to-orange-500 text-white shadow-sm">
            <Clapperboard className="h-4 w-4" />
          </span>
          <span>CineTrace</span>
        </a>

        {/* Zone 2: Clean single-line text nav links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-ink-muted"
        >
          <a
            href="/"
            onClick={(e) => handleSpaClick(e, '/')}
            className={`whitespace-nowrap shrink-0 transition-colors hover:text-accent ${
              activeView === 'home' ? 'text-ink font-semibold' : ''
            }`}
          >
            Identify
          </a>
          <a
            href="/guides"
            onClick={(e) => handleSpaClick(e, '/guides')}
            className={`whitespace-nowrap shrink-0 transition-colors hover:text-accent ${
              activeView === 'guides' ? 'text-ink font-semibold' : ''
            }`}
          >
            Guides
          </a>
          <button
            type="button"
            onClick={() => onScrollToSection('examples')}
            className="whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:text-accent"
          >
            Examples
          </button>
          <button
            type="button"
            onClick={() => onScrollToSection('how-it-works')}
            className="whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:text-accent"
          >
            How It Works
          </button>
          <a
            href="/about"
            onClick={(e) => handleSpaClick(e, '/about')}
            className="whitespace-nowrap shrink-0 transition-colors hover:text-accent"
          >
            About
          </a>
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="flex items-center gap-3 shrink-0">
          <a
            href="/library"
            onClick={(e) => handleSpaClick(e, '/library')}
            className={`hidden sm:inline-flex items-center justify-center rounded-lg px-4 py-2 text-sm font-semibold whitespace-nowrap shrink-0 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 ${
              activeView === 'library'
                ? 'ct-btn-amber'
                : 'border border-line-strong bg-surface text-ink shadow-sm hover:border-amber-400 hover:text-accent'
            }`}
          >
            {savedCount > 0 ? `Library (${savedCount})` : 'Library'}
          </a>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
            className="inline-flex md:hidden items-center justify-center rounded-lg border border-line bg-surface p-2 text-ink shadow-sm hover:bg-surface-soft cursor-pointer"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="md:hidden border-t border-line bg-surface px-4 py-4 shadow-lg">
          <div className="flex flex-col gap-2 text-sm font-medium text-ink-muted">
            <a
              href="/"
              onClick={(e) => handleSpaClick(e, '/')}
              className="rounded-lg px-3 py-2 text-left font-semibold text-ink hover:bg-surface-soft"
            >
              Identify
            </a>
            <a
              href="/guides"
              onClick={(e) => handleSpaClick(e, '/guides')}
              className="rounded-lg px-3 py-2 text-left hover:bg-surface-soft hover:text-ink"
            >
              Guides
            </a>
            <button
              type="button"
              onClick={() => handleLink(() => onScrollToSection('examples'))}
              className="rounded-lg px-3 py-2 text-left hover:bg-surface-soft hover:text-ink cursor-pointer"
            >
              Examples
            </button>
            <button
              type="button"
              onClick={() => handleLink(() => onScrollToSection('how-it-works'))}
              className="rounded-lg px-3 py-2 text-left hover:bg-surface-soft hover:text-ink cursor-pointer"
            >
              How It Works
            </button>
            <a
              href="/about"
              onClick={(e) => handleSpaClick(e, '/about')}
              className="rounded-lg px-3 py-2 text-left hover:bg-surface-soft hover:text-ink"
            >
              About
            </a>
            <a
              href="/library"
              onClick={(e) => handleSpaClick(e, '/library')}
              className="ct-btn-amber mt-2 inline-flex w-full items-center justify-center rounded-lg px-4 py-2.5 text-sm font-semibold whitespace-nowrap"
            >
              {savedCount > 0 ? `Open Library (${savedCount})` : 'Open Library'}
            </a>
          </div>
        </div>
      )}
    </header>
  );
}

