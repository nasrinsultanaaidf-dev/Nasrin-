import { Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { type CartItem, formatBdt, toBengaliDigits } from '../data/spices';

interface CartDrawerProps {
  isOpen: boolean;
  items: CartItem[];
  onClose: () => void;
  onUpdateQuantity: (productId: string, weight: CartItem['weight'], delta: number) => void;
  onRemoveItem: (productId: string, weight: CartItem['weight']) => void;
  onProceedToCheckout: () => void;
}

export function CartDrawer({
  isOpen,
  items,
  onClose,
  onUpdateQuantity,
  onRemoveItem,
  onProceedToCheckout,
}: CartDrawerProps) {
  if (!isOpen) return null;

  const subtotal = items.reduce(
    (sum, item) => sum + item.unitPrice * item.quantity,
    0,
  );
  const totalCount = items.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cart-drawer-title"
    >
      <div
        className="fixed inset-0 bg-black/40 backdrop-blur-[2px] transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative w-full max-w-md bg-surface-container-lowest h-full shadow-2xl flex flex-col z-10 border-l border-outline-variant/40">
        <div className="px-6 py-4 border-b border-outline-variant/40 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 text-primary" aria-hidden="true" />
            <h2 id="cart-drawer-title" className="text-lg font-bold text-on-surface">
              আপনার বাজারের ব্যাগ ({toBengaliDigits(totalCount)})
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="কার্ট বন্ধ করুন"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-on-surface-variant hover:bg-surface-container-low hover:text-on-surface transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          {items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center gap-3 py-12">
              <div className="w-14 h-14 rounded-full bg-surface-container-low flex items-center justify-center text-on-surface-variant">
                <ShoppingBag className="w-6 h-6" aria-hidden="true" />
              </div>
              <p className="text-base font-bold text-on-surface">
                আপনার কার্ট এখনো খালি
              </p>
              <p className="text-sm text-on-surface-variant max-w-xs">
                পছন্দের খাঁটি মসলা বেছে নিয়ে কার্টে যোগ করুন অথবা সরাসরি অর্ডার ফর্ম পূরণ করুন।
              </p>
              <a
                href="#spices"
                onClick={onClose}
                className="mt-2 px-5 py-2.5 rounded-lg bg-primary text-on-primary hover:bg-primary-container text-sm font-semibold transition-colors"
              >
                মসলা দেখুন
              </a>
            </div>
          ) : (
            <ul className="flex flex-col divide-y divide-outline-variant/30">
              {items.map((item) => (
                <li
                  key={`${item.productId}-${item.weight}`}
                  className="py-4 flex items-center gap-4"
                >
                  <img
                    src={item.image}
                    alt={item.nameBn}
                    referrerPolicy="no-referrer"
                    className="w-16 h-16 rounded-lg object-cover bg-surface-container shrink-0"
                  />

                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold text-on-surface truncate">
                      {item.nameBn}
                    </p>
                    <p className="text-xs text-on-surface-variant">
                      {item.weightLabel} · {formatBdt(item.unitPrice)}
                    </p>

                    <div className="mt-2 flex items-center gap-2">
                      <div className="inline-flex items-center border border-outline-variant/50 rounded-lg bg-surface-container-low">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateQuantity(item.productId, item.weight, -1)
                          }
                          aria-label="পরিমাণ কমান"
                          className="w-7 h-7 flex items-center justify-center text-on-surface hover:bg-surface-container rounded-l-lg cursor-pointer"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="px-2.5 text-xs font-bold tabular-nums">
                          {toBengaliDigits(item.quantity)}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateQuantity(item.productId, item.weight, 1)
                          }
                          aria-label="পরিমাণ বাড়ান"
                          className="w-7 h-7 flex items-center justify-center text-on-surface hover:bg-surface-container rounded-r-lg cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <button
                        type="button"
                        onClick={() => onRemoveItem(item.productId, item.weight)}
                        aria-label={`${item.nameBn} সরান`}
                        className="p-1.5 text-on-surface-variant hover:text-secondary transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <p className="text-sm font-bold text-primary tabular-nums">
                      {formatBdt(item.unitPrice * item.quantity)}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {items.length > 0 && (
          <div className="px-6 py-5 border-t border-outline-variant/40 bg-surface-container-low flex flex-col gap-3">
            <div className="flex items-center justify-between text-sm">
              <span className="text-on-surface-variant">মোট পণ্যের মূল্য</span>
              <span className="text-lg font-bold text-on-surface tabular-nums">
                {formatBdt(subtotal)}
              </span>
            </div>
            <p className="text-xs text-tertiary font-medium">
              {subtotal >= 1000
                ? 'অভিনন্দন! আপনার অর্ডারে ফ্রি হোম ডেলিভারি প্রযোজ্য।'
                : `আরও ${formatBdt(1000 - subtotal)} এর মসলা নিলে ফ্রি ডেলিভারি পাবেন।`}
            </p>
            <button
              type="button"
              onClick={onProceedToCheckout}
              className="w-full py-3 px-4 rounded-lg bg-primary text-on-primary hover:bg-primary-container font-bold text-sm transition-colors cursor-pointer shadow-sm"
            >
              অর্ডার সম্পন্ন করুন
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
