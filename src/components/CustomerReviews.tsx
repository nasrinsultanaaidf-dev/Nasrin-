import { Star } from 'lucide-react';
import { CUSTOMER_REVIEWS } from '../data/spices';

export function CustomerReviews() {
  return (
    <section id="reviews" className="py-16 lg:py-24 bg-surface">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-12">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
          <div>
            <span className="text-xs font-bold text-primary tracking-wide">
              সন্তুষ্ট ক্রেতাদের মতামত
            </span>
            <h2 className="text-3xl lg:text-4xl font-bold text-on-surface mt-1.5">
              গ্রাহকদের ভালোবাসা
            </h2>
          </div>

          <div className="flex items-center gap-2 text-primary">
            <div className="flex items-center gap-0.5" aria-label="৫ এর মধ্যে ৪.৯ রেটিং">
              {Array.from({ length: 5 }).map((_, idx) => (
                <Star
                  key={idx}
                  className="w-4 h-4 fill-primary text-primary"
                  aria-hidden="true"
                />
              ))}
            </div>
            <span className="text-sm font-semibold text-on-surface tabular-nums">
              ৪.৯ / ৫ (১,২০০+ রিভিউ)
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {CUSTOMER_REVIEWS.map((review) => (
            <article
              key={review.id}
              className="bg-surface-container-low p-6 rounded-xl border border-outline-variant/30 flex flex-col justify-between gap-5"
            >
              <div className="flex flex-col gap-3">
                <div className="flex items-center gap-0.5 text-primary" aria-hidden="true">
                  {Array.from({ length: 5 }).map((_, idx) => (
                    <Star
                      key={idx}
                      className="w-4 h-4 fill-primary text-primary"
                    />
                  ))}
                </div>
                <p className="text-sm sm:text-base text-on-surface leading-relaxed">
                  &ldquo;{review.quote}&rdquo;
                </p>
              </div>

              <div className="flex items-center gap-3 pt-2 border-t border-outline-variant/30">
                <div
                  className={`w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold shrink-0 ${review.tone}`}
                  aria-hidden="true"
                >
                  {review.initial}
                </div>
                <div>
                  <p className="text-sm font-bold text-on-surface">{review.name}</p>
                  <p className="text-xs text-on-surface-variant">{review.location}</p>
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
