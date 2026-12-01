import { ReceiptText, Truck, X } from 'lucide-react';
import { type OrderRecord, toBengaliDigits } from '../data/spices';

export interface ShippedAlertItem {
  id: string;
  order: OrderRecord;
  sentBrowserNotification: boolean;
}

interface ShippedAlertBannerProps {
  alerts: ShippedAlertItem[];
  onDismiss: (id: string) => void;
  onViewReceipt: (order: OrderRecord) => void;
}

export function ShippedAlertBanner({
  alerts,
  onDismiss,
  onViewReceipt,
}: ShippedAlertBannerProps) {
  if (alerts.length === 0) return null;

  return (
    <div
      className="fixed top-20 right-4 sm:right-6 z-50 w-[calc(100vw-2rem)] max-w-sm flex flex-col gap-3 no-print"
      aria-label="অর্ডার শিপমেন্ট নোটিফিকেশন"
    >
      {alerts.map((alert) => {
        const { order } = alert;
        const totalUnits = order.items.reduce(
          (sum, item) => sum + item.quantity,
          0,
        );
        const receiptCode = order.receiptNumber ?? order.orderId;

        return (
          <div
            key={alert.id}
            role="alert"
            aria-live="assertive"
            className="bg-surface-container-lowest rounded-xl shadow-xl border border-primary/40 overflow-hidden"
          >
            <div className="px-4 py-3 bg-primary-fixed/40 border-b border-outline-variant/40 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-primary font-bold text-sm">
                <Truck className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>অর্ডার পাঠানো হয়েছে (Shipped)</span>
              </div>

              <button
                type="button"
                onClick={() => onDismiss(alert.id)}
                aria-label="নোটিফিকেশন বন্ধ করুন"
                className="w-7 h-7 rounded-md flex items-center justify-center text-on-surface-variant hover:bg-surface-container hover:text-on-surface transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 flex flex-col gap-3">
              <div className="text-sm text-on-surface">
                <p className="font-bold">
                  অর্ডার #{order.orderId} এখন ডেলিভারির পথে!
                </p>
                <p className="text-xs text-on-surface-variant mt-1 leading-relaxed">
                  {order.customerName}, আপনার {toBengaliDigits(totalUnits)}টি
                  মসলা কুরিয়ারে হস্তান্তর করা হয়েছে। রিসিট নম্বর:{' '}
                  <span className="font-semibold text-on-surface tabular-nums">
                    {receiptCode}
                  </span>
                </p>
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    onViewReceipt(order);
                    onDismiss(alert.id);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary text-on-primary hover:bg-primary-container text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
                >
                  <ReceiptText className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>মানি রিসিট দেখুন</span>
                </button>

                <button
                  type="button"
                  onClick={() => onDismiss(alert.id)}
                  className="text-xs font-semibold text-on-surface-variant hover:text-on-surface px-2 py-1.5 cursor-pointer"
                >
                  ঠিক আছে
                </button>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
