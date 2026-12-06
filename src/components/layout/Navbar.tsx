import { useState } from 'react';
import { Menu, X } from 'lucide-react';

interface NavbarProps {
  savedCount: number;
  onOpenArchive: () => void;
}

const NAV_LINKS = [
  { href: '#fabric-scene', label: 'Fabric 3D' },
  { href: '#featured', label: 'Featured' },
  { href: '#collection', label: 'Collection' },
  { href: '#about', label: 'Manifesto' },
] as const;

export function Navbar({ savedCount, onOpenArchive }: NavbarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="fixed top-0 right-0 left-0 z-40 border-b border-white/10 bg-[#050505]/84 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-4 sm:gap-8 sm:px-6 lg:px-10">
        {/* Zone 1: Single-line typographic wordmark */}
        <a
          href="#top"
          className="font-display text-lg font-semibold tracking-[0.16em] text-[#f5f5f4] whitespace-nowrap shrink-0 sm:text-2xl sm:tracking-[0.22em] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#f5f5f4]"
        >
          NYKTERIA
        </a>

        {/* Zone 2: Clean single-line navigation links */}
        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-8 md:flex"
        >
          {NAV_LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="text-xs font-medium tracking-[0.14em] text-[#a1a1aa] uppercase transition-colors hover:text-[#f5f5f4] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#f5f5f4]"
            >
              {link.label}
            </a>
          ))}
        </nav>

        {/* Zone 3: Single primary action + mobile drawer trigger */}
        <div className="flex items-center gap-2 shrink-0 sm:gap-3">
          <button
            type="button"
            onClick={onOpenArchive}
            className="inline-flex min-h-[44px] items-center border border-white/25 bg-[#0b0b0c] px-3 py-2 text-[11px] font-medium tracking-[0.12em] text-[#f5f5f4] uppercase transition-colors hover:border-[#f5f5f4] hover:bg-[#f5f5f4] hover:text-[#050505] whitespace-nowrap shrink-0 sm:px-4 sm:text-xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f5f5f4] tabular-nums"
          >
            Cart ({savedCount})
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            className="inline-flex h-11 w-11 items-center justify-center border border-white/15 bg-[#0b0b0c] text-[#f5f5f4] transition-colors hover:border-white/40 md:hidden focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f5f5f4]"
          >
            {mobileOpen ? (
              <X className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Menu className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {/* Mobile navigation drawer */}
      {mobileOpen && (
        <nav
          aria-label="Mobile navigation"
          className="border-t border-white/10 bg-[#050505]/98 px-4 py-3 md:hidden"
        >
          <div className="flex flex-col">
            {NAV_LINKS.map((link, idx) => (
              <a
                key={link.href}
                href={link.href}
                onClick={() => setMobileOpen(false)}
                className="flex min-h-[48px] items-center justify-between border-b border-white/10 py-2 text-sm font-medium tracking-[0.14em] text-[#f5f5f4] uppercase last:border-b-0"
              >
                <span>{link.label}</span>
                <span className="font-mono text-[11px] text-[#71717a] tabular-nums">
                  0{idx + 1}
                </span>
              </a>
            ))}
          </div>
        </nav>
      )}
    </header>
  );
}
