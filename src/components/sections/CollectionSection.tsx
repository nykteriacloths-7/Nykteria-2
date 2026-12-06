import { memo, useEffect, useState } from 'react';
import {
  ArchiveProduct,
  COLLECTION_PRODUCTS,
  formatPriceInr,
  formatSpecSummary,
} from '../../data/collection';
import { ProductImageGallery } from '../ui/ProductImageGallery';

interface CollectionSectionProps {
  products?: readonly ArchiveProduct[];
  onInspectProduct: (product: ArchiveProduct) => void;
  onSaveToArchive: (product: ArchiveProduct, size: string) => void;
}

function ProductCard({
  product,
  onInspectProduct,
  onSaveToArchive,
}: {
  product: ArchiveProduct;
  onInspectProduct: (product: ArchiveProduct) => void;
  onSaveToArchive: (product: ArchiveProduct, size: string) => void;
}) {
  const [selectedSize, setSelectedSize] = useState<string>(() =>
    product.sizes.includes('L') ? 'L' : product.sizes[0] ?? 'L',
  );
  const [justAdded, setJustAdded] = useState(false);

  useEffect(() => {
    setSelectedSize((prev) =>
      product.sizes.includes(prev) ? prev : product.sizes[0] ?? 'L',
    );
  }, [product]);

  const handleAdd = () => {
    onSaveToArchive(product, selectedSize);
    setJustAdded(true);
    window.setTimeout(() => setJustAdded(false), 1400);
  };

  return (
    <article
      data-testid="collection-card"
      className="group flex flex-col border border-white/10 bg-[#0b0b0c]/95 transition-transform duration-200 hover:-translate-y-0.5 hover:border-white/25"
    >
      <div className="aspect-[4/3] w-full overflow-hidden border-b border-white/10 bg-[#141416]">
        <ProductImageGallery
          product={product}
          imageClassName="transition-transform duration-500 group-hover:scale-[1.03]"
        />
      </div>

      <div className="flex flex-1 flex-col justify-between p-5 sm:p-8">
        <div>
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 font-mono text-[11px] tracking-[0.14em] text-[#a1a1aa] uppercase tabular-nums">
              <span>{product.index}</span>
              <span aria-hidden="true">·</span>
              <span>{product.categoryLabel}</span>
            </div>
            <span className="shrink-0 font-mono text-base font-medium text-[#f5f5f4] tabular-nums">
              {formatPriceInr(product.priceInr)}
            </span>
          </div>

          <h3 className="mt-2.5 font-display text-2xl font-medium text-[#f5f5f4] sm:mt-3 sm:text-3xl">
            {product.name}
          </h3>

          <p className="mt-2.5 text-sm leading-relaxed text-[#a1a1aa] sm:mt-3">
            {product.silhouetteNote}
          </p>

          <p className="mt-3.5 font-mono text-xs text-[#71717a] tabular-nums sm:mt-4">
            {formatSpecSummary(product)}
          </p>

          {/* Size Selection */}
          <div className="mt-5">
            <span className="block font-mono text-[11px] tracking-[0.14em] text-[#71717a] uppercase">
              Size
            </span>
            <div className="mt-2 grid grid-cols-4 gap-2">
              {product.sizes.map((size) => {
                const active = size === selectedSize;
                return (
                  <button
                    key={size}
                    type="button"
                    onClick={() => setSelectedSize(size)}
                    aria-label={`${product.name} size ${size}`}
                    aria-pressed={active}
                    className={`h-11 border font-mono text-xs transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f5f5f4] ${
                      active
                        ? 'border-[#f5f5f4] bg-[#f5f5f4] text-[#050505]'
                        : 'border-white/15 bg-[#141416] text-[#a1a1aa] hover:border-white/40 hover:text-[#f5f5f4]'
                    }`}
                  >
                    {size}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="mt-6 flex flex-col gap-2.5 border-t border-white/10 pt-5 sm:flex-row sm:items-center sm:gap-3">
          <button
            type="button"
            onClick={() => onInspectProduct(product)}
            className="min-h-[44px] w-full flex-1 border border-white/20 px-4 py-3 text-xs font-medium tracking-[0.12em] text-[#f5f5f4] uppercase transition-colors hover:border-[#f5f5f4] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f5f5f4]"
          >
            View Details
          </button>
          <button
            type="button"
            onClick={handleAdd}
            className="min-h-[44px] w-full flex-1 bg-[#f5f5f4] px-4 py-3 text-xs font-semibold tracking-[0.12em] text-[#050505] uppercase transition-colors hover:bg-[#d4d4d8] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f5f5f4]"
          >
            {justAdded ? `Added (${selectedSize})` : `Add to Cart`}
          </button>
        </div>
      </div>
    </article>
  );
}

export const CollectionSection = memo(function CollectionSection({
  products = COLLECTION_PRODUCTS,
  onInspectProduct,
  onSaveToArchive,
}: CollectionSectionProps) {
  return (
    <section
      id="collection"
      className="scroll-mt-16 border-b border-white/10 bg-[#050505]/20 pt-20 pb-14 sm:pt-24 sm:pb-20 lg:py-28"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-10">
        <div className="flex flex-col justify-between gap-3 border-b border-white/10 pb-6 sm:gap-4 sm:pb-8 md:flex-row md:items-end">
          <div>
            <p className="font-mono text-xs tracking-[0.2em] text-[#a1a1aa] uppercase">
              02. Chapter I Collection
            </p>
            <h2 className="mt-2 font-display text-3xl font-medium tracking-tight text-[#f5f5f4] sm:text-5xl">
              Current Editions
            </h2>
          </div>

          <span
            data-testid="collection-count"
            className="font-mono text-xs text-[#71717a] uppercase tabular-nums"
          >
            {products.length}{' '}
            {products.length === 1 ? 'Edition' : 'Editions'} Available
          </span>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-6 sm:mt-10 sm:gap-8 md:grid-cols-2 lg:gap-10">
          {products.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              onInspectProduct={onInspectProduct}
              onSaveToArchive={onSaveToArchive}
            />
          ))}
        </div>
      </div>
    </section>
  );
});

export default CollectionSection;
