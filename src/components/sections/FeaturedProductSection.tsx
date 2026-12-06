import { memo, useEffect, useState } from 'react';
import {
  ArchiveProduct,
  FEATURED_PRODUCT,
  formatPriceInr,
} from '../../data/collection';
import { ProductImageGallery } from '../ui/ProductImageGallery';

interface FeaturedProductSectionProps {
  product?: ArchiveProduct;
  onInspectProduct: (product: ArchiveProduct) => void;
  onSaveToArchive: (product: ArchiveProduct, size: string) => void;
}

export const FeaturedProductSection = memo(function FeaturedProductSection({
  product = FEATURED_PRODUCT,
  onInspectProduct,
  onSaveToArchive,
}: FeaturedProductSectionProps) {
  const [selectedSize, setSelectedSize] = useState<string>(() =>
    product.sizes.includes('L') ? 'L' : product.sizes[0] ?? 'L',
  );
  const [justAdded, setJustAdded] = useState(false);

  useEffect(() => {
    setSelectedSize((prev) =>
      product.sizes.includes(prev) ? prev : product.sizes[0] ?? 'L',
    );
  }, [product]);

  const isAvailable = product.status === 'Available';

  const handleAddToCart = () => {
    if (!isAvailable) return;
    onSaveToArchive(product, selectedSize);
    setJustAdded(true);
    window.setTimeout(() => setJustAdded(false), 1600);
  };

  return (
    <section
      id="featured"
      className="scroll-mt-16 border-t border-b border-white/[0.08] bg-[#050505]/30 pt-20 pb-14 sm:pt-24 sm:pb-20 lg:py-28"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-10">
        <div className="mb-8 flex flex-wrap items-baseline justify-between gap-3 border-b border-white/[0.08] pb-4 sm:mb-10 sm:gap-4 sm:pb-5">
          <p className="font-mono text-xs tracking-[0.22em] text-[#a1a1aa] uppercase">
            01. Featured Release
          </p>
          <span className="font-mono text-xs tracking-[0.14em] text-[#71717a] uppercase tabular-nums">
            {product.edition}
          </span>
        </div>

        <div className="grid grid-cols-1 items-stretch gap-6 sm:gap-10 lg:grid-cols-12 lg:gap-12">
          {/* Left Real Studio Photography (multi-view Front/Back/Side when uploaded) */}
          <div className="relative aspect-[4/3] overflow-hidden border border-white/[0.1] bg-[#08080a] lg:col-span-7 lg:aspect-auto lg:min-h-[520px]">
            <ProductImageGallery
              product={product}
              imageClassName="transition-transform duration-500 hover:scale-[1.02] lg:h-full"
            />
          </div>

          {/* Right Contiguous Purchase & Specification Module */}
          <div className="flex flex-col justify-between border border-white/[0.1] bg-[#08080a]/94 p-6 sm:p-8 lg:col-span-5">
            <div>
              <div className="flex items-center justify-between gap-2 font-mono text-[11px] tracking-[0.12em] text-[#a1a1aa] uppercase sm:text-xs">
                <div className="flex items-center gap-2">
                  <span>{product.categoryLabel}</span>
                  <span aria-hidden="true">·</span>
                  <span>{product.status}</span>
                </div>
                <span className="shrink-0 text-sm font-medium text-[#f5f5f4] tabular-nums">
                  {formatPriceInr(product.priceInr)}
                </span>
              </div>

              <h2 className="mt-3 font-display text-2xl font-medium tracking-tight text-[#f5f5f4] sm:text-4xl">
                {product.name}
              </h2>

              <p className="mt-3 text-sm leading-relaxed text-[#a1a1aa] sm:mt-4 sm:text-base">
                {product.silhouetteNote}
              </p>

              {/* Technical Specification Grid */}
              <dl className="mt-6 divide-y divide-white/[0.08] border-t border-b border-white/[0.08] sm:mt-8">
                <div className="flex items-center justify-between gap-3 py-2.5 text-xs sm:py-3 sm:text-sm">
                  <dt className="text-[#71717a]">Price</dt>
                  <dd className="font-mono text-[#f5f5f4] tabular-nums">
                    {formatPriceInr(product.priceInr)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3 py-2.5 text-xs sm:py-3 sm:text-sm">
                  <dt className="text-[#71717a]">Fabric Density</dt>
                  <dd className="font-mono text-[#f5f5f4] tabular-nums">
                    {product.fabricWeightGsm} GSM
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3 py-2.5 text-xs sm:py-3 sm:text-sm">
                  <dt className="text-[#71717a]">Composition</dt>
                  <dd className="text-right text-[#f5f5f4]">
                    {product.composition}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-3 py-2.5 text-xs sm:py-3 sm:text-sm">
                  <dt className="text-[#71717a]">Construction</dt>
                  <dd className="text-right text-[#f5f5f4]">
                    {product.weaveStructure}
                  </dd>
                </div>
              </dl>

              {/* Size Selector */}
              {isAvailable && (
                <div className="mt-5 sm:mt-6">
                  <span className="block font-mono text-[11px] tracking-[0.18em] text-[#a1a1aa] uppercase">
                    Select Size
                  </span>
                  <div className="mt-2.5 grid grid-cols-4 gap-2 sm:mt-3">
                    {product.sizes.map((size) => {
                      const active = size === selectedSize;
                      return (
                        <button
                          key={size}
                          type="button"
                          onClick={() => setSelectedSize(size)}
                          aria-pressed={active}
                          className={`h-11 border font-mono text-xs font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f5f5f4] ${
                            active
                              ? 'border-[#f5f5f4] bg-[#f5f5f4] text-[#050505]'
                              : 'border-white/15 bg-[#111114] text-[#a1a1aa] hover:border-white/40 hover:text-[#f5f5f4]'
                          }`}
                        >
                          {size}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="mt-6 flex flex-col gap-3 sm:mt-8 sm:flex-row">
              {isAvailable ? (
                <button
                  type="button"
                  onClick={handleAddToCart}
                  className="min-h-[44px] flex-1 bg-[#f5f5f4] px-5 py-3.5 text-xs font-semibold tracking-[0.15em] text-[#050505] uppercase transition-colors duration-200 hover:bg-[#d4d4d8] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f5f5f4]"
                >
                  {justAdded
                    ? `Added (${selectedSize})`
                    : `Add to Cart · ${formatPriceInr(product.priceInr)}`}
                </button>
              ) : (
                <div className="flex min-h-[44px] flex-1 items-center justify-center border border-white/15 bg-[#111114] px-5 py-3.5 font-mono text-xs tracking-[0.14em] text-[#a1a1aa] uppercase">
                  Coming Soon
                </div>
              )}
              <button
                type="button"
                onClick={() => onInspectProduct(product)}
                className="min-h-[44px] border border-white/20 bg-transparent px-5 py-3.5 text-xs font-medium tracking-[0.15em] text-[#f5f5f4] uppercase transition-colors duration-200 hover:border-[#f5f5f4] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f5f5f4]"
              >
                Product Details
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
});
