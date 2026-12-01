import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { User } from 'firebase/auth';
import {
  CheckCircle2,
  Loader2,
  LogIn,
  LogOut,
  Minus,
  Plus,
  ReceiptText,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Truck,
  Wallet,
  Banknote,
} from 'lucide-react';
import type { CreateOrderPayload } from '../services/firestoreOrders';
import {
  SPICE_PRODUCTS,
  type CartItem,
  type OrderRecord,
  type SpiceWeight,
  formatBdt,
  getWeightLabel,
  toBengaliDigits,
} from '../data/spices';

interface QuickOrderSectionProps {
  cart: CartItem[];
  quickSelectKey: string;
  onQuickSelectChange: (key: string) => void;
  onUpdateQuantity: (productId: string, weight: SpiceWeight, delta: number) => void;
  onRemoveItem: (productId: string, weight: SpiceWeight) => void;
  onSubmitOrder: (payload: CreateOrderPayload) => Promise<OrderRecord>;
  onOpenReceipt: (order: OrderRecord) => void;
  prefillOrder: { order: OrderRecord; nonce: number } | null;
  user: User | null;
  isAdmin: boolean;
  isAuthReady: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
}

export interface QuickOption {
  key: string;
  productId: string;
  nameBn: string;
  nameEn: string;
  weight: SpiceWeight;
  weightLabel: string;
  unitPrice: number;
  image: string;
  label: string;
}

export const QUICK_SELECT_OPTIONS: QuickOption[] = SPICE_PRODUCTS.flatMap((p) => {
  if (p.isCombo) {
    return [
      {
        key: `${p.id}:combo`,
        productId: p.id,
        nameBn: p.nameBn,
        nameEn: p.nameEn,
        weight: 'combo' as SpiceWeight,
        weightLabel: getWeightLabel('combo'),
        unitPrice: p.price200,
        image: p.image,
        label: `${p.nameBn} (${p.origin}) — ${formatBdt(p.price200)}`,
      },
    ];
  }
  const opts: QuickOption[] = [
    {
      key: `${p.id}:200g`,
      productId: p.id,
      nameBn: p.nameBn,
      nameEn: p.nameEn,
      weight: '200g' as SpiceWeight,
      weightLabel: getWeightLabel('200g'),
      unitPrice: p.price200,
      image: p.image,
      label: `${p.nameBn} (২০০ গ্রাম) — ${formatBdt(p.price200)}`,
    },
  ];
  if (p.price500) {
    opts.push({
      key: `${p.id}:500g`,
      productId: p.id,
      nameBn: p.nameBn,
      nameEn: p.nameEn,
      weight: '500g' as SpiceWeight,
      weightLabel: getWeightLabel('500g'),
      unitPrice: p.price500,
      image: p.image,
      label: `${p.nameBn} (৫০০ গ্রাম) — ${formatBdt(p.price500)}`,
    });
  }
  return opts;
});

const QUICK_ORDER_DRAFT_KEY = 'khati_mosla_quick_order_draft_v1';
const DEFAULT_QUICK_SELECT_KEY = QUICK_SELECT_OPTIONS[0]?.key ?? '';

interface QuickOrderDraft {
  customerName: string;
  phone: string;
  address: string;
  deliveryNotes: string;
  deliveryZone: 'dhaka' | 'outside';
  paymentMethod: 'cod' | 'bkash' | 'nagad';
  transactionId: string;
  quickSelectKey: string;
  savedAt: number;
}

function hasMeaningfulDraftData(draft: {
  customerName: string;
  phone: string;
  address: string;
  deliveryNotes: string;
  deliveryZone: 'dhaka' | 'outside';
  paymentMethod: 'cod' | 'bkash' | 'nagad';
  transactionId: string;
  quickSelectKey: string;
}): boolean {
  return (
    draft.customerName.trim().length > 0 ||
    draft.phone.trim().length > 0 ||
    draft.address.trim().length > 0 ||
    draft.deliveryNotes.trim().length > 0 ||
    draft.transactionId.trim().length > 0 ||
    draft.deliveryZone !== 'dhaka' ||
    draft.paymentMethod !== 'cod' ||
    (draft.quickSelectKey.length > 0 &&
      draft.quickSelectKey !== DEFAULT_QUICK_SELECT_KEY)
  );
}

function readQuickOrderDraft(): QuickOrderDraft | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(QUICK_ORDER_DRAFT_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    const rec = parsed as Record<string, unknown>;

    const customerName =
      typeof rec.customerName === 'string' ? rec.customerName.slice(0, 120) : '';
    const phone = typeof rec.phone === 'string' ? rec.phone.slice(0, 32) : '';
    const address =
      typeof rec.address === 'string' ? rec.address.slice(0, 400) : '';
    const deliveryNotes =
      typeof rec.deliveryNotes === 'string'
        ? rec.deliveryNotes.slice(0, 300)
        : '';
    const deliveryZone: 'dhaka' | 'outside' =
      rec.deliveryZone === 'outside' ? 'outside' : 'dhaka';
    const paymentMethod: 'cod' | 'bkash' | 'nagad' =
      rec.paymentMethod === 'bkash' || rec.paymentMethod === 'nagad'
        ? rec.paymentMethod
        : 'cod';
    const transactionId =
      typeof rec.transactionId === 'string'
        ? rec.transactionId.slice(0, 80)
        : '';
    const rawQuickKey =
      typeof rec.quickSelectKey === 'string' ? rec.quickSelectKey : '';
    const quickSelectKey = QUICK_SELECT_OPTIONS.some(
      (opt) => opt.key === rawQuickKey,
    )
      ? rawQuickKey
      : DEFAULT_QUICK_SELECT_KEY;
    const savedAt =
      typeof rec.savedAt === 'number' && Number.isFinite(rec.savedAt)
        ? rec.savedAt
        : Date.now();

    const candidate: QuickOrderDraft = {
      customerName,
      phone,
      address,
      deliveryNotes,
      deliveryZone,
      paymentMethod,
      transactionId,
      quickSelectKey,
      savedAt,
    };

    return hasMeaningfulDraftData(candidate) ? candidate : null;
  } catch {
    return null;
  }
}

function writeQuickOrderDraft(draft: QuickOrderDraft): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (!hasMeaningfulDraftData(draft)) {
      window.sessionStorage.removeItem(QUICK_ORDER_DRAFT_KEY);
      return false;
    }
    window.sessionStorage.setItem(QUICK_ORDER_DRAFT_KEY, JSON.stringify(draft));
    return true;
  } catch {
    return false;
  }
}

function clearQuickOrderDraft(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(QUICK_ORDER_DRAFT_KEY);
  } catch {
    // Ignore storage access errors in restricted browsing contexts
  }
}

export function QuickOrderSection({
  cart,
  quickSelectKey,
  onQuickSelectChange,
  onUpdateQuantity,
  onRemoveItem,
  onSubmitOrder,
  onOpenReceipt,
  prefillOrder,
  user,
  isAdmin,
  isAuthReady,
  onSignIn,
  onSignOut,
}: QuickOrderSectionProps) {
  const initialDraftRef = useRef<QuickOrderDraft | null | undefined>(undefined);
  if (initialDraftRef.current === undefined) {
    initialDraftRef.current = readQuickOrderDraft();
  }
  const initialDraft = initialDraftRef.current;

  const [customerName, setCustomerName] = useState(
    () => initialDraft?.customerName ?? '',
  );
  const [phone, setPhone] = useState(() => initialDraft?.phone ?? '');
  const [address, setAddress] = useState(() => initialDraft?.address ?? '');
  const [deliveryNotes, setDeliveryNotes] = useState(
    () => initialDraft?.deliveryNotes ?? '',
  );
  const [deliveryZone, setDeliveryZone] = useState<'dhaka' | 'outside'>(
    () => initialDraft?.deliveryZone ?? 'dhaka',
  );
  const [paymentMethod, setPaymentMethod] = useState<'cod' | 'bkash' | 'nagad'>(
    () => initialDraft?.paymentMethod ?? 'cod',
  );
  const [transactionId, setTransactionId] = useState(
    () => initialDraft?.transactionId ?? '',
  );
  const [errorMessage, setErrorMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [confirmedOrder, setConfirmedOrder] = useState<OrderRecord | null>(null);
  const [draftState, setDraftState] = useState<'none' | 'restored' | 'saved'>(
    () => (initialDraft ? 'restored' : 'none'),
  );

  const hasHydratedQuickSelectRef = useRef(false);
  const appliedUserUidRef = useRef<string | null>(null);
  const skipNextAutoSaveRef = useRef(Boolean(initialDraft));

  // Restore cached quick-select spice choice on initial mount when cart is empty
  useEffect(() => {
    if (hasHydratedQuickSelectRef.current) return;
    hasHydratedQuickSelectRef.current = true;
    if (
      initialDraft?.quickSelectKey &&
      initialDraft.quickSelectKey !== quickSelectKey &&
      cart.length === 0
    ) {
      onQuickSelectChange(initialDraft.quickSelectKey);
    }
  }, [cart.length, initialDraft, onQuickSelectChange, quickSelectKey]);

  // Pre-fill display name once per signed-in user if no name is present
  useEffect(() => {
    if (!user?.displayName) {
      appliedUserUidRef.current = null;
      return;
    }
    if (appliedUserUidRef.current === user.uid) return;
    appliedUserUidRef.current = user.uid;
    if (!customerName.trim()) {
      skipNextAutoSaveRef.current = true;
      setCustomerName(user.displayName);
    }
  }, [user, customerName]);

  useEffect(() => {
    if (!prefillOrder) return;
    const { order } = prefillOrder;
    setConfirmedOrder(null);
    setErrorMessage('');
    setCustomerName(order.customerName);
    setPhone(order.phone);
    setAddress(order.address);
    setDeliveryNotes(order.deliveryNotes ?? '');
    setDeliveryZone(order.deliveryZone);
    setPaymentMethod(order.paymentMethod);
    setTransactionId('');
  }, [prefillOrder]);

  const latestDraftRef = useRef<{
    customerName: string;
    phone: string;
    address: string;
    deliveryNotes: string;
    deliveryZone: 'dhaka' | 'outside';
    paymentMethod: 'cod' | 'bkash' | 'nagad';
    transactionId: string;
    quickSelectKey: string;
    isConfirmed: boolean;
  }>({
    customerName,
    phone,
    address,
    deliveryNotes,
    deliveryZone,
    paymentMethod,
    transactionId,
    quickSelectKey,
    isConfirmed: Boolean(confirmedOrder),
  });

  latestDraftRef.current = {
    customerName,
    phone,
    address,
    deliveryNotes,
    deliveryZone,
    paymentMethod,
    transactionId,
    quickSelectKey,
    isConfirmed: Boolean(confirmedOrder),
  };

  // Auto-save form draft to sessionStorage (debounced)
  useEffect(() => {
    if (confirmedOrder) return;

    if (skipNextAutoSaveRef.current) {
      skipNextAutoSaveRef.current = false;
      return;
    }

    const payload: QuickOrderDraft = {
      customerName,
      phone,
      address,
      deliveryNotes,
      deliveryZone,
      paymentMethod,
      transactionId,
      quickSelectKey,
      savedAt: Date.now(),
    };

    if (!hasMeaningfulDraftData(payload)) {
      clearQuickOrderDraft();
      setDraftState('none');
      return;
    }

    const timer = window.setTimeout(() => {
      const saved = writeQuickOrderDraft(payload);
      if (saved) {
        setDraftState('saved');
      }
    }, 250);

    return () => window.clearTimeout(timer);
  }, [
    address,
    confirmedOrder,
    customerName,
    deliveryNotes,
    deliveryZone,
    paymentMethod,
    phone,
    quickSelectKey,
    transactionId,
  ]);

  // Flush draft immediately if user navigates away or closes the tab before debounce finishes
  useEffect(() => {
    const flushDraft = () => {
      const current = latestDraftRef.current;
      if (current.isConfirmed) return;
      writeQuickOrderDraft({
        customerName: current.customerName,
        phone: current.phone,
        address: current.address,
        deliveryNotes: current.deliveryNotes,
        deliveryZone: current.deliveryZone,
        paymentMethod: current.paymentMethod,
        transactionId: current.transactionId,
        quickSelectKey: current.quickSelectKey,
        savedAt: Date.now(),
      });
    };

    window.addEventListener('beforeunload', flushDraft);
    window.addEventListener('pagehide', flushDraft);
    return () => {
      window.removeEventListener('beforeunload', flushDraft);
      window.removeEventListener('pagehide', flushDraft);
    };
  }, []);

  const handleClearDraft = () => {
    clearQuickOrderDraft();
    setCustomerName('');
    setPhone('');
    setAddress('');
    setDeliveryNotes('');
    setDeliveryZone('dhaka');
    setPaymentMethod('cod');
    setTransactionId('');
    setErrorMessage('');
    setDraftState('none');
    if (DEFAULT_QUICK_SELECT_KEY && quickSelectKey !== DEFAULT_QUICK_SELECT_KEY) {
      onQuickSelectChange(DEFAULT_QUICK_SELECT_KEY);
    }
  };

  const selectedQuickOption =
    QUICK_SELECT_OPTIONS.find((opt) => opt.key === quickSelectKey) ??
    QUICK_SELECT_OPTIONS[0];

  const activeItems: CartItem[] =
    cart.length > 0
      ? cart
      : [
          {
            productId: selectedQuickOption.productId,
            nameBn: selectedQuickOption.nameBn,
            nameEn: selectedQuickOption.nameEn,
            weight: selectedQuickOption.weight,
            weightLabel: selectedQuickOption.weightLabel,
            unitPrice: selectedQuickOption.unitPrice,
            quantity: 1,
            image: selectedQuickOption.image,
          },
        ];

  const subtotal = activeItems.reduce(
    (sum, item) => sum + item.unitPrice * item.quantity,
    0,
  );
  const deliveryFee =
    subtotal >= 1000 ? 0 : deliveryZone === 'dhaka' ? 60 : 120;
  const grandTotal = subtotal + deliveryFee;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    const trimmedName = customerName.trim();
    const trimmedPhone = phone.trim();
    const trimmedAddress = address.trim();

    if (!trimmedName || !trimmedPhone || !trimmedAddress) {
      setErrorMessage('অনুগ্রহ করে নাম, মোবাইল নম্বর এবং সম্পূর্ণ ঠিকানা লিখুন।');
      return;
    }

    if ((paymentMethod === 'bkash' || paymentMethod === 'nagad') && !transactionId.trim()) {
      setErrorMessage(
        `${paymentMethod === 'bkash' ? 'বিকাশ' : 'নগদ'} পেমেন্টের জন্য অনুগ্রহ করে ট্রানজেকশন আইডি (TrxID) লিখুন অথবা ক্যাশ অন ডেলিভারি বেছে নিন।`,
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const createdOrder = await onSubmitOrder({
        customerName: trimmedName,
        phone: trimmedPhone,
        address: trimmedAddress,
        deliveryNotes: deliveryNotes.trim() || undefined,
        deliveryZone,
        paymentMethod,
        transactionId: transactionId.trim() || undefined,
        items: activeItems.map((item) => ({
          productId: item.productId,
          weight: item.weight,
          quantity: item.quantity,
        })),
      });

      clearQuickOrderDraft();
      setConfirmedOrder(createdOrder);
      setCustomerName(user?.displayName ?? '');
      setPhone('');
      setAddress('');
      setDeliveryNotes('');
      setDeliveryZone('dhaka');
      setPaymentMethod('cod');
      setTransactionId('');
      setDraftState('none');
    } catch (err) {
      const message =
        err instanceof Error && err.message
          ? err.message
          : 'অর্ডার সম্পন্ন করতে সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।';
      setErrorMessage(
        message.startsWith('{')
          ? 'ক্লাউড ডেটাবেসে অর্ডার সংরক্ষণ করতে সমস্যা হয়েছে। অনুগ্রহ করে লগইন করে আবার চেষ্টা করুন।'
          : message,
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section id="order" className="py-16 lg:py-24 bg-surface-container-low">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-12">
        <div className="bg-surface-container-lowest rounded-xl shadow-md border border-outline-variant/40 p-6 sm:p-8 lg:p-10">
          <div className="text-center mb-8">
            <span className="text-xs font-bold text-primary tracking-wide">
              ক্যাশ অন ডেলিভারি ও অনলাইন পেমেন্ট
            </span>
            <h2 className="text-2xl sm:text-3xl lg:text-4xl font-bold text-on-surface mt-1.5">
              সহজ অর্ডার করুন
            </h2>
            <p className="text-sm sm:text-base text-on-surface-variant mt-2 max-w-xl mx-auto">
              নিচের ফর্মটি পূরণ করে আপনার অর্ডার কনফার্ম করুন। আমাদের প্রতিনিধি শীঘ্রই আপনার সাথে যোগাযোগ করবেন।
            </p>
          </div>

          {isAuthReady && (
            <div className="mb-6 rounded-lg bg-surface-container-low border border-outline-variant/40 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              {user ? (
                <>
                  <div className="flex items-center gap-2 text-xs sm:text-sm min-w-0">
                    <ShieldCheck
                      className="w-4 h-4 text-tertiary shrink-0"
                      aria-hidden="true"
                    />
                    <span className="text-on-surface font-semibold truncate">
                      {user.displayName || user.email}
                    </span>
                    <span className="text-outline-variant" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-on-surface-variant whitespace-nowrap">
                      {isAdmin
                        ? 'স্টোর অ্যাডমিন (ক্লাউড সিঙ্ক)'
                        : 'ক্লাউড অ্যাকাউন্ট সংযুক্ত'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={onSignOut}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-on-surface-variant hover:text-secondary whitespace-nowrap self-start sm:self-auto cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>লগআউট</span>
                  </button>
                </>
              ) : (
                <>
                  <p className="text-xs sm:text-sm text-on-surface-variant">
                    স্থায়ী ক্লাউড অর্ডার ইতিহাস ও যেকোনো ডিভাইস থেকে মানি রিসিট যাচাইয়ের জন্য Google অ্যাকাউন্টে লগইন করুন।
                  </p>
                  <button
                    type="button"
                    onClick={onSignIn}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-surface-container-lowest border border-outline-variant/60 hover:bg-primary-fixed/40 text-xs sm:text-sm font-semibold text-on-surface whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <LogIn className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
                    <span>Google লগইন</span>
                  </button>
                </>
              )}
            </div>
          )}

          {confirmedOrder ? (
            <div className="rounded-xl bg-tertiary-fixed/40 border border-tertiary/30 p-6 flex flex-col gap-5">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-7 h-7 text-tertiary shrink-0 mt-0.5" />
                <div>
                  <p className="text-lg font-bold text-on-tertiary-fixed">
                    ধন্যবাদ, {confirmedOrder.customerName}! আপনার অর্ডারটি গৃহীত হয়েছে।
                  </p>
                  <p className="text-sm text-on-surface-variant mt-1">
                    রিসিট নম্বর:{' '}
                    <span className="font-bold text-primary tabular-nums">
                      {confirmedOrder.receiptNumber ?? confirmedOrder.orderId}
                    </span>{' '}
                    · অর্ডার নম্বর:{' '}
                    <span className="font-bold text-on-surface tabular-nums">
                      #{confirmedOrder.orderId}
                    </span>{' '}
                    · আমাদের প্রতিনিধি শীঘ্রই {confirmedOrder.phone} নম্বরে কল করে কনফার্ম করবেন।
                  </p>
                </div>
              </div>

              <div className="bg-surface-container-lowest rounded-lg p-4 border border-outline-variant/40 flex flex-col gap-2 text-sm">
                <div className="flex items-center gap-2 font-bold text-on-surface pb-2 border-b border-outline-variant/30">
                  <ReceiptText className="w-4 h-4 text-primary" />
                  <span>অর্ডার রসিদ</span>
                </div>
                {confirmedOrder.items.map((item) => (
                  <div
                    key={`${item.productId}-${item.weight}`}
                    className="flex items-center justify-between text-on-surface-variant"
                  >
                    <span>
                      {item.nameBn} ({item.weightLabel}) × {toBengaliDigits(item.quantity)}
                    </span>
                    <span className="tabular-nums font-semibold text-on-surface">
                      {formatBdt(item.unitPrice * item.quantity)}
                    </span>
                  </div>
                ))}
                <div className="flex items-center justify-between text-on-surface-variant pt-1 border-t border-outline-variant/20">
                  <span>ডেলিভারি চার্জ</span>
                  <span className="tabular-nums">
                    {confirmedOrder.deliveryFee === 0
                      ? 'ফ্রি'
                      : formatBdt(confirmedOrder.deliveryFee)}
                  </span>
                </div>
                <div className="flex items-center justify-between font-bold text-base text-primary pt-1 border-t border-outline-variant/30">
                  <span>সর্বমোট মূল্য</span>
                  <span className="tabular-nums">{formatBdt(confirmedOrder.total)}</span>
                </div>
                {confirmedOrder.deliveryNotes && (
                  <div className="pt-2 mt-1 border-t border-outline-variant/25 text-xs text-on-surface-variant">
                    <span className="font-semibold text-on-surface">
                      ডেলিভারি নির্দেশনা:{' '}
                    </span>
                    <span>{confirmedOrder.deliveryNotes}</span>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onOpenReceipt(confirmedOrder)}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-lg bg-primary text-on-primary hover:bg-primary-container text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
                >
                  <ReceiptText className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>মানি রিসিট দেখুন ও প্রিন্ট করুন</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    skipNextAutoSaveRef.current = true;
                    setConfirmedOrder(null);
                  }}
                  className="px-5 py-2.5 rounded-lg bg-surface-container-lowest text-on-surface border border-outline-variant/60 hover:bg-surface-container text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
                >
                  নতুন আরেকটি অর্ডার করুন
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="flex flex-col gap-5" noValidate>
              {draftState !== 'none' && (
                <div
                  role="status"
                  aria-live="polite"
                  className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-outline-variant/35 text-xs text-on-surface-variant"
                >
                  <span>
                    {draftState === 'restored'
                      ? 'আপনার পূর্বের অসম্পূর্ণ অর্ডার ফর্মের তথ্য স্বয়ংক্রিয়ভাবে পুনরুদ্ধার করা হয়েছে।'
                      : 'ফর্মের তথ্য এই সেশনে স্বয়ংক্রিয়ভাবে সংরক্ষিত হচ্ছে।'}
                  </span>
                  <button
                    type="button"
                    onClick={handleClearDraft}
                    className="inline-flex items-center gap-1 font-semibold text-primary hover:text-primary-container hover:underline whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                  >
                    <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>ফর্ম খালি করুন</span>
                  </button>
                </div>
              )}

              {cart.length > 0 ? (
                <div className="rounded-lg bg-surface-container-low border border-outline-variant/40 p-4 flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-bold text-on-surface">
                      কার্টে নির্বাচিত মসলা ({toBengaliDigits(cart.reduce((s, i) => s + i.quantity, 0))}টি)
                    </span>
                    <a
                      href="#spices"
                      className="text-xs font-semibold text-primary hover:underline"
                    >
                      + আরও মসলা যোগ করুন
                    </a>
                  </div>

                  <ul className="divide-y divide-outline-variant/30">
                    {cart.map((item) => (
                      <li
                        key={`${item.productId}-${item.weight}`}
                        className="py-2.5 flex items-center justify-between gap-3 text-sm"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-on-surface truncate">
                            {item.nameBn}
                          </p>
                          <p className="text-xs text-on-surface-variant">
                            {item.weightLabel} · {formatBdt(item.unitPrice)}
                          </p>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <div className="inline-flex items-center border border-outline-variant/50 rounded-md bg-surface-container-lowest">
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateQuantity(item.productId, item.weight, -1)
                              }
                              aria-label="পরিমাণ কমান"
                              className="w-7 h-7 flex items-center justify-center hover:bg-surface-container cursor-pointer"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="px-2 text-xs font-bold tabular-nums">
                              {toBengaliDigits(item.quantity)}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateQuantity(item.productId, item.weight, 1)
                              }
                              aria-label="পরিমাণ বাড়ান"
                              className="w-7 h-7 flex items-center justify-center hover:bg-surface-container cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <span className="font-bold text-primary tabular-nums min-w-[56px] text-right">
                            {formatBdt(item.unitPrice * item.quantity)}
                          </span>

                          <button
                            type="button"
                            onClick={() => onRemoveItem(item.productId, item.weight)}
                            aria-label="আইটেম সরান"
                            className="p-1 text-on-surface-variant hover:text-secondary cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="spice-select"
                    className="text-sm font-semibold text-on-surface"
                  >
                    পছন্দের মসলা নির্বাচন করুন *
                  </label>
                  <select
                    id="spice-select"
                    value={quickSelectKey}
                    onChange={(e) => onQuickSelectChange(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg bg-surface-container-low border border-outline-variant/50 text-on-surface text-sm sm:text-base focus:outline-none focus:border-primary"
                  >
                    {QUICK_SELECT_OPTIONS.map((option) => (
                      <option key={option.key} value={option.key}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="customer-name"
                    className="text-sm font-semibold text-on-surface"
                  >
                    আপনার নাম *
                  </label>
                  <input
                    id="customer-name"
                    type="text"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="যেমন: মো. করিম উল্লাহ"
                    className="w-full px-3.5 py-2.5 rounded-lg bg-surface-container-low border border-outline-variant/50 text-on-surface text-sm sm:text-base focus:outline-none focus:border-primary"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="customer-phone"
                    className="text-sm font-semibold text-on-surface"
                  >
                    মোবাইল নম্বর *
                  </label>
                  <input
                    id="customer-phone"
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="০১৭০০-০০০০০০"
                    className="w-full px-3.5 py-2.5 rounded-lg bg-surface-container-low border border-outline-variant/50 text-on-surface text-sm sm:text-base focus:outline-none focus:border-primary"
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="customer-address"
                  className="text-sm font-semibold text-on-surface"
                >
                  সম্পূর্ণ ঠিকানা *
                </label>
                <textarea
                  id="customer-address"
                  required
                  rows={2}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="বাসা নং, রোড নং, এলাকা ও জেলার নাম লিখুন"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-surface-container-low border border-outline-variant/50 text-on-surface text-sm sm:text-base focus:outline-none focus:border-primary"
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="delivery-notes"
                    className="text-sm font-semibold text-on-surface"
                  >
                    ডেলিভারি নির্দেশনা বা বিশেষ নোট (ঐচ্ছিক)
                  </label>
                  {deliveryNotes.length > 0 && (
                    <span className="text-xs text-on-surface-variant tabular-nums">
                      {toBengaliDigits(deliveryNotes.length)} / ৩০০
                    </span>
                  )}
                </div>
                <textarea
                  id="delivery-notes"
                  rows={2}
                  maxLength={300}
                  value={deliveryNotes}
                  onChange={(e) => setDeliveryNotes(e.target.value)}
                  placeholder="যেমন: বাসায় পৌঁছানোর আগে কল দিন, বিকেল ৫টার পর ডেলিভারি করবেন বা গিফট প্যাকিং প্রয়োজন"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-surface-container-low border border-outline-variant/50 text-on-surface text-sm sm:text-base focus:outline-none focus:border-primary"
                />
              </div>

              <div className="flex flex-col gap-2">
                <span className="text-sm font-semibold text-on-surface">
                  ডেলিভারি এলাকা *
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setDeliveryZone('dhaka')}
                    className={`p-3 rounded-lg border text-left transition-colors cursor-pointer flex items-center justify-between ${
                      deliveryZone === 'dhaka'
                        ? 'border-primary bg-primary-fixed/25 text-on-surface'
                        : 'border-outline-variant/50 bg-surface-container-low text-on-surface-variant'
                    }`}
                  >
                    <span className="text-sm font-semibold">ঢাকা শহরের ভেতরে</span>
                    <span className="text-sm font-bold text-primary tabular-nums">
                      {subtotal >= 1000 ? 'ফ্রি' : '৳৬০'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeliveryZone('outside')}
                    className={`p-3 rounded-lg border text-left transition-colors cursor-pointer flex items-center justify-between ${
                      deliveryZone === 'outside'
                        ? 'border-primary bg-primary-fixed/25 text-on-surface'
                        : 'border-outline-variant/50 bg-surface-container-low text-on-surface-variant'
                    }`}
                  >
                    <span className="text-sm font-semibold">ঢাকার বাইরে (সারাদেশ)</span>
                    <span className="text-sm font-bold text-primary tabular-nums">
                      {subtotal >= 1000 ? 'ফ্রি' : '৳১২০'}
                    </span>
                  </button>
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <span className="text-sm font-semibold text-on-surface">
                  মূল্য পরিশোধের মাধ্যম *
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <label
                    className={`flex items-center gap-3 p-3.5 rounded-lg border cursor-pointer transition-colors ${
                      paymentMethod === 'cod'
                        ? 'border-primary bg-primary-fixed/25'
                        : 'border-outline-variant/40 bg-surface-container-low hover:bg-surface-container'
                    }`}
                  >
                    <input
                      type="radio"
                      name="payment_method"
                      value="cod"
                      checked={paymentMethod === 'cod'}
                      onChange={() => setPaymentMethod('cod')}
                      className="accent-primary"
                    />
                    <div className="min-w-0">
                      <span className="flex items-center gap-1.5 text-sm font-bold text-on-surface">
                        <Truck className="w-4 h-4 text-primary shrink-0" />
                        <span>ক্যাশ অন ডেলিভারি</span>
                      </span>
                      <span className="block text-xs text-on-surface-variant truncate">
                        পণ্য হাতে পেয়ে মূল্য দিন
                      </span>
                    </div>
                  </label>

                  <label
                    className={`flex items-center gap-3 p-3.5 rounded-lg border cursor-pointer transition-colors ${
                      paymentMethod === 'bkash'
                        ? 'border-[#e2136e] bg-[#e2136e]/5'
                        : 'border-outline-variant/40 bg-surface-container-low hover:bg-surface-container'
                    }`}
                  >
                    <input
                      type="radio"
                      name="payment_method"
                      value="bkash"
                      checked={paymentMethod === 'bkash'}
                      onChange={() => setPaymentMethod('bkash')}
                      className="accent-[#e2136e]"
                    />
                    <div className="min-w-0">
                      <span className="flex items-center gap-1.5 text-sm font-bold text-on-surface">
                        <Wallet className="w-4 h-4 text-[#e2136e] shrink-0" />
                        <span>বিকাশ (bKash)</span>
                      </span>
                      <span className="block text-xs text-on-surface-variant tabular-nums">
                        ০১৭০০-০০০০০০
                      </span>
                    </div>
                  </label>

                  <label
                    className={`flex items-center gap-3 p-3.5 rounded-lg border cursor-pointer transition-colors ${
                      paymentMethod === 'nagad'
                        ? 'border-[#f7941d] bg-[#f7941d]/10'
                        : 'border-outline-variant/40 bg-surface-container-low hover:bg-surface-container'
                    }`}
                  >
                    <input
                      type="radio"
                      name="payment_method"
                      value="nagad"
                      checked={paymentMethod === 'nagad'}
                      onChange={() => setPaymentMethod('nagad')}
                      className="accent-[#f7941d]"
                    />
                    <div className="min-w-0">
                      <span className="flex items-center gap-1.5 text-sm font-bold text-on-surface">
                        <Banknote className="w-4 h-4 text-[#f7941d] shrink-0" />
                        <span>নগদ (Nagad)</span>
                      </span>
                      <span className="block text-xs text-on-surface-variant tabular-nums">
                        ০১৭০০-০০০০০০
                      </span>
                    </div>
                  </label>
                </div>

                {(paymentMethod === 'bkash' || paymentMethod === 'nagad') && (
                  <div className="mt-2 p-3.5 rounded-lg bg-surface-container-low border border-outline-variant/50 flex flex-col gap-2">
                    <p className="text-xs sm:text-sm text-on-surface-variant">
                      অনুগ্রহ করে{' '}
                      <span className="font-bold text-on-surface tabular-nums">
                        ০১৭০০-০০০০০০
                      </span>{' '}
                      নম্বরে (Send Money) মোট{' '}
                      <span className="font-bold text-primary tabular-nums">
                        {formatBdt(grandTotal)}
                      </span>{' '}
                      পাঠিয়ে নিচে ট্রানজেকশন আইডি লিখুন।
                    </p>
                    <input
                      id="customer-trx"
                      type="text"
                      value={transactionId}
                      onChange={(e) => setTransactionId(e.target.value)}
                      placeholder="ট্রানজেকশন আইডি (যেমন: 9J76A...)"
                      className="w-full px-3.5 py-2 rounded-lg bg-surface-container-lowest border border-outline-variant/60 text-on-surface text-sm focus:outline-none focus:border-primary"
                    />
                  </div>
                )}
              </div>

              <div className="rounded-lg bg-surface-container-low px-4 py-3.5 border border-outline-variant/40 flex flex-col gap-1.5 text-sm">
                <div className="flex items-center justify-between text-on-surface-variant">
                  <span>পণ্যের মোট মূল্য</span>
                  <span className="tabular-nums font-medium">{formatBdt(subtotal)}</span>
                </div>
                <div className="flex items-center justify-between text-on-surface-variant">
                  <span>
                    ডেলিভারি চার্জ ({deliveryZone === 'dhaka' ? 'ঢাকা' : 'ঢাকার বাইরে'})
                  </span>
                  <span className="tabular-nums font-medium">
                    {deliveryFee === 0 ? 'ফ্রি' : formatBdt(deliveryFee)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-base font-bold text-on-surface pt-1.5 border-t border-outline-variant/40">
                  <span>সর্বমোট পরিশোধযোগ্য</span>
                  <span className="text-lg text-primary tabular-nums">
                    {formatBdt(grandTotal)}
                  </span>
                </div>
              </div>

              {errorMessage && (
                <p
                  role="alert"
                  className="text-sm font-medium text-secondary bg-secondary-fixed/50 px-4 py-2.5 rounded-lg border border-secondary/30"
                >
                  {errorMessage}
                </p>
              )}

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-3.5 px-6 rounded-lg bg-primary text-on-primary hover:bg-primary-container disabled:opacity-60 font-bold text-base shadow-sm transition-colors duration-150 flex items-center justify-center gap-2 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin shrink-0" aria-hidden="true" />
                    <span>অর্ডার সংরক্ষণ হচ্ছে...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />
                    <span>অর্ডার কনফার্ম করুন ({formatBdt(grandTotal)})</span>
                  </>
                )}
              </button>
            </form>
          )}
        </div>
      </div>
    </section>
  );
}
