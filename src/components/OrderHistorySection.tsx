import { useEffect, useRef, useState } from 'react';
import {
  Bell,
  BellRing,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Download,
  Map as MapIcon,
  MapPin,
  PackageCheck,
  Plus,
  Printer,
  ReceiptText,
  RotateCcw,
  Search,
  ShoppingBag,
  Star,
  Tag,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import { OrderDeliveryMap } from './OrderDeliveryMap';
import type { NotificationPermissionState } from '../utils/notifications';
import {
  MAX_FEEDBACK_LENGTH,
  MAX_ORDER_TAGS,
  MAX_TAG_LENGTH,
  PRESET_ORDER_TAGS,
  type OrderRecord,
  type OrderStatus,
  formatBdt,
  getNextOrderStatus,
  resolveMockOrderStatus,
  sanitizeOrderTags,
  toBengaliDigits,
  toEnglishDigits,
} from '../data/spices';

interface OrderHistorySectionProps {
  orders: OrderRecord[];
  nowMs: number;
  isLoading: boolean;
  isAdmin: boolean;
  isSignedIn: boolean;
  notificationPermission: NotificationPermissionState;
  onEnableNotifications: () => void;
  onReorderNow: (order: OrderRecord) => void;
  onAddOrderToCart: (order: OrderRecord) => void;
  onDeleteOrder: (orderId: string) => void;
  onClearHistory: () => void;
  onAdvanceStatus: (orderId: string, nextStatus: OrderStatus) => void;
  onUpdateTags: (orderId: string, nextTags: string[]) => Promise<void> | void;
  onSubmitFeedback: (
    orderId: string,
    rating: number,
    review: string,
  ) => Promise<void> | void;
  onBatchUpdateStatus: (
    orderIds: string[],
    nextStatus: OrderStatus,
  ) => Promise<void>;
  onBatchDeleteOrders: (orderIds: string[]) => Promise<void>;
  onOpenReceipt: (order: OrderRecord) => void;
  onPrintReceipt: (order: OrderRecord) => void;
}

type StatusFilter = 'all' | OrderStatus;

const FILTER_TABS: Array<{ key: StatusFilter; labelBn: string }> = [
  { key: 'all', labelBn: 'সব' },
  { key: 'pending', labelBn: 'অপেক্ষমাণ' },
  { key: 'shipped', labelBn: 'পাঠানো হয়েছে' },
  { key: 'delivered', labelBn: 'ডেলিভারি সম্পন্ন' },
];

const STATUS_META: Record<
  OrderStatus,
  {
    labelBn: string;
    labelEn: string;
    summaryBn: string;
    textClass: string;
    stepIndex: number;
  }
> = {
  pending: {
    labelBn: 'অপেক্ষমাণ',
    labelEn: 'Pending',
    summaryBn: 'অর্ডার নিশ্চিত করা হচ্ছে এবং মসলা প্যাকিংয়ের জন্য প্রস্তুত হচ্ছে',
    textClass: 'text-primary',
    stepIndex: 0,
  },
  shipped: {
    labelBn: 'পাঠানো হয়েছে',
    labelEn: 'Shipped',
    summaryBn: 'আপনার মসলা কুরিয়ারে হস্তান্তর করা হয়েছে এবং ডেলিভারির পথে আছে',
    textClass: 'text-on-primary-fixed-variant',
    stepIndex: 1,
  },
  delivered: {
    labelBn: 'ডেলিভারি সম্পন্ন',
    labelEn: 'Delivered',
    summaryBn: 'অর্ডারটি সফলভাবে আপনার ঠিকানায় পৌঁছে দেওয়া হয়েছে',
    textClass: 'text-tertiary',
    stepIndex: 2,
  },
};

const STATUS_STEPS: Array<{
  key: OrderStatus;
  labelBn: string;
  labelEn: string;
  Icon: typeof Clock;
}> = [
  { key: 'pending', labelBn: 'অপেক্ষমাণ', labelEn: 'Pending', Icon: Clock },
  { key: 'shipped', labelBn: 'পাঠানো হয়েছে', labelEn: 'Shipped', Icon: Truck },
  {
    key: 'delivered',
    labelBn: 'ডেলিভারি সম্পন্ন',
    labelEn: 'Delivered',
    Icon: PackageCheck,
  },
];

const FEEDBACK_RATING_LABELS: Record<number, string> = {
  1: 'খুবই হতাশাজনক',
  2: 'উন্নতি প্রয়োজন',
  3: 'মোটামুটি ভালো',
  4: 'ভালো অভিজ্ঞতা',
  5: 'অসাধারণ ডেলিভারি!',
};

function getPaymentLabel(method: OrderRecord['paymentMethod']): string {
  if (method === 'bkash') return 'বিকাশ (bKash)';
  if (method === 'nagad') return 'নগদ (Nagad)';
  return 'ক্যাশ অন ডেলিভারি';
}

function getDeliveryZoneLabel(zone: OrderRecord['deliveryZone']): string {
  return zone === 'outside' ? 'ঢাকার বাইরে' : 'ঢাকা শহর';
}

function matchesOrderSearch(order: OrderRecord, rawQuery: string): boolean {
  const trimmed = rawQuery.trim();
  if (!trimmed) return true;

  const normalizedQuery = toEnglishDigits(trimmed).toLowerCase();
  const normalizedOrderIdQuery = normalizedQuery.replace(/^#/, '');
  const digitsOnlyQuery = normalizedQuery.replace(/[\s\-+()]/g, '');

  const orderId = toEnglishDigits(order.orderId).toLowerCase();
  const customerName = toEnglishDigits(order.customerName).toLowerCase();
  const phoneRaw = toEnglishDigits(order.phone).toLowerCase();
  const phoneDigits = phoneRaw.replace(/[\s\-+()]/g, '');

  return (
    orderId.includes(normalizedOrderIdQuery) ||
    customerName.includes(normalizedQuery) ||
    phoneRaw.includes(normalizedQuery) ||
    (digitsOnlyQuery.length > 0 && phoneDigits.includes(digitsOnlyQuery))
  );
}

function getTagToneClass(tag: string): string {
  const lower = tag.trim().toLowerCase();
  if (lower === 'urgent' || lower === 'জরুরি') {
    return 'bg-secondary-fixed/65 text-on-secondary-fixed border-secondary/25';
  }
  if (lower === 'gift' || lower === 'উপহার') {
    return 'bg-primary-fixed/65 text-on-primary-fixed border-primary/25';
  }
  if (lower === 'regular' || lower === 'নিয়মিত') {
    return 'bg-tertiary-fixed/65 text-on-tertiary-fixed border-tertiary/25';
  }
  return 'bg-surface-container text-on-surface border-outline-variant/50';
}

function escapeCsvCell(value: string | number | undefined | null): string {
  const raw = value === undefined || value === null ? '' : String(value);
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

function downloadOrdersCsv(
  entries: Array<{ order: OrderRecord; status: OrderStatus }>,
  filterKey: StatusFilter,
): void {
  const headers = [
    'Order ID',
    'Receipt Number',
    'Date',
    'Status',
    'Tags',
    'Customer Name',
    'Phone',
    'Address',
    'Delivery Zone',
    'Delivery Notes',
    'Payment Method',
    'Payment Status',
    'Transaction ID',
    'Items',
    'Subtotal (BDT)',
    'Delivery Fee (BDT)',
    'Total (BDT)',
    'Feedback Rating',
    'Feedback Review',
  ];

  const rows = entries.map(({ order, status }) => {
    const itemsSummary = order.items
      .map((item) => `${item.nameBn} (${item.weightLabel}) x${item.quantity}`)
      .join('; ');
    const paymentStatusLabel =
      order.paymentStatus === 'paid' || order.paymentMethod !== 'cod'
        ? 'Paid'
        : 'Cash on Delivery';

    return [
      order.orderId,
      order.receiptNumber ?? '',
      order.createdAt,
      STATUS_META[status].labelEn,
      (order.tags ?? []).join('; '),
      order.customerName,
      order.phone,
      order.address,
      order.deliveryZone === 'outside' ? 'Outside Dhaka' : 'Inside Dhaka',
      order.deliveryNotes ?? '',
      order.paymentMethod.toUpperCase(),
      paymentStatusLabel,
      order.transactionId ?? '',
      itemsSummary,
      order.subtotal,
      order.deliveryFee,
      order.total,
      order.feedback?.rating ?? '',
      order.feedback?.review ?? '',
    ]
      .map(escapeCsvCell)
      .join(',');
  });

  const csvContent = `\uFEFF${[headers.map(escapeCsvCell).join(','), ...rows].join('\r\n')}`;
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const dateStamp = new Date().toISOString().slice(0, 10);
  const link = document.createElement('a');
  link.href = url;
  link.download = `khati-mosla-orders-${filterKey}-${dateStamp}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function StatusIcon({
  status,
  className,
}: {
  status: OrderStatus;
  className?: string;
}) {
  if (status === 'delivered') {
    return <CheckCircle2 className={className} aria-hidden="true" />;
  }
  if (status === 'shipped') {
    return <Truck className={className} aria-hidden="true" />;
  }
  return <Clock className={className} aria-hidden="true" />;
}

export function OrderHistorySection({
  orders,
  nowMs,
  isLoading,
  isAdmin,
  isSignedIn,
  notificationPermission,
  onEnableNotifications,
  onReorderNow,
  onAddOrderToCart,
  onDeleteOrder,
  onClearHistory,
  onAdvanceStatus,
  onUpdateTags,
  onSubmitFeedback,
  onBatchUpdateStatus,
  onBatchDeleteOrders,
  onOpenReceipt,
  onPrintReceipt,
}: OrderHistorySectionProps) {
  const [confirmClear, setConfirmClear] = useState(false);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showDeliveryMap, setShowDeliveryMap] = useState(false);
  const [csvExported, setCsvExported] = useState(false);
  const [editingTagsOrderId, setEditingTagsOrderId] = useState<string | null>(
    null,
  );
  const [tagDraft, setTagDraft] = useState('');
  const [tagError, setTagError] = useState<string | null>(null);
  const [savingTagsOrderId, setSavingTagsOrderId] = useState<string | null>(
    null,
  );
  const [editingFeedbackOrderId, setEditingFeedbackOrderId] = useState<
    string | null
  >(null);
  const [feedbackRating, setFeedbackRating] = useState<number>(0);
  const [feedbackHoveredRating, setFeedbackHoveredRating] = useState<number>(0);
  const [feedbackReviewDraft, setFeedbackReviewDraft] = useState<string>('');
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [savingFeedbackOrderId, setSavingFeedbackOrderId] = useState<
    string | null
  >(null);
  const [selectedOrderIds, setSelectedOrderIds] = useState<string[]>([]);
  const [batchTargetStatus, setBatchTargetStatus] =
    useState<OrderStatus>('shipped');
  const [confirmBatchDelete, setConfirmBatchDelete] = useState(false);
  const [isBatchProcessing, setIsBatchProcessing] = useState(false);
  const selectAllRef = useRef<HTMLInputElement | null>(null);

  const canBulkManage = isAdmin || !isSignedIn;

  const ordersWithStatus = orders.map((order, index) => ({
    order,
    status: resolveMockOrderStatus(order, index, nowMs),
  }));

  const trimmedQuery = searchQuery.trim();
  const ordersMatchingSearch = trimmedQuery
    ? ordersWithStatus.filter(({ order }) =>
        matchesOrderSearch(order, trimmedQuery),
      )
    : ordersWithStatus;

  const statusCounts: Record<StatusFilter, number> = {
    all: ordersMatchingSearch.length,
    pending: ordersMatchingSearch.filter((entry) => entry.status === 'pending')
      .length,
    shipped: ordersMatchingSearch.filter((entry) => entry.status === 'shipped')
      .length,
    delivered: ordersMatchingSearch.filter(
      (entry) => entry.status === 'delivered',
    ).length,
  };

  const filteredOrders =
    statusFilter === 'all'
      ? ordersMatchingSearch
      : ordersMatchingSearch.filter((entry) => entry.status === statusFilter);

  const filteredTotalAmount = filteredOrders.reduce(
    (sum, { order }) => sum + order.total,
    0,
  );
  const averageOrderValue =
    filteredOrders.length > 0
      ? Math.round(filteredTotalAmount / filteredOrders.length)
      : 0;

  const productTotals = new Map<string, { nameBn: string; count: number }>();
  for (const { order } of filteredOrders) {
    for (const item of order.items) {
      const key = item.productId || item.nameBn;
      const prev = productTotals.get(key);
      if (prev) {
        prev.count += item.quantity;
      } else {
        productTotals.set(key, { nameBn: item.nameBn, count: item.quantity });
      }
    }
  }

  let topOrderedProduct: { nameBn: string; count: number } | null = null;
  for (const entry of productTotals.values()) {
    if (!topOrderedProduct || entry.count > topOrderedProduct.count) {
      topOrderedProduct = entry;
    }
  }

  const activeFilterLabel =
    statusFilter === 'all'
      ? 'সব অর্ডার'
      : (FILTER_TABS.find((tab) => tab.key === statusFilter)?.labelBn ??
        'সব অর্ডার');

  const visibleOrderIds = filteredOrders.map(({ order }) => order.orderId);
  const visibleOrderIdSet = new Set(visibleOrderIds);
  const activeSelectedIds = selectedOrderIds.filter((id) =>
    visibleOrderIdSet.has(id),
  );
  const activeSelectedSet = new Set(activeSelectedIds);
  const allVisibleSelected =
    visibleOrderIds.length > 0 &&
    activeSelectedIds.length === visibleOrderIds.length;
  const someVisibleSelected =
    activeSelectedIds.length > 0 && !allVisibleSelected;

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = someVisibleSelected;
    }
  }, [someVisibleSelected]);

  const handleToggleSelectOrder = (orderId: string) => {
    setConfirmBatchDelete(false);
    setSelectedOrderIds((prev) =>
      prev.includes(orderId)
        ? prev.filter((id) => id !== orderId)
        : [...prev, orderId],
    );
  };

  const handleToggleSelectAllVisible = () => {
    setConfirmBatchDelete(false);
    if (allVisibleSelected) {
      setSelectedOrderIds((prev) =>
        prev.filter((id) => !visibleOrderIdSet.has(id)),
      );
    } else {
      setSelectedOrderIds((prev) =>
        Array.from(new Set([...prev, ...visibleOrderIds])),
      );
    }
  };

  const handleClearSelection = () => {
    setSelectedOrderIds([]);
    setConfirmBatchDelete(false);
  };

  const handleRunBatchStatusUpdate = async () => {
    if (activeSelectedIds.length === 0 || isBatchProcessing) return;
    setIsBatchProcessing(true);
    setConfirmBatchDelete(false);
    try {
      await onBatchUpdateStatus(activeSelectedIds, batchTargetStatus);
      setSelectedOrderIds([]);
    } finally {
      setIsBatchProcessing(false);
    }
  };

  const handleRunBatchDelete = async () => {
    if (activeSelectedIds.length === 0 || isBatchProcessing) return;
    setIsBatchProcessing(true);
    try {
      await onBatchDeleteOrders(activeSelectedIds);
      setSelectedOrderIds([]);
      setConfirmBatchDelete(false);
    } finally {
      setIsBatchProcessing(false);
    }
  };

  const handleExportCsv = () => {
    if (filteredOrders.length === 0) return;
    downloadOrdersCsv(filteredOrders, statusFilter);
    setCsvExported(true);
    window.setTimeout(() => setCsvExported(false), 2200);
  };

  const commitOrderTags = async (orderId: string, nextTags: string[]) => {
    setSavingTagsOrderId(orderId);
    setTagError(null);
    try {
      await onUpdateTags(orderId, sanitizeOrderTags(nextTags));
    } finally {
      setSavingTagsOrderId((curr) => (curr === orderId ? null : curr));
    }
  };

  const handleTogglePresetTag = async (order: OrderRecord, preset: string) => {
    const current = sanitizeOrderTags(order.tags);
    const exists = current.some(
      (t) => t.toLowerCase() === preset.toLowerCase(),
    );
    if (exists) {
      const next = current.filter(
        (t) => t.toLowerCase() !== preset.toLowerCase(),
      );
      await commitOrderTags(order.orderId, next);
      return;
    }
    if (current.length >= MAX_ORDER_TAGS) {
      setTagError(
        `একটি অর্ডারে সর্বোচ্চ ${toBengaliDigits(MAX_ORDER_TAGS)}টি ট্যাগ যোগ করা যাবে।`,
      );
      return;
    }
    await commitOrderTags(order.orderId, [...current, preset]);
  };

  const handleAddCustomTag = async (order: OrderRecord) => {
    const normalized = tagDraft
      .trim()
      .replace(/\s+/g, ' ')
      .slice(0, MAX_TAG_LENGTH);
    if (!normalized) {
      setTagError('একটি ট্যাগের নাম লিখুন।');
      return;
    }
    const current = sanitizeOrderTags(order.tags);
    if (current.some((t) => t.toLowerCase() === normalized.toLowerCase())) {
      setTagError('এই ট্যাগটি ইতিমধ্যেই যোগ করা আছে।');
      return;
    }
    if (current.length >= MAX_ORDER_TAGS) {
      setTagError(
        `একটি অর্ডারে সর্বোচ্চ ${toBengaliDigits(MAX_ORDER_TAGS)}টি ট্যাগ যোগ করা যাবে।`,
      );
      return;
    }
    setTagDraft('');
    await commitOrderTags(order.orderId, [...current, normalized]);
  };

  const handleRemoveTag = async (order: OrderRecord, tagToRemove: string) => {
    const current = sanitizeOrderTags(order.tags);
    const next = current.filter(
      (t) => t.toLowerCase() !== tagToRemove.toLowerCase(),
    );
    await commitOrderTags(order.orderId, next);
  };

  const handleOpenFeedbackForm = (order: OrderRecord, presetRating?: number) => {
    setEditingFeedbackOrderId(order.orderId);
    setFeedbackRating(presetRating ?? order.feedback?.rating ?? 0);
    setFeedbackHoveredRating(0);
    setFeedbackReviewDraft(order.feedback?.review ?? '');
    setFeedbackError(null);
  };

  const handleCloseFeedbackForm = () => {
    setEditingFeedbackOrderId(null);
    setFeedbackRating(0);
    setFeedbackHoveredRating(0);
    setFeedbackReviewDraft('');
    setFeedbackError(null);
  };

  const handleSubmitOrderFeedback = async (order: OrderRecord) => {
    const cleanRating = Math.round(feedbackRating);
    if (cleanRating < 1 || cleanRating > 5) {
      setFeedbackError('অনুগ্রহ করে ১ থেকে ৫ স্টারের মধ্যে একটি রেটিং নির্বাচন করুন।');
      return;
    }
    const cleanReview = feedbackReviewDraft.trim().slice(0, MAX_FEEDBACK_LENGTH);
    setSavingFeedbackOrderId(order.orderId);
    setFeedbackError(null);
    try {
      await onSubmitFeedback(order.orderId, cleanRating, cleanReview);
      handleCloseFeedbackForm();
    } catch {
      setFeedbackError('মতামত সংরক্ষণ করতে সমস্যা হয়েছে। আবার চেষ্টা করুন।');
    } finally {
      setSavingFeedbackOrderId((curr) => (curr === order.orderId ? null : curr));
    }
  };

  return (
    <section aria-labelledby="order-history-heading" className="pt-8 pb-16 lg:pt-10 lg:pb-24 bg-surface">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-12">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div className="flex flex-col gap-1.5">
            <span className="text-xs font-bold text-primary tracking-wide">
              পূর্বের অর্ডারসমূহ
            </span>
            <h2
              id="order-history-heading"
              className="text-2xl sm:text-3xl lg:text-4xl font-bold text-on-surface"
            >
              অর্ডার ইতিহাস
            </h2>
            <p className="text-sm sm:text-base text-on-surface-variant mt-0.5">
              আপনার পূর্বে করা অর্ডারগুলোর বর্তমান অবস্থান দেখুন এবং যেকোনো সময় এক ক্লিকে পুনরায় অর্ডার করুন।
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0 self-start sm:self-end">
            <button
              type="button"
              onClick={() => setShowDeliveryMap((prev) => !prev)}
              aria-pressed={showDeliveryMap}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                showDeliveryMap
                  ? 'bg-primary text-on-primary border-primary hover:bg-primary-container'
                  : 'bg-surface-container-low text-on-surface border-outline-variant/50 hover:bg-surface-container'
              }`}
            >
              <MapIcon
                className={`w-3.5 h-3.5 shrink-0 ${
                  showDeliveryMap ? 'text-on-primary' : 'text-primary'
                }`}
                aria-hidden="true"
              />
              <span>ডেলিভারি ম্যাপ</span>
            </button>

            {notificationPermission === 'default' ? (
              <button
                type="button"
                onClick={onEnableNotifications}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-surface-container-low text-on-surface border border-outline-variant/50 hover:bg-primary-fixed/40 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Bell className="w-3.5 h-3.5 text-primary shrink-0" aria-hidden="true" />
                <span>শিপমেন্ট অ্যালার্ট চালু করুন</span>
              </button>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-2 text-xs font-semibold text-tertiary whitespace-nowrap">
                <BellRing className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {notificationPermission === 'granted'
                    ? 'ব্রাউজার অ্যালার্ট চালু'
                    : 'ইন-অ্যাপ অ্যালার্ট চালু'}
                </span>
              </span>
            )}

            {filteredOrders.length > 0 && (
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-surface-container-low text-on-surface border border-outline-variant/50 hover:bg-surface-container transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                {csvExported ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-tertiary shrink-0" aria-hidden="true" />
                    <span>CSV ডাউনলোড হয়েছে</span>
                  </>
                ) : (
                  <>
                    <Download className="w-3.5 h-3.5 text-primary shrink-0" aria-hidden="true" />
                    <span>CSV ডাউনলোড</span>
                  </>
                )}
              </button>
            )}

            {orders.length > 0 &&
              (confirmClear ? (
                <div className="flex items-center gap-2 bg-surface-container-low border border-outline-variant/50 rounded-lg px-3 py-1.5">
                  <span className="text-xs font-medium text-on-surface-variant whitespace-nowrap">
                    সব মুছে ফেলবেন?
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      onClearHistory();
                      setConfirmClear(false);
                      setStatusFilter('all');
                      setSearchQuery('');
                    }}
                    className="text-xs font-bold text-secondary hover:underline whitespace-nowrap cursor-pointer"
                  >
                    হ্যাঁ, মুছুন
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClear(false)}
                    className="text-xs font-semibold text-on-surface-variant hover:text-on-surface whitespace-nowrap cursor-pointer"
                  >
                    বাতিল
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClear(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold text-on-surface-variant hover:text-secondary hover:bg-surface-container-low transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>ইতিহাস মুছুন</span>
                </button>
              ))}
          </div>
        </div>

        {showDeliveryMap && (
          <div className="mb-6">
            <OrderDeliveryMap
              entries={filteredOrders}
              onOpenReceipt={onOpenReceipt}
            />
          </div>
        )}

        {isLoading ? (
          <div className="rounded-xl bg-surface-container-low border border-outline-variant/40 p-8 text-center text-sm text-on-surface-variant">
            অর্ডার ইতিহাস লোড হচ্ছে...
          </div>
        ) : orders.length === 0 ? (
          <div className="rounded-xl bg-surface-container-low border border-outline-variant/40 p-8 sm:p-10 text-center flex flex-col items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-surface-container-lowest border border-outline-variant/40 flex items-center justify-center text-primary">
              <ReceiptText className="w-6 h-6" aria-hidden="true" />
            </div>
            <h3 className="text-lg font-bold text-on-surface">
              এখনো কোনো পূর্বের অর্ডার নেই
            </h3>
            <p className="text-sm text-on-surface-variant max-w-md leading-relaxed">
              আপনি একবার অর্ডার কনফার্ম করলে তা স্বয়ংক্রিয়ভাবে এখানে সংরক্ষিত হয়ে যাবে, যাতে স্ট্যাটাস ট্র্যাক ও সহজেই পুনরায় অর্ডার করতে পারেন।
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <a
                href="#spices"
                className="px-5 py-2.5 rounded-lg bg-primary text-on-primary hover:bg-primary-container text-sm font-semibold transition-colors whitespace-nowrap"
              >
                মসলা দেখুন
              </a>
              <a
                href="#order"
                className="px-5 py-2.5 rounded-lg bg-surface-container-lowest text-on-surface border border-outline-variant/60 hover:bg-primary-fixed/40 text-sm font-semibold transition-colors whitespace-nowrap"
              >
                অর্ডার ফর্মে যান
              </a>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-5">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
              <div className="relative flex-1 min-w-0 lg:max-w-sm">
                <label htmlFor="order-history-search" className="sr-only">
                  অর্ডার আইডি, গ্রাহকের নাম বা ফোন নম্বর দিয়ে খুঁজুন
                </label>
                <Search
                  className="w-4 h-4 text-on-surface-variant pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
                <input
                  id="order-history-search"
                  type="text"
                  role="searchbox"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="অর্ডার আইডি, নাম বা ফোন দিয়ে খুঁজুন..."
                  className="w-full pl-10 pr-10 py-2.5 rounded-lg bg-surface-container-lowest border border-outline-variant/60 text-sm text-on-surface placeholder:text-on-surface-variant/75 focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-primary transition-colors"
                />
                {searchQuery.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="সার্চ মুছুন"
                    className="w-8 h-8 rounded-md flex items-center justify-center text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-colors absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-primary"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                )}
              </div>

              <div className="overflow-x-auto pb-1 -mx-1 px-1 lg:pb-0 lg:mx-0 lg:px-0 shrink-0">
                <div
                  className="inline-flex items-center gap-1 p-1 bg-surface-container rounded-lg"
                  role="tablist"
                  aria-label="অর্ডার স্ট্যাটাস ফিল্টার"
                >
                  {FILTER_TABS.map((tab) => {
                    const isActive = statusFilter === tab.key;
                    const count = statusCounts[tab.key];
                    return (
                      <button
                        key={tab.key}
                        type="button"
                        role="tab"
                        aria-selected={isActive}
                        onClick={() => setStatusFilter(tab.key)}
                        className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
                          isActive
                            ? 'bg-surface-container-lowest text-on-surface shadow-xs'
                            : 'text-on-surface-variant hover:text-on-surface'
                        }`}
                      >
                        <span>{tab.labelBn}</span>
                        <span
                          className={`tabular-nums text-xs ${
                            isActive
                              ? 'text-primary font-bold'
                              : 'text-on-surface-variant/80'
                          }`}
                        >
                          ({toBengaliDigits(count)})
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {filteredOrders.length > 0 && (
              <div
                aria-label="ফিল্টারকৃত অর্ডার পরিসংখ্যান"
                className="rounded-xl bg-surface-container-low/80 border border-outline-variant/40 px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-6"
              >
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-on-surface-variant min-w-0">
                  <span className="font-bold text-on-surface">
                    {activeFilterLabel}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">
                    {toBengaliDigits(filteredOrders.length)}টি অর্ডার
                  </span>
                  {trimmedQuery && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">
                        অনুসন্ধান: &ldquo;{trimmedQuery}&rdquo;
                      </span>
                    </>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-4 sm:gap-0 sm:divide-x sm:divide-outline-variant/40 shrink-0">
                  <div className="sm:pr-5">
                    <span className="block text-[11px] font-medium text-on-surface-variant">
                      গড় অর্ডার মূল্য
                    </span>
                    <span className="text-sm sm:text-base font-bold text-primary tabular-nums">
                      {formatBdt(averageOrderValue)}
                    </span>
                  </div>

                  <div className="sm:pl-5">
                    <span className="block text-[11px] font-medium text-on-surface-variant">
                      সর্বাধিক অর্ডারকৃত পণ্য
                    </span>
                    <span className="text-sm sm:text-base font-bold text-on-surface tabular-nums">
                      {topOrderedProduct ? (
                        <>
                          <span>{topOrderedProduct.nameBn}</span>
                          <span
                            className="mx-1.5 font-normal text-outline-variant"
                            aria-hidden="true"
                          >
                            ·
                          </span>
                          <span className="text-tertiary">
                            {toBengaliDigits(topOrderedProduct.count)}টি
                          </span>
                        </>
                      ) : (
                        '—'
                      )}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {canBulkManage && filteredOrders.length > 0 && (
              <div
                aria-label="ব্যাচ অর্ডার পরিচালনা বার"
                className={`rounded-xl border px-4 sm:px-5 py-3 flex flex-col md:flex-row md:items-center justify-between gap-3 transition-colors ${
                  activeSelectedIds.length > 0
                    ? 'bg-primary-fixed/35 border-primary/40'
                    : 'bg-surface-container-lowest border-outline-variant/40'
                }`}
              >
                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex items-center gap-2.5 text-xs sm:text-sm font-semibold text-on-surface cursor-pointer select-none">
                    <input
                      ref={selectAllRef}
                      type="checkbox"
                      checked={allVisibleSelected}
                      onChange={handleToggleSelectAllVisible}
                      disabled={isBatchProcessing}
                      className="w-4 h-4 rounded accent-primary cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                    />
                    <span className="whitespace-nowrap">সব নির্বাচন করুন</span>
                  </label>

                  <span className="text-outline-variant" aria-hidden="true">
                    ·
                  </span>

                  <span className="text-xs text-on-surface-variant tabular-nums">
                    {activeSelectedIds.length > 0 ? (
                      <>
                        <strong className="font-bold text-primary">
                          {toBengaliDigits(activeSelectedIds.length)}টি
                        </strong>{' '}
                        অর্ডার নির্বাচিত
                      </>
                    ) : (
                      <span>
                        একাধিক অর্ডার নির্বাচন করে একসাথে স্ট্যাটাস আপডেট বা মুছুন
                      </span>
                    )}
                  </span>

                  {activeSelectedIds.length > 0 && (
                    <button
                      type="button"
                      disabled={isBatchProcessing}
                      onClick={handleClearSelection}
                      className="text-xs font-semibold text-on-surface-variant hover:text-on-surface hover:underline whitespace-nowrap cursor-pointer disabled:opacity-50"
                    >
                      নির্বাচন বাতিল
                    </button>
                  )}
                </div>

                {activeSelectedIds.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <label htmlFor="batch-status-select" className="sr-only">
                      নতুন স্ট্যাটাস নির্বাচন করুন
                    </label>
                    <select
                      id="batch-status-select"
                      value={batchTargetStatus}
                      disabled={isBatchProcessing}
                      onChange={(e) =>
                        setBatchTargetStatus(e.target.value as OrderStatus)
                      }
                      className="px-3 py-2 rounded-lg bg-surface-container-lowest border border-outline-variant/60 text-xs font-semibold text-on-surface focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-primary cursor-pointer"
                    >
                      <option value="pending">অপেক্ষমাণ (Pending)</option>
                      <option value="shipped">পাঠানো হয়েছে (Shipped)</option>
                      <option value="delivered">
                        ডেলিভারি সম্পন্ন (Delivered)
                      </option>
                    </select>

                    <button
                      type="button"
                      disabled={isBatchProcessing}
                      onClick={() => void handleRunBatchStatusUpdate()}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-primary text-on-primary hover:bg-primary-container disabled:opacity-50 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                    >
                      <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>
                        {isBatchProcessing
                          ? 'আপডেট হচ্ছে...'
                          : 'স্ট্যাটাস আপডেট'}
                      </span>
                    </button>

                    {confirmBatchDelete ? (
                      <div className="inline-flex items-center gap-2 bg-surface-container-lowest border border-secondary/40 rounded-lg px-3 py-1.5">
                        <span className="text-xs font-medium text-on-surface whitespace-nowrap tabular-nums">
                          {toBengaliDigits(activeSelectedIds.length)}টি মুছবেন?
                        </span>
                        <button
                          type="button"
                          disabled={isBatchProcessing}
                          onClick={() => void handleRunBatchDelete()}
                          className="text-xs font-bold text-secondary hover:underline whitespace-nowrap cursor-pointer disabled:opacity-50"
                        >
                          হ্যাঁ, মুছুন
                        </button>
                        <button
                          type="button"
                          disabled={isBatchProcessing}
                          onClick={() => setConfirmBatchDelete(false)}
                          className="text-xs font-semibold text-on-surface-variant hover:text-on-surface whitespace-nowrap cursor-pointer disabled:opacity-50"
                        >
                          বাতিল
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={isBatchProcessing}
                        onClick={() => setConfirmBatchDelete(true)}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-surface-container-lowest text-secondary border border-secondary/35 hover:bg-secondary-fixed/50 disabled:opacity-50 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                      >
                        <Trash2
                          className="w-3.5 h-3.5 shrink-0"
                          aria-hidden="true"
                        />
                        <span>নির্বাচিত মুছুন</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            {filteredOrders.length === 0 ? (
              <div className="rounded-xl bg-surface-container-low border border-outline-variant/40 p-8 text-center flex flex-col items-center gap-2.5">
                <p className="text-base font-bold text-on-surface">
                  {trimmedQuery && statusFilter !== 'all'
                    ? `“${trimmedQuery}” এবং “${FILTER_TABS.find((t) => t.key === statusFilter)?.labelBn}” ফিল্টারে কোনো অর্ডার পাওয়া যায়নি`
                    : trimmedQuery
                      ? `“${trimmedQuery}” এর সাথে মিলে এমন কোনো অর্ডার পাওয়া যায়নি`
                      : `“${FILTER_TABS.find((t) => t.key === statusFilter)?.labelBn}” স্ট্যাটাসে কোনো অর্ডার নেই`}
                </p>
                <p className="text-sm text-on-surface-variant">
                  {trimmedQuery
                    ? 'অর্ডার আইডি, গ্রাহকের নাম অথবা ফোন নম্বর যাচাই করে আবার চেষ্টা করুন।'
                    : 'অন্য স্ট্যাটাস নির্বাচন করুন অথবা আপনার সব অর্ডার দেখুন।'}
                </p>
                <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
                  {trimmedQuery && statusFilter !== 'all' && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="px-4 py-2 rounded-lg bg-surface-container-lowest text-on-surface border border-outline-variant/60 hover:bg-surface-container text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
                    >
                      সার্চ মুছুন
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setStatusFilter('all');
                      setSearchQuery('');
                    }}
                    className="px-4 py-2 rounded-lg bg-primary text-on-primary hover:bg-primary-container text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
                  >
                    {trimmedQuery && statusFilter === 'all'
                      ? 'সার্চ মুছুন'
                      : 'সব অর্ডার দেখুন'}
                  </button>
                </div>
              </div>
            ) : (
              filteredOrders.map(({ order, status: currentStatus }) => {
                const totalUnits = order.items.reduce(
                  (sum, item) => sum + item.quantity,
                  0,
                );
                const meta = STATUS_META[currentStatus];
                const nextStatus = getNextOrderStatus(currentStatus);
                const isSelected =
                  canBulkManage && activeSelectedSet.has(order.orderId);

              return (
                <article
                  key={order.orderId}
                  className={`bg-surface-container-lowest rounded-xl border overflow-hidden transition-shadow duration-150 hover:shadow-sm ${
                    isSelected
                      ? 'border-primary ring-1 ring-primary/30'
                      : 'border-outline-variant/40'
                  }`}
                >
                  <div className="px-5 sm:px-6 py-4 bg-surface-container-low/70 border-b border-outline-variant/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      {canBulkManage && (
                        <label className="pt-0.5 shrink-0 flex items-center cursor-pointer">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            disabled={isBatchProcessing}
                            onChange={() =>
                              handleToggleSelectOrder(order.orderId)
                            }
                            aria-label={`অর্ডার ${order.orderId} নির্বাচন করুন`}
                            className="w-4 h-4 rounded accent-primary cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                          />
                        </label>
                      )}
                      <div className="flex flex-col gap-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
                          <span className="font-bold text-on-surface tabular-nums">
                            অর্ডার #{order.orderId}
                          </span>
                          <span className="text-outline-variant" aria-hidden="true">
                            ·
                          </span>
                          <span
                            className={`inline-flex items-center gap-1.5 font-bold ${meta.textClass}`}
                          >
                            <StatusIcon
                              status={currentStatus}
                              className="w-4 h-4 shrink-0"
                            />
                            <span>{meta.labelBn}</span>
                            <span className="text-xs font-medium opacity-75">
                              ({meta.labelEn})
                            </span>
                          </span>
                        </div>

                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-on-surface-variant">
                        {order.receiptNumber && (
                          <>
                            <span className="font-semibold text-on-surface tabular-nums">
                              রিসিট: {order.receiptNumber}
                            </span>
                            <span aria-hidden="true">·</span>
                          </>
                        )}
                        <span>{order.createdAt}</span>
                        <span aria-hidden="true">·</span>
                        <span>{getPaymentLabel(order.paymentMethod)}</span>
                        <span aria-hidden="true">·</span>
                        <span>{getDeliveryZoneLabel(order.deliveryZone)}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">
                          {toBengaliDigits(totalUnits)}টি পণ্য
                        </span>
                      </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                      <div className="text-left sm:text-right">
                        <span className="block text-[11px] text-on-surface-variant">
                          সর্বমোট
                        </span>
                        <span className="text-lg font-bold text-primary tabular-nums">
                          {formatBdt(order.total)}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => onDeleteOrder(order.orderId)}
                        aria-label={`অর্ডার ${order.orderId} মুছে ফেলুন`}
                        className="w-9 h-9 rounded-lg flex items-center justify-center text-on-surface-variant hover:text-secondary hover:bg-surface-container transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Visual Order Status Progress Stepper */}
                  <div className="px-5 sm:px-6 py-4 border-b border-outline-variant/25 bg-surface-container-lowest">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3.5">
                      <p className="text-xs text-on-surface-variant">
                        {meta.summaryBn}
                      </p>

                      {nextStatus && (
                        <button
                          type="button"
                          onClick={() =>
                            onAdvanceStatus(order.orderId, nextStatus)
                          }
                          className="inline-flex items-center gap-1 self-start sm:self-auto text-xs font-semibold text-primary hover:text-primary-container hover:underline whitespace-nowrap cursor-pointer"
                        >
                          <span>
                            পরবর্তী ধাপ: {STATUS_META[nextStatus].labelBn}
                          </span>
                          <ChevronRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        </button>
                      )}
                    </div>

                    <ol
                      aria-label="অর্ডারের ধাপসমূহ"
                      className="grid grid-cols-3 gap-2 sm:gap-4"
                    >
                      {STATUS_STEPS.map((step, idx) => {
                        const isReached = idx <= meta.stepIndex;
                        const isCurrent = idx === meta.stepIndex;
                        const StepIcon = step.Icon;

                        const barColor =
                          currentStatus === 'delivered'
                            ? 'bg-tertiary'
                            : isReached
                              ? 'bg-primary'
                              : 'bg-outline-variant/40';

                        const labelColor = isReached
                          ? currentStatus === 'delivered'
                            ? 'text-tertiary'
                            : 'text-on-surface'
                          : 'text-on-surface-variant/60';

                        return (
                          <li
                            key={step.key}
                            aria-current={isCurrent ? 'step' : undefined}
                            className="flex flex-col gap-1.5"
                          >
                            <div
                              className={`h-1.5 w-full rounded-full transition-colors duration-200 ${barColor}`}
                              aria-hidden="true"
                            />
                            <div
                              className={`flex items-center gap-1.5 text-xs ${
                                isCurrent ? 'font-bold' : 'font-medium'
                              } ${labelColor}`}
                            >
                              <StepIcon
                                className="w-3.5 h-3.5 shrink-0"
                                aria-hidden="true"
                              />
                              <span className="truncate">{step.labelBn}</span>
                            </div>
                          </li>
                        );
                      })}
                    </ol>
                  </div>

                  {/* Customizable Order Tags Strip */}
                  <div className="px-5 sm:px-6 py-3 border-b border-outline-variant/25 bg-surface-container-low/40">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-on-surface-variant mr-0.5">
                          <Tag className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>ট্যাগ:</span>
                        </span>

                        {sanitizeOrderTags(order.tags).length > 0 ? (
                          sanitizeOrderTags(order.tags).map((tag) => (
                            <span
                              key={tag}
                              className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-semibold ${getTagToneClass(tag)}`}
                            >
                              <span>{tag}</span>
                              <button
                                type="button"
                                disabled={savingTagsOrderId === order.orderId}
                                onClick={() => void handleRemoveTag(order, tag)}
                                aria-label={`ট্যাগ ${tag} মুছুন`}
                                className="inline-flex items-center justify-center rounded-sm hover:bg-black/10 p-0.5 transition-colors cursor-pointer disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary"
                              >
                                <X className="w-3 h-3" aria-hidden="true" />
                              </button>
                            </span>
                          ))
                        ) : (
                          <span className="text-xs text-on-surface-variant/75">
                            কোনো ট্যাগ যোগ করা হয়নি
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          if (editingTagsOrderId === order.orderId) {
                            setEditingTagsOrderId(null);
                            setTagDraft('');
                            setTagError(null);
                          } else {
                            setEditingTagsOrderId(order.orderId);
                            setTagDraft('');
                            setTagError(null);
                          }
                        }}
                        aria-expanded={editingTagsOrderId === order.orderId}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:text-primary-container hover:underline whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                      >
                        {editingTagsOrderId === order.orderId ? (
                          <span>সম্পন্ন</span>
                        ) : (
                          <>
                            <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>ট্যাগ যোগ করুন</span>
                          </>
                        )}
                      </button>
                    </div>

                    {editingTagsOrderId === order.orderId && (
                      <div className="mt-3 pt-3 border-t border-outline-variant/25 flex flex-col gap-2.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs text-on-surface-variant mr-1">
                            দ্রুত নির্বাচন:
                          </span>
                          {PRESET_ORDER_TAGS.map((preset) => {
                            const isSelected = sanitizeOrderTags(order.tags).some(
                              (t) => t.toLowerCase() === preset.toLowerCase(),
                            );
                            return (
                              <button
                                key={preset}
                                type="button"
                                disabled={savingTagsOrderId === order.orderId}
                                onClick={() =>
                                  void handleTogglePresetTag(order, preset)
                                }
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary ${
                                  isSelected
                                    ? 'bg-primary text-on-primary border-primary'
                                    : 'bg-surface-container-lowest text-on-surface border-outline-variant/60 hover:bg-surface-container'
                                }`}
                              >
                                {isSelected ? (
                                  <Check className="w-3 h-3 shrink-0" aria-hidden="true" />
                                ) : (
                                  <Plus className="w-3 h-3 shrink-0" aria-hidden="true" />
                                )}
                                <span>{preset}</span>
                              </button>
                            );
                          })}
                        </div>

                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            void handleAddCustomTag(order);
                          }}
                          className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
                        >
                          <label
                            htmlFor={`custom-tag-input-${order.orderId}`}
                            className="sr-only"
                          >
                            কাস্টম ট্যাগ লিখুন
                          </label>
                          <input
                            id={`custom-tag-input-${order.orderId}`}
                            type="text"
                            value={tagDraft}
                            maxLength={MAX_TAG_LENGTH}
                            disabled={savingTagsOrderId === order.orderId}
                            onChange={(e) => {
                              setTagDraft(e.target.value);
                              if (tagError) setTagError(null);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Escape') {
                                setEditingTagsOrderId(null);
                                setTagDraft('');
                                setTagError(null);
                              }
                            }}
                            placeholder="কাস্টম ট্যাগ লিখুন (যেমন: Gift, Urgent, Corporate)..."
                            className="flex-1 min-w-0 px-3 py-1.5 rounded-lg bg-surface-container-lowest border border-outline-variant/60 text-xs sm:text-sm text-on-surface placeholder:text-on-surface-variant/70 focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-primary"
                          />
                          <button
                            type="submit"
                            disabled={
                              savingTagsOrderId === order.orderId ||
                              tagDraft.trim().length === 0
                            }
                            className="inline-flex items-center justify-center gap-1 px-3.5 py-1.5 rounded-lg bg-primary text-on-primary hover:bg-primary-container disabled:opacity-50 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                          >
                            <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>
                              {savingTagsOrderId === order.orderId
                                ? 'সংরক্ষণ হচ্ছে...'
                                : 'যোগ করুন'}
                            </span>
                          </button>
                        </form>

                        {tagError && (
                          <p
                            role="alert"
                            className="text-xs font-medium text-secondary"
                          >
                            {tagError}
                          </p>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Delivery Experience Feedback (Completed Orders Only) */}
                  {currentStatus === 'delivered' && (
                    <div className="px-5 sm:px-6 py-3.5 border-b border-outline-variant/25 bg-surface-container-low/55">
                      {editingFeedbackOrderId === order.orderId ? (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            void handleSubmitOrderFeedback(order);
                          }}
                          className="flex flex-col gap-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-bold text-on-surface">
                              ডেলিভারি অভিজ্ঞতা মূল্যায়ন করুন
                            </span>
                            {(feedbackHoveredRating || feedbackRating) > 0 && (
                              <span className="text-xs font-semibold text-primary tabular-nums">
                                {toBengaliDigits(
                                  feedbackHoveredRating || feedbackRating,
                                )}
                                /৫ —{' '}
                                {
                                  FEEDBACK_RATING_LABELS[
                                    feedbackHoveredRating || feedbackRating
                                  ]
                                }
                              </span>
                            )}
                          </div>

                          <div
                            role="radiogroup"
                            aria-label="ডেলিভারি রেটিং (১ থেকে ৫ স্টার)"
                            className="flex items-center gap-1"
                            onMouseLeave={() => setFeedbackHoveredRating(0)}
                          >
                            {[1, 2, 3, 4, 5].map((starValue) => {
                              const activeValue =
                                feedbackHoveredRating || feedbackRating;
                              const isFilled = starValue <= activeValue;
                              const isChecked = feedbackRating === starValue;
                              return (
                                <button
                                  key={starValue}
                                  type="button"
                                  role="radio"
                                  aria-checked={isChecked}
                                  aria-label={`${toBengaliDigits(starValue)} স্টার — ${FEEDBACK_RATING_LABELS[starValue]}`}
                                  disabled={
                                    savingFeedbackOrderId === order.orderId
                                  }
                                  onMouseEnter={() =>
                                    setFeedbackHoveredRating(starValue)
                                  }
                                  onFocus={() =>
                                    setFeedbackHoveredRating(starValue)
                                  }
                                  onBlur={() => setFeedbackHoveredRating(0)}
                                  onClick={() => {
                                    setFeedbackRating(starValue);
                                    if (feedbackError) setFeedbackError(null);
                                  }}
                                  className="p-1 rounded-md transition-transform hover:scale-105 cursor-pointer disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                                >
                                  <Star
                                    className={`w-5 h-5 transition-colors ${
                                      isFilled
                                        ? 'fill-primary text-primary'
                                        : 'text-outline-variant hover:text-primary/70'
                                    }`}
                                    aria-hidden="true"
                                  />
                                </button>
                              );
                            })}
                          </div>

                          <div className="flex flex-col gap-1.5">
                            <label
                              htmlFor={`order-feedback-review-${order.orderId}`}
                              className="sr-only"
                            >
                              ডেলিভারি সম্পর্কে আপনার সংক্ষিপ্ত মতামত লিখুন
                            </label>
                            <textarea
                              id={`order-feedback-review-${order.orderId}`}
                              rows={2}
                              maxLength={MAX_FEEDBACK_LENGTH}
                              disabled={savingFeedbackOrderId === order.orderId}
                              value={feedbackReviewDraft}
                              onChange={(e) => {
                                setFeedbackReviewDraft(e.target.value);
                                if (feedbackError) setFeedbackError(null);
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Escape') {
                                  handleCloseFeedbackForm();
                                }
                              }}
                              placeholder="সময়মতো ডেলিভারি, প্যাকিং বা মসলার মান সম্পর্কে সংক্ষিপ্ত মতামত লিখুন (ঐচ্ছিক)..."
                              className="w-full px-3 py-2 rounded-lg bg-surface-container-lowest border border-outline-variant/60 text-xs sm:text-sm text-on-surface placeholder:text-on-surface-variant/70 resize-none focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-primary"
                            />
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-[11px] text-on-surface-variant tabular-nums">
                                {toBengaliDigits(feedbackReviewDraft.length)}/
                                {toBengaliDigits(MAX_FEEDBACK_LENGTH)} অক্ষর
                              </span>

                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  disabled={
                                    savingFeedbackOrderId === order.orderId
                                  }
                                  onClick={handleCloseFeedbackForm}
                                  className="px-3 py-1.5 rounded-lg text-xs font-semibold text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                                >
                                  বাতিল
                                </button>
                                <button
                                  type="submit"
                                  disabled={
                                    savingFeedbackOrderId === order.orderId
                                  }
                                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-primary text-on-primary hover:bg-primary-container disabled:opacity-50 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                                >
                                  <Check
                                    className="w-3.5 h-3.5 shrink-0"
                                    aria-hidden="true"
                                  />
                                  <span>
                                    {savingFeedbackOrderId === order.orderId
                                      ? 'জমা হচ্ছে...'
                                      : 'মতামত জমা দিন'}
                                  </span>
                                </button>
                              </div>
                            </div>
                          </div>

                          {feedbackError && (
                            <p
                              role="alert"
                              className="text-xs font-medium text-secondary"
                            >
                              {feedbackError}
                            </p>
                          )}
                        </form>
                      ) : order.feedback ? (
                        <div className="flex flex-col gap-1.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2 min-w-0">
                              <div
                                className="inline-flex items-center gap-0.5"
                                aria-label={`ডেলিভারি রেটিং ৫ এর মধ্যে ${toBengaliDigits(order.feedback.rating)} স্টার`}
                              >
                                {[1, 2, 3, 4, 5].map((starValue) => (
                                  <Star
                                    key={starValue}
                                    className={`w-3.5 h-3.5 ${
                                      starValue <= order.feedback!.rating
                                        ? 'fill-primary text-primary'
                                        : 'text-outline-variant/60'
                                    }`}
                                    aria-hidden="true"
                                  />
                                ))}
                              </div>
                              <span className="text-xs font-bold text-on-surface tabular-nums">
                                {toBengaliDigits(order.feedback.rating)}/৫
                              </span>
                              <span
                                className="text-outline-variant"
                                aria-hidden="true"
                              >
                                ·
                              </span>
                              <span className="text-xs font-semibold text-tertiary">
                                {FEEDBACK_RATING_LABELS[order.feedback.rating] ??
                                  'মূল্যায়ন সম্পন্ন'}
                              </span>
                              {order.feedback.submittedAt && (
                                <>
                                  <span
                                    className="text-outline-variant"
                                    aria-hidden="true"
                                  >
                                    ·
                                  </span>
                                  <span className="text-[11px] text-on-surface-variant">
                                    {order.feedback.submittedAt}
                                  </span>
                                </>
                              )}
                            </div>

                            <button
                              type="button"
                              onClick={() => handleOpenFeedbackForm(order)}
                              className="text-xs font-semibold text-primary hover:text-primary-container hover:underline whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                            >
                              সম্পাদনা করুন
                            </button>
                          </div>

                          {order.feedback.review && (
                            <p className="text-xs sm:text-sm text-on-surface-variant leading-relaxed">
                              &ldquo;{order.feedback.review}&rdquo;
                            </p>
                          )}
                        </div>
                      ) : (
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                          <div className="flex flex-wrap items-center gap-2 min-w-0">
                            <span className="text-xs font-semibold text-on-surface">
                              আপনার ডেলিভারি অভিজ্ঞতা কেমন ছিল?
                            </span>
                            <div
                              className="inline-flex items-center gap-0.5"
                              aria-label="দ্রুত রেটিং নির্বাচন করুন"
                            >
                              {[1, 2, 3, 4, 5].map((starValue) => (
                                <button
                                  key={starValue}
                                  type="button"
                                  onClick={() =>
                                    handleOpenFeedbackForm(order, starValue)
                                  }
                                  aria-label={`${toBengaliDigits(starValue)} স্টার দিন`}
                                  className="p-0.5 rounded-sm text-outline-variant hover:text-primary transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary"
                                >
                                  <Star
                                    className="w-4 h-4 hover:fill-primary"
                                    aria-hidden="true"
                                  />
                                </button>
                              ))}
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => handleOpenFeedbackForm(order)}
                            className="inline-flex items-center gap-1.5 self-start sm:self-auto text-xs font-semibold text-primary hover:text-primary-container hover:underline whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                          >
                            <Star
                              className="w-3.5 h-3.5 shrink-0"
                              aria-hidden="true"
                            />
                            <span>মতামত দিন</span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="px-5 sm:px-6 py-4">
                    <ul className="divide-y divide-outline-variant/25">
                      {order.items.map((item) => (
                        <li
                          key={`${order.orderId}-${item.productId}-${item.weight}`}
                          className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <img
                              src={item.image}
                              alt={item.nameBn}
                              referrerPolicy="no-referrer"
                              className="w-11 h-11 rounded-lg object-cover bg-surface-container shrink-0"
                            />
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-on-surface truncate">
                                {item.nameBn}
                              </p>
                              <p className="text-xs text-on-surface-variant tabular-nums">
                                {item.weightLabel} ×{' '}
                                {toBengaliDigits(item.quantity)} ·{' '}
                                {formatBdt(item.unitPrice)}
                              </p>
                            </div>
                          </div>

                          <span className="text-sm font-bold text-on-surface tabular-nums shrink-0">
                            {formatBdt(item.unitPrice * item.quantity)}
                          </span>
                        </li>
                      ))}
                    </ul>

                    <div className="mt-4 pt-3.5 border-t border-outline-variant/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex flex-col gap-1 min-w-0">
                        <p className="text-xs text-on-surface-variant flex items-center gap-1.5 min-w-0">
                          <MapPin
                            className="w-3.5 h-3.5 text-primary shrink-0"
                            aria-hidden="true"
                          />
                          <span className="truncate">
                            {order.customerName} ({order.phone}) — {order.address}
                          </span>
                        </p>
                        {order.deliveryNotes && (
                          <p className="text-xs text-on-surface-variant pl-5 truncate">
                            <span className="font-semibold text-on-surface">
                              নোট:
                            </span>{' '}
                            {order.deliveryNotes}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => onOpenReceipt(order)}
                          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-surface-container-low text-on-surface border border-outline-variant/50 hover:bg-surface-container text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                        >
                          <ReceiptText
                            className="w-4 h-4 shrink-0 text-primary"
                            aria-hidden="true"
                          />
                          <span>মানি রিসিট</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => onPrintReceipt(order)}
                          aria-label={`অর্ডার ${order.orderId} এর রিসিট প্রিন্ট করুন`}
                          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-surface-container-low text-on-surface border border-outline-variant/50 hover:bg-surface-container text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                        >
                          <Printer
                            className="w-4 h-4 shrink-0 text-primary"
                            aria-hidden="true"
                          />
                          <span>রিসিট প্রিন্ট</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => onAddOrderToCart(order)}
                          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-surface-container-low text-on-surface border border-outline-variant/50 hover:bg-surface-container text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                        >
                          <ShoppingBag
                            className="w-4 h-4 shrink-0"
                            aria-hidden="true"
                          />
                          <span>কার্টে যোগ করুন</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => onReorderNow(order)}
                          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-primary text-on-primary hover:bg-primary-container text-xs sm:text-sm font-semibold transition-colors shadow-xs whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                        >
                          <RotateCcw
                            className="w-4 h-4 shrink-0"
                            aria-hidden="true"
                          />
                          <span>পুনরায় অর্ডার করুন</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
              })
            )}
          </div>
        )}
      </div>
    </section>
  );
}
