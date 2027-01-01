import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';
import { INITIAL_COUNTRIES, isExcludedCountry } from './countries.ts';
import { hashPassword, hashToken, generateOpaqueToken, generateShortCode, generateOrderRef, protectSecret, revealSecret, maskSecret } from './crypto.ts';

const DB_PATH = path.resolve(process.cwd(), process.env.DATABASE_PATH || 'data/kardivo.sqlite');
const UPLOAD_ROOT = path.resolve(process.cwd(), 'data/uploads');
export const STORE_MEDIA_DIR = path.join(UPLOAD_ROOT, 'stores');
export const PRODUCT_MEDIA_DIR = path.join(UPLOAD_ROOT, 'products');
export const CARD_MEDIA_DIR = path.join(UPLOAD_ROOT, 'cards');
export const PROOF_MEDIA_DIR = path.join(UPLOAD_ROOT, 'proofs');

for (const dir of [path.dirname(DB_PATH), UPLOAD_ROOT, STORE_MEDIA_DIR, PRODUCT_MEDIA_DIR, CARD_MEDIA_DIR, PROOF_MEDIA_DIR]) {
  fs.mkdirSync(dir, { recursive: true });
}

export const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');
db.pragma('busy_timeout = 5000');

export type UserRole = 'customer' | 'admin';

export interface UserRow {
  id: number;
  role: UserRole;
  full_name: string;
  email: string;
  phone: string;
  country_code: string;
  country_name: string;
  state_region: string;
  city: string;
  address: string;
  password_hash: string;
  email_verified: number;
  status: 'active' | 'suspended';
  created_at: string;
  updated_at: string;
}

export interface PublicUser {
  id: number;
  role: UserRole;
  fullName: string;
  email: string;
  phone: string;
  countryCode: string;
  countryName: string;
  stateRegion: string;
  city: string;
  address: string;
  emailVerified: boolean;
  status: 'active' | 'suspended';
  createdAt: string;
}

export interface StoreRow {
  id: number;
  slug: string;
  name: string;
  tagline: string;
  description: string;
  category: string;
  logo_url: string;
  image_url: string;
  accent_hex: string;
  featured: number;
  enabled: number;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface ProductRow {
  id: number;
  store_id: number;
  title: string;
  denomination_label: string;
  denomination_value: number;
  denomination_currency: string;
  unit_price: number;
  price_currency: string;
  country_prices_json: string;
  region_restriction: string;
  card_image_url: string;
  description: string;
  enabled: number;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface InventoryRow {
  id: number;
  store_id: number;
  product_id: number;
  denomination_label: string;
  code_protected: string;
  pin_protected: string;
  card_file_path: string;
  card_file_name: string;
  card_file_mime: string;
  region_restriction: string;
  status: 'available' | 'reserved' | 'sold' | 'disabled';
  notes: string;
  added_by: number | null;
  sold_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface OrderRow {
  id: number;
  order_ref: string;
  customer_id: number;
  store_id: number;
  country_code: string;
  country_name: string;
  currency: string;
  subtotal: number;
  service_fee: number;
  total_amount: number;
  total_quantity: number;
  payment_method: 'stripe' | 'manual_transfer';
  payment_status: 'pending' | 'pending_verification' | 'confirmed' | 'rejected' | 'failed' | 'cancelled';
  delivery_status: 'awaiting_payment' | 'pending_fulfilment' | 'delivered';
  customer_note: string;
  created_at: string;
  updated_at: string;
}

export function runMigrations(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      role TEXT NOT NULL DEFAULT 'customer' CHECK(role IN ('customer', 'admin')),
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      phone TEXT NOT NULL DEFAULT '',
      country_code TEXT NOT NULL,
      country_name TEXT NOT NULL,
      state_region TEXT NOT NULL DEFAULT '',
      city TEXT NOT NULL DEFAULT '',
      address TEXT NOT NULL DEFAULT '',
      password_hash TEXT NOT NULL,
      email_verified INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active', 'suspended')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      token_hash TEXT NOT NULL UNIQUE,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS password_resets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      token_hash TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      used_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS email_verifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      token_hash TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      verified_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS countries (
      iso_code TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      currency_code TEXT NOT NULL,
      currency_symbol TEXT NOT NULL,
      region TEXT NOT NULL,
      enabled INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS stores (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      tagline TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT 'Digital Entertainment',
      logo_url TEXT NOT NULL DEFAULT '',
      image_url TEXT NOT NULL DEFAULT '',
      accent_hex TEXT NOT NULL DEFAULT '#0F172A',
      featured INTEGER NOT NULL DEFAULT 1,
      enabled INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS gift_card_products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      store_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      denomination_label TEXT NOT NULL,
      denomination_value REAL NOT NULL,
      denomination_currency TEXT NOT NULL DEFAULT 'USD',
      unit_price REAL NOT NULL,
      price_currency TEXT NOT NULL DEFAULT 'NGN',
      country_prices_json TEXT NOT NULL DEFAULT '{}',
      region_restriction TEXT NOT NULL DEFAULT 'Global',
      card_image_url TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL DEFAULT '',
      enabled INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (store_id) REFERENCES stores(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS gift_card_inventory (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      store_id INTEGER NOT NULL,
      product_id INTEGER NOT NULL,
      denomination_label TEXT NOT NULL,
      code_protected TEXT NOT NULL,
      pin_protected TEXT NOT NULL DEFAULT '',
      card_file_path TEXT NOT NULL DEFAULT '',
      card_file_name TEXT NOT NULL DEFAULT '',
      card_file_mime TEXT NOT NULL DEFAULT '',
      region_restriction TEXT NOT NULL DEFAULT 'Global',
      status TEXT NOT NULL DEFAULT 'available' CHECK(status IN ('available', 'reserved', 'sold', 'disabled')),
      notes TEXT NOT NULL DEFAULT '',
      added_by INTEGER,
      sold_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (store_id) REFERENCES stores(id) ON DELETE CASCADE,
      FOREIGN KEY (product_id) REFERENCES gift_card_products(id) ON DELETE CASCADE,
      FOREIGN KEY (added_by) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_ref TEXT NOT NULL UNIQUE,
      customer_id INTEGER NOT NULL,
      store_id INTEGER NOT NULL,
      country_code TEXT NOT NULL,
      country_name TEXT NOT NULL,
      currency TEXT NOT NULL,
      subtotal REAL NOT NULL,
      service_fee REAL NOT NULL DEFAULT 0,
      total_amount REAL NOT NULL,
      total_quantity INTEGER NOT NULL,
      payment_method TEXT NOT NULL CHECK(payment_method IN ('stripe', 'manual_transfer')),
      payment_status TEXT NOT NULL DEFAULT 'pending' CHECK(payment_status IN ('pending', 'pending_verification', 'confirmed', 'rejected', 'failed', 'cancelled')),
      delivery_status TEXT NOT NULL DEFAULT 'awaiting_payment' CHECK(delivery_status IN ('awaiting_payment', 'pending_fulfilment', 'delivered')),
      customer_note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (customer_id) REFERENCES users(id),
      FOREIGN KEY (store_id) REFERENCES stores(id)
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL,
      product_id INTEGER NOT NULL,
      store_id INTEGER NOT NULL,
      title TEXT NOT NULL,
      denomination_label TEXT NOT NULL,
      denomination_value REAL NOT NULL,
      unit_price REAL NOT NULL,
      currency TEXT NOT NULL,
      quantity INTEGER NOT NULL,
      line_total REAL NOT NULL,
      FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
      FOREIGN KEY (product_id) REFERENCES gift_card_products(id),
      FOREIGN KEY (store_id) REFERENCES stores(id)
    );

    CREATE TABLE IF NOT EXISTS payments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL,
      provider TEXT NOT NULL,
      external_ref TEXT UNIQUE,
      amount REAL NOT NULL,
      currency TEXT NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('pending', 'pending_verification', 'succeeded', 'failed', 'rejected', 'cancelled')),
      verified_at TEXT,
      raw_summary_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS payment_proofs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL,
      payment_id INTEGER,
      customer_id INTEGER NOT NULL,
      file_path TEXT NOT NULL DEFAULT '',
      original_name TEXT NOT NULL DEFAULT '',
      mime_type TEXT NOT NULL DEFAULT '',
      size_bytes INTEGER NOT NULL DEFAULT 0,
      customer_note TEXT NOT NULL DEFAULT '',
      review_status TEXT NOT NULL DEFAULT 'pending' CHECK(review_status IN ('pending', 'approved', 'rejected')),
      reviewed_by INTEGER,
      review_note TEXT NOT NULL DEFAULT '',
      reviewed_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
      FOREIGN KEY (payment_id) REFERENCES payments(id) ON DELETE SET NULL,
      FOREIGN KEY (customer_id) REFERENCES users(id),
      FOREIGN KEY (reviewed_by) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS gift_card_allocations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL,
      order_item_id INTEGER NOT NULL,
      inventory_id INTEGER NOT NULL UNIQUE,
      customer_id INTEGER NOT NULL,
      allocated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
      FOREIGN KEY (order_item_id) REFERENCES order_items(id) ON DELETE CASCADE,
      FOREIGN KEY (inventory_id) REFERENCES gift_card_inventory(id),
      FOREIGN KEY (customer_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS deliveries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL UNIQUE,
      customer_id INTEGER NOT NULL,
      status TEXT NOT NULL CHECK(status IN ('pending_fulfilment', 'delivered')),
      delivered_count INTEGER NOT NULL DEFAULT 0,
      expected_count INTEGER NOT NULL DEFAULT 0,
      delivered_at TEXT,
      email_sent_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
      FOREIGN KEY (customer_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS support_tickets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ticket_ref TEXT NOT NULL UNIQUE,
      customer_id INTEGER,
      guest_name TEXT NOT NULL DEFAULT '',
      guest_email TEXT NOT NULL DEFAULT '',
      order_ref TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT 'General Inquiry',
      subject TEXT NOT NULL,
      message TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open', 'in_progress', 'resolved', 'closed')),
      admin_reply TEXT NOT NULL DEFAULT '',
      replied_by INTEGER,
      replied_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (customer_id) REFERENCES users(id) ON DELETE SET NULL,
      FOREIGN KEY (replied_by) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      recipient_user_id INTEGER,
      role_scope TEXT NOT NULL DEFAULT 'admin' CHECK(role_scope IN ('admin', 'customer')),
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      entity_ref TEXT NOT NULL DEFAULT '',
      read_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (recipient_user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      actor_user_id INTEGER,
      actor_email TEXT NOT NULL DEFAULT 'system',
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL DEFAULT '',
      details_json TEXT NOT NULL DEFAULT '{}',
      ip_address TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (actor_user_id) REFERENCES users(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value_json TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
    CREATE INDEX IF NOT EXISTS idx_products_store ON gift_card_products(store_id);
    CREATE INDEX IF NOT EXISTS idx_inventory_lookup ON gift_card_inventory(product_id, status);
    CREATE INDEX IF NOT EXISTS idx_orders_customer ON orders(customer_id);
    CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(payment_status, delivery_status);
    CREATE INDEX IF NOT EXISTS idx_allocations_order ON gift_card_allocations(order_id);
    CREATE INDEX IF NOT EXISTS idx_notifications_scope ON notifications(role_scope, recipient_user_id, read_at);
  `);
}

export interface SiteSettings {
  brandName: string;
  brandSlogan: string;
  heroTitle: string;
  heroSubtitle: string;
  heroPrimaryCta: string;
  announcementBanner: string;
  supportEmail: string;
  supportHours: string;
  supportNote: string;
  minOrderQuantity: number;
  baseCurrency: string;
  serviceFeeFlat: number;
  manualTransferEnabled: boolean;
  bankName: string;
  bankAccountNumber: string;
  bankTransferInstructions: string;
  aiAutoVerifyEnabled: boolean;
  stripeEnabled: boolean;
  faqs: Array<{ question: string; answer: string }>;
}

export const DEFAULT_SETTINGS: SiteSettings = {
  brandName: 'KARDIVO',
  brandSlogan: 'Give More. Experience More.',
  heroTitle: 'The international digital gift card store.',
  heroSubtitle:
    'Shop genuine Apple, PlayStation, Steam, Amazon, Google Play, Razer Gold, and Xbox digital gift cards from supported countries worldwide. Upload your transfer confirmation for instant AI receipt screening and immediate ZIP download once verified.',
  heroPrimaryCta: 'Shop Gift Cards',
  announcementBanner: '',
  supportEmail: 'support@kardivo.com',
  supportHours: 'Monday – Sunday, 08:00 – 22:00 UTC',
  supportNote: 'Include your order reference (KDV-...) when reporting a payment or delivery question.',
  minOrderQuantity: 2,
  baseCurrency: 'NGN',
  serviceFeeFlat: 0,
  manualTransferEnabled: true,
  bankName: 'Moniepoint',
  bankAccountNumber: '5326431795',
  bankTransferInstructions: 'Bank: Moniepoint\nAccount Number: 5326431795',
  aiAutoVerifyEnabled: true,
  stripeEnabled: true,
  faqs: [
    {
      question: 'How does instant gift-card verification and delivery work?',
      answer:
        'After completing your bank transfer using the account details shown on your payment screen, upload your payment receipt. Our AI receipt verifier inspects the transfer status, destination account number, and amount immediately. When everything matches, your gift card is allocated atomically right away and ready for instant ZIP download.',
    },
    {
      question: 'What is the minimum order quantity?',
      answer:
        'The current minimum order requirement is 2 gift cards per order. Administrators can update this rule at any time from the dashboard without editing code.',
    },
    {
      question: 'Which countries are eligible to purchase on KARDIVO?',
      answer:
        'KARDIVO serves customers across supported international markets including North America, Europe, the Middle East, Asia-Pacific, South America, the Caribbean, and selected African countries. Nigeria is excluded from checkout eligibility.',
    },
    {
      question: 'Do you convert prices automatically between currencies?',
      answer:
        'No invented exchange rates are ever shown. Prices reflect the exact rules configured by the administrator for your region or the platform base currency until a live rate source or regional price list is configured.',
    },
    {
      question: 'What happens if my receipt cannot be confirmed automatically?',
      answer:
        'If the uploaded image is blurry, shows a different account number or amount, or appears incomplete, the system holds the order safely in Pending Verification and explains what did not match so you can upload a clear receipt or wait for manual confirmation.',
    },
    {
      question: 'Can two customers ever receive the same gift-card code?',
      answer:
        'No. Allocation runs inside an atomic database transaction with a unique allocation lock on every inventory item, ensuring each code can only ever be delivered once.',
    },
  ],
};

function seedInitialData(): void {
  // Always ensure Nigeria is never in countries table
  db.prepare(`DELETE FROM countries WHERE upper(iso_code) = 'NG' OR lower(name) LIKE '%nigeria%'`).run();

  const insertCountry = db.prepare(`
    INSERT OR IGNORE INTO countries (iso_code, name, currency_code, currency_symbol, region, enabled)
    VALUES (@iso_code, @name, @currency_code, @currency_symbol, @region, @enabled)
  `);
  const seedCountriesTx = db.transaction(() => {
    for (const c of INITIAL_COUNTRIES) {
      if (!isExcludedCountry(c.iso_code) && !isExcludedCountry(c.name)) {
        insertCountry.run(c);
      }
    }
  });
  seedCountriesTx();

  // Settings seed + migrate old placeholder bank instructions to Moniepoint 5326431795
  const insertSetting = db.prepare(`INSERT OR IGNORE INTO settings (key, value_json) VALUES (?, ?)`);
  insertSetting.run('site', JSON.stringify(DEFAULT_SETTINGS));

  const existingSiteRow = db.prepare(`SELECT value_json FROM settings WHERE key = 'site'`).get() as { value_json: string } | undefined;
  if (existingSiteRow) {
    try {
      const parsed = JSON.parse(existingSiteRow.value_json) as Partial<SiteSettings>;
      let dirty = false;
      if (!parsed.bankAccountNumber || parsed.bankTransferInstructions?.includes('not been finalized yet')) {
        parsed.bankName = 'Moniepoint';
        parsed.bankAccountNumber = '5326431795';
        parsed.bankTransferInstructions = 'Bank: Moniepoint\nAccount Number: 5326431795';
        dirty = true;
      }
      if (parsed.aiAutoVerifyEnabled === undefined) {
        parsed.aiAutoVerifyEnabled = true;
        dirty = true;
      }
      if (Array.isArray(parsed.faqs)) {
        const cleanedFaqs = parsed.faqs.map((item) => ({
          ...item,
          answer: String(item.answer || '').replace(
            'After transferring to Moniepoint 5326431795,',
            'After completing your bank transfer using the account details shown on your payment screen,'
          ),
        }));
        if (JSON.stringify(cleanedFaqs) !== JSON.stringify(parsed.faqs)) {
          parsed.faqs = cleanedFaqs;
          dirty = true;
        }
      }
      if (dirty) {
        db.prepare(`UPDATE settings SET value_json = ?, updated_at = datetime('now') WHERE key = 'site'`).run(JSON.stringify({ ...DEFAULT_SETTINGS, ...parsed }));
      }
    } catch {
      // leave untouched
    }
  }

  // Upgrade storefront preview images to the user's clean uploaded gift-card images where suitable
  const cardImageMigrations: Array<{ slug: string; oldUrl: string; newUrl: string }> = [
    { slug: 'apple-gift-card', oldUrl: '/src/assets/images/store_apple_ecosystem_1798831726926.jpg', newUrl: '/src/assets/images/card_store_apple_1798832602259.jpg' },
    { slug: 'playstation', oldUrl: '/src/assets/images/store_playstation_gaming_1798831728048.jpg', newUrl: '/assets/aistudio/file_00000000dfd09210a223abd55ba5b3ee__4__f67cd4f5.png' },
    { slug: 'playstation', oldUrl: '/src/assets/images/card_store_playstation_1798832602857.jpg', newUrl: '/assets/aistudio/file_00000000dfd09210a223abd55ba5b3ee__4__f67cd4f5.png' },
    { slug: 'steam', oldUrl: '/src/assets/images/store_steam_pc_1798831728722.jpg', newUrl: '/assets/aistudio/file_00000000dfd09210a223abd55ba5b3ee__2__4b803804.png' },
    { slug: 'steam', oldUrl: '/src/assets/images/card_store_steam_1798832602459.jpg', newUrl: '/assets/aistudio/file_00000000dfd09210a223abd55ba5b3ee__2__4b803804.png' },
    { slug: 'amazon', oldUrl: '/src/assets/images/store_amazon_commerce_1798831728892.jpg', newUrl: '/src/assets/images/card_store_amazon_1798832602775.jpg' },
    { slug: 'google-play', oldUrl: '', newUrl: '/assets/aistudio/file_00000000dfd09210a223abd55ba5b3ee__1__405fd29a.png' },
    { slug: 'google-play', oldUrl: '/src/assets/images/card_store_googleplay_1798832604844.jpg', newUrl: '/assets/aistudio/file_00000000dfd09210a223abd55ba5b3ee__1__405fd29a.png' },
    { slug: 'razer-gold', oldUrl: '/src/assets/images/store_razer_xbox_mobile_1798831728878.jpg', newUrl: '/assets/aistudio/file_00000000dfd09210a223abd55ba5b3ee__2__3faca308.png' },
    { slug: 'razer-gold', oldUrl: '', newUrl: '/assets/aistudio/file_00000000dfd09210a223abd55ba5b3ee__2__3faca308.png' },
    { slug: 'xbox', oldUrl: '', newUrl: '/assets/aistudio/file_00000000dfd09210a223abd55ba5b3ee__3__b71822c8.png' },
  ];
  const migrateImg = db.prepare(`UPDATE stores SET image_url = ?, updated_at = datetime('now') WHERE slug = ? AND image_url = ?`);
  for (const m of cardImageMigrations) {
    migrateImg.run(m.newUrl, m.slug, m.oldUrl);
  }

  // Seed the 7 required brand stores once
  const storeCount = (db.prepare(`SELECT COUNT(*) as c FROM stores`).get() as { c: number }).c;
  if (storeCount === 0) {
    const stores = [
      {
        slug: 'apple-gift-card',
        name: 'Apple Gift Card',
        tagline: 'App Store, iCloud+, Music & Hardware',
        description: 'Official digital gift card for apps, games, music, movies, iCloud+ storage, and Apple services.',
        category: 'Apps & Ecosystem',
        logo_url: '',
        image_url: '/src/assets/images/card_store_apple_1798832602259.jpg',
        accent_hex: '#1D1D1F',
        featured: 1,
        enabled: 1,
        sort_order: 1,
      },
      {
        slug: 'playstation',
        name: 'PlayStation',
        tagline: 'PlayStation Store, PS Plus & DLC',
        description: 'Top up PlayStation Network wallet credit for full games, expansions, memberships, and entertainment.',
        category: 'Console Gaming',
        logo_url: '',
        image_url: '/assets/aistudio/file_00000000dfd09210a223abd55ba5b3ee__4__f67cd4f5.png',
        accent_hex: '#003791',
        featured: 1,
        enabled: 1,
        sort_order: 2,
      },
      {
        slug: 'steam',
        name: 'Steam',
        tagline: 'PC Games, Software & Marketplace',
        description: 'Redeem directly to Steam Wallet for thousands of PC titles, downloadable content, and community items.',
        category: 'PC Gaming',
        logo_url: '',
        image_url: '/assets/aistudio/file_00000000dfd09210a223abd55ba5b3ee__2__4b803804.png',
        accent_hex: '#1B2838',
        featured: 1,
        enabled: 1,
        sort_order: 3,
      },
      {
        slug: 'amazon',
        name: 'Amazon',
        tagline: 'Global Retail, Prime & Digital Media',
        description: 'Spend across millions of eligible items, electronics, books, and essentials on participating Amazon stores.',
        category: 'Retail Marketplace',
        logo_url: '',
        image_url: '/src/assets/images/card_store_amazon_1798832602775.jpg',
        accent_hex: '#232F3E',
        featured: 1,
        enabled: 1,
        sort_order: 4,
      },
      {
        slug: 'google-play',
        name: 'Google Play',
        tagline: 'Android Apps, Games & Subscriptions',
        description: 'Redeem for apps, in-game content, books, and digital subscriptions across Android and Google Play.',
        category: 'Mobile & Apps',
        logo_url: '',
        image_url: '/assets/aistudio/file_00000000dfd09210a223abd55ba5b3ee__1__405fd29a.png',
        accent_hex: '#0F5132',
        featured: 1,
        enabled: 1,
        sort_order: 5,
      },
      {
        slug: 'razer-gold',
        name: 'Razer Gold',
        tagline: 'Unified Credits for 42,000+ Games',
        description: 'Reload global gaming accounts and in-game currencies seamlessly with genuine Razer Gold digital credits.',
        category: 'Gaming Credits',
        logo_url: '',
        image_url: '/assets/aistudio/file_00000000dfd09210a223abd55ba5b3ee__2__3faca308.png',
        accent_hex: '#107C41',
        featured: 1,
        enabled: 1,
        sort_order: 6,
      },
      {
        slug: 'xbox',
        name: 'Xbox',
        tagline: 'Xbox Store, Game Pass & PC Gaming',
        description: 'Purchase digital Xbox titles, add-ons, Game Pass memberships, and entertainment on console and Windows.',
        category: 'Console & PC Gaming',
        logo_url: '',
        image_url: '/assets/aistudio/file_00000000dfd09210a223abd55ba5b3ee__3__b71822c8.png',
        accent_hex: '#107C10',
        featured: 1,
        enabled: 1,
        sort_order: 7,
      },
    ];

    const insertStore = db.prepare(`
      INSERT INTO stores (slug, name, tagline, description, category, logo_url, image_url, accent_hex, featured, enabled, sort_order)
      VALUES (@slug, @name, @tagline, @description, @category, @logo_url, @image_url, @accent_hex, @featured, @enabled, @sort_order)
    `);
    const insertProduct = db.prepare(`
      INSERT INTO gift_card_products (
        store_id, title, denomination_label, denomination_value, denomination_currency,
        unit_price, price_currency, country_prices_json, region_restriction, card_image_url, description, enabled, sort_order
      ) VALUES (
        @store_id, @title, @denomination_label, @denomination_value, @denomination_currency,
        @unit_price, @price_currency, @country_prices_json, @region_restriction, @card_image_url, @description, 1, @sort_order
      )
    `);

    // Initial configured denominations & pricing strictly follow the user's stated original setup:
    // $5 and $25 options priced at ₦5,000 per card (minimum order quantity 2 = ₦10,000).
    // NO invented international conversion prices or fake inventory codes.
    const seedStoresTx = db.transaction(() => {
      for (const s of stores) {
        const res = insertStore.run(s);
        const storeId = Number(res.lastInsertRowid);
        insertProduct.run({
          store_id: storeId,
          title: `${s.name} — $5 Card`,
          denomination_label: '$5',
          denomination_value: 5,
          denomination_currency: 'USD',
          unit_price: 5000,
          price_currency: 'NGN',
          country_prices_json: '{}',
          region_restriction: 'Global',
          card_image_url: '',
          description: `Genuine ${s.name} $5 digital gift card. Administrator may upload the exact official card design.`,
          sort_order: 1,
        });
        insertProduct.run({
          store_id: storeId,
          title: `${s.name} — $25 Card`,
          denomination_label: '$25',
          denomination_value: 25,
          denomination_currency: 'USD',
          unit_price: 5000,
          price_currency: 'NGN',
          country_prices_json: '{}',
          region_restriction: 'Global',
          card_image_url: '',
          description: `Genuine ${s.name} $25 digital gift card. Administrator may upload the exact official card design.`,
          sort_order: 2,
        });
      }
    });
    seedStoresTx();
  }

  // Optional env-driven initial administrator bootstrap
  const envAdminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const envAdminPass = process.env.ADMIN_INITIAL_PASSWORD?.trim();
  const envAdminName = process.env.ADMIN_FULL_NAME?.trim() || 'Kardivo Administrator';
  if (envAdminEmail && envAdminPass && envAdminPass.length >= 8) {
    const existing = db.prepare(`SELECT id, role FROM users WHERE email = ?`).get(envAdminEmail) as { id: number; role: string } | undefined;
    if (!existing) {
      db.prepare(`
        INSERT INTO users (role, full_name, email, phone, country_code, country_name, password_hash, email_verified, status)
        VALUES ('admin', ?, ?, '', 'US', 'United States', ?, 1, 'active')
      `).run(envAdminName, envAdminEmail, hashPassword(envAdminPass));
    } else if (existing.role !== 'admin') {
      db.prepare(`UPDATE users SET role = 'admin', updated_at = datetime('now') WHERE id = ?`).run(existing.id);
    }
  }
}

runMigrations();
seedInitialData();

// === Settings helpers ===
export function getSiteSettings(): SiteSettings {
  const row = db.prepare(`SELECT value_json FROM settings WHERE key = 'site'`).get() as { value_json: string } | undefined;
  if (!row) return { ...DEFAULT_SETTINGS };
  try {
    const parsed = JSON.parse(row.value_json);
    return { ...DEFAULT_SETTINGS, ...parsed };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function updateSiteSettings(patch: Partial<SiteSettings>): SiteSettings {
  const current = getSiteSettings();
  const next: SiteSettings = {
    ...current,
    ...patch,
    minOrderQuantity: Math.max(1, Number(patch.minOrderQuantity ?? current.minOrderQuantity) || 2),
    serviceFeeFlat: Math.max(0, Number(patch.serviceFeeFlat ?? current.serviceFeeFlat) || 0),
  };
  db.prepare(`
    INSERT INTO settings (key, value_json, updated_at)
    VALUES ('site', ?, datetime('now'))
    ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = datetime('now')
  `).run(JSON.stringify(next));
  return next;
}

// === User helpers ===
export function toPublicUser(row: UserRow): PublicUser {
  return {
    id: row.id,
    role: row.role,
    fullName: row.full_name,
    email: row.email,
    phone: row.phone,
    countryCode: row.country_code,
    countryName: row.country_name,
    stateRegion: row.state_region,
    city: row.city,
    address: row.address,
    emailVerified: Boolean(row.email_verified),
    status: row.status,
    createdAt: row.created_at,
  };
}

export function hasAnyAdmin(): boolean {
  const row = db.prepare(`SELECT COUNT(*) as c FROM users WHERE role = 'admin'`).get() as { c: number };
  return row.c > 0;
}

export function createSession(userId: number): { token: string; expiresAt: string } {
  const token = generateOpaqueToken(32);
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + 1000 * 60 * 60 * 24 * 14).toISOString();
  db.prepare(`INSERT INTO sessions (user_id, token_hash, expires_at) VALUES (?, ?, ?)`).run(userId, tokenHash, expiresAt);
  return { token, expiresAt };
}

export function getUserBySessionToken(rawToken: string): UserRow | undefined {
  if (!rawToken) return undefined;
  const tokenHash = hashToken(rawToken);
  const row = db.prepare(`
    SELECT u.*, s.expires_at
    FROM sessions s
    JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ?
  `).get(tokenHash) as (UserRow & { expires_at: string }) | undefined;
  if (!row) return undefined;
  if (new Date(row.expires_at).getTime() < Date.now() || row.status !== 'active') {
    db.prepare(`DELETE FROM sessions WHERE token_hash = ?`).run(tokenHash);
    return undefined;
  }
  return row;
}

export function deleteSession(rawToken: string): void {
  if (!rawToken) return;
  db.prepare(`DELETE FROM sessions WHERE token_hash = ?`).run(hashToken(rawToken));
}

export function createPasswordReset(userId: number): { code: string; expiresAt: string } {
  const code = generateShortCode(8);
  const tokenHash = hashToken(code.toUpperCase());
  const expiresAt = new Date(Date.now() + 1000 * 60 * 30).toISOString();
  db.prepare(`INSERT INTO password_resets (user_id, token_hash, expires_at) VALUES (?, ?, ?)`).run(userId, tokenHash, expiresAt);
  return { code, expiresAt };
}

export function createEmailVerification(userId: number): { token: string; expiresAt: string } {
  const token = generateOpaqueToken(24);
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + 1000 * 60 * 60 * 24 * 2).toISOString();
  db.prepare(`INSERT INTO email_verifications (user_id, token_hash, expires_at) VALUES (?, ?, ?)`).run(userId, tokenHash, expiresAt);
  return { token, expiresAt };
}

// === Notifications & Audit ===
export function createNotification(opts: {
  recipientUserId?: number | null;
  roleScope: 'admin' | 'customer';
  type: string;
  title: string;
  message: string;
  entityRef?: string;
}): void {
  db.prepare(`
    INSERT INTO notifications (recipient_user_id, role_scope, type, title, message, entity_ref)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(opts.recipientUserId ?? null, opts.roleScope, opts.type, opts.title, opts.message, opts.entityRef || '');
}

export function logAudit(opts: {
  actorUserId?: number | null;
  actorEmail?: string;
  action: string;
  entityType: string;
  entityId?: string | number;
  details?: Record<string, unknown>;
  ipAddress?: string;
}): void {
  db.prepare(`
    INSERT INTO audit_logs (actor_user_id, actor_email, action, entity_type, entity_id, details_json, ip_address)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    opts.actorUserId ?? null,
    opts.actorEmail || 'system',
    opts.action,
    opts.entityType,
    String(opts.entityId ?? ''),
    JSON.stringify(opts.details || {}),
    opts.ipAddress || ''
  );
}

// === Pricing resolver (never invents exchange rates!) ===
export function resolveProductPrice(
  product: ProductRow,
  countryCode?: string
): { unitPrice: number; currency: string; isConfiguredLocalPrice: boolean; note: string } {
  const base = {
    unitPrice: Number(product.unit_price),
    currency: (product.price_currency || 'NGN').toUpperCase(),
  };
  if (countryCode && product.country_prices_json) {
    try {
      const map = JSON.parse(product.country_prices_json) as Record<string, { price: number; currency: string }>;
      const entry = map[countryCode.toUpperCase()];
      if (entry && Number.isFinite(Number(entry.price)) && Number(entry.price) > 0 && entry.currency) {
        return {
          unitPrice: Number(entry.price),
          currency: String(entry.currency).toUpperCase(),
          isConfiguredLocalPrice: true,
          note: '',
        };
      }
    } catch {
      // fall back to configured base price
    }
  }
  return {
    unitPrice: base.unitPrice,
    currency: base.currency,
    isConfiguredLocalPrice: false,
    note: `Charged in administrator-configured base currency (${base.currency}). No automated exchange rate is applied.`,
  };
}

// === Atomic Gift-Card Allocation Transaction ===
export interface AllocationResult {
  orderId: number;
  allocatedCount: number;
  expectedCount: number;
  deliveryStatus: 'delivered' | 'pending_fulfilment';
  shortageProducts: string[];
}

const allocateTransaction = db.transaction((orderId: number, actorUserId: number | null, actorEmail: string): AllocationResult => {
  const order = db.prepare(`SELECT * FROM orders WHERE id = ?`).get(orderId) as OrderRow | undefined;
  if (!order) {
    throw new Error('ORDER_NOT_FOUND');
  }
  if (order.payment_status !== 'confirmed') {
    throw new Error('PAYMENT_NOT_CONFIRMED');
  }

  const items = db.prepare(`SELECT * FROM order_items WHERE order_id = ?`).all(orderId) as Array<{
    id: number;
    product_id: number;
    store_id: number;
    title: string;
    quantity: number;
  }>;

  const expectedCount = items.reduce((sum, item) => sum + item.quantity, 0);
  const existingAllocCount = (db.prepare(`SELECT COUNT(*) as c FROM gift_card_allocations WHERE order_id = ?`).get(orderId) as { c: number }).c;

  if (existingAllocCount >= expectedCount && expectedCount > 0) {
    db.prepare(`UPDATE orders SET delivery_status = 'delivered', updated_at = datetime('now') WHERE id = ?`).run(orderId);
    db.prepare(`
      INSERT INTO deliveries (order_id, customer_id, status, delivered_count, expected_count, delivered_at)
      VALUES (?, ?, 'delivered', ?, ?, datetime('now'))
      ON CONFLICT(order_id) DO UPDATE SET status = 'delivered', delivered_count = excluded.delivered_count, expected_count = excluded.expected_count, delivered_at = COALESCE(deliveries.delivered_at, datetime('now')), updated_at = datetime('now')
    `).run(orderId, order.customer_id, existingAllocCount, expectedCount);
    return { orderId, allocatedCount: existingAllocCount, expectedCount, deliveryStatus: 'delivered', shortageProducts: [] };
  }

  const shortageProducts: string[] = [];

  for (const item of items) {
    const alreadyForItem = (db.prepare(`SELECT COUNT(*) as c FROM gift_card_allocations WHERE order_item_id = ?`).get(item.id) as { c: number }).c;
    const needed = item.quantity - alreadyForItem;
    if (needed <= 0) continue;

    for (let i = 0; i < needed; i++) {
      // Match region-compatible available inventory strictly using NOT EXISTS allocation lock + UNIQUE(inventory_id)
      const candidate = db.prepare(`
        SELECT i.*
        FROM gift_card_inventory i
        WHERE i.product_id = ?
          AND i.status = 'available'
          AND (
            lower(i.region_restriction) = 'global'
            OR i.region_restriction = ''
            OR upper(i.region_restriction) = upper(?)
          )
          AND NOT EXISTS (SELECT 1 FROM gift_card_allocations a WHERE a.inventory_id = i.id)
        ORDER BY i.id ASC
        LIMIT 1
      `).get(item.product_id, order.country_code) as InventoryRow | undefined;

      if (!candidate) {
        shortageProducts.push(item.title);
        break;
      }

      const updateRes = db.prepare(`
        UPDATE gift_card_inventory
        SET status = 'sold', sold_at = datetime('now'), updated_at = datetime('now')
        WHERE id = ? AND status = 'available'
      `).run(candidate.id);

      if (updateRes.changes !== 1) {
        shortageProducts.push(item.title);
        break;
      }

      db.prepare(`
        INSERT INTO gift_card_allocations (order_id, order_item_id, inventory_id, customer_id)
        VALUES (?, ?, ?, ?)
      `).run(orderId, item.id, candidate.id, order.customer_id);
    }
  }

  const finalAllocCount = (db.prepare(`SELECT COUNT(*) as c FROM gift_card_allocations WHERE order_id = ?`).get(orderId) as { c: number }).c;
  const deliveryStatus: 'delivered' | 'pending_fulfilment' = finalAllocCount >= expectedCount && expectedCount > 0 ? 'delivered' : 'pending_fulfilment';

  db.prepare(`UPDATE orders SET delivery_status = ?, updated_at = datetime('now') WHERE id = ?`).run(deliveryStatus, orderId);

  db.prepare(`
    INSERT INTO deliveries (order_id, customer_id, status, delivered_count, expected_count, delivered_at)
    VALUES (?, ?, ?, ?, ?, CASE WHEN ? = 'delivered' THEN datetime('now') ELSE NULL END)
    ON CONFLICT(order_id) DO UPDATE SET
      status = excluded.status,
      delivered_count = excluded.delivered_count,
      expected_count = excluded.expected_count,
      delivered_at = CASE WHEN excluded.status = 'delivered' THEN COALESCE(deliveries.delivered_at, datetime('now')) ELSE deliveries.delivered_at END,
      updated_at = datetime('now')
  `).run(orderId, order.customer_id, deliveryStatus, finalAllocCount, expectedCount, deliveryStatus);

  if (deliveryStatus === 'delivered') {
    createNotification({
      recipientUserId: order.customer_id,
      roleScope: 'customer',
      type: 'delivery_ready',
      title: 'Gift card delivered',
      message: `Order ${order.order_ref} is ready. Open your order to view, copy, and download your gift card details.`,
      entityRef: order.order_ref,
    });
    logAudit({
      actorUserId,
      actorEmail,
      action: 'gift_card_allocated',
      entityType: 'order',
      entityId: order.order_ref,
      details: { allocatedCount: finalAllocCount, expectedCount },
    });
  } else {
    createNotification({
      recipientUserId: null,
      roleScope: 'admin',
      type: 'inventory_shortage',
      title: 'Inventory shortage on paid order',
      message: `Order ${order.order_ref} is confirmed (${finalAllocCount}/${expectedCount} allocated). Upload matching stock to fulfil: ${Array.from(new Set(shortageProducts)).join(', ')}.`,
      entityRef: order.order_ref,
    });
    logAudit({
      actorUserId,
      actorEmail,
      action: 'inventory_shortage',
      entityType: 'order',
      entityId: order.order_ref,
      details: { allocatedCount: finalAllocCount, expectedCount, shortageProducts },
    });
  }

  return {
    orderId,
    allocatedCount: finalAllocCount,
    expectedCount,
    deliveryStatus,
    shortageProducts: Array.from(new Set(shortageProducts)),
  };
});

export function allocateGiftCardsForOrder(orderId: number, actorUserId: number | null, actorEmail: string): AllocationResult {
  return allocateTransaction.immediate(orderId, actorUserId, actorEmail);
}

export function getAllocatedCardsForOrder(orderId: number) {
  const rows = db.prepare(`
    SELECT
      a.id as allocation_id,
      a.allocated_at,
      oi.title as product_title,
      oi.denomination_label,
      oi.unit_price,
      oi.currency,
      i.id as inventory_id,
      i.code_protected,
      i.pin_protected,
      i.card_file_path,
      i.card_file_name,
      i.card_file_mime,
      i.region_restriction,
      p.card_image_url as product_image_url,
      s.name as store_name,
      s.slug as store_slug,
      s.image_url as store_image_url
    FROM gift_card_allocations a
    JOIN order_items oi ON oi.id = a.order_item_id
    JOIN gift_card_inventory i ON i.id = a.inventory_id
    JOIN gift_card_products p ON p.id = oi.product_id
    JOIN stores s ON s.id = oi.store_id
    WHERE a.order_id = ?
    ORDER BY a.id ASC
  `).all(orderId) as Array<Record<string, unknown>>;

  return rows.map((r) => {
    const hasUploadedFile = Boolean(r.card_file_path);
    const mime = String(r.card_file_mime || '');
    const isUploadedImage = hasUploadedFile && mime.startsWith('image/');
    const isUploadedPdf = hasUploadedFile && mime === 'application/pdf';
    return {
      allocationId: r.allocation_id,
      allocatedAt: r.allocated_at,
      storeName: r.store_name,
      storeSlug: r.store_slug,
      productTitle: r.product_title,
      denominationLabel: r.denomination_label,
      regionRestriction: r.region_restriction,
      code: revealSecret(String(r.code_protected || '')),
      pin: revealSecret(String(r.pin_protected || '')),
      hasUploadedFile,
      isUploadedImage,
      isUploadedPdf,
      uploadedFileName: r.card_file_name || '',
      // Served strictly via authenticated owner/admin download route
      cardFileUrl: hasUploadedFile ? `/api/allocations/${r.allocation_id}/file` : '',
      displayImageUrl: isUploadedImage
        ? `/api/allocations/${r.allocation_id}/file`
        : String(r.product_image_url || ''),
    };
  });
}

export function sanitizeInventoryRowForAdmin(row: InventoryRow & { store_name?: string; product_title?: string }) {
  return {
    id: row.id,
    storeId: row.store_id,
    storeName: row.store_name || '',
    productId: row.product_id,
    productTitle: row.product_title || '',
    denominationLabel: row.denomination_label,
    codeMasked: maskSecret(row.code_protected),
    hasPin: Boolean(row.pin_protected),
    hasFile: Boolean(row.card_file_path),
    fileName: row.card_file_name,
    fileMime: row.card_file_mime,
    regionRestriction: row.region_restriction,
    status: row.status,
    notes: row.notes,
    soldAt: row.sold_at,
    createdAt: row.created_at,
  };
}

export { protectSecret, revealSecret, generateOrderRef };
