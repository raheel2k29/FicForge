import { prisma } from "@/lib/prisma";
import { getMembershipPlanByTier, MembershipPlan } from "@/lib/commerce";

export type PayPalMode = "sandbox" | "live";

export function getPayPalMode(): PayPalMode {
  const raw = (process.env.PAYPAL_MODE || "sandbox").trim().toLowerCase();
  return raw === "live" || raw === "production" ? "live" : "sandbox";
}

export function getPayPalClientId(): string {
  return (
    process.env.PAYPAL_CLIENT_ID ||
    process.env.NEXT_PUBLIC_PAYPAL_CLIENT_ID ||
    process.env.NEXT_PAYPAL_CLIENT_ID ||
    ""
  ).trim();
}

export function getPayPalClientSecret(): string {
  return (process.env.PAYPAL_CLIENT_SECRET || "").trim();
}

export function getPayPalWebhookId(): string {
  const val = (process.env.PAYPAL_WEBHOOK_ID || "").trim();
  if (!val || val === "sandbox-webhook-id" || val === "your-paypal-webhook-id") {
    return "";
  }
  return val;
}

export function getPayPalBaseUrl(): string {
  return getPayPalMode() === "live"
    ? "https://api-m.paypal.com"
    : "https://api-m.sandbox.paypal.com";
}

export function isPayPalConfigured(): boolean {
  const cid = getPayPalClientId();
  const sec = getPayPalClientSecret();
  return Boolean(
    cid &&
      sec &&
      cid !== "sandbox-client-id" &&
      cid !== "your-paypal-client-id" &&
      sec !== "sandbox-client-secret" &&
      sec !== "your-paypal-client-secret"
  );
}

// In-memory OAuth token cache
const tokenCache: Record<string, { token: string; expiresAt: number }> = {};

export async function getPayPalAccessToken(): Promise<string> {
  const mode = getPayPalMode();
  const cached = tokenCache[mode];
  if (cached && cached.expiresAt > Date.now() + 60_000) {
    return cached.token;
  }

  const clientId = getPayPalClientId();
  const clientSecret = getPayPalClientSecret();
  if (!clientId || !clientSecret) {
    throw new Error("PayPal API credentials are not configured in environment variables.");
  }

  const basicAuth = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
  const res = await fetch(`${getPayPalBaseUrl()}/v1/oauth2/token`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${basicAuth}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
    cache: "no-store",
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) {
    throw new Error(
      data?.error_description || data?.message || "Failed to authenticate with PayPal OAuth2."
    );
  }

  const expiresInMs = (Number(data.expires_in) || 3600) * 1000;
  tokenCache[mode] = {
    token: data.access_token,
    expiresAt: Date.now() + expiresInMs,
  };

  return data.access_token;
}

async function paypalFetch<T = any>(
  path: string,
  options: {
    method?: string;
    body?: any;
    headers?: Record<string, string>;
  } = {}
): Promise<T> {
  const token = await getPayPalAccessToken();
  const res = await fetch(`${getPayPalBaseUrl()}${path}`, {
    method: options.method || "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    cache: "no-store",
  });

  if (res.status === 204) {
    return {} as T;
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detailMsg = Array.isArray(data?.details) && data.details[0]?.description
      ? data.details[0].description
      : data?.message || data?.error_description || `PayPal API error (${res.status})`;
    const err = new Error(detailMsg);
    (err as any).paypalError = data;
    (err as any).statusCode = res.status;
    throw err;
  }

  return data as T;
}

/**
 * Create a PayPal Checkout Order (v2)
 */
export async function createPayPalOrder(params: {
  amountUsd: number;
  description: string;
  customId: string;
  referenceId: string;
}) {
  return paypalFetch("/v2/checkout/orders", {
    method: "POST",
    body: {
      intent: "CAPTURE",
      purchase_units: [
        {
          reference_id: params.referenceId,
          custom_id: params.customId,
          description: params.description.slice(0, 127),
          amount: {
            currency_code: "USD",
            value: params.amountUsd.toFixed(2),
          },
        },
      ],
      application_context: {
        brand_name: "FicForge",
        shipping_preference: "NO_SHIPPING",
        user_action: "PAY_NOW",
      },
    },
  });
}

/**
 * Capture a PayPal Checkout Order (v2)
 */
export async function capturePayPalOrder(orderId: string) {
  return paypalFetch(`/v2/checkout/orders/${encodeURIComponent(orderId)}/capture`, {
    method: "POST",
    body: {},
  });
}

/**
 * Retrieve a PayPal Order (v2)
 */
export async function getPayPalOrder(orderId: string) {
  return paypalFetch(`/v2/checkout/orders/${encodeURIComponent(orderId)}`, {
    method: "GET",
  });
}

/**
 * Ensure a PayPal Catalog Product & Monthly Billing Plan exist for a MembershipTier.
 * Cached in PostgreSQL (PayPalPlanConfig) per (tier, mode) so serverless cold starts
 * never create duplicate billing plans.
 */
export async function ensurePayPalBillingPlan(
  tier: MembershipPlan["tier"]
): Promise<{ paypalPlanId: string; productId: string }> {
  const planMeta = getMembershipPlanByTier(tier);
  if (!planMeta) {
    throw new Error(`Unsupported membership tier: ${tier}`);
  }

  const mode = getPayPalMode();

  // 1. Check PostgreSQL cache first
  const existing = await prisma.payPalPlanConfig.findUnique({
    where: { tier_mode: { tier, mode } },
  });

  if (existing && Number(existing.priceUsd) === planMeta.priceUsd) {
    return {
      paypalPlanId: existing.paypalPlanId,
      productId: existing.productId,
    };
  }

  // 2. Reuse product ID if another tier already created the FicForge Membership product in this mode
  const anyExistingInMode = await prisma.payPalPlanConfig.findFirst({
    where: { mode },
  });

  let productId = anyExistingInMode?.productId || "";
  if (!productId) {
    const product = await paypalFetch<{ id: string }>("/v1/catalogs/products", {
      method: "POST",
      headers: {
        "PayPal-Request-Id": `ficforge-product-${mode}-v1`,
      },
      body: {
        name: "FicForge Platform Memberships",
        description:
          "Monthly supporter and creator memberships providing ad-free reading, Sparks stipends, and publishing tools.",
        type: "SERVICE",
        category: "SOFTWARE",
        home_url: "https://ficforge.org/premium",
      },
    });
    productId = product.id;
  }

  // 3. Create PayPal Monthly Billing Plan
  const createdPlan = await paypalFetch<{ id: string }>("/v1/billing/plans", {
    method: "POST",
    headers: {
      "PayPal-Request-Id": `ficforge-plan-${tier.toLowerCase()}-${mode}-v1`,
    },
    body: {
      product_id: productId,
      name: `FicForge ${planMeta.name} Monthly`,
      description: `${planMeta.totalMonthlySparks} monthly Sparks (${planMeta.monthlyBaseSparks} + ${planMeta.monthlyBonusSparks} bonus) + ad-free reading`,
      status: "ACTIVE",
      billing_cycles: [
        {
          frequency: {
            interval_unit: "MONTH",
            interval_count: 1,
          },
          tenure_type: "REGULAR",
          sequence: 1,
          total_cycles: 0, // Infinite until canceled
          pricing_scheme: {
            fixed_price: {
              value: planMeta.priceUsd.toFixed(2),
              currency_code: "USD",
            },
          },
        },
      ],
      payment_preferences: {
        auto_bill_outstanding: true,
        setup_fee_failure_action: "CONTINUE",
        payment_failure_threshold: 3,
      },
    },
  });

  // 4. Persist plan config in Neon PostgreSQL
  await prisma.payPalPlanConfig.upsert({
    where: { tier_mode: { tier, mode } },
    create: {
      tier,
      mode,
      productId,
      paypalPlanId: createdPlan.id,
      priceUsd: planMeta.priceUsd,
    },
    update: {
      productId,
      paypalPlanId: createdPlan.id,
      priceUsd: planMeta.priceUsd,
    },
  });

  return {
    paypalPlanId: createdPlan.id,
    productId,
  };
}

/**
 * Fetch live Subscription status from PayPal
 */
export async function getPayPalSubscription(subscriptionId: string) {
  return paypalFetch(`/v1/billing/subscriptions/${encodeURIComponent(subscriptionId)}`, {
    method: "GET",
  });
}

/**
 * Cancel an active PayPal Subscription
 */
export async function cancelPayPalSubscription(subscriptionId: string, reason = "User canceled on FicForge") {
  return paypalFetch(`/v1/billing/subscriptions/${encodeURIComponent(subscriptionId)}/cancel`, {
    method: "POST",
    body: { reason: reason.slice(0, 128) },
  });
}

/**
 * Send batched Creator Payouts via PayPal Payouts API (v1/payments/payouts)
 */
export async function createPayPalPayoutBatch(params: {
  senderBatchId: string;
  emailSubject?: string;
  emailMessage?: string;
  items: Array<{
    recipientEmail: string;
    amountUsd: number;
    senderItemId: string;
    note?: string;
  }>;
}) {
  return paypalFetch("/v1/payments/payouts", {
    method: "POST",
    body: {
      sender_batch_header: {
        sender_batch_id: params.senderBatchId,
        email_subject: params.emailSubject || "You have a Creator Payout from FicForge!",
        email_message:
          params.emailMessage ||
          "Your FicForge Creator Vault withdrawal has been processed via PayPal.",
      },
      items: params.items.map((item) => ({
        recipient_type: "EMAIL",
        amount: {
          value: item.amountUsd.toFixed(2),
          currency: "USD",
        },
        note: item.note || "FicForge Creator Vault 82% Revenue Payout",
        sender_item_id: item.senderItemId,
        receiver: item.recipientEmail,
      })),
    },
  });
}

/**
 * Verify PayPal Webhook cryptographic signature
 */
export async function verifyPayPalWebhookSignature(params: {
  transmissionId: string | null;
  transmissionTime: string | null;
  certUrl: string | null;
  authAlgo: string | null;
  transmissionSig: string | null;
  webhookEvent: any;
}): Promise<boolean> {
  const webhookId = getPayPalWebhookId();
  if (!webhookId) {
    // Allow local/sandbox webhook testing before Webhook ID is provisioned
    return getPayPalMode() === "sandbox";
  }

  if (
    !params.transmissionId ||
    !params.transmissionTime ||
    !params.certUrl ||
    !params.authAlgo ||
    !params.transmissionSig
  ) {
    return false;
  }

  try {
    const res = await paypalFetch<{ verification_status: string }>(
      "/v1/notifications/verify-webhook-signature",
      {
        method: "POST",
        body: {
          transmission_id: params.transmissionId,
          transmission_time: params.transmissionTime,
          cert_url: params.certUrl,
          auth_algo: params.authAlgo,
          transmission_sig: params.transmissionSig,
          webhook_id: webhookId,
          webhook_event: params.webhookEvent,
        },
      }
    );
    return res.verification_status === "SUCCESS";
  } catch (err) {
    console.error("PayPal webhook verification error:", err);
    return false;
  }
}
