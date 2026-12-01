import { useState } from 'react';
import { MapPin, Navigation, ReceiptText } from 'lucide-react';
import {
  type OrderRecord,
  type OrderStatus,
  formatBdt,
  toBengaliDigits,
} from '../data/spices';

interface OrderDeliveryMapProps {
  entries: Array<{ order: OrderRecord; status: OrderStatus }>;
  onOpenReceipt: (order: OrderRecord) => void;
}

interface RegionHub {
  id: string;
  nameBn: string;
  nameEn: string;
  zone: 'dhaka' | 'outside';
  x: number;
  y: number;
  labelDx: number;
  labelDy: number;
  keywords: RegExp;
}

interface MapOrderItem {
  id: string;
  customerName: string;
  address: string;
  total: number;
  status: OrderStatus;
  regionId: string;
  isSample: boolean;
  sourceOrder?: OrderRecord;
}

const REGION_HUBS: RegionHub[] = [
  {
    id: 'dhaka',
    nameBn: 'ঢাকা মেট্রো',
    nameEn: 'Dhaka',
    zone: 'dhaka',
    x: 204,
    y: 244,
    labelDx: 0,
    labelDy: 26,
    keywords:
      /dhaka|ঢাকা|dhanmondi|ধানমন্ডি|mirpur|মিরপুর|uttara|উত্তরা|gulshan|গুলশান|banani|বনানী|mohammadpur|মোহাম্মদপুর|motijheel|মতিঝিল|badda|বাড্ডা|bashundhara|বসুন্ধরা|wari|ওয়ারী|rampura|রামপুরা/i,
  },
  {
    id: 'mymensingh',
    nameBn: 'ময়মনসিংহ',
    nameEn: 'Mymensingh',
    zone: 'outside',
    x: 214,
    y: 162,
    labelDx: 0,
    labelDy: -18,
    keywords: /mymensingh|ময়মনসিংহ|gazipur|গাজীপুর|tangail|টাঙ্গাইল|jamalpur|জামালপুর/i,
  },
  {
    id: 'sylhet',
    nameBn: 'সিলেট',
    nameEn: 'Sylhet',
    zone: 'outside',
    x: 312,
    y: 178,
    labelDx: 0,
    labelDy: -18,
    keywords: /sylhet|সিলেট|zindabazar|জিন্দাবাজার|moulvibazar|মৌলভীবাজার|habiganj|হবিগঞ্জ/i,
  },
  {
    id: 'chattogram',
    nameBn: 'চট্টগ্রাম',
    nameEn: 'Chattogram',
    zone: 'outside',
    x: 316,
    y: 344,
    labelDx: -6,
    labelDy: 24,
    keywords:
      /chittagong|chattogram|চট্টগ্রাম|nasirabad|নাসিরাবাদ|agrabad|আগ্রাবাদ|halishahar|হালিশহর|cox|কক্সবাজার|feni|ফেনী/i,
  },
  {
    id: 'rajshahi',
    nameBn: 'রাজশাহী',
    nameEn: 'Rajshahi',
    zone: 'outside',
    x: 112,
    y: 198,
    labelDx: 0,
    labelDy: -18,
    keywords: /rajshahi|রাজশাহী|bogura|bogra|বগুড়া|pabna|পাবনা|natore|নাটোর|sirajganj|সিরাজগঞ্জ/i,
  },
  {
    id: 'rangpur',
    nameBn: 'রংপুর',
    nameEn: 'Rangpur',
    zone: 'outside',
    x: 132,
    y: 102,
    labelDx: 0,
    labelDy: -18,
    keywords: /rangpur|রংপুর|dinajpur|দিনাজপুর|kurigram|কুড়িগ্রাম|thakurgaon|ঠাকুরগাঁও/i,
  },
  {
    id: 'khulna',
    nameBn: 'খুলনা',
    nameEn: 'Khulna',
    zone: 'outside',
    x: 140,
    y: 326,
    labelDx: 0,
    labelDy: 24,
    keywords: /khulna|খুলনা|jashore|jessore|যশোর|satkhira|সাতক্ষীরা|kushtia|কুষ্টিয়া/i,
  },
  {
    id: 'barishal',
    nameBn: 'বরিশাল ও কুমিল্লা',
    nameEn: 'Barishal',
    zone: 'outside',
    x: 214,
    y: 340,
    labelDx: 0,
    labelDy: 24,
    keywords: /barishal|barisal|বরিশাল|comilla|cumilla|কুমিল্লা|noakhali|নোয়াখালী|chandpur|চাঁদপুর/i,
  },
];

const OUTSIDE_HUB_IDS = REGION_HUBS.filter((h) => h.zone === 'outside').map(
  (h) => h.id,
);

const SAMPLE_PLACEHOLDER_ORDERS: MapOrderItem[] = [
  {
    id: 'DEMO-101',
    customerName: 'ফারহানা আক্তার',
    address: 'রোড ৯/এ, ধানমন্ডি, ঢাকা',
    total: 980,
    status: 'delivered',
    regionId: 'dhaka',
    isSample: true,
  },
  {
    id: 'DEMO-102',
    customerName: 'রাশেদুল ইসলাম',
    address: 'সেক্টর ৭, উত্তরা, ঢাকা',
    total: 1200,
    status: 'shipped',
    regionId: 'dhaka',
    isSample: true,
  },
  {
    id: 'DEMO-103',
    customerName: 'তানভীর আহমেদ',
    address: 'নাসিরাবাদ হাউজিং, চট্টগ্রাম',
    total: 860,
    status: 'delivered',
    regionId: 'chattogram',
    isSample: true,
  },
  {
    id: 'DEMO-104',
    customerName: 'মাহমুদা খাতুন',
    address: 'জিন্দাবাজার মেইন রোড, সিলেট',
    total: 690,
    status: 'pending',
    regionId: 'sylhet',
    isSample: true,
  },
  {
    id: 'DEMO-105',
    customerName: 'সাজিদ হাসান',
    address: 'উপশহর সেক্টর ২, রাজশাহী',
    total: 740,
    status: 'shipped',
    regionId: 'rajshahi',
    isSample: true,
  },
  {
    id: 'DEMO-106',
    customerName: 'নাজমুল হক',
    address: 'সোনাডাঙ্গা আবাসিক এলাকা, খুলনা',
    total: 520,
    status: 'delivered',
    regionId: 'khulna',
    isSample: true,
  },
];

function hashString(input: string): number {
  let hash = 0;
  for (let i = 0; i < input.length; i += 1) {
    hash = (hash * 31 + input.charCodeAt(i)) >>> 0;
  }
  return hash;
}

function resolveRegionId(order: OrderRecord): string {
  const addr = order.address || '';
  for (const hub of REGION_HUBS) {
    if (hub.keywords.test(addr)) {
      return hub.id;
    }
  }
  if (order.deliveryZone === 'dhaka') {
    return 'dhaka';
  }
  const idx =
    hashString(`${order.orderId}:${addr}`) % OUTSIDE_HUB_IDS.length;
  return OUTSIDE_HUB_IDS[idx];
}

function getStatusShortBn(status: OrderStatus): string {
  if (status === 'delivered') return 'ডেলিভারি সম্পন্ন';
  if (status === 'shipped') return 'পাঠানো হয়েছে';
  return 'অপেক্ষমাণ';
}

export function OrderDeliveryMap({
  entries,
  onOpenReceipt,
}: OrderDeliveryMapProps) {
  const [selectedRegionId, setSelectedRegionId] = useState<string | null>(null);
  const [useSampleData, setUseSampleData] = useState(false);

  const hasRealOrders = entries.length > 0;
  const showingSamples = !hasRealOrders || useSampleData;

  const mapItems: MapOrderItem[] = showingSamples
    ? SAMPLE_PLACEHOLDER_ORDERS
    : entries.map(({ order, status }) => ({
        id: order.orderId,
        customerName: order.customerName,
        address: order.address,
        total: order.total,
        status,
        regionId: resolveRegionId(order),
        isSample: false,
        sourceOrder: order,
      }));

  const groupedByRegion = new Map<string, MapOrderItem[]>();
  for (const item of mapItems) {
    const list = groupedByRegion.get(item.regionId) ?? [];
    list.push(item);
    groupedByRegion.set(item.regionId, list);
  }

  const regionStats = REGION_HUBS.map((hub) => {
    const items = groupedByRegion.get(hub.id) ?? [];
    const totalAmount = items.reduce((sum, item) => sum + item.total, 0);
    return {
      hub,
      items,
      count: items.length,
      totalAmount,
    };
  });

  const activeRegions = regionStats
    .filter((stat) => stat.count > 0)
    .sort((a, b) => b.count - a.count || b.totalAmount - a.totalAmount);

  const resolvedSelectedId =
    selectedRegionId && (groupedByRegion.get(selectedRegionId)?.length ?? 0) > 0
      ? selectedRegionId
      : (activeRegions[0]?.hub.id ?? null);

  const selectedRegionStat =
    regionStats.find((stat) => stat.hub.id === resolvedSelectedId) ?? null;

  const dhakaCount = groupedByRegion.get('dhaka')?.length ?? 0;
  const outsideCount = mapItems.length - dhakaCount;
  const dhakaHub = REGION_HUBS[0];

  return (
    <div
      aria-label="অর্ডার ডেলিভারি ম্যাপ ভিউ"
      className="bg-surface-container-lowest rounded-xl border border-outline-variant/40 overflow-hidden shadow-xs"
    >
      {/* Map Header */}
      <div className="px-5 sm:px-6 py-4 bg-surface-container-low/70 border-b border-outline-variant/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <Navigation
              className="w-4 h-4 text-primary shrink-0"
              aria-hidden="true"
            />
            <h3 className="text-sm sm:text-base font-bold text-on-surface">
              ডেলিভারি ম্যাপ (Delivery Map)
            </h3>
            <span className="text-xs text-on-surface-variant">
              · {showingSamples ? 'নমুনা ঠিকানা প্রিভিউ' : 'বর্তমান অর্ডারের ঠিকানা'}
            </span>
          </div>
          <p className="text-xs text-on-surface-variant">
            গ্রাহকদের ঠিকানা অনুযায়ী বাংলাদেশব্যাপী অর্ডারের ভৌগোলিক বণ্টন (প্লেসহোল্ডার ম্যাপ)। যেকোনো পিনে ক্লিক করে বিস্তারিত দেখুন।
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0 text-xs tabular-nums">
          <span className="text-on-surface-variant">
            ঢাকা:{' '}
            <strong className="font-bold text-on-surface">
              {toBengaliDigits(dhakaCount)}টি
            </strong>
          </span>
          <span className="text-outline-variant" aria-hidden="true">
            ·
          </span>
          <span className="text-on-surface-variant">
            ঢাকার বাইরে:{' '}
            <strong className="font-bold text-on-surface">
              {toBengaliDigits(outsideCount)}টি
            </strong>
          </span>

          {hasRealOrders && (
            <button
              type="button"
              onClick={() => {
                setUseSampleData((prev) => !prev);
                setSelectedRegionId(null);
              }}
              className="ml-1 px-2.5 py-1 rounded-md bg-surface-container-lowest border border-outline-variant/60 text-xs font-semibold text-primary hover:bg-surface-container transition-colors whitespace-nowrap cursor-pointer"
            >
              {useSampleData ? 'আমার অর্ডার দেখুন' : 'নমুনা ম্যাপ দেখুন'}
            </button>
          )}
        </div>
      </div>

      {/* Map & Regional Breakdown Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-outline-variant/30">
        {/* Stylized Placeholder Bangladesh Map */}
        <div className="lg:col-span-7 p-4 sm:p-6 bg-surface/60 flex flex-col items-center justify-center relative">
          <svg
            viewBox="0 0 420 460"
            role="img"
            aria-label="বাংলাদেশ ডেলিভারি হাব প্লেসহোল্ডার ম্যাপ"
            className="w-full max-w-[380px] h-auto select-none"
          >
            {/* Subtle cartographic grid lines */}
            <g stroke="#e9e1dd" strokeWidth="1" strokeDasharray="3 4">
              <line x1="20" y1="115" x2="400" y2="115" />
              <line x1="20" y1="230" x2="400" y2="230" />
              <line x1="20" y1="345" x2="400" y2="345" />
              <line x1="115" y1="20" x2="115" y2="440" />
              <line x1="210" y1="20" x2="210" y2="440" />
              <line x1="305" y1="20" x2="305" y2="440" />
            </g>

            {/* Stylized Bangladesh Silhouette */}
            <path
              d="M 118 46 L 154 58 L 178 92 L 222 114 L 266 130 L 336 142 L 358 176 L 332 214 L 296 226 L 288 268 L 322 308 L 354 366 L 348 416 L 328 424 L 306 374 L 274 342 L 250 374 L 214 388 L 172 378 L 122 384 L 98 342 L 106 286 L 86 244 L 68 202 L 88 158 L 96 104 Z"
              fill="#f4ece8"
              stroke="#dbc2b0"
              strokeWidth="2"
              strokeLinejoin="round"
            />

            {/* Subtle Stylized River Lines (Padma / Jamuna / Meghna) */}
            <path
              d="M 164 84 Q 186 158 196 228 Q 214 282 238 358"
              fill="none"
              stroke="#e5d7ce"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            <path
              d="M 96 196 Q 152 222 196 242 Q 252 252 292 204"
              fill="none"
              stroke="#e5d7ce"
              strokeWidth="2"
              strokeLinecap="round"
            />

            {/* Delivery Dispatch Arcs from Dhaka Hub to active regions */}
            {activeRegions
              .filter((stat) => stat.hub.id !== 'dhaka')
              .map(({ hub }) => {
                const midX = (dhakaHub.x + hub.x) / 2;
                const midY = (dhakaHub.y + hub.y) / 2 - 14;
                const isSelected = resolvedSelectedId === hub.id;
                return (
                  <path
                    key={`route-${hub.id}`}
                    d={`M ${dhakaHub.x} ${dhakaHub.y} Q ${midX} ${midY} ${hub.x} ${hub.y}`}
                    fill="none"
                    stroke={isSelected ? '#8d4b00' : '#b15f00'}
                    strokeOpacity={isSelected ? 0.75 : 0.32}
                    strokeWidth={isSelected ? 2 : 1.5}
                    strokeDasharray="4 4"
                  />
                );
              })}

            {/* Interactive Region Pins */}
            {regionStats.map(({ hub, count }) => {
              const isActive = count > 0;
              const isSelected = resolvedSelectedId === hub.id;
              const radius = isActive ? 11 + Math.min(count, 5) * 2.2 : 5;

              return (
                <g
                  key={hub.id}
                  onClick={() => {
                    if (isActive) setSelectedRegionId(hub.id);
                  }}
                  onKeyDown={(e) => {
                    if (isActive && (e.key === 'Enter' || e.key === ' ')) {
                      e.preventDefault();
                      setSelectedRegionId(hub.id);
                    }
                  }}
                  role={isActive ? 'button' : undefined}
                  tabIndex={isActive ? 0 : undefined}
                  aria-label={
                    isActive
                      ? `${hub.nameBn}: ${toBengaliDigits(count)}টি অর্ডার`
                      : `${hub.nameBn}: কোনো অর্ডার নেই`
                  }
                  className={isActive ? 'cursor-pointer focus:outline-none' : ''}
                >
                  {isSelected && isActive && (
                    <circle
                      cx={hub.x}
                      cy={hub.y}
                      r={radius + 6}
                      fill="#ffdcc3"
                      fillOpacity="0.65"
                      stroke="#8d4b00"
                      strokeWidth="1.5"
                    />
                  )}

                  <circle
                    cx={hub.x}
                    cy={hub.y}
                    r={radius}
                    fill={
                      !isActive
                        ? '#d6c8be'
                        : hub.zone === 'dhaka'
                          ? '#8d4b00'
                          : '#1c6938'
                    }
                    stroke="#ffffff"
                    strokeWidth="2"
                  />

                  {isActive && (
                    <text
                      x={hub.x}
                      y={hub.y + 4}
                      textAnchor="middle"
                      fill="#ffffff"
                      fontSize="11"
                      fontWeight="700"
                    >
                      {toBengaliDigits(count)}
                    </text>
                  )}

                  <text
                    x={hub.x + hub.labelDx}
                    y={hub.y + hub.labelDy}
                    textAnchor="middle"
                    fill={isSelected ? '#8d4b00' : isActive ? '#1e1b19' : '#887364'}
                    fontSize={isActive ? '11.5' : '10'}
                    fontWeight={isSelected ? '700' : isActive ? '600' : '500'}
                  >
                    {hub.nameBn}
                  </text>
                </g>
              );
            })}

            {/* Compass indicator */}
            <g transform="translate(366, 36)">
              <circle
                cx="0"
                cy="0"
                r="14"
                fill="#ffffff"
                stroke="#dbc2b0"
                strokeWidth="1"
              />
              <text
                x="0"
                y="4"
                textAnchor="middle"
                fill="#8d4b00"
                fontSize="10"
                fontWeight="700"
              >
                উ
              </text>
            </g>
          </svg>

          {/* Compact Legend */}
          <div className="mt-2 flex flex-wrap items-center justify-center gap-4 text-xs text-on-surface-variant">
            <span className="inline-flex items-center gap-1.5">
              <span
                className="w-2.5 h-2.5 rounded-full bg-primary inline-block"
                aria-hidden="true"
              />
              <span>ঢাকা মেট্রো হাব</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="w-2.5 h-2.5 rounded-full bg-tertiary inline-block"
                aria-hidden="true"
              />
              <span>আঞ্চলিক ডেলিভারি হাব</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="w-2.5 h-2.5 rounded-full bg-outline-variant inline-block"
                aria-hidden="true"
              />
              <span>অর্ডার নেই</span>
            </span>
          </div>
        </div>

        {/* Regional Breakdown & Selected Hub Orders */}
        <div className="lg:col-span-5 p-5 flex flex-col gap-5">
          <div>
            <p className="text-xs font-bold text-on-surface-variant mb-2.5">
              আঞ্চলিক অর্ডার বণ্টন ({toBengaliDigits(activeRegions.length)}টি অঞ্চল)
            </p>
            <div className="flex flex-col divide-y divide-outline-variant/25">
              {activeRegions.map((stat) => {
                const isSelected = resolvedSelectedId === stat.hub.id;
                const sharePct =
                  mapItems.length > 0
                    ? Math.round((stat.count / mapItems.length) * 100)
                    : 0;

                return (
                  <button
                    key={stat.hub.id}
                    type="button"
                    onClick={() => setSelectedRegionId(stat.hub.id)}
                    className={`w-full py-2.5 px-2.5 -mx-2.5 rounded-lg flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-primary-fixed/40 text-on-surface'
                        : 'hover:bg-surface-container-low text-on-surface'
                    }`}
                  >
                    <div className="min-w-0">
                      <span className="text-xs sm:text-sm font-bold block truncate">
                        {stat.hub.nameBn}{' '}
                        <span className="text-xs font-normal text-on-surface-variant">
                          ({stat.hub.nameEn})
                        </span>
                      </span>
                      <span className="text-[11px] text-on-surface-variant tabular-nums">
                        মোট মূল্য: {formatBdt(stat.totalAmount)}
                      </span>
                    </div>

                    <div className="text-right shrink-0 tabular-nums">
                      <span className="text-xs sm:text-sm font-bold text-primary block">
                        {toBengaliDigits(stat.count)}টি অর্ডার
                      </span>
                      <span className="text-[11px] text-on-surface-variant">
                        {toBengaliDigits(sharePct)}%
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {selectedRegionStat && (
            <div className="pt-4 border-t border-outline-variant/30">
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <p className="text-xs font-bold text-on-surface flex items-center gap-1.5">
                  <MapPin
                    className="w-3.5 h-3.5 text-primary shrink-0"
                    aria-hidden="true"
                  />
                  <span>{selectedRegionStat.hub.nameBn} — ঠিকানাসমূহ</span>
                </p>
                <span className="text-[11px] text-on-surface-variant tabular-nums">
                  {toBengaliDigits(selectedRegionStat.count)}টি
                </span>
              </div>

              <ul className="flex flex-col gap-2 max-h-52 overflow-y-auto pr-0.5">
                {selectedRegionStat.items.map((item) => (
                  <li
                    key={item.id}
                    className="rounded-lg bg-surface-container-low/80 border border-outline-variant/30 px-3 py-2.5 text-xs flex flex-col gap-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-on-surface truncate">
                        {item.customerName}
                      </span>
                      <span className="font-bold text-primary tabular-nums shrink-0">
                        {formatBdt(item.total)}
                      </span>
                    </div>
                    <p className="text-on-surface-variant leading-snug">
                      {item.address}
                    </p>
                    <div className="flex items-center justify-between gap-2 pt-0.5 text-[11px] text-on-surface-variant">
                      <span className="tabular-nums">
                        #{item.id} · {getStatusShortBn(item.status)}
                      </span>
                      {item.sourceOrder && (
                        <button
                          type="button"
                          onClick={() => onOpenReceipt(item.sourceOrder!)}
                          className="inline-flex items-center gap-1 font-semibold text-primary hover:underline whitespace-nowrap cursor-pointer"
                        >
                          <ReceiptText
                            className="w-3 h-3 shrink-0"
                            aria-hidden="true"
                          />
                          <span>রিসিট</span>
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
