export type NotificationCategory = "SPARKS" | "COMMUNITY" | "POLICY";

export interface AppNotification {
  id: string;
  type: string;
  title: string;
  message: string;
  storyId?: string | null;
  storyTitle?: string | null;
  storySlug?: string | null;
  policyViolated?: string | null;
  actionTaken?: string | null;
  reason?: string | null;
  moderatorNotes?: string | null;
  isAppealable: boolean;
  appealStatus: "NONE" | "PENDING" | "UNDER_REVIEW" | "ACCEPTED" | "REJECTED";
  appealReason?: string | null;
  appealSubmittedAt?: string | null;
  appealDecisionNote?: string | null;
  isRead: boolean;
  createdAt: string;
}

const COMMUNITY_TYPES = new Set([
  "USER_WARNING",
  "COMMENT_REMOVED",
  "COMMENT_MUTED",
  "COMMENT_UNMUTED",
  "COMMENT_MUTED_INDEFINITE",
  "ACCOUNT_SUSPENDED",
  "ACCOUNT_UNSUSPENDED",
]);

export function categorizeNotification(n: Pick<AppNotification, "type" | "title" | "actionTaken">): NotificationCategory {
  if (COMMUNITY_TYPES.has(n.type)) {
    return "COMMUNITY";
  }
  const combined = `${n.title || ""} ${n.actionTaken || ""}`.toLowerCase();
  if (
    combined.includes("spark") ||
    combined.includes("paypal") ||
    combined.includes("payout") ||
    combined.includes("withdrawal") ||
    combined.includes("membership") ||
    combined.includes("vault")
  ) {
    return "SPARKS";
  }
  if (
    combined.includes("badge") ||
    combined.includes("achievement") ||
    combined.includes("comment") ||
    combined.includes("reply") ||
    combined.includes("replied") ||
    combined.includes("follower") ||
    combined.includes("liked") ||
    combined.includes("bookmarked") ||
    combined.includes("library") ||
    combined.includes("chapter") ||
    combined.includes("published")
  ) {
    return "COMMUNITY";
  }
  if (n.type === "SYSTEM") {
    return "COMMUNITY";
  }
  return "POLICY";
}

export const NOTIFICATION_TAB_META: Array<{
  id: NotificationCategory;
  label: string;
  shortLabel: string;
  description: string;
}> = [
  {
    id: "SPARKS",
    label: "Sparks & Wallet",
    shortLabel: "Sparks",
    description: "Sparks earned, creator tips sent, PayPal purchases, and payout updates.",
  },
  {
    id: "COMMUNITY",
    label: "Community & Warnings",
    shortLabel: "Community",
    description: "Official community warnings, comment moderation notices, and account standing.",
  },
  {
    id: "POLICY",
    label: "Safety & Policy",
    shortLabel: "Safety",
    description: "Story rating updates, content reviews, DMCA compliance, and report resolutions.",
  },
];

export function getNotificationHref(
  n: Pick<AppNotification, "type" | "title" | "actionTaken" | "storySlug">,
  sparksDefaultHref = "/account?notifTab=SPARKS#notices"
): string {
  if (n.storySlug) {
    return `/story/${n.storySlug}`;
  }

  const category = categorizeNotification(n);
  if (category === "SPARKS") {
    const combined = `${n.title || ""} ${n.actionTaken || ""}`.toLowerCase();
    if (
      combined.includes("received") ||
      combined.includes("payout") ||
      combined.includes("withdrawal") ||
      combined.includes("vault") ||
      combined.includes("earning")
    ) {
      return "/creator-earnings";
    }
    return sparksDefaultHref;
  }

  return `/account?notifTab=${category}#notices`;
}
