import { type User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  OperationType,
  db,
  handleFirestoreError,
  isAdminUser,
} from '../firebase';
import {
  MAX_FEEDBACK_LENGTH,
  SPICE_PRODUCTS,
  type CartItem,
  type OrderFeedback,
  type OrderRecord,
  type OrderStatus,
  type SpiceWeight,
  getWeightLabel,
  sanitizeOrderTags,
  toEnglishDigits,
} from '../data/spices';

export interface CreateOrderPayload {
  customerName: string;
  phone: string;
  address: string;
  deliveryNotes?: string;
  deliveryZone: 'dhaka' | 'outside';
  paymentMethod: 'cod' | 'bkash' | 'nagad';
  transactionId?: string;
  items: Array<{
    productId: string;
    weight: SpiceWeight;
    quantity: number;
  }>;
}

interface FirestoreOrderDoc {
  orderId: string;
  receiptNumber: string;
  userId: string;
  customerName: string;
  phone: string;
  address: string;
  deliveryNotes?: string;
  deliveryZone: 'dhaka' | 'outside';
  paymentMethod: 'cod' | 'bkash' | 'nagad';
  paymentStatus: 'paid' | 'cod_due';
  transactionId?: string;
  items: CartItem[];
  subtotal: number;
  deliveryFee: number;
  total: number;
  status: OrderStatus;
  tags?: string[];
  feedback?: OrderFeedback;
  createdAtDisplay: string;
  createdAtTs: number;
}

function mapDocToOrderRecord(data: FirestoreOrderDoc): OrderRecord {
  const validFeedback =
    data.feedback &&
    typeof data.feedback.rating === 'number' &&
    data.feedback.rating >= 1 &&
    data.feedback.rating <= 5
      ? {
          rating: Math.round(data.feedback.rating),
          review:
            typeof data.feedback.review === 'string'
              ? data.feedback.review.slice(0, MAX_FEEDBACK_LENGTH)
              : '',
          submittedAt:
            typeof data.feedback.submittedAt === 'string'
              ? data.feedback.submittedAt
              : '',
        }
      : undefined;

  return {
    orderId: data.orderId,
    receiptNumber: data.receiptNumber,
    customerName: data.customerName,
    phone: data.phone,
    address: data.address,
    deliveryNotes: data.deliveryNotes,
    deliveryZone: data.deliveryZone,
    paymentMethod: data.paymentMethod,
    paymentStatus: data.paymentStatus,
    transactionId: data.transactionId,
    items: Array.isArray(data.items) ? data.items : [],
    subtotal: data.subtotal,
    deliveryFee: data.deliveryFee,
    total: data.total,
    status: data.status,
    tags: sanitizeOrderTags(data.tags),
    feedback: validFeedback,
    createdAt: data.createdAtDisplay,
    createdAtTs: data.createdAtTs,
  };
}

export async function syncUserProfile(user: User): Promise<void> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  const displayName = (user.displayName || user.email?.split('@')[0] || 'Customer')
    .trim()
    .slice(0, 100);
  const email = (user.email || '').trim().slice(0, 150);

  if (!email) return;

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        displayName,
        email,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        displayName,
        email,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeToOrders(
  user: User,
  onOrders: (orders: OrderRecord[]) => void,
  onError?: (error: Error) => void,
): Unsubscribe {
  const ordersCol = collection(db, 'orders');
  const q = isAdminUser(user)
    ? query(ordersCol, limit(100))
    : query(ordersCol, where('userId', '==', user.uid), limit(100));

  return onSnapshot(
    q,
    (snapshot) => {
      const list = snapshot.docs
        .map((docSnap) => mapDocToOrderRecord(docSnap.data() as FirestoreOrderDoc))
        .sort((a, b) => (b.createdAtTs ?? 0) - (a.createdAtTs ?? 0));
      onOrders(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'orders');
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) {
          onError(wrapped);
        }
      }
    },
  );
}

export async function createFirestoreOrder(
  user: User,
  payload: CreateOrderPayload,
): Promise<OrderRecord> {
  const customerName = payload.customerName.trim().slice(0, 100);
  const phone = payload.phone.trim().slice(0, 20);
  const address = payload.address.trim().slice(0, 300);
  const deliveryNotes = payload.deliveryNotes?.trim().slice(0, 300) || '';
  const transactionId = payload.transactionId?.trim().slice(0, 60) || '';

  if (customerName.length < 2) {
    throw new Error('অনুগ্রহ করে আপনার সঠিক নাম লিখুন।');
  }
  if (phone.length < 7) {
    throw new Error('অনুগ্রহ করে সঠিক মোবাইল নম্বর লিখুন।');
  }
  if (address.length < 4) {
    throw new Error('অনুগ্রহ করে সম্পূর্ণ ঠিকানা লিখুন।');
  }

  const verifiedItems: CartItem[] = payload.items.slice(0, 20).map((raw) => {
    const product = SPICE_PRODUCTS.find((p) => p.id === raw.productId);
    if (!product) {
      throw new Error('নির্বাচিত মসলাটি পাওয়া যায়নি।');
    }
    const resolvedWeight: SpiceWeight = product.isCombo
      ? 'combo'
      : raw.weight === '500g' && product.price500
        ? '500g'
        : '200g';
    const unitPrice =
      resolvedWeight === '500g' && product.price500
        ? product.price500
        : product.price200;
    const quantity = Math.min(99, Math.max(1, Math.floor(raw.quantity)));

    return {
      productId: product.id,
      nameBn: product.nameBn,
      nameEn: product.nameEn,
      weight: resolvedWeight,
      weightLabel: getWeightLabel(resolvedWeight),
      unitPrice,
      quantity,
      image: product.image,
    };
  });

  if (verifiedItems.length === 0) {
    throw new Error('অন্তত একটি মসলা নির্বাচন করুন।');
  }

  const subtotal = verifiedItems.reduce(
    (sum, item) => sum + item.unitPrice * item.quantity,
    0,
  );
  const deliveryFee =
    subtotal >= 1000 ? 0 : payload.deliveryZone === 'dhaka' ? 60 : 120;
  const total = subtotal + deliveryFee;

  const createdAtTs = Date.now();
  const suffix = String(createdAtTs).slice(-5);
  const year = new Date(createdAtTs).getFullYear();
  const orderId = `KM-${suffix}`;
  const receiptNumber = `MR-${year}-${suffix}`;
  const paymentStatus: 'paid' | 'cod_due' =
    payload.paymentMethod === 'cod' ? 'cod_due' : 'paid';
  const createdAtDisplay = `${new Date(createdAtTs).toLocaleDateString(
    'bn-BD',
    {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    },
  )}, ${new Date(createdAtTs).toLocaleTimeString('bn-BD', {
    hour: '2-digit',
    minute: '2-digit',
  })}`;

  const docData: Record<string, unknown> = {
    orderId,
    receiptNumber,
    userId: user.uid,
    customerName,
    phone,
    address,
    deliveryZone: payload.deliveryZone,
    paymentMethod: payload.paymentMethod,
    paymentStatus,
    items: verifiedItems,
    subtotal,
    deliveryFee,
    total,
    status: 'pending' as OrderStatus,
    createdAtDisplay,
    createdAtTs,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (deliveryNotes) {
    docData.deliveryNotes = deliveryNotes;
  }
  if (transactionId) {
    docData.transactionId = transactionId;
  }

  const path = `orders/${orderId}`;
  try {
    await setDoc(doc(db, 'orders', orderId), docData);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  return {
    orderId,
    receiptNumber,
    customerName,
    phone,
    address,
    deliveryNotes: deliveryNotes || undefined,
    deliveryZone: payload.deliveryZone,
    paymentMethod: payload.paymentMethod,
    paymentStatus,
    transactionId: transactionId || undefined,
    items: verifiedItems,
    subtotal,
    deliveryFee,
    total,
    status: 'pending',
    createdAt: createdAtDisplay,
    createdAtTs,
  };
}

export async function updateFirestoreOrderStatus(
  orderId: string,
  nextStatus: OrderStatus,
): Promise<void> {
  const path = `orders/${orderId}`;
  try {
    await updateDoc(doc(db, 'orders', orderId), {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateFirestoreOrderTags(
  orderId: string,
  nextTags: string[],
): Promise<string[]> {
  const cleaned = sanitizeOrderTags(nextTags);
  const path = `orders/${orderId}`;
  try {
    await updateDoc(doc(db, 'orders', orderId), {
      tags: cleaned,
      updatedAt: serverTimestamp(),
    });
    return cleaned;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function submitFirestoreOrderFeedback(
  orderId: string,
  rating: number,
  review: string,
): Promise<OrderFeedback> {
  const cleanRating = Math.min(5, Math.max(1, Math.round(rating)));
  const cleanReview = review.trim().slice(0, MAX_FEEDBACK_LENGTH);
  const submittedAt = new Date().toLocaleDateString('bn-BD', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  const feedback: OrderFeedback = {
    rating: cleanRating,
    review: cleanReview,
    submittedAt,
  };

  const path = `orders/${orderId}`;
  try {
    await updateDoc(doc(db, 'orders', orderId), {
      feedback,
      status: 'delivered',
      updatedAt: serverTimestamp(),
    });
    return feedback;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteFirestoreOrder(orderId: string): Promise<void> {
  const path = `orders/${orderId}`;
  try {
    await deleteDoc(doc(db, 'orders', orderId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function clearFirestoreOrders(orderIds: string[]): Promise<void> {
  for (const id of orderIds) {
    await deleteFirestoreOrder(id);
  }
}

export async function batchUpdateFirestoreOrderStatus(
  orderIds: string[],
  nextStatus: OrderStatus,
): Promise<void> {
  const uniqueIds = Array.from(new Set(orderIds.filter(Boolean))).slice(0, 100);
  if (uniqueIds.length === 0) return;

  try {
    const batch = writeBatch(db);
    for (const id of uniqueIds) {
      batch.update(doc(db, 'orders', id), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'orders');
  }
}

export async function batchDeleteFirestoreOrders(
  orderIds: string[],
): Promise<void> {
  const uniqueIds = Array.from(new Set(orderIds.filter(Boolean))).slice(0, 100);
  if (uniqueIds.length === 0) return;

  try {
    const batch = writeBatch(db);
    for (const id of uniqueIds) {
      batch.delete(doc(db, 'orders', id));
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'orders');
  }
}

export async function lookupFirestoreReceipts(
  user: User,
  rawQuery: string,
): Promise<OrderRecord[]> {
  const normalizedCode = toEnglishDigits(rawQuery)
    .trim()
    .replace(/^#/, '')
    .toUpperCase();
  const normalizedPhone = toEnglishDigits(rawQuery).replace(/[^\d]/g, '');

  const ordersCol = collection(db, 'orders');
  const q = isAdminUser(user)
    ? query(ordersCol, limit(100))
    : query(ordersCol, where('userId', '==', user.uid), limit(100));

  try {
    const snap = await getDocs(q);
    const allOrders = snap.docs
      .map((d) => mapDocToOrderRecord(d.data() as FirestoreOrderDoc))
      .sort((a, b) => (b.createdAtTs ?? 0) - (a.createdAtTs ?? 0));

    return allOrders.filter((order) => {
      const oid = order.orderId.toUpperCase();
      const rec = (order.receiptNumber ?? '').toUpperCase();
      const ph = toEnglishDigits(order.phone).replace(/[^\d]/g, '');

      if (oid === normalizedCode || rec === normalizedCode) return true;
      if (normalizedPhone.length >= 7 && ph.includes(normalizedPhone)) {
        return true;
      }
      if (
        /^\d{3,8}$/.test(normalizedCode) &&
        (oid.endsWith(normalizedCode) || rec.endsWith(normalizedCode))
      ) {
        return true;
      }
      return false;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'orders');
  }
}
