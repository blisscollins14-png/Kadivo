export type UserRole = 'customer' | 'admin';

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
  orderCount?: number;
}

export interface CountryOption {
  isoCode: string;
  name: string;
  currencyCode: string;
  currencySymbol: string;
  region: string;
  enabled?: number;
}

export interface CurrencyMeta {
  symbol: string;
  name: string;
  decimals: number;
}

export interface StorePublic {
  id: number;
  slug: string;
  name: string;
  tagline: string;
  description: string;
  category: string;
  logoUrl: string;
  imageUrl: string;
  accentHex: string;
  featured: boolean;
  enabled: boolean;
  sortOrder: number;
  productCount?: number;
  availableCount?: number;
  soldCount?: number;
}

export interface GiftCardProduct {
  id: number;
  storeId: number;
  storeName?: string;
  title: string;
  denominationLabel: string;
  denominationValue: number;
  denominationCurrency: string;
  unitPrice: number;
  priceCurrency: string;
  priceFormatted: string;
  isConfiguredLocalPrice: boolean;
  pricingNote: string;
  baseUnitPrice: number;
  basePriceCurrency: string;
  regionRestriction: string;
  cardImageUrl: string;
  description: string;
  enabled: boolean;
  sortOrder: number;
  countryPrices: Record<string, { price: number; currency: string }>;
  availableCount?: number;
  soldCount?: number;
}

export interface AllocatedGiftCard {
  allocationId: number;
  allocatedAt: string;
  storeName: string;
  storeSlug: string;
  productTitle: string;
  denominationLabel: string;
  regionRestriction: string;
  code: string;
  pin: string;
  hasUploadedFile: boolean;
  isUploadedImage: boolean;
  isUploadedPdf: boolean;
  uploadedFileName: string;
  cardFileUrl: string;
  displayImageUrl: string;
}

export interface PaymentRecord {
  id: number;
  order_id?: number;
  order_ref?: string;
  customer_name?: string;
  customer_email?: string;
  provider: string;
  external_ref: string;
  amount: number;
  currency: string;
  status: string;
  verified_at: string | null;
  created_at: string;
}

export interface PaymentProof {
  id: number;
  orderId: number;
  paymentId: number | null;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  customerNote: string;
  reviewStatus: 'pending' | 'approved' | 'rejected';
  reviewNote: string;
  reviewedAt: string | null;
  createdAt: string;
  fileUrl: string;
}

export interface OrderItemDetail {
  id: number;
  productId: number;
  storeId: number;
  title: string;
  denominationLabel: string;
  denominationValue: number;
  unitPrice: number;
  currency: string;
  quantity: number;
  lineTotal: number;
  lineTotalFormatted: string;
  cardImageUrl: string;
}

export interface OrderDetail {
  id: number;
  orderRef: string;
  customerId: number;
  customer: {
    id: number;
    fullName: string;
    email: string;
    phone: string;
    countryCode: string;
    countryName: string;
    stateRegion: string;
    city: string;
    address: string;
  } | null;
  store: {
    id: number;
    slug: string;
    name: string;
    logoUrl: string;
    imageUrl: string;
    accentHex: string;
  } | null;
  countryCode: string;
  countryName: string;
  currency: string;
  subtotal: number;
  serviceFee: number;
  totalAmount: number;
  totalFormatted: string;
  totalQuantity: number;
  paymentMethod: 'stripe' | 'manual_transfer';
  paymentStatus: 'pending' | 'pending_verification' | 'confirmed' | 'rejected' | 'failed' | 'cancelled';
  deliveryStatus: 'awaiting_payment' | 'pending_fulfilment' | 'delivered';
  customerNote: string;
  createdAt: string;
  updatedAt: string;
  items: OrderItemDetail[];
  payments: PaymentRecord[];
  proofs: PaymentProof[];
  delivery: {
    status: string;
    deliveredCount: number;
    expectedCount: number;
    deliveredAt: string | null;
  } | null;
  allocatedCards: AllocatedGiftCard[];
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

export interface AiReceiptVerification {
  available: boolean;
  verified: boolean;
  isPaymentReceipt: boolean;
  transactionStatus: 'successful' | 'pending' | 'failed' | 'unknown';
  detectedBank: string;
  detectedAccountNumber: string;
  detectedAmount: number | null;
  detectedCurrency: string;
  detectedReference: string;
  appearsTampered: boolean;
  confidence: number;
  summary: string;
  reasons: string[];
}

export interface BootstrapResponse {
  settings: SiteSettings;
  providers: {
    stripeConfigured: boolean;
    aiConfigured: boolean;
    emailConfigured: boolean;
  };
  countries: CountryOption[];
  currencies: Record<string, CurrencyMeta>;
  stores: StorePublic[];
  user: PublicUser | null;
  needsAdminSetup: boolean;
}

export interface InventoryItemAdmin {
  id: number;
  storeId: number;
  storeName: string;
  productId: number;
  productTitle: string;
  denominationLabel: string;
  codeMasked: string;
  hasPin: boolean;
  hasFile: boolean;
  fileName: string;
  fileMime: string;
  regionRestriction: string;
  status: 'available' | 'reserved' | 'sold' | 'disabled';
  notes: string;
  soldAt: string | null;
  createdAt: string;
}

export interface SupportTicket {
  id: number;
  ticket_ref: string;
  customer_id: number | null;
  guest_name: string;
  guest_email: string;
  order_ref: string;
  category: string;
  subject: string;
  message: string;
  status: 'open' | 'in_progress' | 'resolved' | 'closed';
  admin_reply: string;
  replied_at: string | null;
  created_at: string;
}

export interface AppNotification {
  id: number;
  type: string;
  title: string;
  message: string;
  entity_ref: string;
  read_at: string | null;
  created_at: string;
}

export interface AuditLogRow {
  id: number;
  actor_email: string;
  action: string;
  entity_type: string;
  entity_id: string;
  details_json: string;
  ip_address: string;
  created_at: string;
}

export interface CartEntry {
  product: GiftCardProduct;
  quantity: number;
}
