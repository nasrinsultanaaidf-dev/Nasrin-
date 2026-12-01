import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import {
  MAX_FEEDBACK_LENGTH,
  MAX_ORDER_TAGS,
  SPICE_PRODUCTS,
  getWeightLabel,
  sanitizeOrderTags,
  toEnglishDigits,
  type CartItem,
  type OrderFeedback,
  type OrderRecord,
  type OrderStatus,
  type SpiceWeight,
} from './src/data/spices.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

// Initialize SQLite database inside confined /data directory
const DATA_DIR = path.resolve(__dirname, 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}
const DB_PATH = path.resolve(DATA_DIR, 'khati_mosla.db');
const db = new DatabaseSync(DB_PATH);

db.exec(`
  CREATE TABLE IF NOT EXISTS orders (
    order_id TEXT PRIMARY KEY,
    receipt_number TEXT UNIQUE NOT NULL,
    customer_name TEXT NOT NULL,
    phone TEXT NOT NULL,
    phone_normalized TEXT NOT NULL,
    address TEXT NOT NULL,
    delivery_notes TEXT,
    delivery_zone TEXT NOT NULL,
    payment_method TEXT NOT NULL,
    payment_status TEXT NOT NULL,
    transaction_id TEXT,
    items_json TEXT NOT NULL,
    subtotal INTEGER NOT NULL,
    delivery_fee INTEGER NOT NULL,
    total INTEGER NOT NULL,
    status TEXT NOT NULL,
    tags_json TEXT,
    feedback_json TEXT,
    created_at TEXT NOT NULL,
    created_at_ts INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_orders_created_ts ON orders (created_at_ts DESC);
  CREATE INDEX IF NOT EXISTS idx_orders_phone_norm ON orders (phone_normalized);
  CREATE INDEX IF NOT EXISTS idx_orders_receipt_no ON orders (receipt_number);
`);

// Safely migrate existing databases missing delivery_notes, tags_json, or feedback_json columns
const orderColumns = db.prepare('PRAGMA table_info(orders)').all() as Array<{
  name: string;
}>;
if (!orderColumns.some((col) => col.name === 'delivery_notes')) {
  db.exec('ALTER TABLE orders ADD COLUMN delivery_notes TEXT');
}
if (!orderColumns.some((col) => col.name === 'tags_json')) {
  db.exec('ALTER TABLE orders ADD COLUMN tags_json TEXT');
}
if (!orderColumns.some((col) => col.name === 'feedback_json')) {
  db.exec('ALTER TABLE orders ADD COLUMN feedback_json TEXT');
}

interface OrderRow {
  order_id: string;
  receipt_number: string;
  customer_name: string;
  phone: string;
  phone_normalized: string;
  address: string;
  delivery_notes: string | null;
  delivery_zone: 'dhaka' | 'outside';
  payment_method: 'cod' | 'bkash' | 'nagad';
  payment_status: 'paid' | 'cod_due';
  transaction_id: string | null;
  items_json: string;
  subtotal: number;
  delivery_fee: number;
  total: number;
  status: OrderStatus;
  tags_json: string | null;
  feedback_json: string | null;
  created_at: string;
  created_at_ts: number;
}

const VALID_STATUSES: ReadonlySet<OrderStatus> = new Set([
  'pending',
  'shipped',
  'delivered',
]);
const VALID_ZONES = new Set(['dhaka', 'outside']);
const VALID_PAYMENTS = new Set(['cod', 'bkash', 'nagad']);
const VALID_WEIGHTS: ReadonlySet<SpiceWeight> = new Set([
  '200g',
  '500g',
  'combo',
]);

function rowToOrderRecord(row: OrderRow): OrderRecord {
  let items: CartItem[] = [];
  try {
    const parsed = JSON.parse(row.items_json);
    if (Array.isArray(parsed)) {
      items = parsed as CartItem[];
    }
  } catch {
    items = [];
  }

  let tags: string[] = [];
  if (row.tags_json) {
    try {
      tags = sanitizeOrderTags(JSON.parse(row.tags_json));
    } catch {
      tags = [];
    }
  }

  let feedback: OrderFeedback | undefined;
  if (row.feedback_json) {
    try {
      const parsed = JSON.parse(row.feedback_json) as Partial<OrderFeedback>;
      if (
        typeof parsed.rating === 'number' &&
        Number.isInteger(parsed.rating) &&
        parsed.rating >= 1 &&
        parsed.rating <= 5
      ) {
        feedback = {
          rating: parsed.rating,
          review:
            typeof parsed.review === 'string'
              ? parsed.review.slice(0, MAX_FEEDBACK_LENGTH)
              : '',
          submittedAt:
            typeof parsed.submittedAt === 'string' ? parsed.submittedAt : '',
        };
      }
    } catch {
      feedback = undefined;
    }
  }

  return {
    orderId: row.order_id,
    receiptNumber: row.receipt_number,
    customerName: row.customer_name,
    phone: row.phone,
    address: row.address,
    deliveryNotes: row.delivery_notes ?? undefined,
    deliveryZone: row.delivery_zone,
    paymentMethod: row.payment_method,
    paymentStatus: row.payment_status,
    transactionId: row.transaction_id ?? undefined,
    items,
    subtotal: row.subtotal,
    deliveryFee: row.delivery_fee,
    total: row.total,
    status: row.status,
    tags,
    feedback,
    createdAt: row.created_at,
    createdAtTs: row.created_at_ts,
  };
}

function normalizePhone(input: string): string {
  return toEnglishDigits(input).replace(/[^\d]/g, '');
}

function normalizeCode(input: string): string {
  return toEnglishDigits(input).trim().replace(/^#/, '').toUpperCase();
}

function nextSequenceNumber(): number {
  const row = db
    .prepare('SELECT COUNT(*) as count FROM orders')
    .get() as { count: number };
  const base = 1041 + (row?.count ?? 0);
  // Ensure uniqueness even if earlier orders were deleted
  let candidate = base;
  const checkStmt = db.prepare(
    'SELECT 1 FROM orders WHERE order_id = ? LIMIT 1',
  );
  while (checkStmt.get(`KM-${candidate}`)) {
    candidate += 1;
  }
  return candidate;
}

const app = express();
app.use(express.json({ limit: '64kb' }));

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

// List all orders (optionally filtered by status)
app.get('/api/orders', (req, res) => {
  try {
    const rawStatus =
      typeof req.query.status === 'string' ? req.query.status.trim() : '';

    if (rawStatus && rawStatus !== 'all') {
      if (!VALID_STATUSES.has(rawStatus as OrderStatus)) {
        res.status(400).json({ error: 'অবৈধ অর্ডার স্ট্যাটাস।' });
        return;
      }
      const rows = db
        .prepare(
          'SELECT * FROM orders WHERE status = ? ORDER BY created_at_ts DESC LIMIT 100',
        )
        .all(rawStatus) as unknown as OrderRow[];
      res.json({ orders: rows.map(rowToOrderRecord) });
      return;
    }

    const rows = db
      .prepare('SELECT * FROM orders ORDER BY created_at_ts DESC LIMIT 100')
      .all() as unknown as OrderRow[];
    res.json({ orders: rows.map(rowToOrderRecord) });
  } catch (err) {
    console.error('GET /api/orders error:', err);
    res.status(500).json({ error: 'অর্ডার তালিকা লোড করতে সমস্যা হয়েছে।' });
  }
});

// Create a new order with server-authoritative pricing and official money receipt
app.post('/api/orders', (req, res) => {
  try {
    const body = req.body as Record<string, unknown> | null;
    if (!body || typeof body !== 'object') {
      res.status(400).json({ error: 'সঠিক অর্ডার তথ্য প্রদান করুন।' });
      return;
    }

    const customerName =
      typeof body.customerName === 'string' ? body.customerName.trim() : '';
    const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
    const address =
      typeof body.address === 'string' ? body.address.trim() : '';
    const deliveryNotes =
      typeof body.deliveryNotes === 'string' ? body.deliveryNotes.trim() : '';
    const deliveryZone =
      typeof body.deliveryZone === 'string' ? body.deliveryZone : '';
    const paymentMethod =
      typeof body.paymentMethod === 'string' ? body.paymentMethod : '';
    const transactionId =
      typeof body.transactionId === 'string' ? body.transactionId.trim() : '';
    const rawItems = Array.isArray(body.items) ? body.items : [];

    if (customerName.length < 2 || customerName.length > 100) {
      res
        .status(400)
        .json({ error: 'অনুগ্রহ করে আপনার সঠিক নাম লিখুন (২-১০০ অক্ষর)।' });
      return;
    }

    const phoneNormalized = normalizePhone(phone);
    if (phoneNormalized.length < 7 || phoneNormalized.length > 15) {
      res
        .status(400)
        .json({ error: 'অনুগ্রহ করে একটি সঠিক মোবাইল নম্বর লিখুন।' });
      return;
    }

    if (address.length < 4 || address.length > 300) {
      res.status(400).json({ error: 'অনুগ্রহ করে সম্পূর্ণ ঠিকানা লিখুন।' });
      return;
    }

    if (deliveryNotes.length > 300) {
      res
        .status(400)
        .json({ error: 'ডেলিভারি নির্দেশনা সর্বোচ্চ ৩০০ অক্ষরের মধ্যে লিখুন।' });
      return;
    }

    if (!VALID_ZONES.has(deliveryZone)) {
      res.status(400).json({ error: 'সঠিক ডেলিভারি এলাকা নির্বাচন করুন।' });
      return;
    }

    if (!VALID_PAYMENTS.has(paymentMethod)) {
      res
        .status(400)
        .json({ error: 'সঠিক মূল্য পরিশোধের মাধ্যম নির্বাচন করুন।' });
      return;
    }

    if (
      (paymentMethod === 'bkash' || paymentMethod === 'nagad') &&
      (transactionId.length < 4 || transactionId.length > 60)
    ) {
      res.status(400).json({
        error: `${paymentMethod === 'bkash' ? 'বিকাশ' : 'নগদ'} পেমেন্টের জন্য সঠিক ট্রানজেকশন আইডি (TrxID) লিখুন।`,
      });
      return;
    }

    if (rawItems.length === 0 || rawItems.length > 20) {
      res.status(400).json({ error: 'অন্তত একটি পণ্য নির্বাচন করুন।' });
      return;
    }

    // Recompute every item's price strictly from server catalog
    const verifiedItems: CartItem[] = [];
    for (const rawItem of rawItems) {
      if (!rawItem || typeof rawItem !== 'object') {
        res.status(400).json({ error: 'পণ্যের তথ্য সঠিক নয়।' });
        return;
      }
      const itemObj = rawItem as Record<string, unknown>;
      const productId =
        typeof itemObj.productId === 'string' ? itemObj.productId : '';
      const weight =
        typeof itemObj.weight === 'string' ? (itemObj.weight as SpiceWeight) : null;
      const quantity =
        typeof itemObj.quantity === 'number'
          ? Math.floor(itemObj.quantity)
          : NaN;

      const catalogProduct = SPICE_PRODUCTS.find((p) => p.id === productId);
      if (!catalogProduct || !weight || !VALID_WEIGHTS.has(weight)) {
        res.status(400).json({ error: 'নির্বাচিত পণ্য বা ওজন সঠিক নয়।' });
        return;
      }

      if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) {
        res.status(400).json({ error: 'পণ্যের পরিমাণ ১ থেকে ৯৯ এর মধ্যে হতে হবে।' });
        return;
      }

      const resolvedWeight: SpiceWeight = catalogProduct.isCombo
        ? 'combo'
        : weight === '500g' && catalogProduct.price500
          ? '500g'
          : '200g';

      const unitPrice =
        resolvedWeight === '500g' && catalogProduct.price500
          ? catalogProduct.price500
          : catalogProduct.price200;

      verifiedItems.push({
        productId: catalogProduct.id,
        nameBn: catalogProduct.nameBn,
        nameEn: catalogProduct.nameEn,
        weight: resolvedWeight,
        weightLabel: getWeightLabel(resolvedWeight),
        unitPrice,
        quantity,
        image: catalogProduct.image,
      });
    }

    const subtotal = verifiedItems.reduce(
      (sum, item) => sum + item.unitPrice * item.quantity,
      0,
    );
    const deliveryFee =
      subtotal >= 1000 ? 0 : deliveryZone === 'dhaka' ? 60 : 120;
    const total = subtotal + deliveryFee;

    const seq = nextSequenceNumber();
    const year = new Date().getFullYear();
    const orderId = `KM-${seq}`;
    const receiptNumber = `MR-${year}-${seq}`;
    const paymentStatus: 'paid' | 'cod_due' =
      paymentMethod === 'cod' ? 'cod_due' : 'paid';
    const createdAtTs = Date.now();
    const createdAt = `${new Date(createdAtTs).toLocaleDateString('bn-BD', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    })}, ${new Date(createdAtTs).toLocaleTimeString('bn-BD', {
      hour: '2-digit',
      minute: '2-digit',
    })}`;

    db.prepare(
      `INSERT INTO orders (
        order_id, receipt_number, customer_name, phone, phone_normalized,
        address, delivery_notes, delivery_zone, payment_method, payment_status,
        transaction_id, items_json, subtotal, delivery_fee, total, status,
        created_at, created_at_ts
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      orderId,
      receiptNumber,
      customerName,
      phone,
      phoneNormalized,
      address,
      deliveryNotes || null,
      deliveryZone,
      paymentMethod,
      paymentStatus,
      transactionId || null,
      JSON.stringify(verifiedItems),
      subtotal,
      deliveryFee,
      total,
      'pending',
      createdAt,
      createdAtTs,
    );

    const createdRow = db
      .prepare('SELECT * FROM orders WHERE order_id = ?')
      .get(orderId) as unknown as OrderRow;

    res.status(201).json({ order: rowToOrderRecord(createdRow) });
  } catch (err) {
    console.error('POST /api/orders error:', err);
    res.status(500).json({ error: 'অর্ডার সংরক্ষণ করতে সমস্যা হয়েছে।' });
  }
});

// Check / verify Money Receipt by receipt number, order ID, or phone number
app.get('/api/receipts/check', (req, res) => {
  try {
    const rawQuery =
      typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (rawQuery.length < 3 || rawQuery.length > 60) {
      res.status(400).json({
        error:
          'অনুগ্রহ করে সঠিক রিসিট নম্বর (যেমন: MR-2026-1041), অর্ডার নম্বর (KM-1041) অথবা মোবাইল নম্বর লিখুন।',
      });
      return;
    }

    const codeNormalized = normalizeCode(rawQuery);
    const phoneNormalized = normalizePhone(rawQuery);

    // Exact match on receipt_number or order_id first
    const exactRows = db
      .prepare(
        `SELECT * FROM orders
         WHERE UPPER(receipt_number) = ? OR UPPER(order_id) = ?
         ORDER BY created_at_ts DESC
         LIMIT 10`,
      )
      .all(codeNormalized, codeNormalized) as unknown as OrderRow[];

    if (exactRows.length > 0) {
      res.json({ receipts: exactRows.map(rowToOrderRecord) });
      return;
    }

    // Match by normalized phone number (minimum 7 digits)
    if (phoneNormalized.length >= 7) {
      const phoneRows = db
        .prepare(
          `SELECT * FROM orders
           WHERE phone_normalized = ? OR phone_normalized LIKE ?
           ORDER BY created_at_ts DESC
           LIMIT 20`,
        )
        .all(phoneNormalized, `%${phoneNormalized}`) as unknown as OrderRow[];

      res.json({ receipts: phoneRows.map(rowToOrderRecord) });
      return;
    }

    // Partial match on numeric suffix for order/receipt IDs (e.g., typing "1041")
    if (/^\d{3,8}$/.test(codeNormalized)) {
      const suffixRows = db
        .prepare(
          `SELECT * FROM orders
           WHERE UPPER(order_id) = ? OR UPPER(receipt_number) LIKE ?
           ORDER BY created_at_ts DESC
           LIMIT 10`,
        )
        .all(`KM-${codeNormalized}`, `%-${codeNormalized}`) as unknown as OrderRow[];
      res.json({ receipts: suffixRows.map(rowToOrderRecord) });
      return;
    }

    res.json({ receipts: [] });
  } catch (err) {
    console.error('GET /api/receipts/check error:', err);
    res.status(500).json({ error: 'মানি রিসিট যাচাই করতে সমস্যা হয়েছে।' });
  }
});

// Get single official Money Receipt by receiptNumber or orderId
app.get('/api/receipts/:code', (req, res) => {
  try {
    const codeNormalized = normalizeCode(req.params.code || '');
    if (!codeNormalized || codeNormalized.length > 50) {
      res.status(400).json({ error: 'রিসিট নম্বর সঠিক নয়।' });
      return;
    }

    const row = db
      .prepare(
        `SELECT * FROM orders
         WHERE UPPER(receipt_number) = ? OR UPPER(order_id) = ?
         LIMIT 1`,
      )
      .get(codeNormalized, codeNormalized) as unknown as OrderRow | undefined;

    if (!row) {
      res.status(404).json({ error: 'এই নম্বরে কোনো মানি রিসিট পাওয়া যায়নি।' });
      return;
    }

    res.json({ receipt: rowToOrderRecord(row) });
  } catch (err) {
    console.error('GET /api/receipts/:code error:', err);
    res.status(500).json({ error: 'মানি রিসিট লোড করতে সমস্যা হয়েছে।' });
  }
});

// Batch update status for multiple orders
app.patch('/api/orders/batch/status', (req, res) => {
  try {
    const body = req.body as Record<string, unknown> | null;
    const rawIds = body && Array.isArray(body.orderIds) ? body.orderIds : null;
    const nextStatus =
      body && typeof body.status === 'string' ? body.status : '';

    if (!rawIds || rawIds.length === 0 || rawIds.length > 100) {
      res
        .status(400)
        .json({ error: 'অনুগ্রহ করে ১ থেকে ১০০টি অর্ডার নির্বাচন করুন।' });
      return;
    }

    if (!rawIds.every((id) => typeof id === 'string')) {
      res.status(400).json({ error: 'অর্ডার আইডি সঠিক নয়।' });
      return;
    }

    if (!VALID_STATUSES.has(nextStatus as OrderStatus)) {
      res.status(400).json({ error: 'অবৈধ অর্ডার স্ট্যাটাস।' });
      return;
    }

    const normalizedIds = Array.from(
      new Set(
        rawIds
          .map((id) => normalizeCode(id))
          .filter((id) => id.length >= 1 && id.length <= 40),
      ),
    );

    if (normalizedIds.length === 0) {
      res.status(400).json({ error: 'সঠিক অর্ডার নির্বাচন করুন।' });
      return;
    }

    const updateStmt = db.prepare(
      'UPDATE orders SET status = ? WHERE UPPER(order_id) = ?',
    );
    const updatedIds: string[] = [];
    for (const id of normalizedIds) {
      const result = updateStmt.run(nextStatus, id);
      if (result.changes > 0) {
        updatedIds.push(id);
      }
    }

    const rows = db
      .prepare('SELECT * FROM orders ORDER BY created_at_ts DESC LIMIT 100')
      .all() as unknown as OrderRow[];

    res.json({
      ok: true,
      updatedCount: updatedIds.length,
      orders: rows.map(rowToOrderRecord),
    });
  } catch (err) {
    console.error('PATCH /api/orders/batch/status error:', err);
    res.status(500).json({ error: 'ব্যাচ স্ট্যাটাস আপডেট করতে সমস্যা হয়েছে।' });
  }
});

// Batch delete multiple orders
app.post('/api/orders/batch/delete', (req, res) => {
  try {
    const body = req.body as Record<string, unknown> | null;
    const rawIds = body && Array.isArray(body.orderIds) ? body.orderIds : null;

    if (!rawIds || rawIds.length === 0 || rawIds.length > 100) {
      res
        .status(400)
        .json({ error: 'অনুগ্রহ করে ১ থেকে ১০০টি অর্ডার নির্বাচন করুন।' });
      return;
    }

    if (!rawIds.every((id) => typeof id === 'string')) {
      res.status(400).json({ error: 'অর্ডার আইডি সঠিক নয়।' });
      return;
    }

    const normalizedIds = Array.from(
      new Set(
        rawIds
          .map((id) => normalizeCode(id))
          .filter((id) => id.length >= 1 && id.length <= 40),
      ),
    );

    if (normalizedIds.length === 0) {
      res.status(400).json({ error: 'সঠিক অর্ডার নির্বাচন করুন।' });
      return;
    }

    const deleteStmt = db.prepare(
      'DELETE FROM orders WHERE UPPER(order_id) = ?',
    );
    let deletedCount = 0;
    for (const id of normalizedIds) {
      const result = deleteStmt.run(id);
      deletedCount += Number(result.changes);
    }

    res.json({ ok: true, deletedCount });
  } catch (err) {
    console.error('POST /api/orders/batch/delete error:', err);
    res.status(500).json({ error: 'নির্বাচিত অর্ডার মুছতে সমস্যা হয়েছে।' });
  }
});

// Update order status
app.patch('/api/orders/:orderId/status', (req, res) => {
  try {
    const orderId = normalizeCode(req.params.orderId || '');
    const body = req.body as Record<string, unknown> | null;
    const nextStatus =
      body && typeof body.status === 'string' ? body.status : '';

    if (!VALID_STATUSES.has(nextStatus as OrderStatus)) {
      res.status(400).json({ error: 'অবৈধ অর্ডার স্ট্যাটাস।' });
      return;
    }

    const result = db
      .prepare('UPDATE orders SET status = ? WHERE UPPER(order_id) = ?')
      .run(nextStatus, orderId);

    if (result.changes === 0) {
      res.status(404).json({ error: 'অর্ডারটি পাওয়া যায়নি।' });
      return;
    }

    const updatedRow = db
      .prepare('SELECT * FROM orders WHERE UPPER(order_id) = ?')
      .get(orderId) as unknown as OrderRow;

    res.json({ order: rowToOrderRecord(updatedRow) });
  } catch (err) {
    console.error('PATCH /api/orders/:orderId/status error:', err);
    res.status(500).json({ error: 'স্ট্যাটাস আপডেট করতে সমস্যা হয়েছে।' });
  }
});

// Update customizable order tags
app.patch('/api/orders/:orderId/tags', (req, res) => {
  try {
    const orderId = normalizeCode(req.params.orderId || '');
    const body = req.body as Record<string, unknown> | null;
    if (!orderId || orderId.length > 40) {
      res.status(400).json({ error: 'অর্ডার নম্বর সঠিক নয়।' });
      return;
    }

    if (!body || !Array.isArray(body.tags)) {
      res.status(400).json({ error: 'সঠিক ট্যাগ তালিকা প্রদান করুন।' });
      return;
    }

    if (body.tags.length > MAX_ORDER_TAGS) {
      res.status(400).json({
        error: `একটি অর্ডারে সর্বোচ্চ ${MAX_ORDER_TAGS}টি ট্যাগ যোগ করা যাবে।`,
      });
      return;
    }

    if (!body.tags.every((item) => typeof item === 'string')) {
      res.status(400).json({ error: 'প্রতিটি ট্যাগ অবশ্যই টেক্সট হতে হবে।' });
      return;
    }

    const cleanedTags = sanitizeOrderTags(body.tags);
    const result = db
      .prepare('UPDATE orders SET tags_json = ? WHERE UPPER(order_id) = ?')
      .run(JSON.stringify(cleanedTags), orderId);

    if (result.changes === 0) {
      res.status(404).json({ error: 'অর্ডারটি পাওয়া যায়নি।' });
      return;
    }

    const updatedRow = db
      .prepare('SELECT * FROM orders WHERE UPPER(order_id) = ?')
      .get(orderId) as unknown as OrderRow;

    res.json({ order: rowToOrderRecord(updatedRow) });
  } catch (err) {
    console.error('PATCH /api/orders/:orderId/tags error:', err);
    res.status(500).json({ error: 'ট্যাগ আপডেট করতে সমস্যা হয়েছে।' });
  }
});

// Submit or update delivery feedback for a completed order
app.patch('/api/orders/:orderId/feedback', (req, res) => {
  try {
    const orderId = normalizeCode(req.params.orderId || '');
    const body = req.body as Record<string, unknown> | null;
    if (!orderId || orderId.length > 40) {
      res.status(400).json({ error: 'অর্ডার নম্বর সঠিক নয়।' });
      return;
    }

    const rawRating = body && typeof body.rating === 'number' ? body.rating : NaN;
    if (!Number.isInteger(rawRating) || rawRating < 1 || rawRating > 5) {
      res
        .status(400)
        .json({ error: 'অনুগ্রহ করে ১ থেকে ৫ এর মধ্যে রেটিং নির্বাচন করুন।' });
      return;
    }

    const rawReview =
      body && typeof body.review === 'string' ? body.review.trim() : '';
    if (rawReview.length > MAX_FEEDBACK_LENGTH) {
      res.status(400).json({
        error: `মতামত সর্বোচ্চ ${MAX_FEEDBACK_LENGTH} অক্ষরের মধ্যে লিখুন।`,
      });
      return;
    }

    const feedback: OrderFeedback = {
      rating: rawRating,
      review: rawReview,
      submittedAt: new Date().toLocaleDateString('bn-BD', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }),
    };

    const result = db
      .prepare(
        "UPDATE orders SET feedback_json = ?, status = 'delivered' WHERE UPPER(order_id) = ?",
      )
      .run(JSON.stringify(feedback), orderId);

    if (result.changes === 0) {
      res.status(404).json({ error: 'অর্ডারটি পাওয়া যায়নি।' });
      return;
    }

    const updatedRow = db
      .prepare('SELECT * FROM orders WHERE UPPER(order_id) = ?')
      .get(orderId) as unknown as OrderRow;

    res.json({ order: rowToOrderRecord(updatedRow) });
  } catch (err) {
    console.error('PATCH /api/orders/:orderId/feedback error:', err);
    res.status(500).json({ error: 'মতামত সংরক্ষণ করতে সমস্যা হয়েছে।' });
  }
});

// Delete a single order
app.delete('/api/orders/:orderId', (req, res) => {
  try {
    const orderId = normalizeCode(req.params.orderId || '');
    db.prepare('DELETE FROM orders WHERE UPPER(order_id) = ?').run(orderId);
    res.json({ ok: true });
  } catch (err) {
    console.error('DELETE /api/orders/:orderId error:', err);
    res.status(500).json({ error: 'অর্ডার মুছতে সমস্যা হয়েছে।' });
  }
});

// Clear all order history
app.delete('/api/orders', (_req, res) => {
  try {
    db.prepare('DELETE FROM orders').run();
    res.json({ ok: true });
  } catch (err) {
    console.error('DELETE /api/orders error:', err);
    res.status(500).json({ error: 'ইতিহাস মুছতে সমস্যা হয়েছে।' });
  }
});

async function startServer() {
  if (!IS_PRODUCTION) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Khati Mosla server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
