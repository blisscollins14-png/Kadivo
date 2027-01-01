import nodemailer from 'nodemailer';

export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export interface EmailDispatchResult {
  sent: boolean;
  provider: 'resend' | 'smtp' | 'unconfigured';
  error?: string;
}

export function getEmailProviderStatus(): {
  configured: boolean;
  provider: 'resend' | 'smtp' | 'unconfigured';
  adminEmailConfigured: boolean;
} {
  if (process.env.RESEND_API_KEY?.trim()) {
    return {
      configured: true,
      provider: 'resend',
      adminEmailConfigured: Boolean(process.env.ADMIN_NOTIFICATION_EMAIL?.trim() || process.env.ADMIN_EMAIL?.trim()),
    };
  }
  if (process.env.SMTP_HOST?.trim() && process.env.SMTP_USER?.trim() && process.env.SMTP_PASS?.trim()) {
    return {
      configured: true,
      provider: 'smtp',
      adminEmailConfigured: Boolean(process.env.ADMIN_NOTIFICATION_EMAIL?.trim() || process.env.ADMIN_EMAIL?.trim()),
    };
  }
  return {
    configured: false,
    provider: 'unconfigured',
    adminEmailConfigured: Boolean(process.env.ADMIN_NOTIFICATION_EMAIL?.trim() || process.env.ADMIN_EMAIL?.trim()),
  };
}

function escapeHtml(value: string): string {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function wrapEmailHtml(title: string, bodyHtml: string): string {
  return `<!doctype html>
<html>
<body style="margin:0;padding:32px;background:#f8fafc;font-family:Arial,Helvetica,sans-serif;color:#0f172a;">
  <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;padding:32px;">
    <div style="font-size:18px;font-weight:700;letter-spacing:0.12em;color:#0f172a;margin-bottom:4px;">KARDIVO</div>
    <div style="font-size:12px;color:#64748b;margin-bottom:24px;">Give More. Experience More.</div>
    <h1 style="font-size:20px;font-weight:600;margin:0 0 16px;color:#0f172a;">${escapeHtml(title)}</h1>
    <div style="font-size:14px;line-height:1.65;color:#334155;">${bodyHtml}</div>
    <hr style="border:none;border-top:1px solid #e2e8f0;margin:28px 0 16px;" />
    <div style="font-size:12px;color:#64748b;">This is an automated message from KARDIVO International Gift Card Marketplace.</div>
  </div>
</body>
</html>`;
}

export async function sendEmail(message: EmailMessage): Promise<EmailDispatchResult> {
  const from = process.env.EMAIL_FROM?.trim() || 'KARDIVO <no-reply@kardivo.example>';
  const resendKey = process.env.RESEND_API_KEY?.trim();

  if (resendKey) {
    try {
      const resp = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from,
          to: [message.to],
          subject: message.subject,
          html: message.html,
          text: message.text,
        }),
      });
      if (!resp.ok) {
        const body = await resp.text();
        return { sent: false, provider: 'resend', error: `Resend HTTP ${resp.status}: ${body.slice(0, 200)}` };
      }
      return { sent: true, provider: 'resend' };
    } catch (err) {
      return { sent: false, provider: 'resend', error: err instanceof Error ? err.message : 'Resend send failed' };
    }
  }

  const smtpHost = process.env.SMTP_HOST?.trim();
  const smtpUser = process.env.SMTP_USER?.trim();
  const smtpPass = process.env.SMTP_PASS?.trim();
  if (smtpHost && smtpUser && smtpPass) {
    try {
      const port = Number(process.env.SMTP_PORT || 587);
      const secure = process.env.SMTP_SECURE === 'true' || port === 465;
      const transport = nodemailer.createTransport({
        host: smtpHost,
        port,
        secure,
        auth: { user: smtpUser, pass: smtpPass },
      });
      await transport.sendMail({
        from,
        to: message.to,
        subject: message.subject,
        html: message.html,
        text: message.text,
      });
      return { sent: true, provider: 'smtp' };
    } catch (err) {
      return { sent: false, provider: 'smtp', error: err instanceof Error ? err.message : 'SMTP send failed' };
    }
  }

  return { sent: false, provider: 'unconfigured', error: 'No email provider configured (set RESEND_API_KEY or SMTP_*).' };
}

export async function notifyAdminEmail(subject: string, summaryLines: string[]): Promise<EmailDispatchResult> {
  const adminEmail = process.env.ADMIN_NOTIFICATION_EMAIL?.trim() || process.env.ADMIN_EMAIL?.trim();
  if (!adminEmail) {
    return { sent: false, provider: getEmailProviderStatus().provider, error: 'ADMIN_NOTIFICATION_EMAIL not set' };
  }
  const bodyHtml = summaryLines.map((line) => `<p style="margin:0 0 10px;">${escapeHtml(line)}</p>`).join('');
  return sendEmail({
    to: adminEmail,
    subject: `[KARDIVO Admin] ${subject}`,
    html: wrapEmailHtml(subject, bodyHtml),
    text: summaryLines.join('\n'),
  });
}

export async function sendWelcomeEmail(to: string, fullName: string, verifyToken?: string): Promise<EmailDispatchResult> {
  const appUrl = (process.env.APP_URL || '').replace(/\/$/, '');
  const lines = [
    `Hello ${fullName},`,
    'Your KARDIVO account has been created successfully.',
  ];
  let html = `<p>Hello ${escapeHtml(fullName)},</p><p>Your KARDIVO account has been created successfully. You can now explore supported gift-card stores and manage your orders from your dashboard.</p>`;
  if (verifyToken && appUrl) {
    const verifyUrl = `${appUrl}/?verify_email=${encodeURIComponent(verifyToken)}`;
    html += `<p><a href="${verifyUrl}" style="display:inline-block;padding:10px 18px;background:#0f172a;color:#ffffff;text-decoration:none;">Verify Email Address</a></p>`;
    lines.push(`Verify your email: ${verifyUrl}`);
  }
  return sendEmail({
    to,
    subject: 'Welcome to KARDIVO',
    html: wrapEmailHtml('Welcome to KARDIVO', html),
    text: lines.join('\n\n'),
  });
}

export async function sendPasswordResetEmail(to: string, resetCode: string): Promise<EmailDispatchResult> {
  const html = `<p>We received a request to reset your KARDIVO account password.</p><p style="font-size:20px;font-family:monospace;letter-spacing:0.15em;padding:12px 16px;background:#f1f5f9;border:1px solid #cbd5e1;display:inline-block;">${escapeHtml(resetCode)}</p><p>This code expires in 30 minutes. If you did not request a reset, you can safely ignore this message.</p>`;
  return sendEmail({
    to,
    subject: 'KARDIVO Password Reset Code',
    html: wrapEmailHtml('Reset Your Password', html),
    text: `Your KARDIVO password reset code is: ${resetCode} (valid for 30 minutes).`,
  });
}

export async function sendOrderCreatedEmail(to: string, orderRef: string, storeName: string, totalFormatted: string): Promise<EmailDispatchResult> {
  const html = `<p>Thank you for your order at KARDIVO.</p><p><strong>Order Reference:</strong> ${escapeHtml(orderRef)}<br/><strong>Store:</strong> ${escapeHtml(storeName)}<br/><strong>Total:</strong> ${escapeHtml(totalFormatted)}</p><p>Complete payment and upload confirmation if required. Gift cards are released only after payment verification.</p>`;
  return sendEmail({
    to,
    subject: `Order Received — ${orderRef}`,
    html: wrapEmailHtml('Order Created', html),
    text: `Order ${orderRef} for ${storeName} (${totalFormatted}) has been created.`,
  });
}

export async function sendPaymentStatusEmail(
  to: string,
  orderRef: string,
  status: 'confirmed' | 'rejected',
  note?: string
): Promise<EmailDispatchResult> {
  const title = status === 'confirmed' ? 'Payment Verified' : 'Payment Verification Issue';
  const msg = status === 'confirmed'
    ? `Your payment for order ${orderRef} has been verified. Visit your KARDIVO account dashboard to collect and view your gift card details.`
    : `Your payment submission for order ${orderRef} could not be verified.${note ? ` Reason: ${note}` : ''} Please contact support or resubmit proof from your order page.`;
  return sendEmail({
    to,
    subject: `${title} — ${orderRef}`,
    html: wrapEmailHtml(title, `<p>${escapeHtml(msg)}</p>`),
    text: msg,
  });
}

export async function sendDeliveryReadyEmail(to: string, orderRef: string, storeName: string, cardCount: number): Promise<EmailDispatchResult> {
  // Never email raw secret codes in plain email body — direct customer to authenticated dashboard vault!
  const msg = `Your ${cardCount} ${storeName} gift card(s) for order ${orderRef} have been allocated and are now available securely inside your KARDIVO customer dashboard.`;
  return sendEmail({
    to,
    subject: `Gift Card Ready — ${orderRef}`,
    html: wrapEmailHtml('Your Gift Card Is Ready', `<p>${escapeHtml(msg)}</p><p>Sign in to your KARDIVO account to view, copy, and download your gift card details securely.</p>`),
    text: msg,
  });
}
