import { useState } from 'react';
import { Check, Mail, MapPin, MessageCircle, Phone, Share2 } from 'lucide-react';

export function Footer() {
  const [copied, setCopied] = useState(false);

  const handleShare = async () => {
    const shareUrl = window.location.href;
    try {
      if (navigator.clipboard) {
        await navigator.clipboard.writeText(shareUrl);
      }
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <footer className="w-full bg-surface-container-low border-t border-outline-variant/40 py-12">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-12 flex flex-col md:flex-row items-center justify-between gap-6">
        <div className="flex flex-col items-center md:items-start gap-1 text-center md:text-left">
          <span className="text-lg font-bold text-primary">
            খাঁটি মসলা (Khati Mosla)
          </span>
          <p className="text-xs sm:text-sm text-on-surface-variant">
            বাংলার ঐতিহ্যবাহী খাঁটি ও সতেজ মসলার বিশ্বস্ত ঠিকানা।
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-6 text-sm text-on-surface-variant">
          <a
            href="tel:+8801700000000"
            className="flex items-center gap-1.5 hover:text-on-surface transition-colors"
          >
            <Phone className="w-4 h-4 text-primary" aria-hidden="true" />
            <span className="tabular-nums">+৮৮০ ১৭০০-০০০০০০</span>
          </a>
          <a
            href="mailto:hello@khatimosla.com"
            className="flex items-center gap-1.5 hover:text-on-surface transition-colors"
          >
            <Mail className="w-4 h-4 text-primary" aria-hidden="true" />
            <span>hello@khatimosla.com</span>
          </a>
          <span className="flex items-center gap-1.5">
            <MapPin className="w-4 h-4 text-primary" aria-hidden="true" />
            <span>ঢাকা, বাংলাদেশ</span>
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleShare}
            aria-label="ওয়েবসাইট লিংক শেয়ার করুন"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-surface-container hover:bg-surface-container-high text-xs font-semibold text-on-surface-variant hover:text-on-surface transition-colors cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-tertiary" />
                <span>লিংক কপি হয়েছে</span>
              </>
            ) : (
              <>
                <Share2 className="w-3.5 h-3.5" />
                <span>শেয়ার করুন</span>
              </>
            )}
          </button>

          <a
            href="#order"
            aria-label="অর্ডার সাপোর্ট"
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-surface-container hover:bg-surface-container-high text-xs font-semibold text-on-surface-variant hover:text-on-surface transition-colors"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            <span>সহায়তা</span>
          </a>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-12 mt-8 pt-6 border-t border-outline-variant/30 text-center text-xs text-on-surface-variant">
        © ২০২৬ খাঁটি মসলা (Khati Mosla)। সর্বস্বত্ব সংরক্ষিত।
      </div>
    </footer>
  );
}
