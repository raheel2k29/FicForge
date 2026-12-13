"use client";

import { useEffect, useRef, useState } from "react";
import { AlertCircle, ShieldCheck } from "lucide-react";

declare global {
  interface Window {
    paypal?: any;
  }
}

interface PayPalButtonGroupProps {
  clientId: string;
  mode: "order" | "subscription";
  packageId?: string;
  tier?: "READER" | "SUPPORTER" | "FORGE_PLUS" | "FORGE_ELITE";
  jurisdiction?: string;
  onSuccess: (data: any) => void;
  onError?: (message: string) => void;
}

let activeSdkKey = "";
let sdkPromise: Promise<any> | null = null;

function loadPayPalSdk(clientId: string, mode: "order" | "subscription"): Promise<any> {
  const sdkKey = `${clientId}:${mode}`;
  if (typeof window === "undefined") return Promise.reject(new Error("Browser required"));

  if (window.paypal && activeSdkKey === sdkKey) {
    return Promise.resolve(window.paypal);
  }

  // If switching between one-time capture and subscription vault, reload the SDK script
  if (activeSdkKey !== sdkKey) {
    const existing = document.getElementById("ficforge-paypal-sdk");
    if (existing) existing.remove();
    try {
      delete window.paypal;
    } catch {
      window.paypal = undefined;
    }
    sdkPromise = null;
    activeSdkKey = sdkKey;
  }

  if (sdkPromise) return sdkPromise;

  sdkPromise = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.id = "ficforge-paypal-sdk";
    const params = new URLSearchParams({
      "client-id": clientId,
      currency: "USD",
      intent: mode === "subscription" ? "subscription" : "capture",
      vault: mode === "subscription" ? "true" : "false",
      components: "buttons",
    });
    script.src = `https://www.paypal.com/sdk/js?${params.toString()}`;
    script.async = true;
    script.onload = () => {
      if (window.paypal) resolve(window.paypal);
      else reject(new Error("PayPal SDK loaded but window.paypal is missing."));
    };
    script.onerror = () => {
      sdkPromise = null;
      reject(new Error("Failed to load PayPal Checkout SDK. Check network or client ID."));
    };
    document.body.appendChild(script);
  });

  return sdkPromise;
}

export default function PayPalButtonGroup({
  clientId,
  mode,
  packageId,
  tier,
  jurisdiction = "ROW",
  onSuccess,
  onError,
}: PayPalButtonGroupProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const jurisdictionRef = useRef(jurisdiction);
  jurisdictionRef.current = jurisdiction;
  const [status, setStatus] = useState<"loading" | "ready" | "processing" | "error">("loading");
  const [errMsg, setErrMsg] = useState<string>("");

  useEffect(() => {
    let cancelled = false;

    if (!clientId) {
      setStatus("error");
      setErrMsg("PayPal Client ID is not configured.");
      return;
    }

    setStatus("loading");
    setErrMsg("");

    loadPayPalSdk(clientId, mode)
      .then((paypal) => {
        if (cancelled || !containerRef.current) return;
        containerRef.current.innerHTML = "";

        const buttonConfig: any = {
          style: {
            layout: "vertical",
            color: mode === "subscription" ? "blue" : "gold",
            shape: "rect",
            label: mode === "subscription" ? "subscribe" : "paypal",
            height: 44,
          },
          onError: (err: any) => {
            if (cancelled) return;
            const msg = err?.message || "PayPal checkout encountered an error.";
            setStatus("error");
            setErrMsg(msg);
            onError?.(msg);
          },
          onCancel: () => {
            if (cancelled) return;
            setStatus("ready");
          },
        };

        if (mode === "order") {
          buttonConfig.createOrder = async () => {
            const res = await fetch("/api/paypal/orders", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ packageId, jurisdiction: jurisdictionRef.current }),
            });
            const data = await res.json();
            if (!res.ok || !data.orderId) {
              const msg = data?.message || "Could not create PayPal order.";
              onError?.(msg);
              throw new Error(msg);
            }
            return data.orderId;
          };

          buttonConfig.onApprove = async (data: any) => {
            setStatus("processing");
            try {
              const res = await fetch("/api/paypal/orders/capture", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  orderId: data.orderID,
                  packageId,
                  jurisdiction: jurisdictionRef.current,
                }),
              });
              const result = await res.json();
              if (!res.ok || !result.success) {
                throw new Error(result?.message || "Failed to capture payment.");
              }
              setStatus("ready");
              onSuccess(result);
            } catch (e: any) {
              setStatus("error");
              setErrMsg(e?.message || "Payment capture failed.");
              onError?.(e?.message || "Payment capture failed.");
            }
          };
        } else {
          buttonConfig.createSubscription = async (_data: any, actions: any) => {
            const res = await fetch("/api/paypal/subscriptions", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ action: "CREATE_PLAN", tier }),
            });
            const planData = await res.json();
            if (!res.ok || !planData.paypalPlanId) {
              const msg = planData?.message || "Could not prepare PayPal subscription plan.";
              onError?.(msg);
              throw new Error(msg);
            }
            return actions.subscription.create({
              plan_id: planData.paypalPlanId,
              custom_id: planData.customId,
              application_context: {
                shipping_preference: "NO_SHIPPING",
              },
            });
          };

          buttonConfig.onApprove = async (data: any) => {
            setStatus("processing");
            try {
              const res = await fetch("/api/paypal/subscriptions", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  action: "ACTIVATE",
                  subscriptionId: data.subscriptionID,
                  tier,
                }),
              });
              const result = await res.json();
              if (!res.ok || !result.success) {
                throw new Error(result?.message || "Failed to activate subscription.");
              }
              setStatus("ready");
              onSuccess(result);
            } catch (e: any) {
              setStatus("error");
              setErrMsg(e?.message || "Subscription activation failed.");
              onError?.(e?.message || "Subscription activation failed.");
            }
          };
        }

        const buttons = paypal.Buttons(buttonConfig);
        if (buttons.isEligible()) {
          buttons.render(containerRef.current).then(() => {
            if (!cancelled) setStatus("ready");
          });
        } else {
          setStatus("error");
          setErrMsg("PayPal buttons are not eligible in this browser configuration.");
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setStatus("error");
        setErrMsg(err?.message || "Unable to load PayPal SDK.");
      });

    return () => {
      cancelled = true;
    };
  }, [clientId, mode, packageId, tier]);

  return (
    <div className="space-y-3">
      {status === "loading" && (
        <div className="py-6 text-center text-xs text-slate-400 flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-slate-900/60">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-[#F97316] border-t-transparent" />
          <span>Loading PayPal &amp; Card Checkout...</span>
        </div>
      )}

      {status === "processing" && (
        <div className="py-6 text-center text-xs text-emerald-300 font-bold flex items-center justify-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10">
          <div className="h-4 w-4 animate-spin rounded-full border-2 border-emerald-400 border-t-transparent" />
          <span>Confirming transaction with PayPal &amp; crediting your account...</span>
        </div>
      )}

      {status === "error" && errMsg && (
        <div className="p-3.5 rounded-xl border border-red-500/30 bg-red-500/10 text-xs text-red-300 flex items-start gap-2">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{errMsg}</span>
        </div>
      )}

      <div
        ref={containerRef}
        className={status === "processing" ? "hidden" : "min-h-[50px] rounded-xl bg-white/95 p-3"}
      />

      <div className="flex items-center justify-center gap-1.5 text-[11px] text-slate-400">
        <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
        <span>Supports PayPal, Visa, Mastercard, Amex &amp; eligible regional methods</span>
      </div>
    </div>
  );
}
