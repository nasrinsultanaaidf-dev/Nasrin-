import { useState } from 'react';
import { BadgeCheck, Sprout, Store, Truck } from 'lucide-react';
import { HERO_IMAGE } from '../data/spices';

export function HeroSection() {
  const [imageError, setImageError] = useState(false);

  return (
    <section id="home" className="pt-10 pb-16 lg:pt-16 lg:pb-24 bg-surface-container-low">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center items-start gap-5">
            <p className="inline-flex items-center gap-2 text-sm font-semibold text-tertiary">
              <BadgeCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>১০০% প্রাকৃতিক ও পাটায় পেষা মসলা</span>
            </p>

            <h1 className="text-4xl sm:text-5xl lg:text-[52px] font-bold leading-[1.15] tracking-tight text-on-surface max-w-xl">
              খাঁটি ও প্রাকৃতিক মসলার আসল স্বাদ
            </h1>

            <p className="text-base sm:text-lg leading-relaxed text-on-surface-variant max-w-xl">
              সরাসরি বাংলাদেশের কৃষকদের বাগান থেকে সংগৃহীত, রোদে শুকানো এবং ঐতিহ্যবাহী পাটায় পেষা ১০০% ভেজালমুক্ত খাঁটি মসলা। আপনার প্রতিদিনের রান্নায় আনুন ঘরোয়া স্বাদ ও সতেজ সুবাস।
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1 w-full sm:w-auto">
              <a
                href="#spices"
                className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-6 py-3 rounded-lg bg-primary text-on-primary hover:bg-primary-container font-semibold text-sm sm:text-base shadow-sm transition-colors duration-150 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <Store className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>মসলা দেখুন</span>
              </a>
              <a
                href="#order"
                className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-6 py-3 rounded-lg bg-surface-container-lowest text-on-surface border border-outline-variant/60 hover:bg-primary-fixed/40 font-semibold text-sm sm:text-base transition-colors duration-150 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <Truck className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>অর্ডার করুন</span>
              </a>
            </div>

            <dl className="grid grid-cols-3 gap-4 sm:gap-8 w-full pt-4 mt-2 border-t border-outline-variant/40">
              <div className="flex flex-col">
                <dt className="text-xs sm:text-sm text-on-surface-variant order-2">সন্তুষ্ট পরিবার</dt>
                <dd className="text-xl sm:text-2xl font-bold text-primary tabular-nums order-1">৫,০০০+</dd>
              </div>
              <div className="flex flex-col">
                <dt className="text-xs sm:text-sm text-on-surface-variant order-2">কেমিক্যাল ও রঙমুক্ত</dt>
                <dd className="text-xl sm:text-2xl font-bold text-primary tabular-nums order-1">১০০%</dd>
              </div>
              <div className="flex flex-col">
                <dt className="text-xs sm:text-sm text-on-surface-variant order-2">দ্রুত হোম ডেলিভারি</dt>
                <dd className="text-xl sm:text-2xl font-bold text-primary tabular-nums order-1">৪৮ ঘণ্টা</dd>
              </div>
            </dl>
          </div>

          <div className="lg:col-span-6 flex">
            <div className="relative rounded-xl overflow-hidden shadow-md bg-surface-container-highest aspect-[4/3] lg:aspect-auto w-full lg:h-full min-h-[280px]">
              {!imageError ? (
                <img
                  src={HERO_IMAGE}
                  alt="পিতল ও মাটির বাটিতে হলুদ, মরিচ, ধনিয়া, জিরা, গোলমরিচ ও গরম মসলা"
                  referrerPolicy="no-referrer"
                  onError={() => setImageError(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full bg-gradient-to-br from-amber-100 via-orange-50 to-stone-200 flex flex-col items-center justify-center p-8 text-center">
                  <Sprout className="w-12 h-12 text-primary mb-3" aria-hidden="true" />
                  <p className="text-lg font-bold text-on-surface">খাঁটি মসলা সংগ্রহ</p>
                  <p className="text-sm text-on-surface-variant">হলুদ, মরিচ, ধনিয়া, জিরা ও শাহী গরম মসলা</p>
                </div>
              )}

              <div
                className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent pointer-events-none"
                aria-hidden="true"
              />

              <div className="absolute bottom-4 left-4 right-4 bg-surface-container-lowest/95 backdrop-blur-md p-4 rounded-lg shadow-sm border border-outline-variant/30 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-lg bg-tertiary-fixed text-on-tertiary-fixed flex items-center justify-center shrink-0">
                    <Sprout className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-on-surface truncate">সতেজ ফসল সংগ্রহ</p>
                    <p className="text-xs text-on-surface-variant truncate">
                      বগুড়া, পাবনা ও পার্বত্য চট্টগ্রাম · তাজা স্টক
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
