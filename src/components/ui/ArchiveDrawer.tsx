import { useEffect, useState } from 'react';
import { ArrowLeft, Check, Minus, Plus, Trash2, X } from 'lucide-react';
import { placeStoreOrder, PlaceOrderResponse } from '../../data/api';
import { ArchiveProduct, formatPriceInr } from '../../data/collection';
import { calculateArchiveTotalInr } from '../../data/archiveState';
import { StudioImage } from './StudioImage';

export interface SavedArchiveEntry {
  product: ArchiveProduct;
  size: string;
  quantity: number;
}

interface ArchiveDrawerProps {
  open: boolean;
  items: readonly SavedArchiveEntry[];
  onClose: () => void;
  onUpdateQuantity: (productId: string, size: string, delta: number) => void;
  onRemoveItem: (productId: string, size: string) => void;
  onOrderComplete: () => void;
}

type DrawerStep = 'cart' | 'checkout' | 'confirmation';

export default function ArchiveDrawer({
  open,
  items,
  onClose,
  onUpdateQuantity,
  onRemoveItem,
  onOrderComplete,
}: ArchiveDrawerProps) {
  const [step, setStep] = useState<DrawerStep>('cart');
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'COD' | 'Studio Dispatch'>(
    'COD',
  );
  const [isTestOrder, setIsTestOrder] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<PlaceOrderResponse | null>(null);

  useEffect(() => {
    if (!open) return;
    if (items.length > 0 && step === 'confirmation') {
      setStep('cart');
      setReceipt(null);
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, items.length, step, onClose]);

  if (!open) return null;

  const totalUnits = items.reduce((sum, entry) => sum + entry.quantity, 0);
  const subtotalInr = calculateArchiveTotalInr(items);

  const handleClose = () => {
    if (step === 'confirmation') {
      setStep('cart');
      setReceipt(null);
    }
    setCheckoutError(null);
    onClose();
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setCheckoutError(null);

    if (items.length === 0) {
      setCheckoutError('Your cart is empty.');
      return;
    }

    setSubmitting(true);
    try {
      const response = await placeStoreOrder({
        customerName,
        customerEmail,
        customerPhone,
        deliveryAddress,
        paymentMethod: isTestOrder ? 'Test Mode' : paymentMethod,
        isTestOrder,
        items: items.map((entry) => ({
          productId: entry.product.id,
          size: entry.size,
          quantity: entry.quantity,
        })),
      });
      setReceipt(response);
      setStep('confirmation');
      onOrderComplete();
    } catch (err) {
      setCheckoutError(
        err instanceof Error ? err.message : 'Could not submit order.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="archive-drawer-title"
      className="fixed inset-0 z-50 flex justify-end bg-black/84"
    >
      <div className="flex h-full w-full max-w-md flex-col border-l border-white/[0.14] bg-[#08080a]">
        <div className="flex items-center justify-between border-b border-white/[0.08] px-4 py-4 sm:px-6 sm:py-5">
          <div className="flex items-center gap-3">
            {step === 'checkout' && (
              <button
                type="button"
                onClick={() => {
                  setCheckoutError(null);
                  setStep('cart');
                }}
                aria-label="Back to cart"
                className="inline-flex h-9 w-9 items-center justify-center border border-white/15 text-[#f5f5f4] transition-colors duration-150 hover:border-[#f5f5f4]"
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
            <div>
              <h2
                id="archive-drawer-title"
                className="font-display text-2xl font-medium text-[#f5f5f4]"
              >
                {step === 'cart'
                  ? 'Your Cart'
                  : step === 'checkout'
                    ? 'Studio Checkout'
                    : 'Order Recorded'}
              </h2>
              <p className="font-mono text-[11px] tracking-[0.12em] text-[#71717a] uppercase tabular-nums">
                {step === 'confirmation' && receipt
                  ? receipt.order.id
                  : `${step === 'cart' ? '01' : '02'} · ${totalUnits} ${totalUnits === 1 ? 'Item' : 'Items'} Selected`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close cart"
            className="inline-flex h-10 w-10 items-center justify-center border border-white/15 text-[#f5f5f4] transition-colors duration-150 hover:border-[#f5f5f4]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-5 sm:px-6 sm:py-6">
          {step === 'cart' && (
            <>
              {items.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center border border-white/10 bg-[#050505] p-6 text-center sm:p-8">
                  <p className="font-display text-2xl text-[#f5f5f4]">
                    Your Cart is Empty
                  </p>
                  <p className="mt-2 text-sm text-[#71717a]">
                    Select a size and add an available NYKTERIA edition from the
                    collection to place an order.
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-white/10">
                  {items.map((entry) => (
                    <li
                      key={`${entry.product.id}-${entry.size}`}
                      className="flex gap-3 py-4 sm:gap-4 sm:py-5"
                    >
                      <div className="h-20 w-20 shrink-0 overflow-hidden border border-white/10 bg-[#141416] sm:w-24">
                        <StudioImage
                          src={entry.product.imageSrc}
                          alt={entry.product.imageAlt}
                          titleFallback={entry.product.name}
                        />
                      </div>
                      <div className="flex min-w-0 flex-1 flex-col justify-between">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h3 className="font-display text-base text-[#f5f5f4] sm:text-lg">
                              {entry.product.name}
                            </h3>
                            <p className="font-mono text-[11px] text-[#a1a1aa] uppercase tabular-nums">
                              Size {entry.size} ·{' '}
                              {formatPriceInr(entry.product.priceInr)}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              onRemoveItem(entry.product.id, entry.size)
                            }
                            aria-label={`Remove ${entry.product.name} size ${entry.size}`}
                            className="inline-flex h-9 w-9 shrink-0 items-center justify-center text-[#71717a] transition-colors hover:text-[#f5f5f4]"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>

                        <div className="mt-3 flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateQuantity(entry.product.id, entry.size, -1)
                              }
                              aria-label={`Decrease quantity for ${entry.product.name}`}
                              className="inline-flex h-9 w-9 items-center justify-center border border-white/15 text-[#f5f5f4] hover:border-[#f5f5f4]"
                            >
                              <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <span className="w-6 text-center font-mono text-xs text-[#f5f5f4] tabular-nums">
                              {entry.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateQuantity(entry.product.id, entry.size, 1)
                              }
                              aria-label={`Increase quantity for ${entry.product.name}`}
                              className="inline-flex h-9 w-9 items-center justify-center border border-white/15 text-[#f5f5f4] hover:border-[#f5f5f4]"
                            >
                              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>

                          <span className="font-mono text-xs text-[#f5f5f4] tabular-nums">
                            {formatPriceInr(
                              entry.product.priceInr * entry.quantity,
                            )}
                          </span>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}

          {step === 'checkout' && (
            <form
              id="studio-checkout-form"
              onSubmit={handleSubmitOrder}
              className="space-y-4"
            >
              <div className="border border-white/10 bg-[#050505] p-3.5">
                <p className="font-mono text-[10px] tracking-[0.16em] text-[#a1a1aa] uppercase">
                  Order Summary
                </p>
                <ul className="mt-2 space-y-1.5 text-xs">
                  {items.map((entry) => (
                    <li
                      key={`${entry.product.id}-${entry.size}`}
                      className="flex justify-between gap-2 text-[#d4d4d8]"
                    >
                      <span className="truncate">
                        {entry.product.name} ({entry.size}) × {entry.quantity}
                      </span>
                      <span className="shrink-0 font-mono tabular-nums">
                        {formatPriceInr(entry.product.priceInr * entry.quantity)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <label
                  htmlFor="checkout-name"
                  className="block font-mono text-[11px] tracking-[0.14em] text-[#a1a1aa] uppercase"
                >
                  Full Name
                </label>
                <input
                  id="checkout-name"
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Aarav Verma"
                  className="mt-1.5 w-full border border-white/15 bg-[#050505] px-3 py-2.5 text-sm text-[#f5f5f4] placeholder:text-[#52525b] focus:border-[#f5f5f4] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="checkout-email"
                  className="block font-mono text-[11px] tracking-[0.14em] text-[#a1a1aa] uppercase"
                >
                  Email Address
                </label>
                <input
                  id="checkout-email"
                  type="email"
                  required
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  placeholder="client@example.com"
                  className="mt-1.5 w-full border border-white/15 bg-[#050505] px-3 py-2.5 text-sm text-[#f5f5f4] placeholder:text-[#52525b] focus:border-[#f5f5f4] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="checkout-phone"
                  className="block font-mono text-[11px] tracking-[0.14em] text-[#a1a1aa] uppercase"
                >
                  Phone Number
                </label>
                <input
                  id="checkout-phone"
                  type="tel"
                  required
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="+91 9876543210"
                  className="mt-1.5 w-full border border-white/15 bg-[#050505] px-3 py-2.5 text-sm text-[#f5f5f4] placeholder:text-[#52525b] focus:border-[#f5f5f4] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="checkout-address"
                  className="block font-mono text-[11px] tracking-[0.14em] text-[#a1a1aa] uppercase"
                >
                  Delivery Address
                </label>
                <textarea
                  id="checkout-address"
                  required
                  rows={3}
                  value={deliveryAddress}
                  onChange={(e) => setDeliveryAddress(e.target.value)}
                  placeholder="Street, Apartment, City, PIN Code"
                  className="mt-1.5 w-full border border-white/15 bg-[#050505] px-3 py-2.5 text-sm text-[#f5f5f4] placeholder:text-[#52525b] focus:border-[#f5f5f4] focus:outline-none"
                />
              </div>

              <div>
                <span className="block font-mono text-[11px] tracking-[0.14em] text-[#a1a1aa] uppercase">
                  Payment Method
                </span>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={isTestOrder}
                    onClick={() => setPaymentMethod('COD')}
                    className={`min-h-[40px] border px-3 py-2 font-mono text-[11px] uppercase transition-colors ${
                      !isTestOrder && paymentMethod === 'COD'
                        ? 'border-[#f5f5f4] bg-[#f5f5f4] text-[#050505]'
                        : 'border-white/15 bg-[#050505] text-[#a1a1aa]'
                    }`}
                  >
                    Cash on Delivery
                  </button>
                  <button
                    type="button"
                    disabled={isTestOrder}
                    onClick={() => setPaymentMethod('Studio Dispatch')}
                    className={`min-h-[40px] border px-3 py-2 font-mono text-[11px] uppercase transition-colors ${
                      !isTestOrder && paymentMethod === 'Studio Dispatch'
                        ? 'border-[#f5f5f4] bg-[#f5f5f4] text-[#050505]'
                        : 'border-white/15 bg-[#050505] text-[#a1a1aa]'
                    }`}
                  >
                    Studio Dispatch
                  </button>
                </div>
              </div>

              <label className="flex cursor-pointer items-start gap-2.5 border border-white/10 bg-[#050505] p-3 text-xs text-[#a1a1aa]">
                <input
                  type="checkbox"
                  checked={isTestOrder}
                  onChange={(e) => setIsTestOrder(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-[#f5f5f4]"
                />
                <span>
                  <strong className="font-medium text-[#f5f5f4]">
                    Test Mode (Safe No-Charge Verification)
                  </strong>
                  <span className="mt-0.5 block text-[11px] text-[#71717a]">
                    Records a verified test order in the database and triggers
                    dispatch notification with a [TEST] label.
                  </span>
                </span>
              </label>

              {checkoutError && (
                <div
                  role="alert"
                  className="border border-red-400/40 bg-red-950/30 p-3 text-xs text-red-200"
                >
                  {checkoutError}
                </div>
              )}
            </form>
          )}

          {step === 'confirmation' && receipt && (
            <div data-testid="order-confirmation" className="space-y-4">
              <div className="border border-white/15 bg-[#050505] p-5">
                <div className="flex items-center gap-2 font-mono text-xs tracking-[0.16em] text-[#f5f5f4] uppercase">
                  <Check className="h-4 w-4" aria-hidden="true" />
                  <span>
                    {receipt.order.isTestOrder
                      ? 'Test Order Saved'
                      : 'Order Saved'}
                  </span>
                </div>

                <p className="mt-3 font-mono text-lg text-[#f5f5f4]">
                  {receipt.order.id}
                </p>

                <dl className="mt-4 divide-y divide-white/10 border-t border-white/10 text-xs">
                  <div className="flex justify-between py-2.5">
                    <dt className="text-[#71717a]">Verified Total</dt>
                    <dd className="font-mono text-[#f5f5f4] tabular-nums">
                      {formatPriceInr(receipt.order.totalInr)}
                    </dd>
                  </div>
                  <div className="flex justify-between py-2.5">
                    <dt className="text-[#71717a]">Payment Status</dt>
                    <dd className="text-right text-[#f5f5f4]">
                      {receipt.order.paymentStatus}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3 py-2.5">
                    <dt className="text-[#71717a]">Owner Notification</dt>
                    <dd className="text-right font-mono text-[#d4d4d8] uppercase">
                      {receipt.emailNotification.status}
                    </dd>
                  </div>
                </dl>

                <p className="mt-3 border-t border-white/10 pt-3 text-xs leading-relaxed text-[#a1a1aa]">
                  {receipt.emailNotification.message}
                </p>
              </div>
            </div>
          )}
        </div>

        <div className="border-t border-white/10 bg-[#050505] px-4 py-4 sm:px-6 sm:py-5">
          {step !== 'confirmation' && (
            <div className="mb-3 flex items-center justify-between border-b border-white/10 pb-3">
              <span className="font-mono text-xs tracking-[0.14em] text-[#a1a1aa] uppercase">
                Subtotal
              </span>
              <span
                data-testid="cart-subtotal"
                className="font-mono text-base font-medium text-[#f5f5f4] tabular-nums"
              >
                {formatPriceInr(subtotalInr)}
              </span>
            </div>
          )}

          {step === 'cart' && (
            <>
              <p className="text-xs leading-relaxed text-[#71717a]">
                Direct studio allocation. Totals are verified server-side on
                order submission.
              </p>
              <button
                type="button"
                disabled={items.length === 0}
                onClick={() => setStep('checkout')}
                className="mt-4 flex min-h-[44px] w-full items-center justify-center bg-[#f5f5f4] px-5 py-3 text-center text-xs font-semibold tracking-[0.14em] text-[#050505] uppercase transition-colors hover:bg-[#d4d4d8] disabled:cursor-not-allowed disabled:opacity-40"
              >
                Proceed to Studio Checkout
              </button>
            </>
          )}

          {step === 'checkout' && (
            <button
              type="submit"
              form="studio-checkout-form"
              disabled={submitting}
              className="flex min-h-[44px] w-full items-center justify-center bg-[#f5f5f4] px-5 py-3 text-center text-xs font-semibold tracking-[0.14em] text-[#050505] uppercase transition-colors hover:bg-[#d4d4d8] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? 'Submitting Order...' : 'Confirm NYKTERIA Order'}
            </button>
          )}

          {step === 'confirmation' && (
            <button
              type="button"
              onClick={handleClose}
              className="flex min-h-[44px] w-full items-center justify-center border border-white/25 bg-transparent px-5 py-3 text-center text-xs font-semibold tracking-[0.14em] text-[#f5f5f4] uppercase transition-colors hover:border-[#f5f5f4]"
            >
              Return to Storefront
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
