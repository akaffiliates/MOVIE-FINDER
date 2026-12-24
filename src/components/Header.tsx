import { Menu, X } from 'lucide-react';
import { useState } from 'react';

interface HeaderProps {
  activeView: 'home' | 'library';
  savedCount: number;
  onNavigateHome: () => void;
  onNavigateLibrary: () => void;
  onScrollToSection: (sectionId: string) => void;
}

export function Header({
  activeView,
  savedCount,
  onNavigateHome,
  onNavigateLibrary,
  onScrollToSection,
}: HeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLink = (fn: () => void) => {
    setMobileOpen(false);
    fn();
  };

  return (
    <header className="sticky top-0 z-40 border-b border-white/[0.08] bg-[#0A0A0B]/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-[1280px] items-center justify-between gap-8 px-6">
        {/* Zone 1: Single-line brand wordmark */}
        <button
          type="button"
          onClick={() => handleLink(onNavigateHome)}
          className="font-display text-xl font-bold tracking-tight text-[#F4F4F2] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5A623] rounded-sm"
        >
          CineTrace
        </button>

        {/* Zone 2: Clean single-line text nav links */}
        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-[#9B9BA3]"
        >
          <button
            type="button"
            onClick={onNavigateHome}
            className={`whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:text-[#F4F4F2] ${
              activeView === 'home' ? 'text-[#F4F4F2]' : ''
            }`}
          >
            Identify
          </button>
          <button
            type="button"
            onClick={() => onScrollToSection('examples')}
            className="whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:text-[#F4F4F2]"
          >
            Examples
          </button>
          <button
            type="button"
            onClick={() => onScrollToSection('how-it-works')}
            className="whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:text-[#F4F4F2]"
          >
            How It Works
          </button>
          <button
            type="button"
            onClick={() => onScrollToSection('platforms')}
            className="whitespace-nowrap shrink-0 cursor-pointer transition-colors hover:text-[#F4F4F2]"
          >
            Platforms
          </button>
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => handleLink(onNavigateLibrary)}
            className={`hidden sm:inline-flex items-center justify-center rounded-md px-4 py-2 text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F5A623] ${
              activeView === 'library'
                ? 'bg-[#F5A623] text-[#0A0A0B]'
                : 'bg-[#F4F4F2] text-[#0A0A0B] hover:bg-[#F5A623]'
            }`}
          >
            {savedCount > 0 ? `Library (${savedCount})` : 'Library'}
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
            className="inline-flex md:hidden items-center justify-center rounded-md p-2 text-[#F4F4F2] hover:bg-white/[0.06] cursor-pointer"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="md:hidden border-t border-white/[0.08] bg-[#101012] px-6 py-4">
          <div className="flex flex-col gap-3 text-sm font-medium text-[#9B9BA3]">
            <button
              type="button"
              onClick={() => handleLink(onNavigateHome)}
              className="py-2 text-left text-[#F4F4F2] whitespace-nowrap cursor-pointer"
            >
              Identify
            </button>
            <button
              type="button"
              onClick={() => handleLink(() => onScrollToSection('examples'))}
              className="py-2 text-left hover:text-[#F4F4F2] whitespace-nowrap cursor-pointer"
            >
              Examples
            </button>
            <button
              type="button"
              onClick={() => handleLink(() => onScrollToSection('how-it-works'))}
              className="py-2 text-left hover:text-[#F4F4F2] whitespace-nowrap cursor-pointer"
            >
              How It Works
            </button>
            <button
              type="button"
              onClick={() => handleLink(() => onScrollToSection('platforms'))}
              className="py-2 text-left hover:text-[#F4F4F2] whitespace-nowrap cursor-pointer"
            >
              Platforms
            </button>
            <button
              type="button"
              onClick={() => handleLink(onNavigateLibrary)}
              className="mt-1 inline-flex w-full items-center justify-center rounded-md bg-[#F5A623] px-4 py-2.5 text-sm font-semibold text-[#0A0A0B] whitespace-nowrap cursor-pointer"
            >
              {savedCount > 0 ? `Open Library (${savedCount})` : 'Open Library'}
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
