import { useEffect, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { CheckCircle2 } from 'lucide-react';
import { Navbar } from './components/Navbar';
import { HeroSection } from './components/HeroSection';
import { SpiceCatalog } from './components/SpiceCatalog';
import { WhyChooseUs } from './components/WhyChooseUs';
import { CustomerReviews } from './components/CustomerReviews';
import { QuickOrderSection } from './components/QuickOrderSection';
import { ReceiptLookupSection } from './components/ReceiptLookupSection';
import { OrderHistorySummary } from './components/OrderHistorySummary';
import { OrderHistorySection } from './components/OrderHistorySection';
import { MoneyReceiptModal } from './components/MoneyReceiptModal';
import {
  ShippedAlertBanner,
  type ShippedAlertItem,
} from './components/ShippedAlertBanner';
import { CartDrawer } from './components/CartDrawer';
import { Footer } from './components/Footer';
import {
  type CartItem,
  type OrderRecord,
  type OrderStatus,
  type SpiceProduct,
  type SpiceWeight,
  getWeightLabel,
  resolveMockOrderStatus,
  toBengaliDigits,
} from './data/spices';
import {
  type NotificationPermissionState,
  getNotificationPermissionState,
  playNotificationChime,
  requestBrowserNotificationPermission,
  sendShippedWebNotification,
} from './utils/notifications';
import { auth, googleProvider, isAdminUser } from './firebase';
import {
  type CreateOrderPayload,
  batchDeleteFirestoreOrders,
  batchUpdateFirestoreOrderStatus,
  clearFirestoreOrders,
  createFirestoreOrder,
  deleteFirestoreOrder,
  lookupFirestoreReceipts,
  submitFirestoreOrderFeedback,
  subscribeToOrders,
  syncUserProfile,
  updateFirestoreOrderStatus,
  updateFirestoreOrderTags,
} from './services/firestoreOrders';

const CART_STORAGE_KEY = 'khati_mosla_cart_v1';

export default function App() {
  const [activeSection, setActiveSection] = useState('home');
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [quickSelectKey, setQuickSelectKey] = useState('turmeric:200g');
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isLoadingOrders, setIsLoadingOrders] = useState(true);
  const [activeReceipt, setActiveReceipt] = useState<OrderRecord | null>(null);
  const [printReceiptNonce, setPrintReceiptNonce] = useState(0);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [shippedAlerts, setShippedAlerts] = useState<ShippedAlertItem[]>([]);
  const [user, setUser] = useState<User | null>(null);
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [notificationPermission, setNotificationPermission] =
    useState<NotificationPermissionState>(() =>
      getNotificationPermissionState(),
    );
  const [prefillOrder, setPrefillOrder] = useState<{
    order: OrderRecord;
    nonce: number;
  } | null>(null);

  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem(CART_STORAGE_KEY);
      return saved ? (JSON.parse(saved) as CartItem[]) : [];
    } catch {
      return [];
    }
  });

  const [recentOrders, setRecentOrders] = useState<OrderRecord[]>([]);
  const prevStatusesRef = useRef<Record<string, OrderStatus>>({});
  const hasSeededStatusesRef = useRef(false);

  const isAdmin = isAdminUser(user);

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // Ignore storage quota issues
    }
  }, [cart]);

  // Listen to Firebase Auth state
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setIsAuthReady(true);
      if (nextUser) {
        void syncUserProfile(nextUser).catch(() => {});
      }
    });
    return () => unsubscribe();
  }, []);

  // Shared 5-second clock for synchronized order status updates & transition alerts
  useEffect(() => {
    if (recentOrders.length === 0) return;
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 5000);
    return () => window.clearInterval(timer);
  }, [recentOrders.length]);

  // Sync orders: Cloud Firestore real-time stream when signed in, Express SQLite backend for guests
  useEffect(() => {
    if (!isAuthReady) return;
    let cancelled = false;
    setIsLoadingOrders(true);
    hasSeededStatusesRef.current = false;

    if (user) {
      const unsub = subscribeToOrders(
        user,
        (orders) => {
          if (cancelled) return;
          if (!hasSeededStatusesRef.current) {
            const seedNow = Date.now();
            const initialStatuses: Record<string, OrderStatus> = {};
            orders.forEach((order, index) => {
              initialStatuses[order.orderId] = resolveMockOrderStatus(
                order,
                index,
                seedNow,
              );
            });
            prevStatusesRef.current = initialStatuses;
            hasSeededStatusesRef.current = true;
            setNowMs(seedNow);
          }
          setRecentOrders(orders);
          setIsLoadingOrders(false);
        },
        () => {
          if (!cancelled) {
            hasSeededStatusesRef.current = true;
            setIsLoadingOrders(false);
          }
        },
      );

      return () => {
        cancelled = true;
        unsub();
      };
    }

    const fetchGuestOrders = async () => {
      try {
        const res = await fetch('/api/orders');
        if (!res.ok) return;
        const data = (await res.json()) as { orders?: OrderRecord[] };
        if (!cancelled && Array.isArray(data.orders)) {
          const seedNow = Date.now();
          const initialStatuses: Record<string, OrderStatus> = {};
          data.orders.forEach((order, index) => {
            initialStatuses[order.orderId] = resolveMockOrderStatus(
              order,
              index,
              seedNow,
            );
          });
          prevStatusesRef.current = initialStatuses;
          hasSeededStatusesRef.current = true;
          setNowMs(seedNow);
          setRecentOrders(data.orders);
        }
      } catch {
        // Keep current state if Express API is unreachable
      } finally {
        if (!cancelled) {
          hasSeededStatusesRef.current = true;
          setIsLoadingOrders(false);
        }
      }
    };

    void fetchGuestOrders();
    return () => {
      cancelled = true;
    };
  }, [isAuthReady, user]);

  // Detect any Pending -> Shipped transition (manual or automatic time-based)
  useEffect(() => {
    if (!hasSeededStatusesRef.current) return;

    const prevMap = prevStatusesRef.current;
    const nextMap: Record<string, OrderStatus> = {};
    const newlyShipped: OrderRecord[] = [];

    recentOrders.forEach((order, index) => {
      const currentStatus = resolveMockOrderStatus(order, index, nowMs);
      nextMap[order.orderId] = currentStatus;

      if (prevMap[order.orderId] === 'pending' && currentStatus === 'shipped') {
        newlyShipped.push(order);
      }
    });

    prevStatusesRef.current = nextMap;

    if (newlyShipped.length > 0) {
      playNotificationChime();
      for (const shippedOrder of newlyShipped) {
        const sentBrowserNotification =
          sendShippedWebNotification(shippedOrder);
        const alertId = `${shippedOrder.orderId}-${Date.now()}`;

        setShippedAlerts((prev) => [
          { id: alertId, order: shippedOrder, sentBrowserNotification },
          ...prev.slice(0, 2),
        ]);

        window.setTimeout(() => {
          setShippedAlerts((prev) => prev.filter((item) => item.id !== alertId));
        }, 9000);
      }
    }
  }, [recentOrders, nowMs]);

  useEffect(() => {
    const sectionIds = [
      'home',
      'spices',
      'order',
      'receipt-check',
      'order-history',
    ];
    const handleScroll = () => {
      const scrollY = window.scrollY + 120;
      let current = 'home';
      for (const id of sectionIds) {
        const el = document.getElementById(id);
        if (el && el.offsetTop <= scrollY) {
          current = id;
        }
      }
      setActiveSection(current);
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    window.setTimeout(() => {
      setToastMessage((curr) => (curr === msg ? null : curr));
    }, 2800);
  };

  const handleSignInWithGoogle = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
      showToast('Google অ্যাকাউন্ট সফলভাবে সংযুক্ত হয়েছে');
    } catch {
      showToast('লগইন সম্পন্ন হয়নি। অনুগ্রহ করে আবার চেষ্টা করুন।');
    }
  };

  const handleSignOut = async () => {
    try {
      await signOut(auth);
      showToast('অ্যাকাউন্ট থেকে লগআউট হয়েছে');
    } catch {
      showToast('লগআউট করতে সমস্যা হয়েছে');
    }
  };

  const handleEnableNotifications = async () => {
    const result = await requestBrowserNotificationPermission();
    setNotificationPermission(result);
    if (result === 'granted') {
      showToast('ব্রাউজার শিপমেন্ট নোটিফিকেশন চালু হয়েছে');
    } else if (result === 'denied') {
      showToast('ব্রাউজার নোটিফিকেশন বন্ধ আছে — ইন-অ্যাপ অ্যালার্ট দেখানো হবে');
    } else {
      showToast('ইন-অ্যাপ শিপমেন্ট অ্যালার্ট সক্রিয় রয়েছে');
    }
  };

  const handleAddToCart = (product: SpiceProduct, weight: SpiceWeight) => {
    const unitPrice =
      weight === '500g' && product.price500 ? product.price500 : product.price200;
    const weightLabel = getWeightLabel(weight);

    setCart((prev) => {
      const existing = prev.find(
        (item) => item.productId === product.id && item.weight === weight,
      );
      if (existing) {
        return prev.map((item) =>
          item.productId === product.id && item.weight === weight
            ? { ...item, quantity: item.quantity + 1 }
            : item,
        );
      }
      return [
        ...prev,
        {
          productId: product.id,
          nameBn: product.nameBn,
          nameEn: product.nameEn,
          weight,
          weightLabel,
          unitPrice,
          quantity: 1,
          image: product.image,
        },
      ];
    });

    setQuickSelectKey(`${product.id}:${weight}`);
    showToast(`${product.nameBn} (${weightLabel}) কার্টে যোগ হয়েছে`);
  };

  const handleUpdateQuantity = (
    productId: string,
    weight: SpiceWeight,
    delta: number,
  ) => {
    setCart((prev) =>
      prev
        .map((item) =>
          item.productId === productId && item.weight === weight
            ? { ...item, quantity: item.quantity + delta }
            : item,
        )
        .filter((item) => item.quantity > 0),
    );
  };

  const handleRemoveItem = (productId: string, weight: SpiceWeight) => {
    setCart((prev) =>
      prev.filter(
        (item) => !(item.productId === productId && item.weight === weight),
      ),
    );
  };

  const handleProceedToCheckout = () => {
    setIsCartOpen(false);
    const orderEl = document.getElementById('order');
    if (orderEl) {
      orderEl.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const handleSubmitOrder = async (
    payload: CreateOrderPayload,
  ): Promise<OrderRecord> => {
    if (user) {
      const created = await createFirestoreOrder(user, payload);
      prevStatusesRef.current[created.orderId] = created.status ?? 'pending';
      setNowMs(Date.now());
      setCart([]);
      showToast(
        `অর্ডার #${created.orderId} ক্লাউড ডেটাবেসে সংরক্ষিত হয়েছে (রিসিট: ${created.receiptNumber ?? created.orderId})`,
      );
      return created;
    }

    const response = await fetch('/api/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    const data = (await response.json()) as {
      order?: OrderRecord;
      error?: string;
    };

    if (!response.ok || !data.order) {
      throw new Error(data.error ?? 'অর্ডার সম্পন্ন করতে সমস্যা হয়েছে।');
    }

    prevStatusesRef.current[data.order.orderId] = data.order.status ?? 'pending';
    setNowMs(Date.now());
    setRecentOrders((prev) => [data.order!, ...prev]);
    setCart([]);
    showToast(
      `অর্ডার #${data.order.orderId} সফলভাবে সংরক্ষিত হয়েছে (রিসিট: ${data.order.receiptNumber ?? data.order.orderId})`,
    );
    return data.order;
  };

  const mergeItemsIntoCart = (itemsToAdd: CartItem[]) => {
    setCart((prev) => {
      const next = [...prev];
      for (const incoming of itemsToAdd) {
        const idx = next.findIndex(
          (item) =>
            item.productId === incoming.productId &&
            item.weight === incoming.weight,
        );
        if (idx >= 0) {
          next[idx] = {
            ...next[idx],
            quantity: next[idx].quantity + incoming.quantity,
          };
        } else {
          next.push({ ...incoming });
        }
      }
      return next;
    });
  };

  const handleAddOrderToCart = (order: OrderRecord) => {
    mergeItemsIntoCart(order.items);
    showToast(`অর্ডার #${order.orderId} এর মসলাগুলো কার্টে যোগ হয়েছে`);
  };

  const handleReorderNow = (order: OrderRecord) => {
    setCart(order.items.map((item) => ({ ...item })));
    setPrefillOrder({ order, nonce: Date.now() });
    showToast(`অর্ডার #${order.orderId} পুনরায় অর্ডারের জন্য প্রস্তুত`);
    const orderEl = document.getElementById('order');
    if (orderEl) {
      orderEl.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const handleDeleteOrder = async (orderId: string) => {
    try {
      if (user) {
        await deleteFirestoreOrder(orderId);
      } else {
        const res = await fetch(`/api/orders/${encodeURIComponent(orderId)}`, {
          method: 'DELETE',
        });
        if (!res.ok) {
          showToast('অর্ডার মুছতে সমস্যা হয়েছে');
          return;
        }
        setRecentOrders((prev) =>
          prev.filter((order) => order.orderId !== orderId),
        );
      }
      showToast(`অর্ডার #${orderId} ইতিহাস থেকে মুছে ফেলা হয়েছে`);
    } catch {
      showToast('অর্ডার মুছতে সমস্যা হয়েছে');
    }
  };

  const handleClearHistory = async () => {
    try {
      if (user) {
        await clearFirestoreOrders(recentOrders.map((o) => o.orderId));
      } else {
        const res = await fetch('/api/orders', { method: 'DELETE' });
        if (!res.ok) {
          showToast('ইতিহাস মুছতে সমস্যা হয়েছে');
          return;
        }
        setRecentOrders([]);
      }
      showToast('সকল অর্ডার ইতিহাস মুছে ফেলা হয়েছে');
    } catch {
      showToast('ইতিহাস মুছতে সমস্যা হয়েছে');
    }
  };

  const handleAdvanceOrderStatus = async (
    orderId: string,
    nextStatus: OrderStatus,
  ) => {
    try {
      if (user) {
        await updateFirestoreOrderStatus(orderId, nextStatus);
        setNowMs(Date.now());
      } else {
        const res = await fetch(
          `/api/orders/${encodeURIComponent(orderId)}/status`,
          {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ status: nextStatus }),
          },
        );
        if (!res.ok) {
          showToast('স্ট্যাটাস আপডেট করতে সমস্যা হয়েছে');
          return;
        }
        const data = (await res.json()) as { order?: OrderRecord };
        setNowMs(Date.now());
        setRecentOrders((prev) =>
          prev.map((order) =>
            order.orderId === orderId
              ? (data.order ?? { ...order, status: nextStatus })
              : order,
          ),
        );
      }

      if (nextStatus !== 'shipped') {
        const statusLabels: Record<OrderStatus, string> = {
          pending: 'অপেক্ষমাণ',
          shipped: 'পাঠানো হয়েছে',
          delivered: 'ডেলিভারি সম্পন্ন',
        };
        showToast(`অর্ডার #${orderId} এখন: ${statusLabels[nextStatus]}`);
      }
    } catch {
      showToast('স্ট্যাটাস আপডেট করতে সমস্যা হয়েছে');
    }
  };

  const handleUpdateOrderTags = async (orderId: string, nextTags: string[]) => {
    try {
      if (user) {
        const savedTags = await updateFirestoreOrderTags(orderId, nextTags);
        setActiveReceipt((prev) =>
          prev && prev.orderId === orderId ? { ...prev, tags: savedTags } : prev,
        );
      } else {
        const res = await fetch(
          `/api/orders/${encodeURIComponent(orderId)}/tags`,
          {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ tags: nextTags }),
          },
        );
        if (!res.ok) {
          showToast('ট্যাগ আপডেট করতে সমস্যা হয়েছে');
          return;
        }
        const data = (await res.json()) as { order?: OrderRecord };
        const updatedTags = data.order?.tags ?? nextTags;
        setRecentOrders((prev) =>
          prev.map((order) =>
            order.orderId === orderId
              ? (data.order ?? { ...order, tags: updatedTags })
              : order,
          ),
        );
        setActiveReceipt((prev) =>
          prev && prev.orderId === orderId
            ? { ...prev, tags: updatedTags }
            : prev,
        );
      }
    } catch {
      showToast('ট্যাগ আপডেট করতে সমস্যা হয়েছে');
    }
  };

  const handleSubmitOrderFeedback = async (
    orderId: string,
    rating: number,
    review: string,
  ) => {
    try {
      if (user) {
        const saved = await submitFirestoreOrderFeedback(
          orderId,
          rating,
          review,
        );
        setActiveReceipt((prev) =>
          prev && prev.orderId === orderId
            ? { ...prev, feedback: saved, status: 'delivered' }
            : prev,
        );
      } else {
        const res = await fetch(
          `/api/orders/${encodeURIComponent(orderId)}/feedback`,
          {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ rating, review }),
          },
        );
        if (!res.ok) {
          showToast('মতামত সংরক্ষণ করতে সমস্যা হয়েছে');
          return;
        }
        const data = (await res.json()) as { order?: OrderRecord };
        setRecentOrders((prev) =>
          prev.map((order) =>
            order.orderId === orderId && data.order ? data.order : order,
          ),
        );
        setActiveReceipt((prev) =>
          prev && prev.orderId === orderId && data.order ? data.order : prev,
        );
      }

      showToast(
        `অর্ডার #${orderId} এর ${toBengaliDigits(rating)} স্টার মতামত সংরক্ষিত হয়েছে — ধন্যবাদ!`,
      );
    } catch {
      showToast('মতামত সংরক্ষণ করতে সমস্যা হয়েছে');
    }
  };

  const handleBatchUpdateOrderStatus = async (
    orderIds: string[],
    nextStatus: OrderStatus,
  ) => {
    const uniqueIds = Array.from(new Set(orderIds));
    if (uniqueIds.length === 0) return;

    const statusLabels: Record<OrderStatus, string> = {
      pending: 'অপেক্ষমাণ',
      shipped: 'পাঠানো হয়েছে',
      delivered: 'ডেলিভারি সম্পন্ন',
    };

    try {
      if (user) {
        if (!isAdmin) {
          showToast('ব্যাচ আপডেট শুধুমাত্র অ্যাডমিনের জন্য প্রযোজ্য');
          return;
        }
        await batchUpdateFirestoreOrderStatus(uniqueIds, nextStatus);
        setNowMs(Date.now());
      } else {
        const res = await fetch('/api/orders/batch/status', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ orderIds: uniqueIds, status: nextStatus }),
        });
        if (!res.ok) {
          showToast('ব্যাচ স্ট্যাটাস আপডেট করতে সমস্যা হয়েছে');
          return;
        }
        const data = (await res.json()) as { orders?: OrderRecord[] };
        setNowMs(Date.now());
        if (Array.isArray(data.orders)) {
          setRecentOrders(data.orders);
        } else {
          const idSet = new Set(uniqueIds);
          setRecentOrders((prev) =>
            prev.map((order) =>
              idSet.has(order.orderId)
                ? { ...order, status: nextStatus }
                : order,
            ),
          );
        }
      }

      const idSet = new Set(uniqueIds);
      setActiveReceipt((prev) =>
        prev && idSet.has(prev.orderId)
          ? { ...prev, status: nextStatus }
          : prev,
      );

      showToast(
        `${toBengaliDigits(uniqueIds.length)}টি অর্ডারের স্ট্যাটাস “${statusLabels[nextStatus]}” করা হয়েছে`,
      );
    } catch {
      showToast('ব্যাচ স্ট্যাটাস আপডেট করতে সমস্যা হয়েছে');
    }
  };

  const handleBatchDeleteOrders = async (orderIds: string[]) => {
    const uniqueIds = Array.from(new Set(orderIds));
    if (uniqueIds.length === 0) return;

    try {
      if (user) {
        if (!isAdmin) {
          showToast('ব্যাচ ডিলিট শুধুমাত্র অ্যাডমিনের জন্য প্রযোজ্য');
          return;
        }
        await batchDeleteFirestoreOrders(uniqueIds);
      } else {
        const res = await fetch('/api/orders/batch/delete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ orderIds: uniqueIds }),
        });
        if (!res.ok) {
          showToast('নির্বাচিত অর্ডার মুছতে সমস্যা হয়েছে');
          return;
        }
        const idSet = new Set(uniqueIds);
        setRecentOrders((prev) =>
          prev.filter((order) => !idSet.has(order.orderId)),
        );
      }

      const idSet = new Set(uniqueIds);
      setActiveReceipt((prev) =>
        prev && idSet.has(prev.orderId) ? null : prev,
      );

      showToast(`${toBengaliDigits(uniqueIds.length)}টি অর্ডার মুছে ফেলা হয়েছে`);
    } catch {
      showToast('নির্বাচিত অর্ডার মুছতে সমস্যা হয়েছে');
    }
  };

  const handleLookupReceipts = async (queryText: string): Promise<OrderRecord[]> => {
    if (user) {
      return lookupFirestoreReceipts(user, queryText);
    }

    const response = await fetch(
      `/api/receipts/check?q=${encodeURIComponent(queryText)}`,
    );
    const data = (await response.json()) as {
      receipts?: OrderRecord[];
      error?: string;
    };
    if (!response.ok) {
      throw new Error(data.error ?? 'মানি রিসিট যাচাই করতে সমস্যা হয়েছে।');
    }
    return Array.isArray(data.receipts) ? data.receipts : [];
  };

  const handleOpenReceipt = async (order: OrderRecord) => {
    if (!user) {
      const code = order.receiptNumber ?? order.orderId;
      try {
        const res = await fetch(`/api/receipts/${encodeURIComponent(code)}`);
        if (res.ok) {
          const data = (await res.json()) as { receipt?: OrderRecord };
          if (data.receipt) {
            setActiveReceipt(data.receipt);
            return;
          }
        }
      } catch {
        // Fallback to in-memory order
      }
    }
    setActiveReceipt(order);
  };

  const handlePrintReceipt = (order: OrderRecord) => {
    setActiveReceipt(order);
    setPrintReceiptNonce(Date.now());
  };

  const handleDismissShippedAlert = (id: string) => {
    setShippedAlerts((prev) => prev.filter((item) => item.id !== id));
  };

  const activeReceiptStatus: OrderStatus = activeReceipt
    ? resolveMockOrderStatus(
        activeReceipt,
        Math.max(
          0,
          recentOrders.findIndex((o) => o.orderId === activeReceipt.orderId),
        ),
        nowMs,
      )
    : 'pending';

  const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <div className="min-h-screen flex flex-col bg-surface text-on-surface">
      <Navbar
        activeSection={activeSection}
        cartCount={cartCount}
        onOpenCart={() => setIsCartOpen(true)}
      />

      <main className="flex-1 pt-16">
        <HeroSection />
        <SpiceCatalog onAddToCart={handleAddToCart} />
        <WhyChooseUs />
        <CustomerReviews />
        <QuickOrderSection
          cart={cart}
          quickSelectKey={quickSelectKey}
          onQuickSelectChange={setQuickSelectKey}
          onUpdateQuantity={handleUpdateQuantity}
          onRemoveItem={handleRemoveItem}
          onSubmitOrder={handleSubmitOrder}
          onOpenReceipt={handleOpenReceipt}
          prefillOrder={prefillOrder}
          user={user}
          isAdmin={isAdmin}
          isAuthReady={isAuthReady}
          onSignIn={handleSignInWithGoogle}
          onSignOut={handleSignOut}
        />
        <ReceiptLookupSection
          recentOrders={recentOrders}
          onLookupReceipts={handleLookupReceipts}
          onOpenReceipt={handleOpenReceipt}
          onReorderNow={handleReorderNow}
        />
        <OrderHistorySummary orders={recentOrders} nowMs={nowMs} />
        <OrderHistorySection
          orders={recentOrders}
          nowMs={nowMs}
          isLoading={isLoadingOrders}
          isAdmin={isAdmin}
          isSignedIn={Boolean(user)}
          notificationPermission={notificationPermission}
          onEnableNotifications={handleEnableNotifications}
          onReorderNow={handleReorderNow}
          onAddOrderToCart={handleAddOrderToCart}
          onDeleteOrder={handleDeleteOrder}
          onClearHistory={handleClearHistory}
          onAdvanceStatus={handleAdvanceOrderStatus}
          onUpdateTags={handleUpdateOrderTags}
          onSubmitFeedback={handleSubmitOrderFeedback}
          onBatchUpdateStatus={handleBatchUpdateOrderStatus}
          onBatchDeleteOrders={handleBatchDeleteOrders}
          onOpenReceipt={handleOpenReceipt}
          onPrintReceipt={handlePrintReceipt}
        />
      </main>

      <Footer />

      <CartDrawer
        isOpen={isCartOpen}
        items={cart}
        onClose={() => setIsCartOpen(false)}
        onUpdateQuantity={handleUpdateQuantity}
        onRemoveItem={handleRemoveItem}
        onProceedToCheckout={handleProceedToCheckout}
      />

      <MoneyReceiptModal
        receipt={activeReceipt}
        status={activeReceiptStatus}
        autoPrintNonce={printReceiptNonce}
        onClose={() => setActiveReceipt(null)}
      />

      <ShippedAlertBanner
        alerts={shippedAlerts}
        onDismiss={handleDismissShippedAlert}
        onViewReceipt={handleOpenReceipt}
      />

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-40 max-w-sm bg-on-surface text-surface px-4 py-3 rounded-lg shadow-lg flex items-center gap-3 text-sm font-medium no-print"
        >
          <CheckCircle2
            className="w-4 h-4 text-tertiary-fixed shrink-0"
            aria-hidden="true"
          />
          <span>{toastMessage}</span>
          <button
            type="button"
            onClick={() => setIsCartOpen(true)}
            className="ml-1 text-primary-fixed font-bold hover:underline whitespace-nowrap cursor-pointer"
          >
            দেখুন
          </button>
        </div>
      )}
    </div>
  );
}
