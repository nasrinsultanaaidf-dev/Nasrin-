import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Loader2,
  ReceiptText,
  RotateCcw,
  Search,
  ShieldCheck,
} from 'lucide-react';
import {
  type OrderRecord,
  formatBdt,
  toBengaliDigits,
} from '../data/spices';

interface ReceiptLookupSectionProps {
  recentOrders: OrderRecord[];
  onLookupReceipts: (query: string) => Promise<OrderRecord[]>;
  onOpenReceipt: (order: OrderRecord) => void;
  onReorderNow: (order: OrderRecord) => void;
}

export function ReceiptLookupSection({
  recentOrders,
  onLookupReceipts,
  onOpenReceipt,
  onReorderNow,
}: ReceiptLookupSectionProps) {
  const [query, setQuery] = useState('');
  const [isSearching, setIsSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [results, setResults] = useState<OrderRecord[]>([]);

  const performLookup = async (searchValue: string) => {
    const trimmed = searchValue.trim();
    setErrorMessage('');

    if (trimmed.length < 3) {
      setErrorMessage(
        'অনুগ্রহ করে রিসিট নম্বর (যেমন: MR-2026-1041), অর্ডার নম্বর (KM-1041) অথবা মোবাইল নম্বর লিখুন।',
      );
      setResults([]);
      setHasSearched(false);
      return;
    }

    setIsSearching(true);
    setHasSearched(true);

    try {
      const matched = await onLookupReceipts(trimmed);
      setResults(matched);
    } catch (err) {
      const message =
        err instanceof Error && err.message && !err.message.startsWith('{')
          ? err.message
          : 'মানি রিসিট যাচাই করতে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।';
      setErrorMessage(message);
      setResults([]);
    } finally {
      setIsSearching(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void performLookup(query);
  };

  const latestReceiptCode =
    recentOrders[0]?.receiptNumber ?? recentOrders[0]?.orderId ?? null;

  return (
    <section
      id="receipt-check"
      aria-labelledby="receipt-check-heading"
      className="py-16 lg:py-20 bg-surface border-b border-outline-variant/30"
    >
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-12">
        <div className="bg-surface-container-low rounded-xl border border-outline-variant/40 p-6 sm:p-8">
          <div className="flex flex-col gap-1.5 mb-6">
            <span className="text-xs font-bold text-primary tracking-wide">
              অনলাইন ভেরিফিকেশন
            </span>
            <h2
              id="receipt-check-heading"
              className="text-2xl sm:text-3xl font-bold text-on-surface"
            >
              মানি রিসিট চেক করুন
            </h2>
            <p className="text-sm sm:text-base text-on-surface-variant">
              আপনার রিসিট নম্বর, অর্ডার নম্বর অথবা মোবাইল নম্বর দিয়ে সার্ভার থেকে অফিসিয়াল মানি রিসিট যাচাই ও প্রিন্ট করুন।
            </p>
          </div>

          <form
            onSubmit={handleSubmit}
            className="flex flex-col sm:flex-row gap-3"
            noValidate
          >
            <div className="relative flex-1">
              <Search
                className="w-4 h-4 text-on-surface-variant absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="যেমন: MR-2026-1041, KM-1041 বা ০১৭০০-০০০০০০"
                aria-label="রিসিট নম্বর, অর্ডার নম্বর বা মোবাইল নম্বর"
                className="w-full pl-10 pr-4 py-3 rounded-lg bg-surface-container-lowest border border-outline-variant/60 text-on-surface text-sm sm:text-base focus:outline-none focus:border-primary"
              />
            </div>

            <button
              type="submit"
              disabled={isSearching}
              className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-lg bg-primary text-on-primary hover:bg-primary-container disabled:opacity-60 font-semibold text-sm sm:text-base transition-colors shadow-xs whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isSearching ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                  <span>যাচাই হচ্ছে...</span>
                </>
              ) : (
                <>
                  <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>রিসিট চেক করুন</span>
                </>
              )}
            </button>
          </form>

          {latestReceiptCode && (
            <p className="mt-3 text-xs text-on-surface-variant">
              সর্বশেষ রিসিট পরীক্ষা করতে ক্লিক করুন:{' '}
              <button
                type="button"
                onClick={() => {
                  setQuery(latestReceiptCode);
                  void performLookup(latestReceiptCode);
                }}
                className="font-bold text-primary hover:underline cursor-pointer tabular-nums"
              >
                {latestReceiptCode}
              </button>
            </p>
          )}

          {errorMessage && (
            <div
              role="alert"
              className="mt-4 p-3.5 rounded-lg bg-secondary-fixed/50 border border-secondary/30 text-sm text-secondary font-medium flex items-center gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{errorMessage}</span>
            </div>
          )}

          {hasSearched && !isSearching && !errorMessage && results.length === 0 && (
            <div className="mt-5 p-5 rounded-lg bg-surface-container-lowest border border-outline-variant/40 text-center">
              <p className="text-sm font-bold text-on-surface">
                এই নম্বরে কোনো মানি রিসিট পাওয়া যায়নি
              </p>
              <p className="text-xs text-on-surface-variant mt-1">
                অনুগ্রহ করে রিসিট নম্বর, অর্ডার নম্বর অথবা অর্ডারে ব্যবহৃত মোবাইল নম্বরটি সঠিকভাবে লিখে আবার চেষ্টা করুন।
              </p>
            </div>
          )}

          {results.length > 0 && (
            <div className="mt-5 flex flex-col gap-3">
              <p className="text-xs font-bold text-tertiary flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>
                  সার্ভার থেকে {toBengaliDigits(results.length)}টি যাচাইকৃত মানি রিসিট পাওয়া গেছে
                </span>
              </p>

              {results.map((receipt) => {
                const isPaid =
                  receipt.paymentStatus === 'paid' ||
                  receipt.paymentMethod !== 'cod';
                return (
                  <div
                    key={receipt.orderId}
                    className="bg-surface-container-lowest rounded-lg border border-outline-variant/50 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="flex flex-col gap-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
                        <span className="font-bold text-on-surface tabular-nums">
                          {receipt.receiptNumber ?? receipt.orderId}
                        </span>
                        <span className="text-outline-variant" aria-hidden="true">
                          ·
                        </span>
                        <span className="text-xs font-semibold text-on-surface-variant tabular-nums">
                          অর্ডার #{receipt.orderId}
                        </span>
                        <span className="text-outline-variant" aria-hidden="true">
                          ·
                        </span>
                        <span
                          className={`text-xs font-bold ${
                            isPaid ? 'text-tertiary' : 'text-primary'
                          }`}
                        >
                          {isPaid ? 'পরিশোধিত' : 'ক্যাশ অন ডেলিভারি'}
                        </span>
                      </div>

                      <p className="text-xs text-on-surface-variant truncate">
                        {receipt.customerName} ({receipt.phone}) · {receipt.createdAt}
                      </p>

                      <p className="text-sm font-bold text-primary tabular-nums mt-0.5">
                        মোট: {formatBdt(receipt.total)} ({toBengaliDigits(receipt.items.reduce((s, i) => s + i.quantity, 0))}টি পণ্য)
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onOpenReceipt(receipt)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-primary text-on-primary hover:bg-primary-container text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <ReceiptText className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>মানি রিসিট দেখুন</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onReorderNow(receipt)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-surface-container-low text-on-surface border border-outline-variant/50 hover:bg-surface-container text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <RotateCcw className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>পুনরায় অর্ডার</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
