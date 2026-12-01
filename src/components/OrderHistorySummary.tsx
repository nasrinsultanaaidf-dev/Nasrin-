import {
  MessageSquareText,
  ReceiptText,
  ShoppingBag,
  TrendingUp,
} from 'lucide-react';
import {
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  type OrderRecord,
  type OrderStatus,
  formatBdt,
  resolveMockOrderStatus,
  toBengaliDigits,
} from '../data/spices';

interface OrderHistorySummaryProps {
  orders: OrderRecord[];
  nowMs: number;
}

interface StatusDatum {
  key: OrderStatus;
  name: string;
  nameEn: string;
  value: number;
  color: string;
  swatchClass: string;
}

interface AddonStat {
  key: string;
  label: string;
  count: number;
}

interface DailyOrderTrendDatum {
  dateKey: string;
  shortLabel: string;
  fullDateLabel: string;
  count: number;
  totalSpent: number;
}

interface CanonicalAddonRule {
  key: string;
  label: string;
  pattern: RegExp;
}

const CANONICAL_ADDON_RULES: CanonicalAddonRule[] = [
  {
    key: 'gift-wrap',
    label: 'গিফট প্যাকিং (Gift Wrap)',
    pattern: /\b(gift\s*wrap|gift\s*box|gift\s*pack|gift)\b|গিফট|উপহার/i,
  },
  {
    key: 'call-before',
    label: 'ডেলিভারির আগে কল (Call Before Delivery)',
    pattern: /\b(call\s*before|call\s*me|call|phone)\b|কল|ফোন/i,
  },
  {
    key: 'urgent-delivery',
    label: 'দ্রুত / জরুরি ডেলিভারি (Urgent)',
    pattern: /\b(urgent|express|asap|fast|priority)\b|জরুরি|দ্রুত|তাড়াতাড়ি/i,
  },
  {
    key: 'extra-packaging',
    label: 'অতিরিক্ত / এয়ারটাইট প্যাকিং (Extra Packaging)',
    pattern:
      /\b(extra\s*pack|double\s*pack|airtight|vacuum|bubble\s*wrap|sealed|jar)\b|প্যাকিং|এয়ারটাইট|বয়াম|জার/i,
  },
  {
    key: 'evening-slot',
    label: 'বিকেল বা সন্ধ্যায় ডেলিভারি (Evening Slot)',
    pattern: /\b(evening|afternoon|after\s*\d|night)\b|বিকেল|বিকাল|সন্ধ্যা|রাত/i,
  },
  {
    key: 'morning-slot',
    label: 'সকালে ডেলিভারি (Morning Slot)',
    pattern: /\b(morning|before\s*noon)\b|সকাল/i,
  },
  {
    key: 'free-sample',
    label: 'স্যাম্পল অনুরোধ (Sample Request)',
    pattern: /\b(sample|tester|trial)\b|স্যাম্পল/i,
  },
  {
    key: 'gate-drop',
    label: 'গেট / রিসেপশনে হস্তান্তর (Gate / Reception)',
    pattern: /\b(gate|guard|reception|security|door|lobby|office)\b|গেট|দারোয়ান|রিসেপশন|অফিস/i,
  },
  {
    key: 'fresh-batch',
    label: 'তাজা ব্যাচ অনুরোধ (Fresh Batch)',
    pattern: /\b(fresh|new\s*batch|newly\s*ground)\b|তাজা|নতুন\s*ব্যাচ/i,
  },
  {
    key: 'bring-change',
    label: 'খুচরা টাকা সাথে রাখা (Bring Change)',
    pattern: /\b(change|exact\s*cash)\b|খুচরা|ভাংতি/i,
  },
];

const NOISE_WORDS = new Set([
  'please',
  'pls',
  'plz',
  'kindly',
  'deliver',
  'delivery',
  'order',
  'the',
  'for',
  'with',
  'to',
  'in',
  'on',
  'at',
  'of',
  'a',
  'an',
  'and',
  'or',
  'my',
  'me',
  'this',
  'that',
  'is',
  'be',
  'add',
  'need',
  'want',
  'include',
  'অনুগ্রহ',
  'দয়া',
  'করে',
  'দিন',
  'দিবেন',
  'করবেন',
  'একটু',
  'সাথে',
  'এবং',
  'আর',
  'আমার',
  'জন্য',
]);

function normalizeCustomPhrase(clause: string): string | null {
  const cleaned = clause
    .replace(/[^\p{L}\p{M}\p{N}\s-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return null;

  const words = cleaned
    .split(' ')
    .filter((word) => word.length >= 2 && !NOISE_WORDS.has(word.toLowerCase()));

  if (words.length === 0) return null;
  const phrase = words.slice(0, 4).join(' ').slice(0, 36).trim();
  if (phrase.length < 2) return null;

  // Title-case Latin-only words for consistent presentation while keeping Bengali untouched
  if (/^[a-zA-Z0-9\s-]+$/.test(phrase)) {
    return phrase
      .split(' ')
      .map((w) => (w.length > 0 ? w[0].toUpperCase() + w.slice(1).toLowerCase() : w))
      .join(' ');
  }
  return phrase;
}

function extractTopRequestedAddons(
  orders: OrderRecord[],
  maxItems = 5,
): { addons: AddonStat[]; notedOrdersCount: number } {
  const counts = new Map<string, AddonStat>();
  let notedOrdersCount = 0;

  for (const order of orders) {
    const rawNote = order.deliveryNotes?.trim();
    if (!rawNote) continue;
    notedOrdersCount += 1;

    const matchedInOrder = new Set<string>();
    const clauses = rawNote
      .split(/[,;।\n/+&]+|\s+(?:and|এবং|আর)\s+/i)
      .map((part) => part.trim())
      .filter(Boolean);

    for (const clause of clauses) {
      let matchedCanonical = false;
      for (const rule of CANONICAL_ADDON_RULES) {
        if (rule.pattern.test(clause)) {
          matchedCanonical = true;
          if (!matchedInOrder.has(rule.key)) {
            matchedInOrder.add(rule.key);
            const existing = counts.get(rule.key);
            if (existing) {
              existing.count += 1;
            } else {
              counts.set(rule.key, {
                key: rule.key,
                label: rule.label,
                count: 1,
              });
            }
          }
        }
      }

      if (!matchedCanonical) {
        const customPhrase = normalizeCustomPhrase(clause);
        if (customPhrase) {
          const customKey = `custom:${customPhrase.toLowerCase()}`;
          if (!matchedInOrder.has(customKey)) {
            matchedInOrder.add(customKey);
            const existing = counts.get(customKey);
            if (existing) {
              existing.count += 1;
            } else {
              counts.set(customKey, {
                key: customKey,
                label: customPhrase,
                count: 1,
              });
            }
          }
        }
      }
    }
  }

  const addons = Array.from(counts.values())
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
    .slice(0, maxItems);

  return { addons, notedOrdersCount };
}

function toLocalDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function resolveOrderTimestamp(order: OrderRecord): number | null {
  if (typeof order.createdAtTs === 'number' && Number.isFinite(order.createdAtTs)) {
    return order.createdAtTs;
  }
  const parsed = Date.parse(order.createdAt);
  return Number.isFinite(parsed) ? parsed : null;
}

function buildLast7DaysTrend(
  orders: OrderRecord[],
  nowMs: number,
): DailyOrderTrendDatum[] {
  const anchor = new Date(nowMs);
  anchor.setHours(0, 0, 0, 0);

  const buckets: DailyOrderTrendDatum[] = [];
  const bucketByKey = new Map<string, DailyOrderTrendDatum>();

  for (let offset = 6; offset >= 0; offset -= 1) {
    const dayDate = new Date(anchor);
    dayDate.setDate(anchor.getDate() - offset);
    const dateKey = toLocalDateKey(dayDate);

    const shortLabel =
      offset === 0
        ? 'আজ'
        : dayDate.toLocaleDateString('bn-BD', {
            day: 'numeric',
            month: 'short',
          });

    const fullDateLabel = dayDate.toLocaleDateString('bn-BD', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    });

    const datum: DailyOrderTrendDatum = {
      dateKey,
      shortLabel,
      fullDateLabel: offset === 0 ? `${fullDateLabel} (আজ)` : fullDateLabel,
      count: 0,
      totalSpent: 0,
    };

    buckets.push(datum);
    bucketByKey.set(dateKey, datum);
  }

  for (const order of orders) {
    const ts = resolveOrderTimestamp(order);
    if (ts === null) continue;
    const key = toLocalDateKey(new Date(ts));
    const target = bucketByKey.get(key);
    if (target) {
      target.count += 1;
      target.totalSpent += order.total;
    }
  }

  return buckets;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: StatusDatum }>;
  totalOrders: number;
}

function StatusChartTooltip({
  active,
  payload,
  totalOrders,
}: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0].payload;
  const pct =
    totalOrders > 0 ? Math.round((item.value / totalOrders) * 100) : 0;

  return (
    <div className="bg-surface-container-lowest border border-outline-variant/60 rounded-lg shadow-md px-3 py-2 text-xs">
      <p className="font-bold text-on-surface">
        {item.name}{' '}
        <span className="font-normal text-on-surface-variant">
          ({item.nameEn})
        </span>
      </p>
      <p className="text-on-surface-variant mt-0.5 tabular-nums">
        {toBengaliDigits(item.value)}টি অর্ডার · {toBengaliDigits(pct)}%
      </p>
    </div>
  );
}

interface TrendTooltipProps {
  active?: boolean;
  payload?: Array<{ payload: DailyOrderTrendDatum }>;
}

function TrendChartTooltip({ active, payload }: TrendTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0].payload;

  return (
    <div className="bg-surface-container-lowest border border-outline-variant/60 rounded-lg shadow-md px-3 py-2 text-xs">
      <p className="font-bold text-on-surface">{point.fullDateLabel}</p>
      <p className="text-on-surface-variant mt-0.5 tabular-nums">
        <span className="font-semibold text-primary">
          {toBengaliDigits(point.count)}টি অর্ডার
        </span>
        {point.totalSpent > 0 && (
          <>
            <span className="mx-1.5 text-outline-variant" aria-hidden="true">
              ·
            </span>
            <span>{formatBdt(point.totalSpent)}</span>
          </>
        )}
      </p>
    </div>
  );
}

export function OrderHistorySummary({
  orders,
  nowMs,
}: OrderHistorySummaryProps) {
  const totalOrders = orders.length;
  const totalSpent = orders.reduce((sum, order) => sum + order.total, 0);

  const counts: Record<OrderStatus, number> = {
    pending: 0,
    shipped: 0,
    delivered: 0,
  };

  orders.forEach((order, index) => {
    const status = resolveMockOrderStatus(order, index, nowMs);
    counts[status] += 1;
  });

  const chartData: StatusDatum[] = [
    {
      key: 'pending',
      name: 'অপেক্ষমাণ',
      nameEn: 'Pending',
      value: counts.pending,
      color: '#8d4b00',
      swatchClass: 'bg-primary',
    },
    {
      key: 'shipped',
      name: 'পাঠানো হয়েছে',
      nameEn: 'Shipped',
      value: counts.shipped,
      color: '#d97706',
      swatchClass: 'bg-amber-600',
    },
    {
      key: 'delivered',
      name: 'ডেলিভারি সম্পন্ন',
      nameEn: 'Delivered',
      value: counts.delivered,
      color: '#1c6938',
      swatchClass: 'bg-tertiary',
    },
  ];

  const activeSlices = chartData.filter((d) => d.value > 0);
  const { addons: topAddons, notedOrdersCount } = extractTopRequestedAddons(
    orders,
    5,
  );
  const last7DaysTrend = buildLast7DaysTrend(orders, nowMs);
  const last7DaysTotal = last7DaysTrend.reduce(
    (sum, day) => sum + day.count,
    0,
  );
  const last7DaysDailyAvg = (last7DaysTotal / 7).toFixed(1);
  const peakDay = last7DaysTrend.reduce<DailyOrderTrendDatum | null>(
    (best, day) => (!best || day.count > best.count ? day : best),
    null,
  );
  const maxDailyOrders = peakDay ? peakDay.count : 0;
  const trendYAxisMax = Math.max(4, maxDailyOrders + 1);

  return (
    <div id="order-history" className="pt-16 lg:pt-24 bg-surface">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-12">
        <div className="bg-surface-container-lowest rounded-xl border border-outline-variant/40 shadow-sm p-5 sm:p-6">
          <p className="text-xs font-bold text-primary tracking-wide mb-4">
            অর্ডার সারসংক্ষেপ
          </p>

          <dl className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-outline-variant/40">
            <div className="flex items-center gap-4 pb-4 sm:pb-0 sm:pr-6">
              <div className="w-11 h-11 rounded-lg bg-primary-fixed text-on-primary-fixed flex items-center justify-center shrink-0">
                <ShoppingBag className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <dt className="text-xs sm:text-sm text-on-surface-variant">
                  মোট অর্ডার সংখ্যা
                </dt>
                <dd className="text-2xl sm:text-3xl font-bold text-on-surface tabular-nums leading-tight mt-0.5">
                  {toBengaliDigits(totalOrders)}
                  <span className="text-sm font-semibold text-on-surface-variant ml-1">
                    টি
                  </span>
                </dd>
              </div>
            </div>

            <div className="flex items-center gap-4 pt-4 sm:pt-0 sm:pl-6">
              <div className="w-11 h-11 rounded-lg bg-tertiary-fixed text-on-tertiary-fixed flex items-center justify-center shrink-0">
                <ReceiptText className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <dt className="text-xs sm:text-sm text-on-surface-variant">
                  সর্বমোট ব্যয়
                </dt>
                <dd className="text-2xl sm:text-3xl font-bold text-primary tabular-nums leading-tight mt-0.5">
                  {formatBdt(totalSpent)}
                </dd>
              </div>
            </div>
          </dl>

          {/* Order Status Distribution Chart */}
          <div className="mt-6 pt-5 border-t border-outline-variant/40">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 mb-4">
              <h3 className="text-sm font-bold text-on-surface">
                স্ট্যাটাস অনুযায়ী অর্ডার বিভাজন
              </h3>
              <span className="text-xs text-on-surface-variant">
                অপেক্ষমাণ · পাঠানো হয়েছে · ডেলিভারি সম্পন্ন
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-6 items-center">
              <div className="sm:col-span-5 relative h-[180px] w-full flex items-center justify-center">
                {totalOrders === 0 ? (
                  <div className="w-36 h-36 rounded-full border-[14px] border-surface-container flex flex-col items-center justify-center text-center px-3">
                    <span className="text-xl font-bold text-on-surface-variant tabular-nums">
                      ০টি
                    </span>
                    <span className="text-[11px] text-on-surface-variant">
                      কোনো অর্ডার নেই
                    </span>
                  </div>
                ) : (
                  <>
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={activeSlices}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          innerRadius={52}
                          outerRadius={76}
                          paddingAngle={activeSlices.length > 1 ? 3 : 0}
                          stroke="none"
                          isAnimationActive={false}
                        >
                          {activeSlices.map((entry) => (
                            <Cell key={entry.key} fill={entry.color} />
                          ))}
                        </Pie>
                        <Tooltip
                          content={
                            <StatusChartTooltip totalOrders={totalOrders} />
                          }
                        />
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                      <span className="text-xl font-bold text-on-surface tabular-nums leading-none">
                        {toBengaliDigits(totalOrders)}
                      </span>
                      <span className="text-[11px] text-on-surface-variant mt-0.5">
                        মোট অর্ডার
                      </span>
                    </div>
                  </>
                )}
              </div>

              <div className="sm:col-span-7 flex flex-col divide-y divide-outline-variant/30">
                {chartData.map((item) => {
                  const percentage =
                    totalOrders > 0
                      ? Math.round((item.value / totalOrders) * 100)
                      : 0;

                  return (
                    <div
                      key={item.key}
                      className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3 text-xs sm:text-sm"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`w-3 h-3 rounded-xs shrink-0 ${item.swatchClass}`}
                          aria-hidden="true"
                        />
                        <span className="font-semibold text-on-surface truncate">
                          {item.name}
                        </span>
                        <span className="text-xs text-on-surface-variant">
                          ({item.nameEn})
                        </span>
                      </div>

                      <div className="flex items-center gap-3 shrink-0 tabular-nums">
                        <span className="font-bold text-on-surface">
                          {toBengaliDigits(item.value)}টি
                        </span>
                        <span className="text-xs font-medium text-on-surface-variant min-w-[38px] text-right">
                          {toBengaliDigits(percentage)}%
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 7-Day Order Trend Line Chart */}
          <div className="mt-6 pt-5 border-t border-outline-variant/40">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 mb-4">
              <div className="flex items-center gap-2">
                <TrendingUp
                  className="w-4 h-4 text-primary shrink-0"
                  aria-hidden="true"
                />
                <h3 className="text-sm font-bold text-on-surface">
                  গত ৭ দিনের অর্ডার প্রবণতা{' '}
                  <span className="text-xs font-medium text-on-surface-variant">
                    (7-Day Order Trend)
                  </span>
                </h3>
              </div>

              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-on-surface-variant tabular-nums">
                <span>
                  মোট{' '}
                  <strong className="font-bold text-on-surface">
                    {toBengaliDigits(last7DaysTotal)}টি
                  </strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>দৈনিক গড় {toBengaliDigits(last7DaysDailyAvg)}টি</span>
                {peakDay && peakDay.count > 0 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>
                      সর্বোচ্চ{' '}
                      <strong className="font-bold text-primary">
                        {toBengaliDigits(peakDay.count)}টি
                      </strong>{' '}
                      ({peakDay.shortLabel})
                    </span>
                  </>
                )}
              </div>
            </div>

            <div
              role="img"
              aria-label={`গত ৭ দিনের অর্ডার প্রবণতা লাইন চার্ট: মোট ${toBengaliDigits(last7DaysTotal)}টি অর্ডার`}
              className="h-[210px] w-full"
            >
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={last7DaysTrend}
                  margin={{ top: 10, right: 16, left: -16, bottom: 2 }}
                >
                  <CartesianGrid
                    vertical={false}
                    stroke="#dcd2c5"
                    strokeDasharray="3 3"
                  />
                  <XAxis
                    dataKey="shortLabel"
                    axisLine={false}
                    tickLine={false}
                    dy={6}
                    tick={{ fontSize: 12, fill: '#5d5347' }}
                  />
                  <YAxis
                    allowDecimals={false}
                    domain={[0, trendYAxisMax]}
                    axisLine={false}
                    tickLine={false}
                    tick={{ fontSize: 12, fill: '#5d5347' }}
                    tickFormatter={(value: number) => toBengaliDigits(value)}
                  />
                  <Tooltip
                    content={<TrendChartTooltip />}
                    cursor={{
                      stroke: '#8d4b00',
                      strokeWidth: 1,
                      strokeDasharray: '3 3',
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="count"
                    name="অর্ডার সংখ্যা"
                    stroke="#8d4b00"
                    strokeWidth={2.5}
                    dot={{
                      r: 4,
                      fill: '#fffcf7',
                      stroke: '#8d4b00',
                      strokeWidth: 2,
                    }}
                    activeDot={{
                      r: 6,
                      fill: '#8d4b00',
                      stroke: '#fffcf7',
                      strokeWidth: 2,
                    }}
                    isAnimationActive={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>

            {last7DaysTotal === 0 && (
              <p className="mt-2 text-xs text-on-surface-variant">
                গত ৭ দিনে এখনো কোনো অর্ডার পাওয়া যায়নি। নতুন অর্ডার যুক্ত হলে দৈনিক প্রবণতা এখানে স্বয়ংক্রিয়ভাবে প্রদর্শিত হবে।
              </p>
            )}
          </div>

          {/* Top Requested Add-ons extracted from Delivery Notes */}
          <div className="mt-6 pt-5 border-t border-outline-variant/40">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 mb-3.5">
              <div className="flex items-center gap-2">
                <MessageSquareText
                  className="w-4 h-4 text-primary shrink-0"
                  aria-hidden="true"
                />
                <h3 className="text-sm font-bold text-on-surface">
                  সর্বাধিক অনুরোধকৃত অ্যাড-অন{' '}
                  <span className="text-xs font-medium text-on-surface-variant">
                    (Top Requested Add-ons)
                  </span>
                </h3>
              </div>

              <span className="text-xs text-on-surface-variant tabular-nums">
                {notedOrdersCount > 0
                  ? `${toBengaliDigits(notedOrdersCount)}টি অর্ডারের ডেলিভারি নোট থেকে সংগৃহীত`
                  : 'ডেলিভারি নোট বিশ্লেষণ'}
              </span>
            </div>

            {topAddons.length === 0 ? (
              <p className="text-xs sm:text-sm text-on-surface-variant bg-surface-container-low/70 rounded-lg px-4 py-3.5 leading-relaxed">
                এখনো কোনো অর্ডারে কাস্টম ডেলিভারি নোট যোগ করা হয়নি। অর্ডার করার সময় ডেলিভারি নির্দেশনা বা অতিরিক্ত অনুরোধ (যেমন: গিফট প্যাকিং, ডেলিভারির আগে কল, তাজা ব্যাচ) লিখলে জনপ্রিয় অ্যাড-অনগুলো এখানে তালিকাভুক্ত হবে।
              </p>
            ) : (
              <ol
                aria-label="সর্বাধিক অনুরোধকৃত অ্যাড-অন তালিকা"
                className="divide-y divide-outline-variant/30"
              >
                {topAddons.map((addon, idx) => {
                  const sharePct =
                    notedOrdersCount > 0
                      ? Math.round((addon.count / notedOrdersCount) * 100)
                      : 0;

                  return (
                    <li
                      key={addon.key}
                      className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-4 text-xs sm:text-sm"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="text-xs font-bold text-primary tabular-nums w-5 shrink-0">
                          {toBengaliDigits(String(idx + 1).padStart(2, '0'))}.
                        </span>
                        <span className="font-semibold text-on-surface truncate">
                          {addon.label}
                        </span>
                      </div>

                      <div className="flex items-center gap-3 shrink-0 tabular-nums">
                        <span className="font-bold text-on-surface">
                          {toBengaliDigits(addon.count)}টি অর্ডার
                        </span>
                        <span className="text-xs font-medium text-on-surface-variant min-w-[38px] text-right">
                          {toBengaliDigits(sharePct)}%
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
