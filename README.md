# KARDIVO — International Gift Card Marketplace

**Give More. Experience More.**

A full-stack international digital gift-card marketplace featuring separate storefronts for **Apple Gift Card, PlayStation, Steam, Amazon, Google Play, Razer Gold, and Xbox**, strict payment verification, atomic single-use gift-card allocation, private customer delivery vault, and an enterprise administrator dashboard.

---

## Key Capabilities

- **International Eligibility**: Supports global markets with **Nigeria (`NG`) excluded** at the country list, registration, profile, and checkout API layers.
- **No Fabricated Data**:
  - Zero invented exchange rates — prices use exact administrator-configured base or per-country pricing rules (`$5` and `$25` initial cards configured at `₦5,000` each with minimum order quantity `2`, `₦10,000` minimum).
  - Zero fake stock counters or invented gift-card codes.
  - Zero auto-approval of manual payment receipts — bank transfers remain `Pending Verification` until explicitly approved by an administrator.
- **Atomic Gift-Card Allocation**: Runs inside a SQLite `BEGIN IMMEDIATE` transaction with a `UNIQUE(inventory_id)` allocation lock so no two customers can ever receive the same code.
- **Clean, Unwatermarked Delivery**: When payment is verified and stock is available, customers see `"Collecting your gift card..."` followed by their exact uploaded card image/PDF, copyable code, optional separate PIN field, and downloadable PDF receipt.
- **Persistent Relational Database (`data/kardivo.sqlite`)**: Automatic schema migrations for `users`, `sessions`, `password_resets`, `email_verifications`, `countries`, `stores`, `gift_card_products`, `gift_card_inventory`, `orders`, `order_items`, `payments`, `payment_proofs`, `gift_card_allocations`, `deliveries`, `support_tickets`, `notifications`, `audit_logs`, and `settings`.

---

## Installation & Local Development

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` and fill in your server-side credentials (never expose secrets with `VITE_`).
3. Start the full-stack server (Express API + Vite frontend on port 3000):
   ```bash
   npm run dev
   ```
4. Build for production:
   ```bash
   npm run build
   NODE_ENV=production npm start
   ```

---

## Environment Configuration (`.env`)

| Variable | Purpose |
| :--- | :--- |
| `PORT` | HTTP port (default `3000`). |
| `APP_URL` | Public HTTPS URL used for Stripe redirect URLs and email verification links. |
| `DATABASE_PATH` | SQLite database file path (default `data/kardivo.sqlite`). |
| `INVENTORY_ENCRYPTION_KEY` | Strong random secret (32+ bytes) used for AES-256-GCM encryption of gift-card codes/PINs at rest. |
| `ADMIN_EMAIL` / `ADMIN_INITIAL_PASSWORD` | Optional initial administrator credentials. When unset and no admin exists yet, visit **Admin → First-Run Admin** to claim the initial admin account once. |
| `STRIPE_SECRET_KEY` | Server-side Stripe secret key for real international card Checkout Sessions. |
| `STRIPE_WEBHOOK_SECRET` | Stripe webhook signing secret for `/api/payments/stripe/webhook`. |
| `RESEND_API_KEY` | Optional Resend API key for automated customer/admin emails. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | Alternative SMTP mail configuration if not using Resend. |
| `EMAIL_FROM` / `ADMIN_NOTIFICATION_EMAIL` | Sender address and admin alert inbox. |

---

## Production Verification Checklist

1. Claim or configure your **Administrator** account and set `INVENTORY_ENCRYPTION_KEY`.
2. In **Admin → Website & Rules**, enter your official manual bank-transfer instructions and review supported countries.
3. In **Admin → Stores** and **Admin → Products & Pricing**, upload your exact official store logos/banners and gift-card product images, and configure regional prices.
4. In **Admin → Inventory Vault**, upload genuine gift-card codes, optional PINs, and original card image/PDF assets.
5. Configure **Stripe** (`STRIPE_SECRET_KEY` + webhook `/api/payments/stripe/webhook`) and **Email** (`RESEND_API_KEY` or `SMTP_*`) credentials before launching live traffic.
6. Test end-to-end: register customer (non-Nigeria), enter store, meet minimum order quantity (2 cards), complete payment or submit proof, approve in Admin, confirm `"Collecting your gift card..."` transition, verify clean card image + code copy + download, and confirm the allocated code is marked `sold` and cannot be allocated twice.
