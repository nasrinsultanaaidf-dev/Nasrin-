import { useState } from 'react';
import { Check, ShoppingBag, Sprout } from 'lucide-react';
import {
  SPICE_PRODUCTS,
  type SpiceProduct,
  type SpiceWeight,
  formatBdt,
} from '../data/spices';

interface SpiceCatalogProps {
  onAddToCart: (product: SpiceProduct, weight: SpiceWeight) => void;
}

type FilterTab = 'all' | 'daily' | 'special';

export function SpiceCatalog({ onAddToCart }: SpiceCatalogProps) {
  const [filter, setFilter] = useState<FilterTab>('all');
  const [selectedWeights, setSelectedWeights] = useState<Record<string, SpiceWeight>>({});
  const [recentlyAddedId, setRecentlyAddedId] = useState<string | null>(null);
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});

  const dailySpices = SPICE_PRODUCTS.filter((p) => p.category === 'daily');
  const specialSpices = SPICE_PRODUCTS.filter((p) => p.category === 'special');

  const visibleSpices =
    filter === 'daily'
      ? dailySpices
      : filter === 'special'
        ? specialSpices
        : dailySpices;

  const getActiveWeight = (product: SpiceProduct): SpiceWeight => {
    if (product.isCombo) return 'combo';
    return selectedWeights[product.id] ?? '200g';
  };

  const getPrice = (product: SpiceProduct, weight: SpiceWeight): number => {
    if (weight === '500g' && product.price500) return product.price500;
    return product.price200;
  };

  const handleWeightChange = (productId: string, weight: SpiceWeight) => {
    setSelectedWeights((prev) => ({ ...prev, [productId]: weight }));
  };

  const handleAdd = (product: SpiceProduct) => {
    const weight = getActiveWeight(product);
    onAddToCart(product, weight);
    setRecentlyAddedId(product.id);
    window.setTimeout(() => {
      setRecentlyAddedId((curr) => (curr === product.id ? null : curr));
    }, 1200);
  };

  const renderCard = (product: SpiceProduct) => {
    const activeWeight = getActiveWeight(product);
    const activePrice = getPrice(product, activeWeight);
    const isAdded = recentlyAddedId === product.id;
    const isBroken = brokenImages[product.id];

    return (
      <article
        key={product.id}
        className="flex flex-col bg-surface-container-lowest rounded-xl overflow-hidden border border-outline-variant/40 transition-transform duration-200 hover:-translate-y-0.5 hover:shadow-md"
      >
        <div className="relative aspect-[4/3] overflow-hidden bg-surface-container">
          {!isBroken ? (
            <img
              src={product.image}
              alt={product.imageAlt}
              referrerPolicy="no-referrer"
              onError={() =>
                setBrokenImages((prev) => ({ ...prev, [product.id]: true }))
              }
              className="w-full h-full object-cover transition-transform duration-500 hover:scale-105"
            />
          ) : (
            <div
              className={`w-full h-full bg-gradient-to-br ${product.accentBg} flex flex-col items-center justify-center p-6 text-center`}
            >
              <Sprout className="w-8 h-8 text-primary mb-2" aria-hidden="true" />
              <span className="text-sm font-bold text-on-surface">{product.nameBn}</span>
            </div>
          )}
        </div>

        <div className="p-5 flex flex-col flex-1 justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-primary mb-1">
              {product.origin} · তাজা স্টক
            </p>
            <h3 className="text-lg font-bold text-on-surface">{product.nameBn}</h3>
            <p className="text-sm text-on-surface-variant mt-1 leading-relaxed">
              {product.description}
            </p>
          </div>

          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              {product.isCombo ? (
                <span className="text-xs font-semibold text-on-surface-variant bg-surface-container-low px-2.5 py-1.5 rounded-lg">
                  ৬টি × ২০০ গ্রাম
                </span>
              ) : (
                <div
                  className="inline-flex items-center gap-1 bg-surface-container-low p-1 rounded-lg"
                  role="group"
                  aria-label={`${product.nameBn} ওজন নির্বাচন`}
                >
                  <button
                    type="button"
                    onClick={() => handleWeightChange(product.id, '200g')}
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold whitespace-nowrap transition-colors duration-150 cursor-pointer ${
                      activeWeight === '200g'
                        ? 'bg-primary text-on-primary shadow-xs'
                        : 'text-on-surface-variant hover:text-on-surface'
                    }`}
                  >
                    ২০০ গ্রাম
                  </button>
                  <button
                    type="button"
                    onClick={() => handleWeightChange(product.id, '500g')}
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold whitespace-nowrap transition-colors duration-150 cursor-pointer ${
                      activeWeight === '500g'
                        ? 'bg-primary text-on-primary shadow-xs'
                        : 'text-on-surface-variant hover:text-on-surface'
                    }`}
                  >
                    ৫০০ গ্রাম
                  </button>
                </div>
              )}

              <span className="text-xl font-bold text-primary tabular-nums">
                {formatBdt(activePrice)}
              </span>
            </div>

            <button
              type="button"
              onClick={() => handleAdd(product)}
              className={`w-full py-2.5 px-4 rounded-lg font-semibold text-sm flex items-center justify-center gap-2 transition-colors duration-150 whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                isAdded
                  ? 'bg-tertiary text-on-tertiary'
                  : 'bg-primary text-on-primary hover:bg-primary-container'
              }`}
            >
              {isAdded ? (
                <>
                  <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>কার্টে যোগ হয়েছে</span>
                </>
              ) : (
                <>
                  <ShoppingBag className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>কার্টে যোগ করুন</span>
                </>
              )}
            </button>
          </div>
        </div>
      </article>
    );
  };

  return (
    <section id="spices" className="py-16 lg:py-24 bg-surface">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-12">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-10">
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-bold text-primary tracking-wide">
              বাছাইকৃত খাঁটি সংগ্রহ
            </span>
            <h2 className="text-3xl lg:text-4xl font-bold text-on-surface">
              আমাদের খাঁটি মসলাসমূহ
            </h2>
            <p className="text-sm sm:text-base text-on-surface-variant max-w-xl mt-1">
              প্রতিটি মসলা নিজস্ব তত্ত্বাবধানে পরিষ্কার করে, রোদে শুকিয়ে এবং স্বাস্থ্যসম্মত উপায়ে গুঁড়া করা হয়।
            </p>
          </div>

          <div
            className="inline-flex items-center gap-1 p-1 bg-surface-container rounded-lg self-start lg:self-auto"
            role="tablist"
            aria-label="মসলার ক্যাটাগরি"
          >
            <button
              type="button"
              role="tab"
              aria-selected={filter === 'all'}
              onClick={() => setFilter('all')}
              className={`px-3.5 py-2 rounded-md text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors duration-150 cursor-pointer ${
                filter === 'all'
                  ? 'bg-surface-container-lowest text-on-surface shadow-xs'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              সব মসলা
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={filter === 'daily'}
              onClick={() => setFilter('daily')}
              className={`px-3.5 py-2 rounded-md text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors duration-150 cursor-pointer ${
                filter === 'daily'
                  ? 'bg-surface-container-lowest text-on-surface shadow-xs'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              প্রতিদিনের মসলা
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={filter === 'special'}
              onClick={() => setFilter('special')}
              className={`px-3.5 py-2 rounded-md text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors duration-150 cursor-pointer ${
                filter === 'special'
                  ? 'bg-surface-container-lowest text-on-surface shadow-xs'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              স্পেশাল ও কম্বো
            </button>
          </div>
        </div>

        <div
          className={`grid grid-cols-1 sm:grid-cols-2 gap-6 ${
            filter === 'special' ? 'lg:grid-cols-3' : 'lg:grid-cols-4'
          }`}
        >
          {visibleSpices.map(renderCard)}
        </div>

        {filter === 'all' && (
          <div className="mt-12 pt-10 border-t border-outline-variant/40">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 mb-6">
              <div>
                <h3 className="text-xl sm:text-2xl font-bold text-on-surface">
                  স্পেশাল ব্লেন্ড ও ফ্যামিলি কম্বো প্যাক
                </h3>
                <p className="text-sm text-on-surface-variant">
                  উৎসবের রান্না ও পুরো মাসের পরিবারের জন্য সাশ্রয়ী প্যাকেজ।
                </p>
              </div>
              <span className="text-xs font-semibold text-tertiary">
                ৳১,০০০+ অর্ডারে ফ্রি হোম ডেলিভারি
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {specialSpices.map(renderCard)}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
