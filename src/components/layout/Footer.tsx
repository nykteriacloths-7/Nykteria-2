interface FooterProps {
  onOpenOwnerPortal?: () => void;
}

export function Footer({ onOpenOwnerPortal }: FooterProps) {
  return (
    <footer className="bg-[#050505]/42 py-12 text-[#a1a1aa] sm:py-14">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-10">
        <div className="grid grid-cols-1 gap-8 border-b border-white/10 pb-10 sm:gap-10 sm:pb-12 md:grid-cols-12">
          <div className="md:col-span-6">
            <a
              href="#top"
              className="font-display text-xl font-semibold tracking-[0.2em] text-[#f5f5f4] sm:text-2xl sm:tracking-[0.22em]"
            >
              NYKTERIA
            </a>
            <p className="mt-3 max-w-sm text-sm leading-relaxed text-[#71717a] sm:mt-4">
              Dark Discipline. Monochrome luxury streetwear engineered from
              heavyweight black textiles and sculptural tailoring.
            </p>
          </div>

          <div className="md:col-span-3">
            <p className="font-mono text-[11px] tracking-[0.18em] text-[#f5f5f4] uppercase">
              Navigation
            </p>
            <ul className="mt-3 space-y-1 text-sm sm:mt-4 sm:space-y-2">
              <li>
                <a
                  href="#fabric-scene"
                  className="inline-block py-1 transition-colors hover:text-[#f5f5f4]"
                >
                  3D Fabric Study
                </a>
              </li>
              <li>
                <a
                  href="#featured"
                  className="inline-block py-1 transition-colors hover:text-[#f5f5f4]"
                >
                  Featured Piece
                </a>
              </li>
              <li>
                <a
                  href="#collection"
                  className="inline-block py-1 transition-colors hover:text-[#f5f5f4]"
                >
                  Collection
                </a>
              </li>
              <li>
                <a
                  href="#about"
                  className="inline-block py-1 transition-colors hover:text-[#f5f5f4]"
                >
                  Manifesto
                </a>
              </li>
            </ul>
          </div>

          <div className="md:col-span-3">
            <p className="font-mono text-[11px] tracking-[0.18em] text-[#f5f5f4] uppercase">
              Studio Inquiries
            </p>
            <div className="mt-3 space-y-2 text-sm sm:mt-4">
              <p>
                <a
                  href="mailto:nykteriacloths@gmail.com"
                  className="break-all text-[#a1a1aa] transition-colors hover:text-[#f5f5f4] sm:break-normal"
                >
                  nykteriacloths@gmail.com
                </a>
              </p>
              <p className="text-xs text-[#71717a]">
                Private Archive Previews by Appointment
              </p>
              {onOpenOwnerPortal && (
                <div className="pt-2">
                  <button
                    type="button"
                    data-testid="open-owner-portal"
                    onClick={onOpenOwnerPortal}
                    className="min-h-[38px] border border-white/15 bg-[#0b0b0c] px-3 py-1.5 font-mono text-[11px] tracking-[0.14em] text-[#a1a1aa] uppercase transition-colors hover:border-[#f5f5f4] hover:text-[#f5f5f4]"
                  >
                    Owner Studio
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="mt-7 flex flex-col items-start justify-between gap-3 text-xs text-[#71717a] sm:mt-8 sm:flex-row sm:items-center sm:gap-4">
          <p>© 2026 NYKTERIA. All rights reserved.</p>
          <p className="font-mono tracking-[0.14em] uppercase">
            Monochrome Archive 2.0
          </p>
        </div>
      </div>
    </footer>
  );
}
