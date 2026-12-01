import { useEffect, useRef } from 'react';
import {
  CheckCircle2,
  Download,
  Printer,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  type OrderRecord,
  type OrderStatus,
  formatBdt,
  toBengaliDigits,
} from '../data/spices';

interface MoneyReceiptModalProps {
  receipt: OrderRecord | null;
  status: OrderStatus;
  autoPrintNonce?: number;
  onClose: () => void;
}

function getPaymentMethodBn(method: OrderRecord['paymentMethod']): string {
  if (method === 'bkash') return 'বিকাশ (bKash)';
  if (method === 'nagad') return 'নগদ (Nagad)';
  return 'ক্যাশ অন ডেলিভারি (COD)';
}

function getStatusBn(status: OrderStatus): string {
  if (status === 'delivered') return 'ডেলিভারি সম্পন্ন';
  if (status === 'shipped') return 'পাঠানো হয়েছে';
  return 'অপেক্ষমাণ';
}

export function MoneyReceiptModal({
  receipt,
  status,
  autoPrintNonce = 0,
  onClose,
}: MoneyReceiptModalProps) {
  const lastPrintedNonceRef = useRef<number>(0);

  useEffect(() => {
    if (!receipt || !autoPrintNonce) return;
    if (lastPrintedNonceRef.current === autoPrintNonce) return;
    lastPrintedNonceRef.current = autoPrintNonce;

    let timerId: number | undefined;
    const rafId = window.requestAnimationFrame(() => {
      timerId = window.setTimeout(() => {
        window.print();
      }, 60);
    });

    return () => {
      window.cancelAnimationFrame(rafId);
      if (timerId !== undefined) {
        window.clearTimeout(timerId);
      }
    };
  }, [receipt, autoPrintNonce]);

  if (!receipt) return null;

  const receiptCode =
    receipt.receiptNumber ?? `MR-${receipt.orderId.replace(/^KM-/, '')}`;
  const isPaid =
    receipt.paymentStatus === 'paid' || receipt.paymentMethod !== 'cod';

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadText = () => {
    const lines = [
      '========================================',
      '        খাঁটি মসলা (KHATI MOSLA)',
      '          অফিসিয়াল মানি রিসিট',
      '   ঢাকা, বাংলাদেশ | +৮৮০ ১৭০০-০০০০০০',
      '========================================',
      `রিসিট নম্বর : ${receiptCode}`,
      `অর্ডার নম্বর : #${receipt.orderId}`,
      `তারিখ ও সময় : ${receipt.createdAt}`,
      `অর্ডার স্ট্যাটাস : ${getStatusBn(status)}`,
      '----------------------------------------',
      `গ্রাহকের নাম : ${receipt.customerName}`,
      `মোবাইল নম্বর : ${receipt.phone}`,
      `ঠিকানা : ${receipt.address}`,
      ...(receipt.deliveryNotes
        ? [`ডেলিভারি নির্দেশনা : ${receipt.deliveryNotes}`]
        : []),
      `পেমেন্ট মাধ্যম : ${getPaymentMethodBn(receipt.paymentMethod)}`,
      `পেমেন্ট অবস্থা : ${isPaid ? 'পরিশোধিত (Paid)' : 'ডেলিভারিতে পরিশোধযোগ্য (COD)'}`,
      ...(receipt.transactionId
        ? [`ট্রানজেকশন আইডি : ${receipt.transactionId}`]
        : []),
      '----------------------------------------',
      'পণ্যের বিবরণ:',
      ...receipt.items.map(
        (item, idx) =>
          `${toBengaliDigits(idx + 1)}. ${item.nameBn} (${item.weightLabel}) × ${toBengaliDigits(item.quantity)} = ${formatBdt(item.unitPrice * item.quantity)}`,
      ),
      '----------------------------------------',
      `পণ্যের মোট মূল্য : ${formatBdt(receipt.subtotal)}`,
      `ডেলিভারি চার্জ : ${receipt.deliveryFee === 0 ? 'ফ্রি' : formatBdt(receipt.deliveryFee)}`,
      `সর্বমোট মূল্য : ${formatBdt(receipt.total)}`,
      '========================================',
      'ধন্যবাদ! খাঁটি মসলার সাথে থাকার জন্য।',
    ];

    const blob = new Blob([lines.join('\n')], {
      type: 'text/plain;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `KhatiMosla-Receipt-${receiptCode}.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="money-receipt-title"
    >
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-[2px] no-print"
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        id="printable-money-receipt"
        className="relative z-10 w-full max-w-xl bg-surface-container-lowest rounded-xl shadow-2xl border border-outline-variant/50 overflow-hidden my-auto"
      >
        {/* Top bar */}
        <div className="px-6 py-4 bg-surface-container-low border-b border-outline-variant/40 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-tertiary">
            <ShieldCheck className="w-5 h-5 shrink-0" aria-hidden="true" />
            <span className="text-sm font-bold">
              যাচাইকৃত অফিসিয়াল মানি রিসিট
            </span>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="রিসিট বন্ধ করুন"
            className="no-print w-8 h-8 rounded-lg flex items-center justify-center text-on-surface-variant hover:bg-surface-container hover:text-on-surface transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 sm:p-8 flex flex-col gap-6">
          {/* Merchant & Receipt Meta */}
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-outline-variant/40">
            <div>
              <h2
                id="money-receipt-title"
                className="text-2xl font-bold text-primary"
              >
                খাঁটি মসলা
              </h2>
              <p className="text-xs text-on-surface-variant mt-0.5">
                Khati Mosla · ঢাকা, বাংলাদেশ · +৮৮০ ১৭০০-০০০০০০
              </p>
            </div>

            <div className="sm:text-right flex flex-col gap-0.5 text-xs sm:text-sm">
              <p className="font-bold text-on-surface tabular-nums">
                রিসিট নং: {receiptCode}
              </p>
              <p className="text-on-surface-variant tabular-nums">
                অর্ডার নং: #{receipt.orderId}
              </p>
              <p className="text-on-surface-variant">{receipt.createdAt}</p>
            </div>
          </div>

          {/* Customer & Payment Details */}
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div className="flex flex-col gap-1">
              <dt className="text-xs font-semibold text-on-surface-variant">
                গ্রাহকের তথ্য
              </dt>
              <dd className="font-bold text-on-surface">
                {receipt.customerName}
              </dd>
              <dd className="text-xs text-on-surface-variant tabular-nums">
                {receipt.phone}
              </dd>
              <dd className="text-xs text-on-surface-variant leading-relaxed">
                {receipt.address} (
                {receipt.deliveryZone === 'outside'
                  ? 'ঢাকার বাইরে'
                  : 'ঢাকা শহর'}
                )
              </dd>
            </div>

            <div className="flex flex-col gap-1 sm:text-right">
              <dt className="text-xs font-semibold text-on-surface-variant">
                পেমেন্ট ও স্ট্যাটাস
              </dt>
              <dd className="font-bold text-on-surface">
                {getPaymentMethodBn(receipt.paymentMethod)}
              </dd>
              <dd
                className={`text-xs font-bold inline-flex sm:justify-end items-center gap-1 ${
                  isPaid ? 'text-tertiary' : 'text-primary'
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {isPaid ? 'পরিশোধিত (Paid)' : 'ডেলিভারিতে পরিশোধযোগ্য'}
                </span>
              </dd>
              {receipt.transactionId && (
                <dd className="text-xs text-on-surface-variant font-mono">
                  TrxID: {receipt.transactionId}
                </dd>
              )}
              <dd className="text-xs text-on-surface-variant">
                অর্ডার অবস্থা: <span className="font-semibold text-on-surface">{getStatusBn(status)}</span>
              </dd>
            </div>
          </dl>

          {receipt.deliveryNotes && (
            <div className="rounded-lg bg-surface-container-low border border-outline-variant/40 px-4 py-3 text-sm">
              <p className="text-xs font-semibold text-on-surface-variant mb-1">
                ডেলিভারি নির্দেশনা / বিশেষ নোট
              </p>
              <p className="text-on-surface leading-relaxed">
                {receipt.deliveryNotes}
              </p>
            </div>
          )}

          {/* Itemized Table */}
          <div className="border border-outline-variant/40 rounded-lg overflow-hidden">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-surface-container-low text-xs text-on-surface-variant border-b border-outline-variant/40">
                  <th className="py-2.5 px-3.5 font-semibold">মসলার বিবরণ</th>
                  <th className="py-2.5 px-3 text-center font-semibold">পরিমাণ</th>
                  <th className="py-2.5 px-3 text-right font-semibold">দর</th>
                  <th className="py-2.5 px-3.5 text-right font-semibold">মোট</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/25">
                {receipt.items.map((item) => (
                  <tr key={`${item.productId}-${item.weight}`}>
                    <td className="py-2.5 px-3.5">
                      <span className="font-semibold text-on-surface block">
                        {item.nameBn}
                      </span>
                      <span className="text-xs text-on-surface-variant">
                        {item.weightLabel}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-center tabular-nums text-on-surface">
                      {toBengaliDigits(item.quantity)}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-on-surface-variant">
                      {formatBdt(item.unitPrice)}
                    </td>
                    <td className="py-2.5 px-3.5 text-right tabular-nums font-bold text-on-surface">
                      {formatBdt(item.unitPrice * item.quantity)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Totals */}
          <div className="flex flex-col gap-1.5 text-sm border-t border-outline-variant/40 pt-4">
            <div className="flex items-center justify-between text-on-surface-variant">
              <span>পণ্যের মোট মূল্য</span>
              <span className="tabular-nums font-medium">
                {formatBdt(receipt.subtotal)}
              </span>
            </div>
            <div className="flex items-center justify-between text-on-surface-variant">
              <span>ডেলিভারি চার্জ</span>
              <span className="tabular-nums font-medium">
                {receipt.deliveryFee === 0
                  ? 'ফ্রি'
                  : formatBdt(receipt.deliveryFee)}
              </span>
            </div>
            <div className="flex items-center justify-between text-base sm:text-lg font-bold text-primary pt-2 border-t border-outline-variant/30">
              <span>সর্বমোট {isPaid ? 'পরিশোধিত' : 'বিল'}</span>
              <span className="tabular-nums">{formatBdt(receipt.total)}</span>
            </div>
          </div>

          {/* Actions */}
          <div className="no-print flex flex-wrap items-center justify-end gap-2.5 pt-2 border-t border-outline-variant/30">
            <button
              type="button"
              onClick={handleDownloadText}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-surface-container-low text-on-surface border border-outline-variant/50 hover:bg-surface-container text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
            >
              <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>রিসিট ডাউনলোড</span>
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-primary text-on-primary hover:bg-primary-container text-sm font-semibold transition-colors shadow-xs whitespace-nowrap cursor-pointer"
            >
              <Printer className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>প্রিন্ট করুন</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
