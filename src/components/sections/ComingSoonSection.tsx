import { memo } from 'react';
import {
  ArchiveProduct,
  formatPriceInr,
  formatSpecSummary,
} from '../../data/collection';
import { ProductImageGallery } from '../ui/ProductImageGallery';

interface ComingSoonSectionProps {
  products?: readonly ArchiveProduct[];
  onInspectProduct?: (product: ArchiveProduct) => void;
}

export const ComingSoonSection = memo(function ComingSoonSection({
  products = [],
  onInspectProduct,
}: ComingSoonSectionProps) {
  return (
    <section
      id="coming-soon"
      aria-labelledby="coming-soon-heading"
      className="scroll-mt-16 border-b border-white/[0.08] bg-[#050505]/24 pt-20 pb-16 sm:pt-24 sm:pb-24 lg:py-32"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-10">
        {products.length > 0 && (
          <div className="mb-14 sm:mb-16">
            <div className="flex flex-col justify-between gap-3 border-b border-white/[0.08] pb-6 sm:flex-row sm:items-end">
              <div>
                <p className="font-mono text-xs tracking-[0.22em] text-[#a1a1aa] uppercase">
                  03. Upcoming Drops
                </p>
                <h2
                  id="coming-soon-heading"
                  className="mt-2 font-display text-3xl font-medium tracking-tight text-[#f5f5f4] sm:text-5xl"
                >
                  Coming Soon
                </h2>
              </div>
              <span
                data-testid="coming-soon-count"
                className="font-mono text-xs tracking-[0.14em] text-[#71717a] uppercase tabular-nums"
              >
                {products.length}{' '}
                {products.length === 1 ? 'Release' : 'Releases'} in Archive Preview
              </span>
            </div>

            <div className="mt-8 grid grid-cols-1 gap-6 sm:mt-10 sm:gap-8 md:grid-cols-2 lg:gap-10">
              {products.map((product) => (
                <article
                  key={product.id}
                  data-testid="coming-soon-card"
                  className="flex flex-col border border-white/[0.1] bg-[#08080a]/94 transition-colors duration-200 hover:border-white/25"
                >
                  <div className="relative aspect-[4/3] w-full overflow-hidden border-b border-white/[0.08] bg-[#101013]">
                    <ProductImageGallery
                      product={product}
                      imageClassName="opacity-90"
                      overlayBadge={
                        <span className="absolute top-3 left-3 z-10 border border-white/20 bg-[#050505]/92 px-3 py-1 font-mono text-[10px] tracking-[0.18em] text-[#f5f5f4] uppercase">
                          Coming Soon
                        </span>
                      }
                    />
                  </div>

                  <div className="flex flex-1 flex-col justify-between p-5 sm:p-8">
                    <div>
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2 font-mono text-[11px] tracking-[0.16em] text-[#a1a1aa] uppercase tabular-nums">
                          <span>{product.index}</span>
                          <span aria-hidden="true">·</span>
                          <span>{product.categoryLabel}</span>
                        </div>
                        <span className="shrink-0 font-mono text-sm text-[#a1a1aa] tabular-nums">
                          {formatPriceInr(product.priceInr)}
                        </span>
                      </div>

                      <h3 className="mt-3 font-display text-2xl font-medium text-[#f5f5f4] sm:text-3xl">
                        {product.name}
                      </h3>

                      <p className="mt-2.5 text-sm leading-relaxed text-[#a1a1aa] sm:mt-3">
                        {product.silhouetteNote}
                      </p>

                      <p className="mt-4 font-mono text-xs text-[#71717a] tabular-nums">
                        {formatSpecSummary(product)}
                      </p>
                    </div>

                    <div className="mt-6 flex flex-col gap-2.5 border-t border-white/[0.08] pt-5 sm:flex-row sm:items-center sm:gap-3">
                      {onInspectProduct && (
                        <button
                          type="button"
                          onClick={() => onInspectProduct(product)}
                          className="min-h-[44px] w-full flex-1 border border-white/20 px-4 py-3 text-xs font-medium tracking-[0.14em] text-[#f5f5f4] uppercase transition-colors duration-200 hover:border-[#f5f5f4] whitespace-nowrap"
                        >
                          Preview Specs
                        </button>
                      )}
                      <div className="flex min-h-[44px] w-full flex-1 items-center justify-center border border-white/10 bg-[#111114] px-4 py-3 font-mono text-xs tracking-[0.14em] text-[#71717a] uppercase">
                        Coming Soon
                      </div>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </div>
        )}

        <div className="relative overflow-hidden border border-white/[0.1] bg-[#08080a]/84 px-5 py-12 sm:px-12 sm:py-20 lg:px-16">
          <div className="mx-auto max-w-3xl text-center">
            <p className="font-mono text-[11px] tracking-[0.24em] text-[#8e8e96] uppercase sm:text-xs sm:tracking-[0.26em]">
              {products.length === 0 ? '03. The Next Chapter' : 'Atelier Notes'}
            </p>
            <h2
              id={products.length === 0 ? 'coming-soon-heading' : undefined}
              className="mt-3 font-display text-3xl font-medium tracking-[0.04em] text-[#f5f5f4] sm:mt-4 sm:text-6xl"
            >
              COMING SOON.
            </h2>

            <div className="mx-auto mt-6 h-px w-20 bg-white/20 sm:mt-8 sm:w-24" />

            <p className="mx-auto mt-6 max-w-xl text-sm leading-relaxed text-[#a1a1aa] sm:mt-8 sm:text-base">
              New heavyweight silhouettes are currently in pattern development.
              Every release undergoes strict textile testing before entering the
              archive.
            </p>

            <div className="mt-10 grid grid-cols-1 gap-px border border-white/[0.08] bg-white/[0.08] text-left sm:mt-12 sm:grid-cols-3">
              <div className="bg-[#08080a] p-5 sm:p-7">
                <span className="font-mono text-[11px] tracking-[0.18em] text-[#71717a] uppercase">
                  01 · Pattern Room
                </span>
                <p className="mt-2.5 font-display text-xl text-[#f5f5f4]">
                  Sculpted Volumes
                </p>
                <p className="mt-2 text-xs leading-relaxed text-[#a1a1aa]">
                  Refining shoulder architecture and drape equilibrium in black
                  monochrome.
                </p>
              </div>
              <div className="bg-[#08080a] p-5 sm:p-7">
                <span className="font-mono text-[11px] tracking-[0.18em] text-[#71717a] uppercase">
                  02 · Mill Trials
                </span>
                <p className="mt-2.5 font-display text-xl text-[#f5f5f4]">
                  Dense Cotton Weaves
                </p>
                <p className="mt-2 text-xs leading-relaxed text-[#a1a1aa]">
                  High-twist yarn calibration for deep light absorption and
                  longevity.
                </p>
              </div>
              <div className="bg-[#08080a] p-5 sm:p-7">
                <span className="font-mono text-[11px] tracking-[0.18em] text-[#71717a] uppercase">
                  03 · Release Cadence
                </span>
                <p className="mt-2.5 font-display text-xl text-[#f5f5f4]">
                  Limited Editions
                </p>
                <p className="mt-2 text-xs leading-relaxed text-[#a1a1aa]">
                  Produced strictly in measured runs. Inquiries via studio
                  dispatch.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
});

export default ComingSoonSection;
