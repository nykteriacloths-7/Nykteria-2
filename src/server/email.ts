import { updateOrderEmailStatus } from './db.ts';
import type { OrderRecord } from './db.ts';

export interface EmailDiagnostics {
  apiKeyConfigured: boolean;
  recipientConfigured: boolean;
  fromAddress: string;
  usingCustomDomain: boolean;
  readyForDelivery: boolean;
}

export interface EmailSendResult {
  status: 'sent' | 'failed' | 'unconfigured';
  providerId: string | null;
  error: string | null;
  message: string;
}

const DEFAULT_FROM_ADDRESS = 'NYKTERIA Dispatch <onboarding@resend.dev>';

function escapeHtml(raw: string): string {
  return raw
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function formatInr(amount: number): string {
  return `₹${amount.toLocaleString('en-IN')}`;
}

export function getEmailDiagnostics(): EmailDiagnostics {
  const apiKey = process.env.RESEND_API_KEY?.trim() ?? '';
  const recipient = process.env.OWNER_NOTIFICATION_EMAIL?.trim() ?? '';
  const customFrom = process.env.RESEND_FROM_EMAIL?.trim() ?? '';
  const apiKeyConfigured = apiKey.length > 0;
  const recipientConfigured = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(recipient);

  return {
    apiKeyConfigured,
    recipientConfigured,
    fromAddress: customFrom || DEFAULT_FROM_ADDRESS,
    usingCustomDomain: customFrom.length > 0,
    readyForDelivery: apiKeyConfigured && recipientConfigured,
  };
}

function buildOrderNotificationHtml(order: OrderRecord): string {
  const rowsHtml = order.items
    .map(
      (item) => `
      <tr>
        <td style="padding:12px 10px;border-bottom:1px solid #26262a;color:#f5f5f4;font-size:14px;">
          ${escapeHtml(item.productName)}
        </td>
        <td style="padding:12px 10px;border-bottom:1px solid #26262a;color:#a1a1aa;font-size:13px;font-family:monospace;">
          ${escapeHtml(item.selectedSize)}
        </td>
        <td style="padding:12px 10px;border-bottom:1px solid #26262a;color:#a1a1aa;font-size:13px;font-family:monospace;text-align:center;">
          ${item.quantity}
        </td>
        <td style="padding:12px 10px;border-bottom:1px solid #26262a;color:#f5f5f4;font-size:13px;font-family:monospace;text-align:right;">
          ${escapeHtml(formatInr(item.lineTotalInr))}
        </td>
      </tr>`,
    )
    .join('');

  const testBanner = order.isTestOrder
    ? `<div style="margin:0 0 20px;padding:12px 14px;border:1px solid #52525b;background:#141416;color:#f5f5f4;font-family:monospace;font-size:12px;letter-spacing:0.12em;text-transform:uppercase;">
         [TEST ORDER — SAFE NO-CHARGE VERIFICATION]
       </div>`
    : '';

  return `
  <div style="background:#050505;color:#f5f5f4;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;padding:32px 16px;">
    <div style="max-width:640px;margin:0 auto;border:1px solid #27272a;background:#0b0b0c;padding:28px;">
      <p style="margin:0;font-family:monospace;font-size:11px;letter-spacing:0.2em;color:#a1a1aa;text-transform:uppercase;">
        NYKTERIA · STUDIO DISPATCH
      </p>
      <h1 style="margin:10px 0 6px;font-size:24px;font-weight:500;letter-spacing:0.04em;color:#f5f5f4;">
        NEW NYKTERIA ORDER — ${escapeHtml(order.id)}
      </h1>
      <p style="margin:0 0 22px;font-family:monospace;font-size:12px;color:#71717a;">
        Placed ${escapeHtml(order.createdAt)}
      </p>

      ${testBanner}

      <table style="width:100%;border-collapse:collapse;border-top:1px solid #27272a;border-bottom:1px solid #27272a;margin-bottom:24px;">
        <tr>
          <td style="padding:10px 0;color:#71717a;font-size:12px;width:36%;">Customer Name</td>
          <td style="padding:10px 0;color:#f5f5f4;font-size:14px;">${escapeHtml(order.customerName)}</td>
        </tr>
        <tr>
          <td style="padding:10px 0;color:#71717a;font-size:12px;border-top:1px solid #18181b;">Customer Email</td>
          <td style="padding:10px 0;color:#f5f5f4;font-size:14px;border-top:1px solid #18181b;">${escapeHtml(order.customerEmail)}</td>
        </tr>
        <tr>
          <td style="padding:10px 0;color:#71717a;font-size:12px;border-top:1px solid #18181b;">Phone</td>
          <td style="padding:10px 0;color:#f5f5f4;font-size:14px;border-top:1px solid #18181b;">${escapeHtml(order.customerPhone)}</td>
        </tr>
        <tr>
          <td style="padding:10px 0;color:#71717a;font-size:12px;border-top:1px solid #18181b;vertical-align:top;">Delivery Address</td>
          <td style="padding:10px 0;color:#f5f5f4;font-size:14px;border-top:1px solid #18181b;white-space:pre-line;">${escapeHtml(order.deliveryAddress)}</td>
        </tr>
        <tr>
          <td style="padding:10px 0;color:#71717a;font-size:12px;border-top:1px solid #18181b;">Payment Method</td>
          <td style="padding:10px 0;color:#f5f5f4;font-size:14px;border-top:1px solid #18181b;">${escapeHtml(order.paymentMethod)}</td>
        </tr>
        <tr>
          <td style="padding:10px 0;color:#71717a;font-size:12px;border-top:1px solid #18181b;">Payment Status</td>
          <td style="padding:10px 0;color:#f5f5f4;font-size:14px;border-top:1px solid #18181b;">${escapeHtml(order.paymentStatus)}</td>
        </tr>
      </table>

      <table style="width:100%;border-collapse:collapse;margin-bottom:20px;">
        <thead>
          <tr>
            <th style="padding:8px 10px;border-bottom:1px solid #3f3f46;color:#a1a1aa;font-family:monospace;font-size:11px;text-align:left;text-transform:uppercase;">Item</th>
            <th style="padding:8px 10px;border-bottom:1px solid #3f3f46;color:#a1a1aa;font-family:monospace;font-size:11px;text-align:left;text-transform:uppercase;">Size</th>
            <th style="padding:8px 10px;border-bottom:1px solid #3f3f46;color:#a1a1aa;font-family:monospace;font-size:11px;text-align:center;text-transform:uppercase;">Qty</th>
            <th style="padding:8px 10px;border-bottom:1px solid #3f3f46;color:#a1a1aa;font-family:monospace;font-size:11px;text-align:right;text-transform:uppercase;">Subtotal</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
        </tbody>
      </table>

      <div style="display:flex;justify-content:space-between;align-items:center;border-top:1px solid #3f3f46;padding-top:16px;">
        <span style="font-family:monospace;font-size:12px;letter-spacing:0.14em;color:#a1a1aa;text-transform:uppercase;">
          Verified Total Amount
        </span>
        <span style="font-family:monospace;font-size:18px;font-weight:600;color:#f5f5f4;">
          ${escapeHtml(formatInr(order.totalInr))}
        </span>
      </div>
    </div>
  </div>`;
}

export async function sendOrderNotification(
  order: OrderRecord,
  forceRetry = false,
): Promise<EmailSendResult> {
  if (order.emailStatus === 'sent' && !forceRetry) {
    return {
      status: 'sent',
      providerId: order.emailProviderId,
      error: null,
      message: 'Owner email notification was already sent for this order.',
    };
  }

  const diagnostics = getEmailDiagnostics();
  const apiKey = process.env.RESEND_API_KEY?.trim() ?? '';
  const recipient = process.env.OWNER_NOTIFICATION_EMAIL?.trim() ?? '';

  if (!diagnostics.readyForDelivery) {
    const missing: string[] = [];
    if (!diagnostics.apiKeyConfigured) missing.push('RESEND_API_KEY');
    if (!diagnostics.recipientConfigured) missing.push('OWNER_NOTIFICATION_EMAIL');
    const errorMsg = `Missing server environment configuration: ${missing.join(', ')}.`;

    updateOrderEmailStatus(order.id, 'unconfigured', null, errorMsg);
    return {
      status: 'unconfigured',
      providerId: null,
      error: errorMsg,
      message:
        'Order was saved to the database, but email dispatch could not run because server Resend credentials are not configured.',
    };
  }

  const subject = `${order.isTestOrder ? '[TEST] ' : ''}NEW NYKTERIA ORDER — ${order.id}`;
  const html = buildOrderNotificationHtml(order);

  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: diagnostics.fromAddress,
        to: [recipient],
        subject,
        html,
        reply_to: order.customerEmail,
      }),
    });

    const data = (await response.json().catch(() => ({}))) as {
      id?: string;
      message?: string;
      name?: string;
    };

    if (!response.ok) {
      const errorMsg =
        data?.message || `Resend API rejected request (HTTP ${response.status}).`;
      updateOrderEmailStatus(order.id, 'failed', null, errorMsg);
      return {
        status: 'failed',
        providerId: null,
        error: errorMsg,
        message: 'Order was saved, but Resend email delivery failed.',
      };
    }

    const providerId = data.id ? String(data.id) : null;
    updateOrderEmailStatus(order.id, 'sent', providerId, null);
    return {
      status: 'sent',
      providerId,
      error: null,
      message: 'Owner notification email delivered via Resend.',
    };
  } catch (err) {
    const errorMsg =
      err instanceof Error ? err.message : 'Network error calling Resend API.';
    updateOrderEmailStatus(order.id, 'failed', null, errorMsg);
    return {
      status: 'failed',
      providerId: null,
      error: errorMsg,
      message: 'Order was saved, but Resend email delivery encountered a network error.',
    };
  }
}

export async function sendDiagnosticTestEmail(): Promise<EmailSendResult> {
  const diagnostics = getEmailDiagnostics();
  const apiKey = process.env.RESEND_API_KEY?.trim() ?? '';
  const recipient = process.env.OWNER_NOTIFICATION_EMAIL?.trim() ?? '';

  if (!diagnostics.readyForDelivery) {
    const missing: string[] = [];
    if (!diagnostics.apiKeyConfigured) missing.push('RESEND_API_KEY');
    if (!diagnostics.recipientConfigured) missing.push('OWNER_NOTIFICATION_EMAIL');
    const errorMsg = `Missing server environment configuration: ${missing.join(', ')}.`;
    return {
      status: 'unconfigured',
      providerId: null,
      error: errorMsg,
      message: `Cannot send Resend test email: ${errorMsg}`,
    };
  }

  try {
    const timestamp = new Date().toISOString();
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: diagnostics.fromAddress,
        to: [recipient],
        subject: '[TEST] NYKTERIA Dispatch Email Diagnostics',
        html: `
          <div style="background:#050505;color:#f5f5f4;font-family:monospace;padding:24px;">
            <div style="max-width:560px;margin:0 auto;border:1px solid #27272a;background:#0b0b0c;padding:24px;">
              <p style="color:#a1a1aa;font-size:11px;letter-spacing:0.18em;text-transform:uppercase;margin:0;">
                NYKTERIA · OWNER PORTAL DIAGNOSTIC
              </p>
              <h2 style="font-size:18px;margin:12px 0 8px;color:#f5f5f4;">
                Resend Order Notification Verified
              </h2>
              <p style="font-size:13px;color:#a1a1aa;margin:0 0 12px;">
                Server dispatch credentials are active. Test trigger executed at ${escapeHtml(timestamp)}.
              </p>
              <p style="font-size:12px;color:#71717a;margin:0;">
                Sender: ${escapeHtml(diagnostics.fromAddress)}
              </p>
            </div>
          </div>
        `,
      }),
    });

    const data = (await response.json().catch(() => ({}))) as {
      id?: string;
      message?: string;
    };

    if (!response.ok) {
      const errorMsg =
        data?.message || `Resend API rejected request (HTTP ${response.status}).`;
      return {
        status: 'failed',
        providerId: null,
        error: errorMsg,
        message: `Resend rejected test email: ${errorMsg}`,
      };
    }

    return {
      status: 'sent',
      providerId: data.id ? String(data.id) : null,
      error: null,
      message: 'Resend diagnostic test email delivered.',
    };
  } catch (err) {
    const errorMsg =
      err instanceof Error ? err.message : 'Network error calling Resend API.';
    return {
      status: 'failed',
      providerId: null,
      error: errorMsg,
      message: `Resend test failed: ${errorMsg}`,
    };
  }
}
