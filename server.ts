import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { z } from 'zod';
import JSZip from 'jszip';
import {
  db,
  STORE_MEDIA_DIR,
  PRODUCT_MEDIA_DIR,
  CARD_MEDIA_DIR,
  PROOF_MEDIA_DIR,
  UserRow,
  StoreRow,
  ProductRow,
  InventoryRow,
  OrderRow,
  getSiteSettings,
  updateSiteSettings,
  toPublicUser,
  hasAnyAdmin,
  createSession,
  getUserBySessionToken,
  deleteSession,
  createPasswordReset,
  createEmailVerification,
  createNotification,
  logAudit,
  resolveProductPrice,
  allocateGiftCardsForOrder,
  getAllocatedCardsForOrder,
  sanitizeInventoryRowForAdmin,
  protectSecret,
  revealSecret,
  generateOrderRef,
} from './server/db.ts';
import {
  hashPassword,
  verifyPassword,
  hashToken,
  generateTicketRef,
  isVaultEncryptionConfigured,
} from './server/crypto.ts';
import { isExcludedCountry, CURRENCY_META, formatMoney } from './server/countries.ts';
import {
  getEmailProviderStatus,
  sendWelcomeEmail,
  sendPasswordResetEmail,
  sendOrderCreatedEmail,
  sendPaymentStatusEmail,
  sendDeliveryReadyEmail,
  notifyAdminEmail,
} from './server/email.ts';
import {
  getStripeClient,
  isStripeConfigured,
  isStripeWebhookConfigured,
  getPaymentProviderSummary,
  toMinorUnits,
  fromMinorUnits,
} from './server/payments.ts';
import {
  isAiVerifierConfigured,
  verifyPaymentReceiptWithAi,
} from './server/aiVerifier.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const SESSION_COOKIE = 'kardivo_session';
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

interface AuthedRequest extends Request {
  user?: UserRow;
  sessionToken?: string;
}

// === File validation helpers ===
const ALLOWED_IMAGE_EXT = new Set(['.png', '.jpg', '.jpeg', '.webp']);
const ALLOWED_DOC_AND_IMAGE_EXT = new Set(['.png', '.jpg', '.jpeg', '.webp', '.pdf']);

function detectMagicMime(buf: Buffer): string | null {
  if (buf.length < 4) return null;
  // PDF: %PDF-
  if (buf.length >= 5 && buf.subarray(0, 5).toString('ascii') === '%PDF-') return 'application/pdf';
  // PNG: 89 50 4E 47
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'image/png';
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  // WebP: RIFF....WEBP
  if (buf.length >= 12 && buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') {
    return 'image/webp';
  }
  return null;
}

function safeSaveFile(baseDir: string, ext: string, buffer: Buffer): string {
  const safeName = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}${ext}`;
  const target = path.resolve(baseDir, safeName);
  if (!target.startsWith(path.resolve(baseDir) + path.sep)) {
    throw new Error('Invalid storage path.');
  }
  fs.writeFileSync(target, buffer, { mode: 0o600 });
  return safeName;
}

function safeResolveFile(baseDir: string, filename: string): string | null {
  const clean = path.basename(String(filename || ''));
  if (!clean || clean !== filename) return null;
  const resolved = path.resolve(baseDir, clean);
  if (!resolved.startsWith(path.resolve(baseDir) + path.sep)) return null;
  if (!fs.existsSync(resolved)) return null;
  return resolved;
}

const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (ALLOWED_IMAGE_EXT.has(ext)) cb(null, true);
    else cb(new Error('Only PNG, JPG, JPEG, or WebP images are allowed.'));
  },
});

const cardOrProofUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (ALLOWED_DOC_AND_IMAGE_EXT.has(ext)) cb(null, true);
    else cb(new Error('Only PNG, JPG, JPEG, WebP, or PDF files are allowed.'));
  },
});

// === Auth & Cookie helpers ===
function setSessionCookie(req: Request, res: Response, token: string): void {
  const isHttps = req.secure || req.get('x-forwarded-proto') === 'https';
  const maxAge = 60 * 60 * 24 * 14;
  if (isHttps) {
    res.setHeader(
      'Set-Cookie',
      `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=None; Partitioned`
    );
  } else {
    res.setHeader(
      'Set-Cookie',
      `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; Max-Age=${maxAge}; HttpOnly; SameSite=Lax`
    );
  }
}

function clearSessionCookie(req: Request, res: Response): void {
  const isHttps = req.secure || req.get('x-forwarded-proto') === 'https';
  if (isHttps) {
    res.setHeader(
      'Set-Cookie',
      `${SESSION_COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`
    );
  } else {
    res.setHeader(
      'Set-Cookie',
      `${SESSION_COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax`
    );
  }
}

function extractToken(req: Request): { token: string; fromCookie: boolean } {
  const authHeader = req.get('authorization');
  if (authHeader && authHeader.toLowerCase().startsWith('bearer ')) {
    return { token: authHeader.slice(7).trim(), fromCookie: false };
  }
  const cookieToken = req.cookies?.[SESSION_COOKIE];
  if (typeof cookieToken === 'string' && cookieToken.trim()) {
    return { token: cookieToken.trim(), fromCookie: true };
  }
  return { token: '', fromCookie: false };
}

function checkCookieCsrf(req: Request): boolean {
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) return true;
  const requestedWith = req.get('x-requested-with');
  if (requestedWith === 'KardivoApp') return true;
  const origin = req.get('origin');
  const host = req.get('x-forwarded-host') || req.get('host');
  if (origin && host) {
    try {
      return new URL(origin).host === host;
    } catch {
      return false;
    }
  }
  return false;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const { token, fromCookie } = extractToken(req);
  if (!token) {
    res.status(401).json({ error: 'Please sign in to continue.' });
    return;
  }
  if (fromCookie && !checkCookieCsrf(req)) {
    res.status(403).json({ error: 'Request verification failed.' });
    return;
  }
  const user = getUserBySessionToken(token);
  if (!user) {
    res.status(401).json({ error: 'Your session expired. Please sign in again.' });
    return;
  }
  req.user = user;
  req.sessionToken = token;
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  if (!req.user || req.user.role !== 'admin') {
    res.status(403).json({ error: 'Administrator access required.' });
    return;
  }
  next();
}

function getOptionalUser(req: Request): UserRow | undefined {
  const { token } = extractToken(req);
  if (!token) return undefined;
  return getUserBySessionToken(token);
}

function getClientIp(req: Request): string {
  const fwd = req.get('x-forwarded-for');
  if (fwd) return fwd.split(',')[0].trim();
  return req.socket.remoteAddress || '';
}

function slugify(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64) || `store-${Date.now()}`;
}

function formatStorePublic(store: StoreRow) {
  return {
    id: store.id,
    slug: store.slug,
    name: store.name,
    tagline: store.tagline,
    description: store.description,
    category: store.category,
    logoUrl: store.logo_url,
    imageUrl: store.image_url,
    accentHex: store.accent_hex,
    featured: Boolean(store.featured),
    enabled: Boolean(store.enabled),
    sortOrder: store.sort_order,
  };
}

function formatProductForBuyer(product: ProductRow, countryCode?: string) {
  const priceInfo = resolveProductPrice(product, countryCode);
  let countryPrices: Record<string, { price: number; currency: string }> = {};
  try {
    countryPrices = JSON.parse(product.country_prices_json || '{}');
  } catch {
    countryPrices = {};
  }
  return {
    id: product.id,
    storeId: product.store_id,
    title: product.title,
    denominationLabel: product.denomination_label,
    denominationValue: product.denomination_value,
    denominationCurrency: product.denomination_currency,
    unitPrice: priceInfo.unitPrice,
    priceCurrency: priceInfo.currency,
    priceFormatted: formatMoney(priceInfo.unitPrice, priceInfo.currency),
    isConfiguredLocalPrice: priceInfo.isConfiguredLocalPrice,
    pricingNote: priceInfo.note,
    baseUnitPrice: product.unit_price,
    basePriceCurrency: product.price_currency,
    regionRestriction: product.region_restriction,
    cardImageUrl: product.card_image_url,
    description: product.description,
    enabled: Boolean(product.enabled),
    sortOrder: product.sort_order,
    countryPrices,
  };
}

function formatOrderDetail(order: OrderRow, includeSecrets: boolean) {
  const customer = db.prepare(`SELECT id, full_name, email, phone, country_code, country_name, state_region, city, address FROM users WHERE id = ?`).get(order.customer_id) as Record<string, unknown> | undefined;
  const store = db.prepare(`SELECT id, slug, name, logo_url, image_url, accent_hex FROM stores WHERE id = ?`).get(order.store_id) as Record<string, unknown> | undefined;
  const items = db.prepare(`
    SELECT oi.*, p.card_image_url
    FROM order_items oi
    LEFT JOIN gift_card_products p ON p.id = oi.product_id
    WHERE oi.order_id = ?
    ORDER BY oi.id ASC
  `).all(order.id) as Array<Record<string, unknown>>;
  const payments = db.prepare(`SELECT id, provider, external_ref, amount, currency, status, verified_at, created_at FROM payments WHERE order_id = ? ORDER BY id DESC`).all(order.id);
  const proofs = db.prepare(`
    SELECT id, order_id, payment_id, original_name, mime_type, size_bytes, customer_note, review_status, review_note, reviewed_at, created_at
    FROM payment_proofs
    WHERE order_id = ?
    ORDER BY id DESC
  `).all(order.id) as Array<Record<string, unknown>>;
  const delivery = db.prepare(`SELECT * FROM deliveries WHERE order_id = ?`).get(order.id) as Record<string, unknown> | undefined;

  const canRevealCards = includeSecrets && order.payment_status === 'confirmed';
  const allocatedCards = canRevealCards ? getAllocatedCardsForOrder(order.id) : [];

  return {
    id: order.id,
    orderRef: order.order_ref,
    customerId: order.customer_id,
    customer: customer
      ? {
          id: customer.id,
          fullName: customer.full_name,
          email: customer.email,
          phone: customer.phone,
          countryCode: customer.country_code,
          countryName: customer.country_name,
          stateRegion: customer.state_region,
          city: customer.city,
          address: customer.address,
        }
      : null,
    store: store
      ? {
          id: store.id,
          slug: store.slug,
          name: store.name,
          logoUrl: store.logo_url,
          imageUrl: store.image_url,
          accentHex: store.accent_hex,
        }
      : null,
    countryCode: order.country_code,
    countryName: order.country_name,
    currency: order.currency,
    subtotal: order.subtotal,
    serviceFee: order.service_fee,
    totalAmount: order.total_amount,
    totalFormatted: formatMoney(order.total_amount, order.currency),
    totalQuantity: order.total_quantity,
    paymentMethod: order.payment_method,
    paymentStatus: order.payment_status,
    deliveryStatus: order.delivery_status,
    customerNote: order.customer_note,
    createdAt: order.created_at,
    updatedAt: order.updated_at,
    items: items.map((i) => ({
      id: i.id,
      productId: i.product_id,
      storeId: i.store_id,
      title: i.title,
      denominationLabel: i.denomination_label,
      denominationValue: i.denomination_value,
      unitPrice: i.unit_price,
      currency: i.currency,
      quantity: i.quantity,
      lineTotal: i.line_total,
      lineTotalFormatted: formatMoney(Number(i.line_total || 0), String(i.currency || order.currency)),
      cardImageUrl: i.card_image_url || '',
    })),
    payments,
    proofs: proofs.map((p) => ({
      id: p.id,
      orderId: p.order_id,
      paymentId: p.payment_id,
      originalName: p.original_name,
      mimeType: p.mime_type,
      sizeBytes: p.size_bytes,
      customerNote: p.customer_note,
      reviewStatus: p.review_status,
      reviewNote: p.review_note,
      reviewedAt: p.reviewed_at,
      createdAt: p.created_at,
      fileUrl: p.original_name ? `/api/proofs/${p.id}/file` : '',
    })),
    delivery: delivery
      ? {
          status: delivery.status,
          deliveredCount: delivery.delivered_count,
          expectedCount: delivery.expected_count,
          deliveredAt: delivery.delivered_at,
        }
      : null,
    allocatedCards,
  };
}

async function finalizeConfirmedOrderPayment(opts: {
  orderId: number;
  actorUserId: number | null;
  actorEmail: string;
  provider: string;
  externalRef?: string;
  note?: string;
}) {
  const order = db.prepare(`SELECT * FROM orders WHERE id = ?`).get(opts.orderId) as OrderRow | undefined;
  if (!order) throw new Error('ORDER_NOT_FOUND');

  db.prepare(`UPDATE orders SET payment_status = 'confirmed', updated_at = datetime('now') WHERE id = ?`).run(order.id);

  const alloc = allocateGiftCardsForOrder(order.id, opts.actorUserId, opts.actorEmail);
  const customer = db.prepare(`SELECT email, full_name FROM users WHERE id = ?`).get(order.customer_id) as { email: string; full_name: string } | undefined;
  const store = db.prepare(`SELECT name FROM stores WHERE id = ?`).get(order.store_id) as { name: string } | undefined;

  if (customer) {
    void sendPaymentStatusEmail(customer.email, order.order_ref, 'confirmed', opts.note);
    if (alloc.deliveryStatus === 'delivered') {
      void sendDeliveryReadyEmail(customer.email, order.order_ref, store?.name || 'KARDIVO', alloc.allocatedCount);
    }
  }
  if (alloc.deliveryStatus === 'pending_fulfilment') {
    void notifyAdminEmail(`Inventory Shortage — ${order.order_ref}`, [
      `Order ${order.order_ref} has confirmed payment via ${opts.provider}, but matching inventory is insufficient (${alloc.allocatedCount}/${alloc.expectedCount} allocated).`,
      `Missing products: ${alloc.shortageProducts.join(', ') || 'See admin dashboard'}.`,
    ]);
  }
  return alloc;
}

// === Server Initialization ===
async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
      frameguard: false, // Allows AI Studio iframe preview
    })
  );

  // Stripe Webhook MUST receive raw body before express.json()
  app.post('/api/payments/stripe/webhook', express.raw({ type: 'application/json' }), (req, res) => {
    const stripe = getStripeClient();
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
    if (!stripe || !webhookSecret) {
      res.status(503).json({ error: 'Stripe webhook is not configured.' });
      return;
    }
    const sig = req.get('stripe-signature');
    if (!sig) {
      res.status(400).send('Missing signature');
      return;
    }
    let event;
    try {
      event = stripe.webhooks.constructEvent(req.body, sig, webhookSecret);
    } catch (err) {
      res.status(400).send(`Webhook Error: ${err instanceof Error ? err.message : 'invalid'}`);
      return;
    }

    try {
      if (event.type === 'checkout.session.completed') {
        const session = event.data.object;
        const orderRef = session.metadata?.order_ref;
        if (orderRef && session.payment_status === 'paid') {
          const order = db.prepare(`SELECT * FROM orders WHERE order_ref = ?`).get(orderRef) as OrderRow | undefined;
          if (order && order.payment_status !== 'confirmed') {
            const expectedMinor = toMinorUnits(order.total_amount, order.currency);
            const paidMinor = session.amount_total ?? 0;
            const paidCurrency = (session.currency || '').toUpperCase();
            if (paidMinor === expectedMinor && paidCurrency === order.currency.toUpperCase()) {
              db.prepare(`
                INSERT INTO payments (order_id, provider, external_ref, amount, currency, status, verified_at, raw_summary_json)
                VALUES (?, 'stripe', ?, ?, ?, 'succeeded', datetime('now'), ?)
                ON CONFLICT(external_ref) DO UPDATE SET status = 'succeeded', verified_at = datetime('now'), updated_at = datetime('now')
              `).run(
                order.id,
                session.id,
                fromMinorUnits(paidMinor, paidCurrency),
                paidCurrency,
                JSON.stringify({ eventId: event.id, paymentIntent: session.payment_intent })
              );
              void finalizeConfirmedOrderPayment({
                orderId: order.id,
                actorUserId: null,
                actorEmail: 'stripe-webhook',
                provider: 'stripe',
                externalRef: session.id,
              });
            } else {
              logAudit({
                action: 'stripe_amount_mismatch',
                entityType: 'order',
                entityId: order.order_ref,
                details: { expectedMinor, paidMinor, expectedCurrency: order.currency, paidCurrency },
              });
              void notifyAdminEmail(`Payment Verification Mismatch — ${order.order_ref}`, [
                `Stripe reported ${paidMinor} ${paidCurrency} for order ${order.order_ref}, expected ${expectedMinor} ${order.currency}.`,
              ]);
            }
          }
        }
      }
      res.json({ received: true });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Webhook handling failed' });
    }
  });

  app.use(cookieParser());
  app.use(express.json({ limit: '4mb' }));

  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 40,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many authentication attempts. Please wait a few minutes and try again.' },
  });

  const apiLimiter = rateLimit({
    windowMs: 1 * 60 * 1000,
    max: 240,
    standardHeaders: true,
    legacyHeaders: false,
  });

  app.use('/api', apiLimiter);

  // Health check
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      database: 'sqlite',
      ...getPaymentProviderSummary(),
      aiConfigured: isAiVerifierConfigured(),
      emailConfigured: getEmailProviderStatus().configured,
    });
  });

  // ===== PUBLIC MEDIA (Store & Product Display Images ONLY — never private inventory PDFs/proofs) =====
  app.get('/api/media/stores/:filename', (req, res) => {
    const filePath = safeResolveFile(STORE_MEDIA_DIR, req.params.filename);
    if (!filePath) {
      res.status(404).end();
      return;
    }
    res.sendFile(filePath);
  });

  app.get('/api/media/products/:filename', (req, res) => {
    const filePath = safeResolveFile(PRODUCT_MEDIA_DIR, req.params.filename);
    if (!filePath) {
      res.status(404).end();
      return;
    }
    res.sendFile(filePath);
  });

  // ===== PUBLIC BOOTSTRAP & CATALOG =====
  app.get('/api/public/bootstrap', (req, res) => {
    const settings = getSiteSettings();
    const countries = db.prepare(`
      SELECT iso_code as isoCode, name, currency_code as currencyCode, currency_symbol as currencySymbol, region
      FROM countries
      WHERE enabled = 1 AND upper(iso_code) != 'NG' AND lower(name) NOT LIKE '%nigeria%'
      ORDER BY name ASC
    `).all();
    const stores = (db.prepare(`SELECT * FROM stores WHERE enabled = 1 ORDER BY sort_order ASC, name ASC`).all() as StoreRow[]).map(formatStorePublic);
    const user = getOptionalUser(req);

    res.json({
      settings: {
        brandName: settings.brandName,
        brandSlogan: settings.brandSlogan,
        heroTitle: settings.heroTitle,
        heroSubtitle: settings.heroSubtitle,
        heroPrimaryCta: settings.heroPrimaryCta,
        announcementBanner: settings.announcementBanner,
        supportEmail: settings.supportEmail,
        supportHours: settings.supportHours,
        supportNote: settings.supportNote,
        minOrderQuantity: settings.minOrderQuantity,
        baseCurrency: settings.baseCurrency,
        serviceFeeFlat: settings.serviceFeeFlat,
        manualTransferEnabled: settings.manualTransferEnabled,
        bankName: user ? settings.bankName : '',
        bankAccountNumber: user ? settings.bankAccountNumber : '',
        bankTransferInstructions: user ? settings.bankTransferInstructions : '',
        aiAutoVerifyEnabled: settings.aiAutoVerifyEnabled,
        stripeEnabled: settings.stripeEnabled && isStripeConfigured(),
        faqs: settings.faqs,
      },
      providers: {
        stripeConfigured: isStripeConfigured(),
        aiConfigured: isAiVerifierConfigured(),
        emailConfigured: getEmailProviderStatus().configured,
      },
      countries,
      currencies: CURRENCY_META,
      stores,
      user: user ? toPublicUser(user) : null,
      needsAdminSetup: !hasAnyAdmin(),
    });
  });

  app.get('/api/public/stores/:slug', (req, res) => {
    const store = db.prepare(`SELECT * FROM stores WHERE slug = ? AND enabled = 1`).get(req.params.slug) as StoreRow | undefined;
    if (!store) {
      res.status(404).json({ error: 'Store not found.' });
      return;
    }
    const rawCountry = typeof req.query.country === 'string' ? req.query.country.trim().toUpperCase() : '';
    const countryCode = rawCountry && !isExcludedCountry(rawCountry) ? rawCountry : '';
    const settings = getSiteSettings();
    const products = db.prepare(`
      SELECT * FROM gift_card_products
      WHERE store_id = ? AND enabled = 1
      ORDER BY sort_order ASC, denomination_value ASC
    `).all(store.id) as ProductRow[];

    // Note: Intentionally DO NOT return inventory secret codes or fabricated stock counts publicly.
    res.json({
      store: formatStorePublic(store),
      products: products.map((p) => formatProductForBuyer(p, countryCode)),
      minOrderQuantity: settings.minOrderQuantity,
      baseCurrency: settings.baseCurrency,
      serviceFeeFlat: settings.serviceFeeFlat,
    });
  });

  // ===== AUTHENTICATION =====
  app.get('/api/auth/setup-status', (_req, res) => {
    res.json({ needsAdminSetup: !hasAnyAdmin() });
  });

  const adminSetupSchema = z.object({
    fullName: z.string().trim().min(2).max(120),
    email: z.string().trim().email().max(180),
    password: z.string().min(8).max(128),
    confirmPassword: z.string().min(8).max(128),
  });

  app.post('/api/auth/admin/setup', authLimiter, (req, res) => {
    if (hasAnyAdmin()) {
      res.status(403).json({ error: 'Administrator account is already configured. Please sign in.' });
      return;
    }
    const parsed = adminSetupSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Provide a valid name, email, and password (8+ characters).' });
      return;
    }
    if (parsed.data.password !== parsed.data.confirmPassword) {
      res.status(400).json({ error: 'Passwords do not match.' });
      return;
    }
    const email = parsed.data.email.toLowerCase();
    const result = db.transaction(() => {
      if (hasAnyAdmin()) return null;
      const info = db.prepare(`
        INSERT INTO users (role, full_name, email, phone, country_code, country_name, password_hash, email_verified, status)
        VALUES ('admin', ?, ?, '', 'US', 'United States', ?, 1, 'active')
      `).run(parsed.data.fullName, email, hashPassword(parsed.data.password));
      return db.prepare(`SELECT * FROM users WHERE id = ?`).get(info.lastInsertRowid) as UserRow;
    })();

    if (!result) {
      res.status(403).json({ error: 'Administrator account was already initialized.' });
      return;
    }
    const { token } = createSession(result.id);
    setSessionCookie(req, res, token);
    logAudit({
      actorUserId: result.id,
      actorEmail: result.email,
      action: 'admin_initial_setup',
      entityType: 'user',
      entityId: result.id,
      ipAddress: getClientIp(req),
    });
    res.status(201).json({ user: toPublicUser(result), token });
  });

  const registerSchema = z.object({
    fullName: z.string().trim().min(2, 'Enter your full name.').max(120),
    email: z.string().trim().email('Enter a valid email address.').max(180),
    phone: z.string().trim().min(5, 'Enter a valid phone number.').max(40),
    countryCode: z.string().trim().min(2, 'Select your country.').max(5),
    stateRegion: z.string().trim().min(2, 'Enter your state or region.').max(100),
    city: z.string().trim().min(2, 'Enter your city.').max(100),
    address: z.string().trim().max(240).optional().default(''),
    password: z.string().min(8, 'Password must be at least 8 characters.').max(128),
    confirmPassword: z.string().min(8).max(128),
  });

  app.post('/api/auth/register', authLimiter, (req, res) => {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Check all required registration fields.' });
      return;
    }
    const data = parsed.data;
    if (data.password !== data.confirmPassword) {
      res.status(400).json({ error: 'Password and password confirmation do not match.' });
      return;
    }
    if (isExcludedCountry(data.countryCode)) {
      res.status(400).json({ error: 'Registration from Nigeria is not supported on KARDIVO.' });
      return;
    }
    const country = db.prepare(`
      SELECT iso_code, name FROM countries
      WHERE upper(iso_code) = upper(?) AND enabled = 1 AND upper(iso_code) != 'NG'
    `).get(data.countryCode) as { iso_code: string; name: string } | undefined;
    if (!country) {
      res.status(400).json({ error: 'Please select a supported country from the list.' });
      return;
    }
    const email = data.email.toLowerCase();
    const existing = db.prepare(`SELECT id FROM users WHERE email = ?`).get(email);
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists. Please sign in instead.' });
      return;
    }

    const info = db.prepare(`
      INSERT INTO users (role, full_name, email, phone, country_code, country_name, state_region, city, address, password_hash, email_verified, status)
      VALUES ('customer', ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'active')
    `).run(
      data.fullName,
      email,
      data.phone,
      country.iso_code,
      country.name,
      data.stateRegion,
      data.city,
      data.address || '',
      hashPassword(data.password)
    );
    const user = db.prepare(`SELECT * FROM users WHERE id = ?`).get(info.lastInsertRowid) as UserRow;
    const { token } = createSession(user.id);
    const verification = createEmailVerification(user.id);

    setSessionCookie(req, res, token);
    createNotification({
      roleScope: 'admin',
      type: 'new_customer',
      title: 'New customer registered',
      message: `${user.full_name} (${user.email}) joined from ${user.country_name}.`,
      entityRef: String(user.id),
    });
    logAudit({
      actorUserId: user.id,
      actorEmail: user.email,
      action: 'customer_registered',
      entityType: 'user',
      entityId: user.id,
      details: { country: user.country_code },
      ipAddress: getClientIp(req),
    });

    void sendWelcomeEmail(user.email, user.full_name, verification.token);
    void notifyAdminEmail('New Customer Registration', [
      `Name: ${user.full_name}`,
      `Email: ${user.email}`,
      `Country: ${user.country_name}`,
    ]);

    res.status(201).json({
      user: toPublicUser(user),
      token,
      emailSent: getEmailProviderStatus().configured,
    });
  });

  app.post('/api/auth/login', authLimiter, (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!email || !password) {
      res.status(400).json({ error: 'Enter both email and password.' });
      return;
    }
    const user = db.prepare(`SELECT * FROM users WHERE email = ?`).get(email) as UserRow | undefined;
    if (!user || !verifyPassword(password, user.password_hash)) {
      res.status(401).json({ error: 'Incorrect email or password.' });
      return;
    }
    if (user.status !== 'active') {
      res.status(403).json({ error: 'This account is currently suspended. Contact customer support.' });
      return;
    }
    const { token } = createSession(user.id);
    setSessionCookie(req, res, token);
    logAudit({
      actorUserId: user.id,
      actorEmail: user.email,
      action: 'user_login',
      entityType: 'user',
      entityId: user.id,
      ipAddress: getClientIp(req),
    });
    res.json({ user: toPublicUser(user), token });
  });

  app.post('/api/auth/logout', (req, res) => {
    const { token } = extractToken(req);
    if (token) deleteSession(token);
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  app.post('/api/auth/forgot-password', authLimiter, async (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (!email || !email.includes('@')) {
      res.status(400).json({ error: 'Enter a valid email address.' });
      return;
    }
    const user = db.prepare(`SELECT id, email FROM users WHERE email = ?`).get(email) as { id: number; email: string } | undefined;
    const emailStatus = getEmailProviderStatus();
    if (user) {
      const reset = createPasswordReset(user.id);
      if (emailStatus.configured) {
        await sendPasswordResetEmail(user.email, reset.code);
      }
      logAudit({
        actorUserId: user.id,
        actorEmail: user.email,
        action: 'password_reset_requested',
        entityType: 'user',
        entityId: user.id,
        details: { emailSent: emailStatus.configured },
        ipAddress: getClientIp(req),
      });
    }
    res.json({
      ok: true,
      emailConfigured: emailStatus.configured,
      message: emailStatus.configured
        ? 'If an account matches that email, a 30-minute reset code has been sent.'
        : 'Password reset requires an email provider (RESEND_API_KEY or SMTP settings) in server environment variables. Contact the administrator to complete your reset.',
    });
  });

  app.post('/api/auth/reset-password', authLimiter, (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const code = typeof req.body?.code === 'string' ? req.body.code.trim().toUpperCase() : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    if (!email || !code) {
      res.status(400).json({ error: 'Enter your email and reset code.' });
      return;
    }
    if (newPassword.length < 8) {
      res.status(400).json({ error: 'New password must be at least 8 characters.' });
      return;
    }
    const user = db.prepare(`SELECT id FROM users WHERE email = ?`).get(email) as { id: number } | undefined;
    if (!user) {
      res.status(400).json({ error: 'Invalid or expired reset code.' });
      return;
    }
    const tokenHash = hashToken(code);
    const row = db.prepare(`
      SELECT * FROM password_resets
      WHERE user_id = ? AND token_hash = ? AND used_at IS NULL
      ORDER BY id DESC LIMIT 1
    `).get(user.id, tokenHash) as { id: number; expires_at: string } | undefined;

    if (!row || new Date(row.expires_at).getTime() < Date.now()) {
      res.status(400).json({ error: 'Invalid or expired reset code.' });
      return;
    }
    db.transaction(() => {
      db.prepare(`UPDATE password_resets SET used_at = datetime('now') WHERE id = ?`).run(row.id);
      db.prepare(`UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?`).run(hashPassword(newPassword), user.id);
      db.prepare(`DELETE FROM sessions WHERE user_id = ?`).run(user.id);
    })();
    res.json({ ok: true, message: 'Password updated successfully. You can now sign in.' });
  });

  app.post('/api/auth/verify-email', (req, res) => {
    const rawToken = typeof req.body?.token === 'string' ? req.body.token.trim() : '';
    if (!rawToken) {
      res.status(400).json({ error: 'Verification token is missing.' });
      return;
    }
    const row = db.prepare(`
      SELECT * FROM email_verifications WHERE token_hash = ? AND verified_at IS NULL ORDER BY id DESC LIMIT 1
    `).get(hashToken(rawToken)) as { id: number; user_id: number; expires_at: string } | undefined;
    if (!row || new Date(row.expires_at).getTime() < Date.now()) {
      res.status(400).json({ error: 'Verification link is invalid or expired.' });
      return;
    }
    db.transaction(() => {
      db.prepare(`UPDATE email_verifications SET verified_at = datetime('now') WHERE id = ?`).run(row.id);
      db.prepare(`UPDATE users SET email_verified = 1, updated_at = datetime('now') WHERE id = ?`).run(row.user_id);
    })();
    res.json({ ok: true, message: 'Email verified successfully.' });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
    res.json({ user: toPublicUser(req.user!) });
  });

  const profilePatchSchema = z.object({
    fullName: z.string().trim().min(2).max(120).optional(),
    phone: z.string().trim().max(40).optional(),
    countryCode: z.string().trim().min(2).max(5).optional(),
    stateRegion: z.string().trim().max(100).optional(),
    city: z.string().trim().max(100).optional(),
    address: z.string().trim().max(240).optional(),
  });

  app.patch('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
    const parsed = profilePatchSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid profile details.' });
      return;
    }
    const u = req.user!;
    let nextCountryCode = u.country_code;
    let nextCountryName = u.country_name;
    if (parsed.data.countryCode) {
      if (isExcludedCountry(parsed.data.countryCode)) {
        res.status(400).json({ error: 'Nigeria is excluded from KARDIVO availability.' });
        return;
      }
      const country = db.prepare(`SELECT iso_code, name FROM countries WHERE upper(iso_code) = upper(?) AND enabled = 1 AND upper(iso_code) != 'NG'`).get(parsed.data.countryCode) as { iso_code: string; name: string } | undefined;
      if (!country) {
        res.status(400).json({ error: 'Unsupported country selected.' });
        return;
      }
      nextCountryCode = country.iso_code;
      nextCountryName = country.name;
    }
    db.prepare(`
      UPDATE users
      SET full_name = ?, phone = ?, country_code = ?, country_name = ?, state_region = ?, city = ?, address = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(
      parsed.data.fullName ?? u.full_name,
      parsed.data.phone ?? u.phone,
      nextCountryCode,
      nextCountryName,
      parsed.data.stateRegion ?? u.state_region,
      parsed.data.city ?? u.city,
      parsed.data.address ?? u.address,
      u.id
    );
    const updated = db.prepare(`SELECT * FROM users WHERE id = ?`).get(u.id) as UserRow;
    res.json({ user: toPublicUser(updated) });
  });

  app.post('/api/auth/change-password', requireAuth, (req: AuthedRequest, res) => {
    const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    if (!verifyPassword(currentPassword, req.user!.password_hash)) {
      res.status(400).json({ error: 'Current password is incorrect.' });
      return;
    }
    if (newPassword.length < 8) {
      res.status(400).json({ error: 'New password must be at least 8 characters.' });
      return;
    }
    db.prepare(`UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?`).run(hashPassword(newPassword), req.user!.id);
    logAudit({
      actorUserId: req.user!.id,
      actorEmail: req.user!.email,
      action: 'password_changed',
      entityType: 'user',
      entityId: req.user!.id,
      ipAddress: getClientIp(req),
    });
    res.json({ ok: true });
  });

  // ===== CUSTOMER ORDERS, PAYMENTS & PRIVATE VAULT =====
  app.get('/api/customer/overview', requireAuth, (req: AuthedRequest, res) => {
    const uid = req.user!.id;
    const totalOrders = (db.prepare(`SELECT COUNT(*) as c FROM orders WHERE customer_id = ?`).get(uid) as { c: number }).c;
    const deliveredOrders = (db.prepare(`SELECT COUNT(*) as c FROM orders WHERE customer_id = ? AND delivery_status = 'delivered'`).get(uid) as { c: number }).c;
    const pendingOrders = (db.prepare(`SELECT COUNT(*) as c FROM orders WHERE customer_id = ? AND payment_status IN ('pending','pending_verification')`).get(uid) as { c: number }).c;
    const deliveredCards = (db.prepare(`SELECT COUNT(*) as c FROM gift_card_allocations WHERE customer_id = ?`).get(uid) as { c: number }).c;
    const unreadNotifications = (db.prepare(`SELECT COUNT(*) as c FROM notifications WHERE role_scope = 'customer' AND recipient_user_id = ? AND read_at IS NULL`).get(uid) as { c: number }).c;
    res.json({
      stats: { totalOrders, deliveredOrders, pendingOrders, deliveredCards, unreadNotifications },
    });
  });

  app.get('/api/orders', requireAuth, (req: AuthedRequest, res) => {
    const rows = db.prepare(`SELECT * FROM orders WHERE customer_id = ? ORDER BY id DESC LIMIT 100`).all(req.user!.id) as OrderRow[];
    res.json({ orders: rows.map((r) => formatOrderDetail(r, false)) });
  });

  app.get('/api/orders/:orderRef', requireAuth, (req: AuthedRequest, res) => {
    const order = db.prepare(`SELECT * FROM orders WHERE order_ref = ?`).get(req.params.orderRef) as OrderRow | undefined;
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    if (order.customer_id !== req.user!.id && req.user!.role !== 'admin') {
      res.status(403).json({ error: 'You do not have permission to view this order.' });
      return;
    }
    res.json({ order: formatOrderDetail(order, true) });
  });

  const createOrderSchema = z.object({
    storeId: z.number().int().positive(),
    countryCode: z.string().trim().min(2).max(5),
    paymentMethod: z.enum(['stripe', 'manual_transfer']),
    customerNote: z.string().trim().max(500).optional().default(''),
    items: z
      .array(
        z.object({
          productId: z.number().int().positive(),
          quantity: z.number().int().min(1).max(100),
        })
      )
      .min(1, 'Select at least one gift card.'),
  });

  app.post('/api/orders', requireAuth, (req: AuthedRequest, res) => {
    const parsed = createOrderSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid order details.' });
      return;
    }
    const { storeId, countryCode, paymentMethod, customerNote, items } = parsed.data;
    if (isExcludedCountry(countryCode)) {
      res.status(400).json({ error: 'Orders from Nigeria are not eligible on KARDIVO.' });
      return;
    }
    const country = db.prepare(`SELECT iso_code, name FROM countries WHERE upper(iso_code) = upper(?) AND enabled = 1 AND upper(iso_code) != 'NG'`).get(countryCode) as { iso_code: string; name: string } | undefined;
    if (!country) {
      res.status(400).json({ error: 'Selected country is not currently supported.' });
      return;
    }
    const store = db.prepare(`SELECT * FROM stores WHERE id = ? AND enabled = 1`).get(storeId) as StoreRow | undefined;
    if (!store) {
      res.status(404).json({ error: 'Selected store is unavailable.' });
      return;
    }

    const settings = getSiteSettings();
    if (paymentMethod === 'stripe' && (!settings.stripeEnabled || !isStripeConfigured())) {
      res.status(400).json({ error: 'Online card payment (Stripe) is not yet configured by the administrator.' });
      return;
    }
    if (paymentMethod === 'manual_transfer' && !settings.manualTransferEnabled) {
      res.status(400).json({ error: 'Manual bank transfer is currently disabled.' });
      return;
    }

    // Aggregate quantities by productId & verify every product belongs to selected store
    const qtyByProduct = new Map<number, number>();
    for (const item of items) {
      qtyByProduct.set(item.productId, (qtyByProduct.get(item.productId) || 0) + item.quantity);
    }

    const computedItems: Array<{
      product: ProductRow;
      quantity: number;
      unitPrice: number;
      currency: string;
      lineTotal: number;
    }> = [];

    let totalQty = 0;
    let subtotal = 0;
    let orderCurrency = '';

    for (const [productId, quantity] of qtyByProduct.entries()) {
      const product = db.prepare(`SELECT * FROM gift_card_products WHERE id = ? AND store_id = ? AND enabled = 1`).get(productId, store.id) as ProductRow | undefined;
      if (!product) {
        res.status(400).json({ error: 'One or more selected gift cards are no longer available in this store.' });
        return;
      }
      const priceInfo = resolveProductPrice(product, country.iso_code);
      if (!orderCurrency) orderCurrency = priceInfo.currency;
      if (orderCurrency !== priceInfo.currency) {
        res.status(400).json({ error: 'Cannot mix gift cards priced in different currencies in one order.' });
        return;
      }
      const lineTotal = Number((priceInfo.unitPrice * quantity).toFixed(2));
      computedItems.push({ product, quantity, unitPrice: priceInfo.unitPrice, currency: priceInfo.currency, lineTotal });
      totalQty += quantity;
      subtotal += lineTotal;
    }

    if (totalQty < settings.minOrderQuantity) {
      res.status(400).json({
        error: `Minimum order quantity is ${settings.minOrderQuantity} gift cards. Add ${settings.minOrderQuantity - totalQty} more card(s) to continue.`,
      });
      return;
    }

    const serviceFee = Number(settings.serviceFeeFlat || 0);
    const totalAmount = Number((subtotal + serviceFee).toFixed(2));
    const orderRef = generateOrderRef();

    const createdOrder = db.transaction(() => {
      const info = db.prepare(`
        INSERT INTO orders (
          order_ref, customer_id, store_id, country_code, country_name, currency,
          subtotal, service_fee, total_amount, total_quantity, payment_method,
          payment_status, delivery_status, customer_note
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', 'awaiting_payment', ?)
      `).run(
        orderRef,
        req.user!.id,
        store.id,
        country.iso_code,
        country.name,
        orderCurrency,
        subtotal,
        serviceFee,
        totalAmount,
        totalQty,
        paymentMethod,
        customerNote
      );
      const orderId = Number(info.lastInsertRowid);

      const insertItem = db.prepare(`
        INSERT INTO order_items (order_id, product_id, store_id, title, denomination_label, denomination_value, unit_price, currency, quantity, line_total)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const ci of computedItems) {
        insertItem.run(
          orderId,
          ci.product.id,
          store.id,
          ci.product.title,
          ci.product.denomination_label,
          ci.product.denomination_value,
          ci.unitPrice,
          ci.currency,
          ci.quantity,
          ci.lineTotal
        );
      }

      db.prepare(`
        INSERT INTO payments (order_id, provider, external_ref, amount, currency, status)
        VALUES (?, ?, ?, ?, ?, 'pending')
      `).run(orderId, paymentMethod, `${orderRef}-init`, totalAmount, orderCurrency);

      return db.prepare(`SELECT * FROM orders WHERE id = ?`).get(orderId) as OrderRow;
    })();

    createNotification({
      roleScope: 'admin',
      type: 'new_order',
      title: 'New order created',
      message: `${req.user!.full_name} placed order ${createdOrder.order_ref} for ${store.name} (${formatMoney(createdOrder.total_amount, createdOrder.currency)}).`,
      entityRef: createdOrder.order_ref,
    });
    logAudit({
      actorUserId: req.user!.id,
      actorEmail: req.user!.email,
      action: 'order_created',
      entityType: 'order',
      entityId: createdOrder.order_ref,
      details: { store: store.name, totalQty, totalAmount, currency: orderCurrency, paymentMethod },
      ipAddress: getClientIp(req),
    });

    void sendOrderCreatedEmail(
      req.user!.email,
      createdOrder.order_ref,
      store.name,
      formatMoney(createdOrder.total_amount, createdOrder.currency)
    );
    void notifyAdminEmail(`New Order — ${createdOrder.order_ref}`, [
      `Customer: ${req.user!.full_name} (${req.user!.email})`,
      `Store: ${store.name}`,
      `Quantity: ${totalQty}`,
      `Total: ${formatMoney(createdOrder.total_amount, createdOrder.currency)}`,
      `Payment Method: ${paymentMethod}`,
    ]);

    res.status(201).json({ order: formatOrderDetail(createdOrder, true) });
  });

  app.post('/api/orders/:orderRef/stripe-session', requireAuth, async (req: AuthedRequest, res) => {
    const order = db.prepare(`SELECT * FROM orders WHERE order_ref = ? AND customer_id = ?`).get(req.params.orderRef, req.user!.id) as OrderRow | undefined;
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    if (order.payment_status === 'confirmed') {
      res.status(400).json({ error: 'This order has already been paid.' });
      return;
    }
    const stripe = getStripeClient();
    if (!stripe) {
      res.status(503).json({ error: 'Stripe payment gateway is not configured on this server yet.' });
      return;
    }
    const origin = (process.env.APP_URL || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '');
    const items = db.prepare(`SELECT * FROM order_items WHERE order_id = ?`).all(order.id) as Array<{
      title: string;
      denomination_label: string;
      unit_price: number;
      quantity: number;
      currency: string;
    }>;

    try {
      const session = await stripe.checkout.sessions.create({
        mode: 'payment',
        customer_email: req.user!.email,
        metadata: {
          order_ref: order.order_ref,
          customer_id: String(req.user!.id),
        },
        line_items: [
          ...items.map((item) => ({
            price_data: {
              currency: item.currency.toLowerCase(),
              product_data: {
                name: `${item.title} (${item.denomination_label})`,
              },
              unit_amount: toMinorUnits(item.unit_price, item.currency),
            },
            quantity: item.quantity,
          })),
          ...(order.service_fee > 0
            ? [
                {
                  price_data: {
                    currency: order.currency.toLowerCase(),
                    product_data: { name: 'Service Fee' },
                    unit_amount: toMinorUnits(order.service_fee, order.currency),
                  },
                  quantity: 1,
                },
              ]
            : []),
        ],
        success_url: `${origin}/?order=${encodeURIComponent(order.order_ref)}&stripe_session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${origin}/?order=${encodeURIComponent(order.order_ref)}&payment=cancelled`,
      });

      db.prepare(`
        INSERT INTO payments (order_id, provider, external_ref, amount, currency, status, raw_summary_json)
        VALUES (?, 'stripe', ?, ?, ?, 'pending', ?)
        ON CONFLICT(external_ref) DO NOTHING
      `).run(order.id, session.id, order.total_amount, order.currency, JSON.stringify({ checkoutUrl: session.url }));

      res.json({ sessionId: session.id, url: session.url });
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Unable to start Stripe checkout.' });
    }
  });

  app.post('/api/orders/:orderRef/stripe-verify', requireAuth, async (req: AuthedRequest, res) => {
    const order = db.prepare(`SELECT * FROM orders WHERE order_ref = ? AND customer_id = ?`).get(req.params.orderRef, req.user!.id) as OrderRow | undefined;
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    const sessionId = typeof req.body?.sessionId === 'string' ? req.body.sessionId.trim() : '';
    if (!sessionId) {
      res.status(400).json({ error: 'Missing Stripe session ID.' });
      return;
    }
    const stripe = getStripeClient();
    if (!stripe) {
      res.status(503).json({ error: 'Stripe payment gateway is not configured.' });
      return;
    }
    try {
      const session = await stripe.checkout.sessions.retrieve(sessionId);
      if (session.metadata?.order_ref !== order.order_ref) {
        res.status(400).json({ error: 'Payment session does not match this order reference.' });
        return;
      }
      if (session.payment_status !== 'paid') {
        res.status(400).json({ error: `Payment is not completed (status: ${session.payment_status}).` });
        return;
      }
      const expectedMinor = toMinorUnits(order.total_amount, order.currency);
      const paidMinor = session.amount_total ?? 0;
      const paidCurrency = (session.currency || '').toUpperCase();
      if (paidMinor !== expectedMinor || paidCurrency !== order.currency.toUpperCase()) {
        res.status(400).json({ error: 'Payment amount or currency did not match the order total.' });
        return;
      }

      db.prepare(`
        INSERT INTO payments (order_id, provider, external_ref, amount, currency, status, verified_at, raw_summary_json)
        VALUES (?, 'stripe', ?, ?, ?, 'succeeded', datetime('now'), ?)
        ON CONFLICT(external_ref) DO UPDATE SET status = 'succeeded', verified_at = datetime('now'), updated_at = datetime('now')
      `).run(order.id, session.id, fromMinorUnits(paidMinor, paidCurrency), paidCurrency, JSON.stringify({ paymentIntent: session.payment_intent }));

      if (order.payment_status !== 'confirmed') {
        await finalizeConfirmedOrderPayment({
          orderId: order.id,
          actorUserId: req.user!.id,
          actorEmail: req.user!.email,
          provider: 'stripe',
          externalRef: session.id,
        });
      }
      const refreshed = db.prepare(`SELECT * FROM orders WHERE id = ?`).get(order.id) as OrderRow;
      res.json({ order: formatOrderDetail(refreshed, true) });
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Unable to verify payment with Stripe.' });
    }
  });

  app.post('/api/orders/:orderRef/payment-proof', requireAuth, cardOrProofUpload.single('proof'), async (req: AuthedRequest, res) => {
    const order = db.prepare(`SELECT * FROM orders WHERE order_ref = ? AND customer_id = ?`).get(req.params.orderRef, req.user!.id) as OrderRow | undefined;
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    if (order.payment_status === 'confirmed') {
      res.status(400).json({ error: 'This order is already verified and confirmed.' });
      return;
    }
    const settings = getSiteSettings();
    const customerNote = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 600) : '';
    const file = req.file;
    let storedName = '';
    let originalName = '';
    let mimeType = '';
    let sizeBytes = 0;

    if (file) {
      const detected = detectMagicMime(file.buffer);
      if (!detected || !['image/png', 'image/jpeg', 'image/webp', 'application/pdf'].includes(detected)) {
        res.status(400).json({ error: 'Uploaded proof must be a valid PNG, JPG, WebP image, or PDF receipt.' });
        return;
      }
      const ext = detected === 'application/pdf' ? '.pdf' : detected === 'image/png' ? '.png' : detected === 'image/webp' ? '.webp' : '.jpg';
      storedName = safeSaveFile(PROOF_MEDIA_DIR, ext, file.buffer);
      originalName = path.basename(file.originalname || `proof${ext}`);
      mimeType = detected;
      sizeBytes = file.size;
    }

    let proofId = 0;
    let paymentId: number | null = null;
    db.transaction(() => {
      const pay = db.prepare(`SELECT id FROM payments WHERE order_id = ? ORDER BY id DESC LIMIT 1`).get(order.id) as { id: number } | undefined;
      paymentId = pay?.id ?? null;
      if (pay) {
        db.prepare(`UPDATE payments SET status = 'pending_verification', updated_at = datetime('now') WHERE id = ?`).run(pay.id);
      }
      const inserted = db.prepare(`
        INSERT INTO payment_proofs (order_id, payment_id, customer_id, file_path, original_name, mime_type, size_bytes, customer_note, review_status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending')
      `).run(order.id, paymentId, req.user!.id, storedName, originalName, mimeType, sizeBytes, customerNote);
      proofId = Number(inserted.lastInsertRowid);

      db.prepare(`UPDATE orders SET payment_status = 'pending_verification', updated_at = datetime('now') WHERE id = ?`).run(order.id);
    })();

    logAudit({
      actorUserId: req.user!.id,
      actorEmail: req.user!.email,
      action: 'payment_proof_submitted',
      entityType: 'order',
      entityId: order.order_ref,
      details: { hasFile: Boolean(file), originalName },
      ipAddress: getClientIp(req),
    });

    // Run real server-side AI receipt verification when a receipt file is uploaded
    let aiVerification: Awaited<ReturnType<typeof verifyPaymentReceiptWithAi>> | null = null;
    if (file && mimeType && settings.aiAutoVerifyEnabled) {
      aiVerification = await verifyPaymentReceiptWithAi({
        fileBuffer: file.buffer,
        mimeType,
        expectedBank: settings.bankName || 'Moniepoint',
        expectedAccountNumber: settings.bankAccountNumber || '5326431795',
        expectedAmount: order.total_amount,
        expectedCurrency: order.currency,
        orderRef: order.order_ref,
      });

      if (aiVerification.available && aiVerification.verified) {
        db.transaction(() => {
          db.prepare(`
            UPDATE payment_proofs
            SET review_status = 'approved', review_note = ?, reviewed_at = datetime('now')
            WHERE id = ?
          `).run(`AI Verified: ${aiVerification!.summary}`, proofId);

          if (paymentId) {
            db.prepare(`
              UPDATE payments
              SET provider = 'ai_receipt_verifier',
                  external_ref = ?,
                  status = 'succeeded',
                  raw_summary_json = ?,
                  verified_at = datetime('now'),
                  updated_at = datetime('now')
              WHERE id = ?
            `).run(
              aiVerification!.detectedReference || `AI-${order.order_ref}-${proofId}`,
              JSON.stringify(aiVerification),
              paymentId
            );
          } else {
            db.prepare(`
              INSERT INTO payments (order_id, customer_id, provider, external_ref, amount, currency, status, raw_summary_json, verified_at)
              VALUES (?, ?, 'ai_receipt_verifier', ?, ?, ?, 'succeeded', ?, datetime('now'))
            `).run(
              order.id,
              req.user!.id,
              aiVerification!.detectedReference || `AI-${order.order_ref}-${proofId}`,
              order.total_amount,
              order.currency,
              JSON.stringify(aiVerification)
            );
          }
        })();

        const alloc = await finalizeConfirmedOrderPayment({
          orderId: order.id,
          actorUserId: null,
          actorEmail: 'ai-receipt-verifier',
          provider: 'ai_receipt_verifier',
          note: aiVerification.summary,
        });

        logAudit({
          actorUserId: null,
          actorEmail: 'ai-receipt-verifier',
          action: 'ai_payment_auto_verified',
          entityType: 'order',
          entityId: order.order_ref,
          details: {
            detectedBank: aiVerification.detectedBank,
            detectedAccountNumber: aiVerification.detectedAccountNumber,
            detectedAmount: aiVerification.detectedAmount,
            confidence: aiVerification.confidence,
            deliveryStatus: alloc.deliveryStatus,
            allocatedCount: alloc.allocatedCount,
          },
          ipAddress: getClientIp(req),
        });

        const refreshed = db.prepare(`SELECT * FROM orders WHERE id = ?`).get(order.id) as OrderRow;
        res.json({ order: formatOrderDetail(refreshed, true), aiVerification });
        return;
      }

      if (aiVerification.available && !aiVerification.verified) {
        const heldNote = `AI Review Held: ${aiVerification.summary}${
          aiVerification.reasons.length ? ` | ${aiVerification.reasons.join(' ')}` : ''
        }`.slice(0, 900);
        db.prepare(`UPDATE payment_proofs SET review_note = ? WHERE id = ?`).run(heldNote, proofId);
        logAudit({
          actorUserId: null,
          actorEmail: 'ai-receipt-verifier',
          action: 'ai_payment_held',
          entityType: 'order',
          entityId: order.order_ref,
          details: {
            reasons: aiVerification.reasons,
            confidence: aiVerification.confidence,
          },
          ipAddress: getClientIp(req),
        });
      }
    }

    createNotification({
      roleScope: 'admin',
      type: 'payment_proof_submitted',
      title: 'Payment proof awaiting verification',
      message: `${req.user!.full_name} marked order ${order.order_ref} as paid and submitted confirmation for review.`,
      entityRef: order.order_ref,
    });
    void notifyAdminEmail(`Payment Proof Submitted — ${order.order_ref}`, [
      `Customer: ${req.user!.full_name} (${req.user!.email})`,
      `Order: ${order.order_ref}`,
      `Amount: ${formatMoney(order.total_amount, order.currency)}`,
      `Note: ${customerNote || 'None'}`,
      aiVerification ? `AI Check: ${aiVerification.summary}` : 'No receipt file attached for AI inspection.',
    ]);

    const refreshed = db.prepare(`SELECT * FROM orders WHERE id = ?`).get(order.id) as OrderRow;
    res.json({ order: formatOrderDetail(refreshed, true), aiVerification });
  });

  app.post('/api/orders/:orderRef/cancel', requireAuth, (req: AuthedRequest, res) => {
    const order = db.prepare(`SELECT * FROM orders WHERE order_ref = ? AND customer_id = ?`).get(req.params.orderRef, req.user!.id) as OrderRow | undefined;
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    if (!['pending', 'rejected', 'failed'].includes(order.payment_status)) {
      res.status(400).json({ error: 'This order cannot be cancelled at its current stage.' });
      return;
    }
    db.prepare(`UPDATE orders SET payment_status = 'cancelled', updated_at = datetime('now') WHERE id = ?`).run(order.id);
    db.prepare(`UPDATE payments SET status = 'cancelled', updated_at = datetime('now') WHERE order_id = ? AND status = 'pending'`).run(order.id);
    const refreshed = db.prepare(`SELECT * FROM orders WHERE id = ?`).get(order.id) as OrderRow;
    res.json({ order: formatOrderDetail(refreshed, true) });
  });

  // Authenticated private file serving for delivered gift cards (owner or admin ONLY)
  app.get('/api/allocations/:allocationId/file', requireAuth, (req: AuthedRequest, res) => {
    const allocId = Number(req.params.allocationId);
    const row = db.prepare(`
      SELECT a.customer_id, o.payment_status, i.card_file_path, i.card_file_name, i.card_file_mime
      FROM gift_card_allocations a
      JOIN orders o ON o.id = a.order_id
      JOIN gift_card_inventory i ON i.id = a.inventory_id
      WHERE a.id = ?
    `).get(allocId) as { customer_id: number; payment_status: string; card_file_path: string; card_file_name: string; card_file_mime: string } | undefined;

    if (!row || !row.card_file_path) {
      res.status(404).json({ error: 'Gift-card file not found.' });
      return;
    }
    const isAdmin = req.user!.role === 'admin';
    if (!isAdmin && (row.customer_id !== req.user!.id || row.payment_status !== 'confirmed')) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }
    const resolved = safeResolveFile(CARD_MEDIA_DIR, row.card_file_path);
    if (!resolved) {
      res.status(404).json({ error: 'Stored file not found.' });
      return;
    }
    res.setHeader('Content-Type', row.card_file_mime || 'application/octet-stream');
    res.setHeader('Cache-Control', 'private, no-store');
    if (req.query.download === '1') {
      const safeDownloadName = path.basename(row.card_file_name || 'kardivo-gift-card').replace(/[^a-zA-Z0-9._-]/g, '_');
      res.setHeader('Content-Disposition', `attachment; filename="${safeDownloadName}"`);
    }
    res.sendFile(resolved);
  });

  // Authenticated instant ZIP download for all delivered gift cards in an order (owner or admin ONLY)
  app.get('/api/orders/:orderRef/download-zip', requireAuth, async (req: AuthedRequest, res) => {
    const order = db.prepare(`SELECT * FROM orders WHERE order_ref = ?`).get(req.params.orderRef) as OrderRow | undefined;
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    const isAdmin = req.user!.role === 'admin';
    if (!isAdmin && order.customer_id !== req.user!.id) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }
    if (order.payment_status !== 'confirmed') {
      res.status(400).json({ error: 'Payment must be confirmed before downloading gift cards.' });
      return;
    }

    const rows = db.prepare(`
      SELECT
        a.id as allocation_id,
        a.allocated_at,
        oi.title as product_title,
        oi.denomination_label,
        i.code_protected,
        i.pin_protected,
        i.card_file_path,
        i.card_file_name,
        i.card_file_mime,
        i.region_restriction,
        s.name as store_name
      FROM gift_card_allocations a
      JOIN order_items oi ON oi.id = a.order_item_id
      JOIN gift_card_inventory i ON i.id = a.inventory_id
      JOIN stores s ON s.id = oi.store_id
      WHERE a.order_id = ?
      ORDER BY a.id ASC
    `).all(order.id) as Array<{
      allocation_id: number;
      allocated_at: string;
      product_title: string;
      denomination_label: string;
      code_protected: string;
      pin_protected: string;
      card_file_path: string;
      card_file_name: string;
      card_file_mime: string;
      region_restriction: string;
      store_name: string;
    }>;

    if (rows.length === 0) {
      res.status(404).json({ error: 'No allocated gift cards are ready for download yet.' });
      return;
    }

    try {
      const zip = new JSZip();
      const lines: string[] = [
        'KARDIVO — DIGITAL GIFT CARD DELIVERY',
        `Order Reference: ${order.order_ref}`,
        `Country: ${order.country_name}`,
        `Total Paid: ${formatMoney(order.total_amount, order.currency)}`,
        `Cards Included: ${rows.length}`,
        '',
        '========================================',
        '',
      ];

      rows.forEach((row, idx) => {
        const code = revealSecret(String(row.code_protected || ''));
        const pin = revealSecret(String(row.pin_protected || ''));
        const num = idx + 1;

        lines.push(`Card ${num}: ${row.store_name} — ${row.product_title}`);
        lines.push(`Denomination: ${row.denomination_label}`);
        if (row.region_restriction) lines.push(`Region: ${row.region_restriction}`);
        lines.push(`Gift Card Code: ${code || '(See attached file)'}`);
        if (pin) lines.push(`PIN / Password: ${pin}`);
        lines.push(`Allocated At: ${row.allocated_at}`);

        if (row.card_file_path) {
          const resolved = safeResolveFile(CARD_MEDIA_DIR, row.card_file_path);
          if (resolved) {
            const safeOriginal = path
              .basename(row.card_file_name || `card-${num}`)
              .replace(/[^a-zA-Z0-9._-]/g, '_');
            const entryName = `cards/${String(num).padStart(2, '0')}-${safeOriginal}`;
            zip.file(entryName, fs.readFileSync(resolved));
            lines.push(`Attached File: ${entryName}`);
          }
        }
        lines.push('');
        lines.push('----------------------------------------');
        lines.push('');
      });

      const safeRef = path.basename(order.order_ref).replace(/[^a-zA-Z0-9_-]/g, '_');
      zip.file(`ORDER-${safeRef}-DETAILS.txt`, lines.join('\n'));

      const buffer = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Cache-Control', 'private, no-store');
      res.setHeader('Content-Disposition', `attachment; filename="KARDIVO-${safeRef}-cards.zip"`);
      res.send(buffer);
    } catch {
      res.status(500).json({ error: 'Unable to package gift cards into ZIP archive.' });
    }
  });

  // Authenticated private file serving for payment proofs (owner or admin ONLY)
  app.get('/api/proofs/:proofId/file', requireAuth, (req: AuthedRequest, res) => {
    const proofId = Number(req.params.proofId);
    const row = db.prepare(`SELECT customer_id, file_path, original_name, mime_type FROM payment_proofs WHERE id = ?`).get(proofId) as { customer_id: number; file_path: string; original_name: string; mime_type: string } | undefined;
    if (!row || !row.file_path) {
      res.status(404).json({ error: 'Proof file not found.' });
      return;
    }
    if (req.user!.role !== 'admin' && row.customer_id !== req.user!.id) {
      res.status(403).json({ error: 'Access denied.' });
      return;
    }
    const resolved = safeResolveFile(PROOF_MEDIA_DIR, row.file_path);
    if (!resolved) {
      res.status(404).json({ error: 'Stored proof not found.' });
      return;
    }
    res.setHeader('Content-Type', row.mime_type || 'application/octet-stream');
    res.setHeader('Cache-Control', 'private, no-store');
    res.sendFile(resolved);
  });

  // ===== NOTIFICATIONS =====
  app.get('/api/notifications', requireAuth, (req: AuthedRequest, res) => {
    const rows = db.prepare(`
      SELECT * FROM notifications
      WHERE role_scope = 'customer' AND recipient_user_id = ?
      ORDER BY id DESC LIMIT 40
    `).all(req.user!.id);
    res.json({ notifications: rows });
  });

  app.post('/api/notifications/read-all', requireAuth, (req: AuthedRequest, res) => {
    db.prepare(`UPDATE notifications SET read_at = datetime('now') WHERE role_scope = 'customer' AND recipient_user_id = ? AND read_at IS NULL`).run(req.user!.id);
    res.json({ ok: true });
  });

  // ===== SUPPORT TICKETS =====
  const supportSchema = z.object({
    guestName: z.string().trim().max(120).optional().default(''),
    guestEmail: z.string().trim().max(180).optional().default(''),
    orderRef: z.string().trim().max(60).optional().default(''),
    category: z.string().trim().min(2).max(80).default('General Inquiry'),
    subject: z.string().trim().min(3, 'Enter a short subject.').max(160),
    message: z.string().trim().min(10, 'Describe your question or issue (10+ characters).').max(2000),
  });

  app.get('/api/support/tickets', requireAuth, (req: AuthedRequest, res) => {
    const rows = db.prepare(`SELECT * FROM support_tickets WHERE customer_id = ? ORDER BY id DESC LIMIT 50`).all(req.user!.id);
    res.json({ tickets: rows });
  });

  app.post('/api/support/tickets', (req, res) => {
    const user = getOptionalUser(req);
    const parsed = supportSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Complete all support fields.' });
      return;
    }
    const name = user ? user.full_name : parsed.data.guestName;
    const email = user ? user.email : parsed.data.guestEmail;
    if (!user && (!name || !email || !email.includes('@'))) {
      res.status(400).json({ error: 'Provide your name and a valid email address so we can reply.' });
      return;
    }
    const ticketRef = generateTicketRef();
    const info = db.prepare(`
      INSERT INTO support_tickets (ticket_ref, customer_id, guest_name, guest_email, order_ref, category, subject, message)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(ticketRef, user?.id ?? null, name, email, parsed.data.orderRef, parsed.data.category, parsed.data.subject, parsed.data.message);
    const ticket = db.prepare(`SELECT * FROM support_tickets WHERE id = ?`).get(info.lastInsertRowid);

    createNotification({
      roleScope: 'admin',
      type: 'support_ticket',
      title: 'New support request',
      message: `${name} (${ticketRef}): ${parsed.data.subject}`,
      entityRef: ticketRef,
    });
    void notifyAdminEmail(`Support Request — ${ticketRef}`, [
      `From: ${name} (${email})`,
      `Category: ${parsed.data.category}`,
      `Order Ref: ${parsed.data.orderRef || 'N/A'}`,
      `Message: ${parsed.data.message}`,
    ]);
    res.status(201).json({ ticket });
  });

  // ===== ADMINISTRATOR API =====
  app.get('/api/admin/dashboard', requireAuth, requireAdmin, (_req, res) => {
    const customers = (db.prepare(`SELECT COUNT(*) as c FROM users WHERE role = 'customer'`).get() as { c: number }).c;
    const activeStores = (db.prepare(`SELECT COUNT(*) as c FROM stores WHERE enabled = 1`).get() as { c: number }).c;
    const totalProducts = (db.prepare(`SELECT COUNT(*) as c FROM gift_card_products WHERE enabled = 1`).get() as { c: number }).c;
    const invAvailable = (db.prepare(`SELECT COUNT(*) as c FROM gift_card_inventory WHERE status = 'available'`).get() as { c: number }).c;
    const invSold = (db.prepare(`SELECT COUNT(*) as c FROM gift_card_inventory WHERE status = 'sold'`).get() as { c: number }).c;
    const invDisabled = (db.prepare(`SELECT COUNT(*) as c FROM gift_card_inventory WHERE status = 'disabled'`).get() as { c: number }).c;
    const ordersPendingVerification = (db.prepare(`SELECT COUNT(*) as c FROM orders WHERE payment_status = 'pending_verification'`).get() as { c: number }).c;
    const ordersPendingFulfilment = (db.prepare(`SELECT COUNT(*) as c FROM orders WHERE payment_status = 'confirmed' AND delivery_status = 'pending_fulfilment'`).get() as { c: number }).c;
    const ordersDelivered = (db.prepare(`SELECT COUNT(*) as c FROM orders WHERE delivery_status = 'delivered'`).get() as { c: number }).c;
    const openTickets = (db.prepare(`SELECT COUNT(*) as c FROM support_tickets WHERE status IN ('open', 'in_progress')`).get() as { c: number }).c;
    const revenueByCurrency = db.prepare(`
      SELECT currency, SUM(total_amount) as total, COUNT(*) as order_count
      FROM orders
      WHERE payment_status = 'confirmed'
      GROUP BY currency
    `).all();
    const unreadNotifications = (db.prepare(`SELECT COUNT(*) as c FROM notifications WHERE role_scope = 'admin' AND read_at IS NULL`).get() as { c: number }).c;

    res.json({
      stats: {
        customers,
        activeStores,
        totalProducts,
        inventory: { available: invAvailable, sold: invSold, disabled: invDisabled },
        orders: {
          pendingVerification: ordersPendingVerification,
          pendingFulfilment: ordersPendingFulfilment,
          delivered: ordersDelivered,
        },
        openTickets,
        unreadNotifications,
        revenueByCurrency,
      },
      security: {
        vaultEncryptionConfigured: isVaultEncryptionConfigured(),
        stripeConfigured: isStripeConfigured(),
        stripeWebhookConfigured: isStripeWebhookConfigured(),
        aiConfigured: isAiVerifierConfigured(),
        emailStatus: getEmailProviderStatus(),
      },
    });
  });

  // Admin: Customers
  app.get('/api/admin/customers', requireAuth, requireAdmin, (req, res) => {
    const q = typeof req.query.q === 'string' ? `%${req.query.q.trim().toLowerCase()}%` : '';
    const rows = q
      ? (db.prepare(`
          SELECT u.*, (SELECT COUNT(*) FROM orders o WHERE o.customer_id = u.id) as order_count
          FROM users u
          WHERE u.role = 'customer' AND (lower(u.full_name) LIKE ? OR lower(u.email) LIKE ? OR lower(u.country_name) LIKE ?)
          ORDER BY u.id DESC LIMIT 200
        `).all(q, q, q) as Array<UserRow & { order_count: number }>)
      : (db.prepare(`
          SELECT u.*, (SELECT COUNT(*) FROM orders o WHERE o.customer_id = u.id) as order_count
          FROM users u
          WHERE u.role = 'customer'
          ORDER BY u.id DESC LIMIT 200
        `).all() as Array<UserRow & { order_count: number }>);

    res.json({
      customers: rows.map((r) => ({ ...toPublicUser(r), orderCount: r.order_count })),
    });
  });

  app.patch('/api/admin/customers/:id', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    const id = Number(req.params.id);
    const status = req.body?.status === 'suspended' ? 'suspended' : 'active';
    db.prepare(`UPDATE users SET status = ?, updated_at = datetime('now') WHERE id = ? AND role = 'customer'`).run(status, id);
    if (status === 'suspended') {
      db.prepare(`DELETE FROM sessions WHERE user_id = ?`).run(id);
    }
    logAudit({
      actorUserId: req.user!.id,
      actorEmail: req.user!.email,
      action: 'customer_status_updated',
      entityType: 'user',
      entityId: id,
      details: { status },
      ipAddress: getClientIp(req),
    });
    res.json({ ok: true });
  });

  // Admin: Stores
  app.get('/api/admin/stores', requireAuth, requireAdmin, (_req, res) => {
    const rows = db.prepare(`
      SELECT s.*,
        (SELECT COUNT(*) FROM gift_card_products p WHERE p.store_id = s.id) as product_count,
        (SELECT COUNT(*) FROM gift_card_inventory i WHERE i.store_id = s.id AND i.status = 'available') as available_count,
        (SELECT COUNT(*) FROM gift_card_inventory i WHERE i.store_id = s.id AND i.status = 'sold') as sold_count
      FROM stores s
      ORDER BY s.sort_order ASC, s.id ASC
    `).all() as Array<StoreRow & { product_count: number; available_count: number; sold_count: number }>;

    res.json({
      stores: rows.map((s) => ({
        ...formatStorePublic(s),
        productCount: s.product_count,
        availableCount: s.available_count,
        soldCount: s.sold_count,
      })),
    });
  });

  const storeSchema = z.object({
    name: z.string().trim().min(2).max(100),
    slug: z.string().trim().max(80).optional(),
    tagline: z.string().trim().max(160).optional().default(''),
    description: z.string().trim().max(600).optional().default(''),
    category: z.string().trim().max(80).optional().default('Digital Entertainment'),
    accentHex: z.string().trim().regex(/^#[0-9a-fA-F]{6}$/).optional().default('#0F172A'),
    featured: z.boolean().optional().default(true),
    enabled: z.boolean().optional().default(true),
    sortOrder: z.number().int().min(0).max(999).optional().default(10),
  });

  app.post('/api/admin/stores', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    const parsed = storeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid store fields.' });
      return;
    }
    const slug = slugify(parsed.data.slug || parsed.data.name);
    try {
      const info = db.prepare(`
        INSERT INTO stores (slug, name, tagline, description, category, accent_hex, featured, enabled, sort_order)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        slug,
        parsed.data.name,
        parsed.data.tagline,
        parsed.data.description,
        parsed.data.category,
        parsed.data.accentHex,
        parsed.data.featured ? 1 : 0,
        parsed.data.enabled ? 1 : 0,
        parsed.data.sortOrder
      );
      const store = db.prepare(`SELECT * FROM stores WHERE id = ?`).get(info.lastInsertRowid) as StoreRow;
      logAudit({ actorUserId: req.user!.id, actorEmail: req.user!.email, action: 'store_created', entityType: 'store', entityId: store.id, details: { name: store.name } });
      res.status(201).json({ store: formatStorePublic(store) });
    } catch {
      res.status(409).json({ error: 'A store with this slug already exists.' });
    }
  });

  app.patch('/api/admin/stores/:id', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare(`SELECT * FROM stores WHERE id = ?`).get(id) as StoreRow | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Store not found.' });
      return;
    }
    const parsed = storeSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid store update fields.' });
      return;
    }
    const d = parsed.data;
    db.prepare(`
      UPDATE stores
      SET name = ?, tagline = ?, description = ?, category = ?, accent_hex = ?, featured = ?, enabled = ?, sort_order = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(
      d.name ?? existing.name,
      d.tagline ?? existing.tagline,
      d.description ?? existing.description,
      d.category ?? existing.category,
      d.accentHex ?? existing.accent_hex,
      d.featured !== undefined ? (d.featured ? 1 : 0) : existing.featured,
      d.enabled !== undefined ? (d.enabled ? 1 : 0) : existing.enabled,
      d.sortOrder ?? existing.sort_order,
      id
    );
    const updated = db.prepare(`SELECT * FROM stores WHERE id = ?`).get(id) as StoreRow;
    logAudit({ actorUserId: req.user!.id, actorEmail: req.user!.email, action: 'store_updated', entityType: 'store', entityId: id, details: { name: updated.name } });
    res.json({ store: formatStorePublic(updated) });
  });

  app.post('/api/admin/stores/:id/media', requireAuth, requireAdmin, imageUpload.single('file'), (req: AuthedRequest, res) => {
    const id = Number(req.params.id);
    const kind = req.body?.kind === 'logo' ? 'logo_url' : 'image_url';
    const file = req.file;
    if (!file) {
      res.status(400).json({ error: 'Select an image file to upload.' });
      return;
    }
    const detected = detectMagicMime(file.buffer);
    if (!detected || !detected.startsWith('image/')) {
      res.status(400).json({ error: 'Uploaded file is not a valid PNG, JPG, or WebP image.' });
      return;
    }
    const ext = detected === 'image/png' ? '.png' : detected === 'image/webp' ? '.webp' : '.jpg';
    const savedName = safeSaveFile(STORE_MEDIA_DIR, ext, file.buffer);
    const url = `/api/media/stores/${savedName}`;
    db.prepare(`UPDATE stores SET ${kind} = ?, updated_at = datetime('now') WHERE id = ?`).run(url, id);
    const updated = db.prepare(`SELECT * FROM stores WHERE id = ?`).get(id) as StoreRow | undefined;
    if (!updated) {
      res.status(404).json({ error: 'Store not found.' });
      return;
    }
    res.json({ store: formatStorePublic(updated), url });
  });

  // Admin: Products / Denominations / Pricing
  app.get('/api/admin/products', requireAuth, requireAdmin, (req, res) => {
    const storeId = Number(req.query.storeId || 0);
    const rows = storeId
      ? (db.prepare(`
          SELECT p.*, s.name as store_name,
            (SELECT COUNT(*) FROM gift_card_inventory i WHERE i.product_id = p.id AND i.status = 'available') as available_count,
            (SELECT COUNT(*) FROM gift_card_inventory i WHERE i.product_id = p.id AND i.status = 'sold') as sold_count
          FROM gift_card_products p
          JOIN stores s ON s.id = p.store_id
          WHERE p.store_id = ?
          ORDER BY p.sort_order ASC, p.denomination_value ASC
        `).all(storeId) as Array<ProductRow & { store_name: string; available_count: number; sold_count: number }>)
      : (db.prepare(`
          SELECT p.*, s.name as store_name,
            (SELECT COUNT(*) FROM gift_card_inventory i WHERE i.product_id = p.id AND i.status = 'available') as available_count,
            (SELECT COUNT(*) FROM gift_card_inventory i WHERE i.product_id = p.id AND i.status = 'sold') as sold_count
          FROM gift_card_products p
          JOIN stores s ON s.id = p.store_id
          ORDER BY s.sort_order ASC, p.sort_order ASC, p.denomination_value ASC
        `).all() as Array<ProductRow & { store_name: string; available_count: number; sold_count: number }>);

    res.json({
      products: rows.map((p) => ({
        ...formatProductForBuyer(p),
        storeName: p.store_name,
        availableCount: p.available_count,
        soldCount: p.sold_count,
      })),
    });
  });

  const productSchema = z.object({
    storeId: z.number().int().positive(),
    title: z.string().trim().min(2).max(120),
    denominationLabel: z.string().trim().min(1).max(40),
    denominationValue: z.number().positive(),
    denominationCurrency: z.string().trim().min(3).max(5).default('USD'),
    unitPrice: z.number().positive(),
    priceCurrency: z.string().trim().min(3).max(5).default('NGN'),
    regionRestriction: z.string().trim().max(40).optional().default('Global'),
    description: z.string().trim().max(500).optional().default(''),
    countryPrices: z.record(z.string(), z.object({ price: z.number().positive(), currency: z.string().min(3).max(5) })).optional().default({}),
    enabled: z.boolean().optional().default(true),
  });

  app.post('/api/admin/products', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    const parsed = productSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid product fields.' });
      return;
    }
    const d = parsed.data;
    const info = db.prepare(`
      INSERT INTO gift_card_products (
        store_id, title, denomination_label, denomination_value, denomination_currency,
        unit_price, price_currency, country_prices_json, region_restriction, description, enabled
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      d.storeId,
      d.title,
      d.denominationLabel,
      d.denominationValue,
      d.denominationCurrency.toUpperCase(),
      d.unitPrice,
      d.priceCurrency.toUpperCase(),
      JSON.stringify(d.countryPrices || {}),
      d.regionRestriction,
      d.description,
      d.enabled ? 1 : 0
    );
    const created = db.prepare(`SELECT * FROM gift_card_products WHERE id = ?`).get(info.lastInsertRowid) as ProductRow;
    logAudit({ actorUserId: req.user!.id, actorEmail: req.user!.email, action: 'product_created', entityType: 'product', entityId: created.id, details: { title: created.title } });
    res.status(201).json({ product: formatProductForBuyer(created) });
  });

  app.patch('/api/admin/products/:id', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    const id = Number(req.params.id);
    const existing = db.prepare(`SELECT * FROM gift_card_products WHERE id = ?`).get(id) as ProductRow | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    const parsed = productSchema.partial().safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid product update.' });
      return;
    }
    const d = parsed.data;
    db.prepare(`
      UPDATE gift_card_products
      SET title = ?, denomination_label = ?, denomination_value = ?, denomination_currency = ?,
          unit_price = ?, price_currency = ?, country_prices_json = ?, region_restriction = ?,
          description = ?, enabled = ?, updated_at = datetime('now')
      WHERE id = ?
    `).run(
      d.title ?? existing.title,
      d.denominationLabel ?? existing.denomination_label,
      d.denominationValue ?? existing.denomination_value,
      (d.denominationCurrency ?? existing.denomination_currency).toUpperCase(),
      d.unitPrice ?? existing.unit_price,
      (d.priceCurrency ?? existing.price_currency).toUpperCase(),
      d.countryPrices !== undefined ? JSON.stringify(d.countryPrices) : existing.country_prices_json,
      d.regionRestriction ?? existing.region_restriction,
      d.description ?? existing.description,
      d.enabled !== undefined ? (d.enabled ? 1 : 0) : existing.enabled,
      id
    );
    const updated = db.prepare(`SELECT * FROM gift_card_products WHERE id = ?`).get(id) as ProductRow;
    logAudit({ actorUserId: req.user!.id, actorEmail: req.user!.email, action: 'product_updated', entityType: 'product', entityId: id, details: { title: updated.title, unitPrice: updated.unit_price, currency: updated.price_currency } });
    res.json({ product: formatProductForBuyer(updated) });
  });

  app.post('/api/admin/products/:id/image', requireAuth, requireAdmin, imageUpload.single('file'), (req: AuthedRequest, res) => {
    const id = Number(req.params.id);
    const file = req.file;
    if (!file) {
      res.status(400).json({ error: 'Select the official gift-card image to upload.' });
      return;
    }
    const detected = detectMagicMime(file.buffer);
    if (!detected || !detected.startsWith('image/')) {
      res.status(400).json({ error: 'Uploaded file must be a valid PNG, JPG, or WebP image.' });
      return;
    }
    const ext = detected === 'image/png' ? '.png' : detected === 'image/webp' ? '.webp' : '.jpg';
    const savedName = safeSaveFile(PRODUCT_MEDIA_DIR, ext, file.buffer);
    const url = `/api/media/products/${savedName}`;
    db.prepare(`UPDATE gift_card_products SET card_image_url = ?, updated_at = datetime('now') WHERE id = ?`).run(url, id);
    const updated = db.prepare(`SELECT * FROM gift_card_products WHERE id = ?`).get(id) as ProductRow | undefined;
    if (!updated) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    logAudit({ actorUserId: req.user!.id, actorEmail: req.user!.email, action: 'product_image_uploaded', entityType: 'product', entityId: id });
    res.json({ product: formatProductForBuyer(updated), url });
  });

  // Admin: Gift-Card Inventory Vault
  app.get('/api/admin/inventory', requireAuth, requireAdmin, (req, res) => {
    const storeId = Number(req.query.storeId || 0);
    const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';
    const clauses: string[] = [];
    const params: unknown[] = [];
    if (storeId > 0) {
      clauses.push('i.store_id = ?');
      params.push(storeId);
    }
    if (['available', 'reserved', 'sold', 'disabled'].includes(status)) {
      clauses.push('i.status = ?');
      params.push(status);
    }
    const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const rows = db.prepare(`
      SELECT i.*, s.name as store_name, p.title as product_title
      FROM gift_card_inventory i
      JOIN stores s ON s.id = i.store_id
      JOIN gift_card_products p ON p.id = i.product_id
      ${whereSql}
      ORDER BY i.id DESC
      LIMIT 300
    `).all(...params) as Array<InventoryRow & { store_name: string; product_title: string }>;
    res.json({ inventory: rows.map(sanitizeInventoryRowForAdmin) });
  });

  app.post('/api/admin/inventory', requireAuth, requireAdmin, cardOrProofUpload.single('file'), (req: AuthedRequest, res) => {
    const productId = Number(req.body?.productId || 0);
    const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
    const pin = typeof req.body?.pin === 'string' ? req.body.pin.trim() : '';
    const regionRestriction = typeof req.body?.regionRestriction === 'string' ? req.body.regionRestriction.trim() || 'Global' : 'Global';
    const notes = typeof req.body?.notes === 'string' ? req.body.notes.trim().slice(0, 300) : '';

    if (!productId || !code) {
      res.status(400).json({ error: 'Select a gift-card product and enter its genuine code.' });
      return;
    }
    const product = db.prepare(`SELECT * FROM gift_card_products WHERE id = ?`).get(productId) as ProductRow | undefined;
    if (!product) {
      res.status(404).json({ error: 'Selected gift-card product not found.' });
      return;
    }

    let cardFilePath = '';
    let cardFileName = '';
    let cardFileMime = '';
    if (req.file) {
      const detected = detectMagicMime(req.file.buffer);
      if (!detected || !['image/png', 'image/jpeg', 'image/webp', 'application/pdf'].includes(detected)) {
        res.status(400).json({ error: 'Gift-card file must be a valid PNG, JPG, WebP image, or PDF.' });
        return;
      }
      const ext = detected === 'application/pdf' ? '.pdf' : detected === 'image/png' ? '.png' : detected === 'image/webp' ? '.webp' : '.jpg';
      cardFilePath = safeSaveFile(CARD_MEDIA_DIR, ext, req.file.buffer);
      cardFileName = path.basename(req.file.originalname || `giftcard${ext}`);
      cardFileMime = detected;
    }

    const info = db.prepare(`
      INSERT INTO gift_card_inventory (
        store_id, product_id, denomination_label, code_protected, pin_protected,
        card_file_path, card_file_name, card_file_mime, region_restriction, status, notes, added_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'available', ?, ?)
    `).run(
      product.store_id,
      product.id,
      product.denomination_label,
      protectSecret(code),
      protectSecret(pin),
      cardFilePath,
      cardFileName,
      cardFileMime,
      regionRestriction,
      notes,
      req.user!.id
    );

    const created = db.prepare(`
      SELECT i.*, s.name as store_name, p.title as product_title
      FROM gift_card_inventory i
      JOIN stores s ON s.id = i.store_id
      JOIN gift_card_products p ON p.id = i.product_id
      WHERE i.id = ?
    `).get(info.lastInsertRowid) as InventoryRow & { store_name: string; product_title: string };

    logAudit({
      actorUserId: req.user!.id,
      actorEmail: req.user!.email,
      action: 'inventory_added',
      entityType: 'inventory',
      entityId: created.id,
      details: { product: product.title, hasFile: Boolean(cardFilePath), regionRestriction },
      ipAddress: getClientIp(req),
    });
    res.status(201).json({ item: sanitizeInventoryRowForAdmin(created) });
  });

  app.post('/api/admin/inventory/bulk', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    const productId = Number(req.body?.productId || 0);
    const regionRestriction = typeof req.body?.regionRestriction === 'string' ? req.body.regionRestriction.trim() || 'Global' : 'Global';
    const rawLines: string = typeof req.body?.lines === 'string' ? req.body.lines : '';
    const product = db.prepare(`SELECT * FROM gift_card_products WHERE id = ?`).get(productId) as ProductRow | undefined;
    if (!product) {
      res.status(404).json({ error: 'Selected gift-card product not found.' });
      return;
    }
    const entries = rawLines
      .split(/\r?\n/)
      .map((l: string) => l.trim())
      .filter(Boolean)
      .slice(0, 200)
      .map((line: string) => {
        const [code, pin] = line.split(/[|,]/).map((s: string) => s.trim());
        return { code: code || '', pin: pin || '' };
      })
      .filter((e: { code: string; pin: string }) => e.code.length > 0);

    if (entries.length === 0) {
      res.status(400).json({ error: 'Enter at least one gift-card code (one per line, optional "|PIN").' });
      return;
    }
    const insert = db.prepare(`
      INSERT INTO gift_card_inventory (
        store_id, product_id, denomination_label, code_protected, pin_protected,
        region_restriction, status, added_by
      ) VALUES (?, ?, ?, ?, ?, ?, 'available', ?)
    `);
    db.transaction(() => {
      for (const e of entries) {
        insert.run(product.store_id, product.id, product.denomination_label, protectSecret(e.code), protectSecret(e.pin), regionRestriction, req.user!.id);
      }
    })();
    logAudit({
      actorUserId: req.user!.id,
      actorEmail: req.user!.email,
      action: 'inventory_bulk_added',
      entityType: 'product',
      entityId: product.id,
      details: { count: entries.length, regionRestriction },
      ipAddress: getClientIp(req),
    });
    res.status(201).json({ addedCount: entries.length });
  });

  app.patch('/api/admin/inventory/:id', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    const id = Number(req.params.id);
    const row = db.prepare(`SELECT * FROM gift_card_inventory WHERE id = ?`).get(id) as InventoryRow | undefined;
    if (!row) {
      res.status(404).json({ error: 'Inventory item not found.' });
      return;
    }
    if (row.status === 'sold') {
      res.status(400).json({ error: 'Sold gift cards cannot be modified or reused.' });
      return;
    }
    const nextStatus = ['available', 'reserved', 'disabled'].includes(req.body?.status) ? req.body.status : row.status;
    db.prepare(`UPDATE gift_card_inventory SET status = ?, updated_at = datetime('now') WHERE id = ?`).run(nextStatus, id);
    logAudit({ actorUserId: req.user!.id, actorEmail: req.user!.email, action: 'inventory_status_updated', entityType: 'inventory', entityId: id, details: { status: nextStatus } });
    res.json({ ok: true });
  });

  app.get('/api/admin/inventory/:id/reveal', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    const id = Number(req.params.id);
    const row = db.prepare(`SELECT id, code_protected, pin_protected FROM gift_card_inventory WHERE id = ?`).get(id) as { id: number; code_protected: string; pin_protected: string } | undefined;
    if (!row) {
      res.status(404).json({ error: 'Inventory item not found.' });
      return;
    }
    logAudit({
      actorUserId: req.user!.id,
      actorEmail: req.user!.email,
      action: 'inventory_code_revealed',
      entityType: 'inventory',
      entityId: id,
      ipAddress: getClientIp(req),
    });
    res.json({ code: revealSecret(row.code_protected), pin: revealSecret(row.pin_protected) });
  });

  // Admin: Orders & Payment Review
  app.get('/api/admin/orders', requireAuth, requireAdmin, (req, res) => {
    const q = typeof req.query.q === 'string' ? `%${req.query.q.trim().toLowerCase()}%` : '';
    const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';
    const clauses: string[] = [];
    const params: unknown[] = [];
    if (status && ['pending', 'pending_verification', 'confirmed', 'rejected', 'failed', 'cancelled'].includes(status)) {
      clauses.push('o.payment_status = ?');
      params.push(status);
    }
    if (q) {
      clauses.push('(lower(o.order_ref) LIKE ? OR lower(u.email) LIKE ? OR lower(u.full_name) LIKE ?)');
      params.push(q, q, q);
    }
    const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const rows = db.prepare(`
      SELECT o.*
      FROM orders o
      JOIN users u ON u.id = o.customer_id
      ${whereSql}
      ORDER BY o.id DESC
      LIMIT 200
    `).all(...params) as OrderRow[];
    res.json({ orders: rows.map((r) => formatOrderDetail(r, false)) });
  });

  app.get('/api/admin/orders/:orderRef', requireAuth, requireAdmin, (req, res) => {
    const order = db.prepare(`SELECT * FROM orders WHERE order_ref = ?`).get(req.params.orderRef) as OrderRow | undefined;
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    res.json({ order: formatOrderDetail(order, true) });
  });

  app.post('/api/admin/orders/:orderRef/review-payment', requireAuth, requireAdmin, async (req: AuthedRequest, res) => {
    const order = db.prepare(`SELECT * FROM orders WHERE order_ref = ?`).get(req.params.orderRef) as OrderRow | undefined;
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    const decision = req.body?.decision === 'approve' ? 'approve' : req.body?.decision === 'reject' ? 'reject' : '';
    const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 500) : '';
    if (!decision) {
      res.status(400).json({ error: 'Decision must be "approve" or "reject".' });
      return;
    }
    if (decision === 'approve') {
      db.prepare(`
        UPDATE payment_proofs
        SET review_status = 'approved', reviewed_by = ?, review_note = ?, reviewed_at = datetime('now')
        WHERE order_id = ? AND review_status = 'pending'
      `).run(req.user!.id, note, order.id);
      db.prepare(`
        UPDATE payments
        SET status = 'succeeded', verified_at = datetime('now'), updated_at = datetime('now')
        WHERE order_id = ? AND status IN ('pending', 'pending_verification')
      `).run(order.id);
      const alloc = await finalizeConfirmedOrderPayment({
        orderId: order.id,
        actorUserId: req.user!.id,
        actorEmail: req.user!.email,
        provider: order.payment_method,
        note,
      });
      logAudit({
        actorUserId: req.user!.id,
        actorEmail: req.user!.email,
        action: 'payment_approved',
        entityType: 'order',
        entityId: order.order_ref,
        details: { note, allocation: alloc },
        ipAddress: getClientIp(req),
      });
      const updated = db.prepare(`SELECT * FROM orders WHERE id = ?`).get(order.id) as OrderRow;
      res.json({ order: formatOrderDetail(updated, true), allocation: alloc });
    } else {
      db.prepare(`
        UPDATE payment_proofs
        SET review_status = 'rejected', reviewed_by = ?, review_note = ?, reviewed_at = datetime('now')
        WHERE order_id = ? AND review_status = 'pending'
      `).run(req.user!.id, note, order.id);
      db.prepare(`UPDATE payments SET status = 'rejected', updated_at = datetime('now') WHERE order_id = ? AND status IN ('pending', 'pending_verification')`).run(order.id);
      db.prepare(`UPDATE orders SET payment_status = 'rejected', updated_at = datetime('now') WHERE id = ?`).run(order.id);
      const customer = db.prepare(`SELECT email FROM users WHERE id = ?`).get(order.customer_id) as { email: string } | undefined;
      createNotification({
        recipientUserId: order.customer_id,
        roleScope: 'customer',
        type: 'payment_rejected',
        title: 'Payment verification rejected',
        message: `Order ${order.order_ref} could not be verified.${note ? ` Reason: ${note}` : ''}`,
        entityRef: order.order_ref,
      });
      if (customer) {
        void sendPaymentStatusEmail(customer.email, order.order_ref, 'rejected', note);
      }
      logAudit({
        actorUserId: req.user!.id,
        actorEmail: req.user!.email,
        action: 'payment_rejected',
        entityType: 'order',
        entityId: order.order_ref,
        details: { note },
        ipAddress: getClientIp(req),
      });
      const updated = db.prepare(`SELECT * FROM orders WHERE id = ?`).get(order.id) as OrderRow;
      res.json({ order: formatOrderDetail(updated, true) });
    }
  });

  app.post('/api/admin/orders/:orderRef/allocate', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    const order = db.prepare(`SELECT * FROM orders WHERE order_ref = ?`).get(req.params.orderRef) as OrderRow | undefined;
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    if (order.payment_status !== 'confirmed') {
      res.status(400).json({ error: 'Payment must be confirmed before allocating a gift card.' });
      return;
    }
    const alloc = allocateGiftCardsForOrder(order.id, req.user!.id, req.user!.email);
    const updated = db.prepare(`SELECT * FROM orders WHERE id = ?`).get(order.id) as OrderRow;
    res.json({ order: formatOrderDetail(updated, true), allocation: alloc });
  });

  // Admin: Payments ledger
  app.get('/api/admin/payments', requireAuth, requireAdmin, (_req, res) => {
    const rows = db.prepare(`
      SELECT p.*, o.order_ref, u.email as customer_email, u.full_name as customer_name
      FROM payments p
      JOIN orders o ON o.id = p.order_id
      JOIN users u ON u.id = o.customer_id
      ORDER BY p.id DESC LIMIT 200
    `).all();
    res.json({ payments: rows });
  });

  // Admin: Settings & CMS
  app.get('/api/admin/settings', requireAuth, requireAdmin, (_req, res) => {
    res.json({ settings: getSiteSettings() });
  });

  app.patch('/api/admin/settings', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    const next = updateSiteSettings(req.body || {});
    logAudit({
      actorUserId: req.user!.id,
      actorEmail: req.user!.email,
      action: 'settings_updated',
      entityType: 'settings',
      entityId: 'site',
      details: { minOrderQuantity: next.minOrderQuantity, baseCurrency: next.baseCurrency, manualTransferEnabled: next.manualTransferEnabled },
      ipAddress: getClientIp(req),
    });
    res.json({ settings: next });
  });

  // Admin: Countries (Nigeria strictly excluded)
  app.get('/api/admin/countries', requireAuth, requireAdmin, (_req, res) => {
    const rows = db.prepare(`SELECT iso_code as isoCode, name, currency_code as currencyCode, currency_symbol as currencySymbol, region, enabled FROM countries WHERE upper(iso_code) != 'NG' ORDER BY name ASC`).all();
    res.json({ countries: rows });
  });

  app.patch('/api/admin/countries/:isoCode', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    const code = req.params.isoCode.toUpperCase();
    if (isExcludedCountry(code)) {
      res.status(400).json({ error: 'Nigeria is excluded from KARDIVO supported countries.' });
      return;
    }
    const enabled = req.body?.enabled ? 1 : 0;
    db.prepare(`UPDATE countries SET enabled = ? WHERE upper(iso_code) = ?`).run(enabled, code);
    res.json({ ok: true });
  });

  // Admin: Support Tickets
  app.get('/api/admin/support', requireAuth, requireAdmin, (_req, res) => {
    const rows = db.prepare(`SELECT * FROM support_tickets ORDER BY id DESC LIMIT 200`).all();
    res.json({ tickets: rows });
  });

  app.post('/api/admin/support/:id/reply', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
    const id = Number(req.params.id);
    const reply = typeof req.body?.reply === 'string' ? req.body.reply.trim() : '';
    const status = ['open', 'in_progress', 'resolved', 'closed'].includes(req.body?.status) ? req.body.status : 'resolved';
    if (!reply) {
      res.status(400).json({ error: 'Enter a reply message.' });
      return;
    }
    db.prepare(`
      UPDATE support_tickets
      SET admin_reply = ?, status = ?, replied_by = ?, replied_at = datetime('now'), updated_at = datetime('now')
      WHERE id = ?
    `).run(reply, status, req.user!.id, id);
    const ticket = db.prepare(`SELECT * FROM support_tickets WHERE id = ?`).get(id) as { customer_id: number | null; ticket_ref: string } | undefined;
    if (ticket?.customer_id) {
      createNotification({
        recipientUserId: ticket.customer_id,
        roleScope: 'customer',
        type: 'support_reply',
        title: `Reply on ticket ${ticket.ticket_ref}`,
        message: reply.slice(0, 140),
        entityRef: ticket.ticket_ref,
      });
    }
    logAudit({ actorUserId: req.user!.id, actorEmail: req.user!.email, action: 'support_replied', entityType: 'support_ticket', entityId: id });
    res.json({ ok: true });
  });

  // Admin: Notifications & Audit Logs
  app.get('/api/admin/notifications', requireAuth, requireAdmin, (_req, res) => {
    const rows = db.prepare(`SELECT * FROM notifications WHERE role_scope = 'admin' ORDER BY id DESC LIMIT 60`).all();
    res.json({ notifications: rows });
  });

  app.post('/api/admin/notifications/read-all', requireAuth, requireAdmin, (_req, res) => {
    db.prepare(`UPDATE notifications SET read_at = datetime('now') WHERE role_scope = 'admin' AND read_at IS NULL`).run();
    res.json({ ok: true });
  });

  app.get('/api/admin/audit-logs', requireAuth, requireAdmin, (_req, res) => {
    const rows = db.prepare(`SELECT * FROM audit_logs ORDER BY id DESC LIMIT 200`).all();
    res.json({ logs: rows });
  });

  // Multer & global error handler
  app.use((err: Error, _req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) {
      next(err);
      return;
    }
    if (err instanceof multer.MulterError) {
      res.status(400).json({ error: err.code === 'LIMIT_FILE_SIZE' ? 'File is too large (maximum 10 MB).' : err.message });
      return;
    }
    res.status(400).json({ error: err.message || 'Request could not be processed.' });
  });

  // Vite dev / static production serving
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`KARDIVO server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start KARDIVO server:', err);
  process.exit(1);
});
