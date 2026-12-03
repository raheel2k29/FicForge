import { Metadata } from "next";
import PremiumStoreClient from "@/components/PremiumStoreClient";

export const metadata: Metadata = {
  title: "Premium Memberships & Sparks Storefront — FicForge",
  description:
    "FicForge Premium Memberships and Sparks Storefront — Ad-free reading, monthly Sparks, PayPal & Card checkout, and creator tools.",
};

export default function PremiumPage() {
  return <PremiumStoreClient />;
}
