import { ShoppingBag } from 'lucide-react';
import { toBengaliDigits } from '../data/spices';

interface NavbarProps {
  activeSection: string;
  cartCount: number;
  onOpenCart: () => void;
}

const NAV_LINKS = [
  { id: 'home', label: 'হোম', href: '#home' },
  { id: 'spices', label: 'আমাদের মসলা', href: '#spices' },
  { id: 'order', label: 'অর্ডার করুন', href: '#order' },
  { id: 'receipt-check', label: 'রিসিট চেক', href: '#receipt-check' },
  { id: 'order-history', label: 'অর্ডার ইতিহাস', href: '#order-history' },
];

export function Navbar({ activeSection, cartCount, onOpenCart }: NavbarProps) {
  return (
    <header className="fixed top-0 inset-x-0 z-40 h-16 bg-surface/90 backdrop-blur-md border-b border-outline-variant/40">
      <div className="h-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-12 flex items-center justify-between gap-8">
        <a
          href="#home"
          className="text-xl font-bold tracking-tight text-primary whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary rounded"
        >
          খাঁটি মসলা
        </a>

        <nav className="hidden md:flex items-center gap-8" aria-label="প্রধান নেভিগেশন">
          {NAV_LINKS.map((link) => {
            const isActive = activeSection === link.id;
            return (
              <a
                key={link.id}
                href={link.href}
                aria-current={isActive ? 'page' : undefined}
                className={`text-sm font-semibold whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary ${
                  isActive
                    ? 'text-primary border-primary'
                    : 'text-on-surface-variant border-transparent hover:text-on-surface hover:border-outline-variant'
                }`}
              >
                {link.label}
              </a>
            );
          })}
        </nav>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onOpenCart}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-on-primary hover:bg-primary-container transition-colors duration-150 text-sm font-semibold whitespace-nowrap shrink-0 shadow-sm cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <ShoppingBag className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>কার্ট</span>
            <span className="tabular-nums font-bold">({toBengaliDigits(cartCount)})</span>
          </button>
        </div>
      </div>
    </header>
  );
}
