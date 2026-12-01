import { PackageCheck, ShieldCheck, Sprout, Truck } from 'lucide-react';
import { WHY_CHOOSE_US } from '../data/spices';

const ICON_MAP = {
  shield: ShieldCheck,
  sprout: Sprout,
  package: PackageCheck,
  truck: Truck,
};

export function WhyChooseUs() {
  return (
    <section id="why-us" className="py-16 lg:py-24 bg-surface-container-low">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-12">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <span className="text-xs font-bold text-primary tracking-wide">
            আমাদের প্রতিশ্রুতি
          </span>
          <h2 className="text-3xl lg:text-4xl font-bold text-on-surface mt-1.5">
            কেন আমাদের মসলা সেরা?
          </h2>
          <p className="text-sm sm:text-base text-on-surface-variant mt-2.5 leading-relaxed">
            বাংলার ঐতিহ্য ও আধুনিক স্বাস্থ্যবিধির সমন্বয়ে আমরা পৌঁছে দিচ্ছি শতভাগ বিশুদ্ধ মসলা।
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 lg:gap-6">
          {WHY_CHOOSE_US.map((item) => {
            const Icon = ICON_MAP[item.icon];
            return (
              <div
                key={item.id}
                className="bg-surface-container-lowest p-6 rounded-xl border border-outline-variant/40 flex flex-col items-start gap-4"
              >
                <div
                  className={`w-11 h-11 rounded-lg flex items-center justify-center ${item.tone}`}
                >
                  <Icon className="w-6 h-6" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-on-surface">{item.title}</h3>
                  <p className="text-sm text-on-surface-variant mt-1.5 leading-relaxed">
                    {item.description}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
