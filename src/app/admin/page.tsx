"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useEffect } from "react";
import {
  getCurrentUser,
  isUserAdmin,
  logoutUserAsync,
  saveLocalAuthState,
  clearLocalAuthState,
  AUTH_CHANNEL_NAME,
  AUTH_STORAGE_KEY,
  LEGACY_AUTH_STORAGE_KEY,
  ADMIN_STORAGE_KEY,
  UserSession,
} from "@/lib/authStore";
import { syncStoriesWithServer, deleteStory } from "@/lib/storyStore";
import { getAllSpotlightCampaigns, syncSpotlightsWithServer, endSpotlightCampaign, resetTestCooldowns } from "@/lib/promotionStore";
import { StoryData } from "@/data/mockStories";
import {
  ShieldCheck,
  Database,
  BookOpen,
  Sparkles,
  Users,
  Trash2,
  ExternalLink,
  RotateCcw,
  LogOut,
  AlertTriangle,
  FileText,
  Search,
  CheckCircle2,
  Check,
  ArrowRight,
  RefreshCw,
  Lock,
  Eye,
  EyeOff,
  Pencil,
  Tag,
  Plus,
  Sliders,
  DollarSign,
  Pin,
  Clock,
  UserCheck,
  UserX,
  X,
  AlertCircle,
  HelpCircle,
  Activity,
  Layers,
  Menu,
  ChevronRight,
  Mail,
  Send,
  Bell,
  History,
  Filter,
  MessageSquare,
  ShieldAlert,
  VolumeX,
  Volume2,
} from "lucide-react";
import AdminOverviewCharts from "@/components/AdminOverviewCharts";

interface AdminUserItem {
  id: string;
  name: string;
  username: string;
  email: string;
  role: string;
  isVerified: boolean;
  avatarUrl: string;
  storyCount: number;
  sparksBalance: number;
  commentMutedUntil?: string | null;
  commentMuteReason?: string | null;
  commentMutedIndefinite?: boolean;
  indefiniteMuteApprovedBy?: string | null;
  isCommentMuted?: boolean;
  isSuspended?: boolean;
  suspendedUntil?: string | null;
  suspensionReason?: string | null;
  warningsCount?: number;
  membershipTier?: string;
  membershipStatus?: string;
  membershipPeriodEnd?: string | null;
  warnings?: Array<{
    id: string;
    category: string;
    reason: string;
    policyRef?: string;
    issuedBy: string;
    createdAt: string;
  }>;
  createdAt: string;
}

interface IndefiniteMuteRequestItem {
  id: string;
  targetUserId: string;
  targetUser?: {
    id: string;
    username: string;
    email: string;
    role: string;
    commentMutedIndefinite: boolean;
    commentMuteReason?: string | null;
    profile?: { displayName?: string | null; avatarUrl?: string | null };
  };
  requestedBy: string;
  requestedByName: string;
  requestedByRole: string;
  reason: string;
  notes?: string | null;
  status: "PENDING" | "APPROVED" | "REJECTED";
  reviewedById?: string | null;
  reviewedByName?: string | null;
  decisionNotes?: string | null;
  resolvedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

interface ComplianceTicket {
  id: string;
  claimantName: string;
  claimantEmail: string;
  copyrightedWorkDescription: string;
  allegedInfringingUrls: string;
  digitalSignature: string;
  status: "OPEN" | "UNDER_REVIEW" | "ACCEPTED_REMOVED" | "REJECTED";
  moderatorNotes?: string;
  createdAt: string | Date;
  resolvedAt?: string | Date | null;
}

interface StaffAuditLog {
  id: string;
  moderatorId: string;
  moderatorName: string;
  moderatorEmail: string;
  actionType: string;
  targetType: string;
  targetId: string;
  targetTitle?: string;
  details: string;
  reason?: string;
  ipAddress?: string;
  timestamp: string;
}

export default function AdminDashboardPage() {
  const router = useRouter();
  const [currentUser, setCurrentUser] = useState<UserSession | null>(null);
  const [hasCheckedAuth, setHasCheckedAuth] = useState(false);

  // Data States
  const [stories, setStories] = useState<StoryData[]>([]);
  const [users, setUsers] = useState<AdminUserItem[]>([]);
  const [campaigns, setCampaigns] = useState<any[]>([]);
  const [tickets, setTickets] = useState<ComplianceTicket[]>([]);
  const [telemetry, setTelemetry] = useState<any>(null);
  const [financeData, setFinanceData] = useState<any>(null);
  const [isFinanceActionLoading, setIsFinanceActionLoading] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [hasLoadedAdminData, setHasLoadedAdminData] = useState(false);

  // Audit Log State
  const [auditLogs, setAuditLogs] = useState<StaffAuditLog[]>([]);
  const [auditFilterAction, setAuditFilterAction] = useState<string>("ALL");
  const [auditSearchQuery, setAuditSearchQuery] = useState<string>("");
  const [totalAuditLogsCount, setTotalAuditLogsCount] = useState<number>(0);
  const [isAuditLoading, setIsAuditLoading] = useState<boolean>(false);

  // Comment Moderation Queue State
  const [commentsQueue, setCommentsQueue] = useState<any[]>([]);
  const [commentsFilter, setCommentsFilter] = useState<"ALL" | "FLAGGED" | "REMOVED" | "SIGN_OFF_QUEUE">("FLAGGED");
  const [commentSearchQuery, setCommentSearchQuery] = useState<string>("");
  const [commentCounts, setCommentCounts] = useState({ total: 0, flagged: 0, removed: 0, clean: 0 });
  const [isCommentsLoading, setIsCommentsLoading] = useState<boolean>(false);

  // Indefinite Comment Mute Requests & Super Admin Sign-off State
  const [indefiniteMuteRequests, setIndefiniteMuteRequests] = useState<IndefiniteMuteRequestItem[]>([]);
  const [pendingIndefiniteCount, setPendingIndefiniteCount] = useState<number>(0);
  const [isIndefiniteRequestsLoading, setIsIndefiniteRequestsLoading] = useState<boolean>(false);
  const [signOffModal, setSignOffModal] = useState<{
    isOpen: boolean;
    request: IndefiniteMuteRequestItem | null;
    action: "APPROVE" | "REJECT";
    decisionNotes: string;
    downgradeHours: number;
    isLoading: boolean;
  }>({
    isOpen: false,
    request: null,
    action: "APPROVE",
    decisionNotes: "",
    downgradeHours: 0,
    isLoading: false,
  });
  const [removeCommentModal, setRemoveCommentModal] = useState<{
    isOpen: boolean;
    commentId: string;
    commentText: string;
    commentAuthor: string;
    storyTitle: string;
    chapterNumber: number | string;
    reason: string;
    isLoading: boolean;
  }>({
    isOpen: false,
    commentId: "",
    commentText: "",
    commentAuthor: "",
    storyTitle: "",
    chapterNumber: 1,
    reason: "FicForge Community Guidelines §2.1 — Harassment & Targeted Abuse",
    isLoading: false,
  });

  // Tiered Comment Mute Modal State
  const [muteUserModal, setMuteUserModal] = useState<{
    isOpen: boolean;
    userId: string;
    username: string;
    name: string;
    durationHours: number; // 24, 72, 168, 720
    reason: string;
    notes: string;
    isLoading: boolean;
  }>({
    isOpen: false,
    userId: "",
    username: "",
    name: "",
    durationHours: 24,
    reason: "FicForge Community Guidelines §2.1 — Harassment & Targeted Abuse in Comments",
    notes: "",
    isLoading: false,
  });

  // Community Guideline Warning Modal State
  const [warningModal, setWarningModal] = useState<{
    isOpen: boolean;
    userId: string;
    username: string;
    name: string;
    category: string;
    reason: string;
    policyRef: string;
    isLoading: boolean;
  }>({
    isOpen: false,
    userId: "",
    username: "",
    name: "",
    category: "COMMUNITY_CONDUCT",
    reason: "",
    policyRef: "FicForge Community Guidelines §3.7 — General Conduct Standards",
    isLoading: false,
  });

  // Moderation History Drawer / Modal State
  const [historyModal, setHistoryModal] = useState<{
    isOpen: boolean;
    userId: string;
    username: string;
    name: string;
    warnings: Array<{
      id: string;
      category: string;
      reason: string;
      policyRef?: string;
      issuedBy: string;
      createdAt: string;
    }>;
    isLoading: boolean;
  }>({
    isOpen: false,
    userId: "",
    username: "",
    name: "",
    warnings: [],
    isLoading: false,
  });

  // Account Suspension Modal State (4.7.3)
  const [suspendModal, setSuspendModal] = useState<{
    isOpen: boolean;
    userId: string;
    username: string;
    name: string;
    durationHours: number; // 24, 72, 168, 720
    reason: string;
    notes: string;
    isLoading: boolean;
  }>({
    isOpen: false,
    userId: "",
    username: "",
    name: "",
    durationHours: 24,
    reason: "FicForge Community Guidelines §3.0 — Severe or Repeated Conduct Violations",
    notes: "",
    isLoading: false,
  });

  // Tab State: overview, stories, users, spotlights, compliance, finance, moderators, audit, comments, tickets
  const [activeTab, setActiveTab] = useState<"overview" | "stories" | "users" | "spotlights" | "compliance" | "finance" | "moderators" | "audit" | "comments" | "tickets">("overview");
  const [supportTickets, setSupportTickets] = useState<any[]>([]);
  const [supportFilter, setSupportFilter] = useState<"ALL" | "OPEN" | "IN_PROGRESS" | "RESOLVED" | "CLOSED">("ALL");
  const [selectedSupportTicketId, setSelectedSupportTicketId] = useState<string | null>(null);
  const [supportReplyText, setSupportReplyText] = useState("");
  const [isSupportSubmitting, setIsSupportSubmitting] = useState(false);

  const fetchSupportTickets = async () => {
    try {
      const res = await fetch("/api/support-tickets?scope=staff", { cache: "no-store" });
      const data = await res.json();
      if (data.success && Array.isArray(data.tickets)) {
        setSupportTickets(data.tickets);
        if (!selectedSupportTicketId && data.tickets.length > 0) {
          setSelectedSupportTicketId(data.tickets[0].id);
        }
      }
    } catch {}
  };

  const handleReplySupportTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSupportTicketId || !supportReplyText.trim()) return;
    setIsSupportSubmitting(true);
    try {
      const res = await fetch("/api/support-tickets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "REPLY_TICKET",
          ticketId: selectedSupportTicketId,
          message: supportReplyText.trim(),
        }),
      });
      const data = await res.json();
      if (data.success) {
        setSupportReplyText("");
        setFeedback({ type: "success", message: "Support reply sent to user." });
        await fetchSupportTickets();
      } else {
        setFeedback({ type: "error", message: data.message || "Failed to send reply." });
      }
    } catch {
      setFeedback({ type: "error", message: "Network error sending reply." });
    }
    setIsSupportSubmitting(false);
    setTimeout(() => setFeedback(null), 3500);
  };

  const handleUpdateSupportTicketStatus = async (ticketId: string, nextStatus: string) => {
    try {
      const res = await fetch("/api/support-tickets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "UPDATE_STATUS",
          ticketId,
          status: nextStatus,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setFeedback({ type: "success", message: data.message });
        await fetchSupportTickets();
      } else {
        setFeedback({ type: "error", message: data.message || "Failed to update status." });
      }
    } catch {
      setFeedback({ type: "error", message: "Network error updating status." });
    }
    setTimeout(() => setFeedback(null), 3500);
  };
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [userSearchQuery, setUserSearchQuery] = useState("");
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);

  // Moderator Appointment State
  const [selectedCandidateId, setSelectedCandidateId] = useState("");

  // Inspection Drawer State
  const [inspectedStory, setInspectedStory] = useState<any | null>(null);
  const [inspectLoading, setInspectLoading] = useState(false);

  // Story Tag Moderation State
  const [tagCategory, setTagCategory] = useState<"warnings" | "general" | "characters" | "pairings">("warnings");
  const [newTagInput, setNewTagInput] = useState("");
  const [isSavingTags, setIsSavingTags] = useState(false);
  const [tagFeedback, setTagFeedback] = useState<string | null>(null);

  // Staff Manual Pin Modal State
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [pinStorySlug, setPinStorySlug] = useState("");
  const [pinDurationDays, setPinDurationDays] = useState(3);

  // Official Policy Enforcement & Notice Modal State
  const [enforcementModal, setEnforcementModal] = useState<{
    isOpen: boolean;
    storySlug: string;
    storyTitle: string;
    authorName: string;
    authorUsername: string;
    actionType: "UNPUBLISH" | "RATING_CHANGE" | "POLICY_WARNING";
    targetRating: string;
    policyViolated: string;
    reason: string;
    isAppealable: boolean;
    isLoading: boolean;
  }>({
    isOpen: false,
    storySlug: "",
    storyTitle: "",
    authorName: "",
    authorUsername: "",
    actionType: "POLICY_WARNING",
    targetRating: "GENERAL",
    policyViolated: "FicForge TOS §3.1 — Inaccurate / Misleading Age Rating",
    reason: "",
    isAppealable: true,
    isLoading: false,
  });

  useEffect(() => {
    const forceRedirectToAdminLogin = () => {
      clearLocalAuthState();
      setCurrentUser(null);
      window.location.replace("/admin/login");
    };

    const verifyAdminWithServer = (initialLoad = false) => {
      fetch("/api/auth/session", { cache: "no-store", credentials: "include" })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (data?.authenticated && data.user && isUserAdmin(data.user)) {
            saveLocalAuthState(data.user, true);
            setCurrentUser(data.user);
            setHasCheckedAuth(true);
            if (initialLoad) {
              fetchAdminData();
            }
          } else {
            forceRedirectToAdminLogin();
          }
        })
        .catch(() => {
          forceRedirectToAdminLogin();
        });
    };

    const localUser = getCurrentUser();
    if (isUserAdmin(localUser)) {
      setCurrentUser(localUser);
      setHasCheckedAuth(true);
    }

    // Always verify authoritative HTTP-only staff cookie on mount
    verifyAdminWithServer(true);

    const handleStorage = (e: StorageEvent) => {
      if (
        e.key === null ||
        e.key === AUTH_STORAGE_KEY ||
        e.key === LEGACY_AUTH_STORAGE_KEY ||
        e.key === ADMIN_STORAGE_KEY
      ) {
        if (!e.newValue) {
          forceRedirectToAdminLogin();
        } else {
          verifyAdminWithServer(false);
        }
      }
    };

    const handleVisibilityOrFocus = () => {
      if (typeof document === "undefined" || !document.hidden) {
        verifyAdminWithServer(false);
      }
    };

    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== "undefined") {
      try {
        channel = new BroadcastChannel(AUTH_CHANNEL_NAME);
        channel.onmessage = (event) => {
          if (event.data?.type === "LOGOUT") {
            forceRedirectToAdminLogin();
          } else if (event.data?.type === "LOGIN") {
            verifyAdminWithServer(false);
          }
        };
      } catch {}
    }

    window.addEventListener("storage", handleStorage);
    window.addEventListener("focus", handleVisibilityOrFocus);
    document.addEventListener("visibilitychange", handleVisibilityOrFocus);

    return () => {
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener("focus", handleVisibilityOrFocus);
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
      if (channel) channel.close();
    };
  }, [router]);

  const fetchAdminData = async () => {
    setIsLoading(true);
    try {
      const [serverStories, serverCampaigns, usersRes, complianceRes, telemetryRes] = await Promise.all([
        syncStoriesWithServer(),
        syncSpotlightsWithServer(),
        fetch("/api/admin?tab=users").then((r) => r.json()).catch(() => null),
        fetch("/api/admin?tab=compliance").then((r) => r.json()).catch(() => null),
        fetch("/api/admin?tab=overview").then((r) => r.json()).catch(() => null),
      ]);

      if (serverStories) {
        setStories(Object.values(serverStories));
      }

      if (serverCampaigns) {
        setCampaigns(serverCampaigns);
      } else {
        setCampaigns(getAllSpotlightCampaigns());
      }

      if (usersRes?.success && usersRes.users) {
        setUsers(usersRes.users);
      }

      if (complianceRes?.success && complianceRes.tickets) {
        setTickets(complianceRes.tickets);
      }

      if (telemetryRes?.success && telemetryRes.telemetry) {
        setTelemetry(telemetryRes.telemetry);
      }

      fetchAuditLogs();
      fetchCommentsQueue();
      fetchIndefiniteMuteRequests();
      fetchFinanceData();
    } catch (err) {
      console.error("Admin data sync error:", err);
    } finally {
      setIsLoading(false);
      setHasLoadedAdminData(true);
    }
  };

  const fetchFinanceData = async () => {
    try {
      const res = await fetch("/api/admin?tab=finance", { cache: "no-store" });
      const data = await res.json();
      if (data.success && data.finance) {
        setFinanceData(data.finance);
      }
    } catch (err) {
      console.error("Finance data load error:", err);
    }
  };

  const handleReleaseHoldingBuffers = async () => {
    if (!window.confirm("Release all 7-day creator holding buffers into cleared payout balances?")) return;
    setIsFinanceActionLoading(true);
    try {
      const res = await fetch("/api/admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "RELEASE_HOLDING_BUFFERS" }),
      });
      const data = await res.json();
      setFeedback({
        type: data.success ? "success" : "error",
        message: data.message || "Holding buffer release completed.",
      });
      await fetchFinanceData();
    } catch (err: any) {
      setFeedback({ type: "error", message: err?.message || "Network error." });
    } finally {
      setIsFinanceActionLoading(false);
      setTimeout(() => setFeedback(null), 4000);
    }
  };

  const handleReleaseSingleVault = async (vaultId: string, username: string, pendingUsd: number) => {
    if (!window.confirm(`Approve and clear $${pendingUsd.toFixed(3)} USD pending earnings for @${username}?`)) return;
    setIsFinanceActionLoading(true);
    try {
      const res = await fetch("/api/admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "RELEASE_SINGLE_VAULT", vaultId }),
      });
      const data = await res.json();
      setFeedback({
        type: data.success ? "success" : "error",
        message: data.message || "Clearance action completed.",
      });
      await fetchFinanceData();
    } catch (err: any) {
      setFeedback({ type: "error", message: err?.message || "Network error." });
    } finally {
      setIsFinanceActionLoading(false);
      setTimeout(() => setFeedback(null), 4000);
    }
  };

  const handleDispatchSinglePayout = async (requestId: string, username: string, amountUsd: number) => {
    if (!window.confirm(`Send PayPal payout of $${amountUsd.toFixed(2)} USD to @${username} right now?`)) return;
    setIsFinanceActionLoading(true);
    try {
      const res = await fetch("/api/admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "DISPATCH_SINGLE_PAYOUT", requestId }),
      });
      const data = await res.json();
      setFeedback({
        type: data.success ? "success" : "error",
        message: data.message || "Single payout dispatch completed.",
      });
      await fetchFinanceData();
    } catch (err: any) {
      setFeedback({ type: "error", message: err?.message || "Network error." });
    } finally {
      setIsFinanceActionLoading(false);
      setTimeout(() => setFeedback(null), 4000);
    }
  };

  const handleRejectPayoutRequest = async (requestId: string, username: string, amountUsd: number) => {
    const reason = window.prompt(
      `Reject $${amountUsd.toFixed(2)} USD payout for @${username} and return funds to their Cleared Vault? Enter reason:`,
      "Pending compliance review — funds returned to Cleared Vault."
    );
    if (reason === null) return;
    setIsFinanceActionLoading(true);
    try {
      const res = await fetch("/api/admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "REJECT_PAYOUT_REQUEST", requestId, reason }),
      });
      const data = await res.json();
      setFeedback({
        type: data.success ? "success" : "error",
        message: data.message || "Payout request returned.",
      });
      await fetchFinanceData();
    } catch (err: any) {
      setFeedback({ type: "error", message: err?.message || "Network error." });
    } finally {
      setIsFinanceActionLoading(false);
      setTimeout(() => setFeedback(null), 4000);
    }
  };

  const handleDispatchPayPalPayouts = async () => {
    if (!window.confirm("Execute PayPal Payouts Batch for all PENDING creator withdrawal requests?")) return;
    setIsFinanceActionLoading(true);
    try {
      const res = await fetch("/api/admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "DISPATCH_PAYPAL_PAYOUTS" }),
      });
      const data = await res.json();
      setFeedback({
        type: data.success ? "success" : "error",
        message: data.message || "PayPal batch payout executed.",
      });
      await fetchFinanceData();
      await fetchAuditLogs();
    } catch (err: any) {
      setFeedback({ type: "error", message: err?.message || "Network error." });
    } finally {
      setIsFinanceActionLoading(false);
      setTimeout(() => setFeedback(null), 5000);
    }
  };

  const fetchAuditLogs = async () => {
    setIsAuditLoading(true);
    try {
      const res = await fetch("/api/admin?tab=audit_logs");
      const data = await res.json();
      if (data.success && data.auditLogs) {
        setAuditLogs(data.auditLogs);
        setTotalAuditLogsCount(data.totalLogs || data.auditLogs.length);
      }
    } catch (e) {
      console.error("Failed to fetch audit logs:", e);
    } finally {
      setIsAuditLoading(false);
    }
  };

  const fetchCommentsQueue = async (filterOverride?: string) => {
    setIsCommentsLoading(true);
    try {
      const activeFilter = filterOverride || commentsFilter;
      const res = await fetch(`/api/comments?tab=moderation_queue&filter=${activeFilter}`);
      const data = await res.json();
      if (data.success) {
        setCommentsQueue(data.comments || []);
        if (data.counts) setCommentCounts(data.counts);
      }
    } catch (e) {
      console.error("Failed to fetch comment queue:", e);
    } finally {
      setIsCommentsLoading(false);
    }
  };

  const fetchIndefiniteMuteRequests = async () => {
    setIsIndefiniteRequestsLoading(true);
    try {
      const res = await fetch("/api/admin?tab=indefinite_mutes");
      const data = await res.json();
      if (data.success) {
        setIndefiniteMuteRequests(data.requests || []);
        setPendingIndefiniteCount(data.pendingCount || 0);
      }
    } catch (err) {
      console.error("Failed to fetch indefinite mute requests:", err);
    } finally {
      setIsIndefiniteRequestsLoading(false);
    }
  };

  const handleOpenRemoveCommentModal = (comment: any) => {
    setRemoveCommentModal({
      isOpen: true,
      commentId: comment.id,
      commentText: comment.content,
      commentAuthor: comment.user?.username || comment.user?.profile?.displayName || "Reader",
      storyTitle: comment.chapter?.story?.title || "Story",
      chapterNumber: comment.chapter?.chapterNumber || 1,
      reason: "FicForge Community Guidelines §2.1 — Harassment & Targeted Abuse",
      isLoading: false,
    });
  };

  const handleConfirmRemoveComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!removeCommentModal.commentId) return;

    setRemoveCommentModal((prev) => ({ ...prev, isLoading: true }));
    try {
      const res = await fetch("/api/comments", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "REMOVE",
          commentId: removeCommentModal.commentId,
          reason: removeCommentModal.reason,
          moderatorName: currentUser?.name || "Staff Moderator",
          moderatorEmail: currentUser?.email || "admin@ficforge.org",
          moderatorId: currentUser?.id || "STAFF",
        }),
      });
      const data = await res.json();
      if (data.success) {
        setCommentsQueue((prev) =>
          prev.map((c) =>
            c.id === removeCommentModal.commentId
              ? { ...c, isRemoved: true, removalReason: removeCommentModal.reason, isFlagged: false }
              : c
          )
        );
        setCommentCounts((prev) => ({
          ...prev,
          removed: prev.removed + 1,
          flagged: Math.max(0, prev.flagged - 1),
        }));
        setFeedback({ type: "success", message: `Comment removed. Reason: ${removeCommentModal.reason}` });
        setRemoveCommentModal((prev) => ({ ...prev, isOpen: false }));
        fetchAuditLogs();
      } else {
        setFeedback({ type: "error", message: data.message || "Failed to remove comment." });
      }
    } catch (err: any) {
      setFeedback({ type: "error", message: err.message || "Network error" });
    } finally {
      setRemoveCommentModal((prev) => ({ ...prev, isLoading: false }));
      setTimeout(() => setFeedback(null), 4000);
    }
  };

  const handleApproveComment = async (commentId: string) => {
    try {
      const res = await fetch("/api/comments", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "APPROVE", commentId }),
      });
      const data = await res.json();
      if (data.success) {
        setCommentsQueue((prev) =>
          prev.map((c) => (c.id === commentId ? { ...c, isFlagged: false, flagReason: null } : c))
        );
        setCommentCounts((prev) => ({
          ...prev,
          flagged: Math.max(0, prev.flagged - 1),
          clean: prev.clean + 1,
        }));
        setFeedback({ type: "success", message: "Comment approved and cleared from flag queue." });
      }
    } catch (err: any) {
      setFeedback({ type: "error", message: err.message || "Network error" });
    }
    setTimeout(() => setFeedback(null), 4000);
  };

  const handleRestoreComment = async (commentId: string) => {
    try {
      const res = await fetch("/api/comments", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "RESTORE",
          commentId,
          moderatorName: currentUser?.name || "Staff Moderator",
          moderatorEmail: currentUser?.email || "admin@ficforge.org",
          moderatorId: currentUser?.id || "STAFF",
        }),
      });
      const data = await res.json();
      if (data.success) {
        setCommentsQueue((prev) =>
          prev.map((c) => (c.id === commentId ? { ...c, isRemoved: false, removalReason: null } : c))
        );
        setCommentCounts((prev) => ({
          ...prev,
          removed: Math.max(0, prev.removed - 1),
          clean: prev.clean + 1,
        }));
        setFeedback({ type: "success", message: "Comment restored to chapter discussion." });
        fetchAuditLogs();
      }
    } catch (err: any) {
      setFeedback({ type: "error", message: err.message || "Network error" });
    }
    setTimeout(() => setFeedback(null), 4000);
  };

  const handleDeleteComment = async (commentId: string) => {
    if (!window.confirm("Permanently purge this comment from Neon PostgreSQL? This cannot be undone.")) return;
    try {
      const res = await fetch(`/api/comments?commentId=${commentId}`, { method: "DELETE" });
      const data = await res.json();
      if (data.success) {
        setCommentsQueue((prev) => prev.filter((c) => c.id !== commentId));
        setCommentCounts((prev) => ({ ...prev, total: Math.max(0, prev.total - 1) }));
        setFeedback({ type: "success", message: "Comment permanently purged from database." });
        fetchAuditLogs();
      }
    } catch (err: any) {
      setFeedback({ type: "error", message: err.message || "Network error" });
    }
    setTimeout(() => setFeedback(null), 4000);
  };

  // Tiered Comment Mute Handlers
  const handleOpenMuteUserModal = (target: { id?: string; userId?: string; username?: string; name?: string }) => {
    const uid = target.id || target.userId || "";
    const uName = target.username || "reader";
    const displayName = target.name || `@${uName}`;
    setMuteUserModal({
      isOpen: true,
      userId: uid,
      username: uName,
      name: displayName,
      durationHours: 24,
      reason: "FicForge Community Guidelines §2.1 — Harassment & Targeted Abuse in Comments",
      notes: "",
      isLoading: false,
    });
  };

  const handleConfirmMuteUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!muteUserModal.userId && !muteUserModal.username) return;

    setMuteUserModal((prev) => ({ ...prev, isLoading: true }));
    try {
      const res = await fetch("/api/admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "MUTE_USER_COMMENTS",
          targetUserId: muteUserModal.userId || muteUserModal.username,
          durationHours: muteUserModal.durationHours,
          reason: muteUserModal.reason,
          notes: muteUserModal.notes,
        }),
      });
      const data = await res.json();
      if (data.success) {
        if (data.isPendingSuperAdmin) {
          setFeedback({
            type: "success",
            message: `Indefinite mute request for @${muteUserModal.username} escalated to Super Admin Sign-off Queue.`,
          });
        } else {
          setFeedback({
            type: "success",
            message: data.message || `Commenting privileges suspended for @${muteUserModal.username}.`,
          });
        }
        setMuteUserModal((prev) => ({ ...prev, isOpen: false }));
        fetchAdminData();
        fetchIndefiniteMuteRequests();
        fetchCommentsQueue();
        fetchAuditLogs();
      } else {
        setFeedback({ type: "error", message: data.message || "Failed to apply comment restriction." });
      }
    } catch (err: any) {
      setFeedback({ type: "error", message: err.message || "Network error" });
    } finally {
      setMuteUserModal((prev) => ({ ...prev, isLoading: false }));
      setTimeout(() => setFeedback(null), 4000);
    }
  };

  const handleUnmuteUser = async (userId: string, username: string) => {
    if (!window.confirm(`Lift commenting restrictions early for @${username}?`)) return;

    try {
      const res = await fetch("/api/admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "UNMUTE_USER_COMMENTS",
          targetUserId: userId,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setFeedback({
          type: "success",
          message: `Commenting privileges restored for @${username}.`,
        });
        fetchAdminData();
        fetchIndefiniteMuteRequests();
        fetchCommentsQueue();
        fetchAuditLogs();
      } else {
        setFeedback({ type: "error", message: data.message || "Failed to lift comment restriction." });
      }
    } catch (err: any) {
      setFeedback({ type: "error", message: err.message || "Network error" });
    } finally {
      setTimeout(() => setFeedback(null), 4000);
    }
  };

  // Community Guideline Warning Handlers
  const handleOpenIssueWarning = (
    user: { id?: string; userId?: string; username: string; name?: string; displayName?: string },
    defaultCategory?: string,
    defaultReason?: string
  ) => {
    const targetId = user.id || user.userId || user.username;
    const targetUsername = user.username;
    const targetName = user.name || user.displayName || targetUsername;

    const initialCategory = defaultCategory || "COMMUNITY_CONDUCT";
    const policyMap: Record<string, string> = {
      HARASSMENT: "FicForge Community Guidelines §3.1 — Harassment & Bullying",
      TOXICITY: "FicForge Community Guidelines §3.2 — Hate Speech & Toxicity",
      UNMARKED_SPOILERS: "FicForge Community Guidelines §3.3 — Unmarked Spoilers",
      SPAM_PROMOTION: "FicForge Community Guidelines §3.4 — Spam & Unauthorized Commercialization",
      INAPPROPRIATE_CONTENT: "FicForge Community Guidelines §3.5 — Inappropriate Content",
      PLAGIARISM_COPYRIGHT: "FicForge Community Guidelines §3.6 — Plagiarism & Copyright",
      COMMUNITY_CONDUCT: "FicForge Community Guidelines §3.7 — General Conduct Standards",
    };

    setWarningModal({
      isOpen: true,
      userId: targetId,
      username: targetUsername,
      name: targetName,
      category: initialCategory,
      reason: defaultReason || "",
      policyRef: policyMap[initialCategory] || "FicForge Community Guidelines §3.7 — General Conduct Standards",
      isLoading: false,
    });
  };

  const handleWarningCategoryChange = (newCategory: string) => {
    const policyMap: Record<string, string> = {
      HARASSMENT: "FicForge Community Guidelines §3.1 — Harassment & Bullying",
      TOXICITY: "FicForge Community Guidelines §3.2 — Hate Speech & Toxicity",
      UNMARKED_SPOILERS: "FicForge Community Guidelines §3.3 — Unmarked Spoilers",
      SPAM_PROMOTION: "FicForge Community Guidelines §3.4 — Spam & Unauthorized Commercialization",
      INAPPROPRIATE_CONTENT: "FicForge Community Guidelines §3.5 — Inappropriate Content",
      PLAGIARISM_COPYRIGHT: "FicForge Community Guidelines §3.6 — Plagiarism & Copyright",
      COMMUNITY_CONDUCT: "FicForge Community Guidelines §3.7 — General Conduct Standards",
    };
    setWarningModal((prev) => ({
      ...prev,
      category: newCategory,
      policyRef: policyMap[newCategory] || prev.policyRef,
    }));
  };

  const handleConfirmIssueWarning = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!warningModal.userId && !warningModal.username) return;
    if (!warningModal.reason.trim()) return;

    setWarningModal((prev) => ({ ...prev, isLoading: true }));
    try {
      const res = await fetch("/api/admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "ISSUE_USER_WARNING",
          targetUserId: warningModal.userId || warningModal.username,
          category: warningModal.category,
          reason: warningModal.reason.trim(),
          policyRef: warningModal.policyRef,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setFeedback({
          type: "success",
          message: data.message || `Official Community Warning issued to @${warningModal.username}.`,
        });
        setWarningModal((prev) => ({ ...prev, isOpen: false }));
        fetchAdminData();
        fetchAuditLogs();
      } else {
        setFeedback({ type: "error", message: data.message || "Failed to issue warning." });
      }
    } catch (err: any) {
      setFeedback({ type: "error", message: err.message || "Network error" });
    } finally {
      setWarningModal((prev) => ({ ...prev, isLoading: false }));
      setTimeout(() => setFeedback(null), 4000);
    }
  };

  const handleOpenModerationHistory = async (user: AdminUserItem) => {
    setHistoryModal({
      isOpen: true,
      userId: user.id,
      username: user.username,
      name: user.name,
      warnings: user.warnings || [],
      isLoading: true,
    });

    try {
      const res = await fetch(`/api/admin?tab=user_warnings&userId=${encodeURIComponent(user.id)}`);
      const data = await res.json();
      if (data.success && Array.isArray(data.warnings)) {
        setHistoryModal((prev) => ({
          ...prev,
          warnings: data.warnings,
          isLoading: false,
        }));
      } else {
        setHistoryModal((prev) => ({ ...prev, isLoading: false }));
      }
    } catch {
      setHistoryModal((prev) => ({ ...prev, isLoading: false }));
    }
  };

  const handleOpenSignOffModal = (request: IndefiniteMuteRequestItem, action: "APPROVE" | "REJECT") => {
    setSignOffModal({
      isOpen: true,
      request,
      action,
      decisionNotes:
        action === "APPROVE"
          ? "Approved permanent commenting restriction following Super Admin review."
          : "Rejected indefinite restriction; dismissed or downgraded.",
      downgradeHours: 0,
      isLoading: false,
    });
  };

  const handleConfirmSignOff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!signOffModal.request) return;

    setSignOffModal((prev) => ({ ...prev, isLoading: true }));
    try {
      const endpointAction =
        signOffModal.action === "APPROVE" ? "APPROVE_INDEFINITE_MUTE" : "REJECT_INDEFINITE_MUTE";
      const payload: any = {
        action: endpointAction,
        requestId: signOffModal.request.id,
        decisionNotes: signOffModal.decisionNotes,
      };
      if (signOffModal.action === "REJECT" && signOffModal.downgradeHours > 0) {
        payload.downgradeHours = signOffModal.downgradeHours;
      }

      const res = await fetch("/api/admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (data.success) {
        setFeedback({
          type: "success",
          message:
            data.message ||
            (signOffModal.action === "APPROVE"
              ? "Indefinite restriction signed off and applied."
              : "Indefinite restriction rejected."),
        });
        setSignOffModal((prev) => ({ ...prev, isOpen: false }));
        fetchAdminData();
        fetchIndefiniteMuteRequests();
        fetchCommentsQueue();
        fetchAuditLogs();
      } else {
        setFeedback({ type: "error", message: data.message || "Sign-off action failed." });
      }
    } catch (err: any) {
      setFeedback({ type: "error", message: err.message || "Network error" });
    } finally {
      setSignOffModal((prev) => ({ ...prev, isLoading: false }));
      setTimeout(() => setFeedback(null), 4000);
    }
  };

  const handleRevokeIndefiniteMute = async (userId: string, username: string) => {
    if (
      !window.confirm(
        `[SUPER ADMIN OVERRIDE] Permanently revoke indefinite commenting restriction for @${username}? This will restore their commenting privileges immediately.`
      )
    ) {
      return;
    }

    try {
      const res = await fetch("/api/admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "REVOKE_INDEFINITE_MUTE",
          targetUserId: userId,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setFeedback({
          type: "success",
          message: data.message || `Indefinite comment restriction revoked for @${username}.`,
        });
        fetchAdminData();
        fetchIndefiniteMuteRequests();
        fetchCommentsQueue();
        fetchAuditLogs();
      } else {
        setFeedback({ type: "error", message: data.message || "Failed to revoke indefinite restriction." });
      }
    } catch (err: any) {
      setFeedback({ type: "error", message: err.message || "Network error" });
    } finally {
      setTimeout(() => setFeedback(null), 4000);
    }
  };

  // Tiered Account Suspension Handlers (4.7.3)
  const handleOpenSuspendModal = (user: { id?: string; userId?: string; username: string; name?: string }) => {
    const uid = user.id || user.userId || "";
    const uName = user.username || "user";
    const displayName = user.name || `@${uName}`;
    setSuspendModal({
      isOpen: true,
      userId: uid,
      username: uName,
      name: displayName,
      durationHours: 24,
      reason: "FicForge Community Guidelines §3.0 — Severe or Repeated Conduct Violations",
      notes: "",
      isLoading: false,
    });
  };

  const handleConfirmSuspendUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!suspendModal.userId && !suspendModal.username) return;

    setSuspendModal((prev) => ({ ...prev, isLoading: true }));
    try {
      const res = await fetch("/api/admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "SUSPEND_USER_ACCOUNT",
          targetUserId: suspendModal.userId || suspendModal.username,
          durationHours: suspendModal.durationHours,
          reason: suspendModal.reason,
          notes: suspendModal.notes,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setFeedback({
          type: "success",
          message: data.message || `Account login locked for @${suspendModal.username}.`,
        });
        setSuspendModal((prev) => ({ ...prev, isOpen: false }));
        fetchAdminData();
        fetchAuditLogs();
      } else {
        setFeedback({ type: "error", message: data.message || "Failed to suspend account." });
      }
    } catch (err: any) {
      setFeedback({ type: "error", message: err.message || "Network error" });
    } finally {
      setSuspendModal((prev) => ({ ...prev, isLoading: false }));
      setTimeout(() => setFeedback(null), 4000);
    }
  };

  const handleUnsuspendUser = async (userId: string, username: string) => {
    if (!window.confirm(`Lift account suspension and restore login access for @${username}?`)) return;

    try {
      const res = await fetch("/api/admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "UNSUSPEND_USER_ACCOUNT",
          targetUserId: userId,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setFeedback({
          type: "success",
          message: `Account suspension lifted for @${username}. Full login restored.`,
        });
        fetchAdminData();
        fetchAuditLogs();
      } else {
        setFeedback({ type: "error", message: data.message || "Failed to lift account suspension." });
      }
    } catch (err: any) {
      setFeedback({ type: "error", message: err.message || "Network error" });
    } finally {
      setTimeout(() => setFeedback(null), 4000);
    }
  };

  const handleAdminLogout = async () => {
    setCurrentUser(null);
    await logoutUserAsync();
    window.location.replace("/admin/login");
  };

  // 1. STORY MODERATION: PERMANENT PURGE
  const handleAdminDeleteStory = async (story: StoryData) => {
    if (!window.confirm(`[ADMIN OVERRIDE] Permanently delete "${story.title}" and all its chapters from Neon PostgreSQL? This cannot be undone.`)) {
      return;
    }

    const success = await deleteStory(story.slug);
    if (success) {
      setStories((prev) => prev.filter((s) => s.slug !== story.slug));
      setFeedback({ type: "success", message: `Story "${story.title}" was permanently purged from database.` });
    } else {
      setFeedback({ type: "error", message: `Failed to delete story "${story.title}".` });
    }
    setTimeout(() => setFeedback(null), 4000);
  };

  // 2. STORY MODERATION: RATING ESCALATION
  const handleUpdateRating = async (slug: string, newRating: string) => {
    try {
      const res = await fetch("/api/admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "UPDATE_STORY_RATING",
          storySlug: slug,
          rating: newRating,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setStories((prev) =>
          prev.map((s) => (s.slug === slug ? { ...s, rating: newRating as any } : s))
        );
        setFeedback({ type: "success", message: data.message });
      } else {
        setFeedback({ type: "error", message: data.message || "Failed to update rating." });
      }
    } catch (err: any) {
      setFeedback({ type: "error", message: err.message || "Network error" });
    }
    setTimeout(() => setFeedback(null), 4000);
  };

  // 3. STORY MODERATION: PUBLICATION TOGGLE (HIDE/UNPUBLISH)
  const handleToggleStoryStatus = async (slug: string, currentStatus: string) => {
    const nextStatus = currentStatus === "DRAFT" ? "ONGOING" : "DRAFT";
    try {
      const res = await fetch("/api/admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "UPDATE_STORY_STATUS",
          storySlug: slug,
          status: nextStatus,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setStories((prev) =>
          prev.map((s) => (s.slug === slug ? { ...s, status: nextStatus as any } : s))
        );
        setFeedback({ type: "success", message: data.message });
      } else {
        setFeedback({ type: "error", message: data.message });
      }
    } catch (err: any) {
      setFeedback({ type: "error", message: err.message });
    }
    setTimeout(() => setFeedback(null), 4000);
  };

  // 3.5 OFFICIAL ENFORCEMENT & NOTICE DISPATCH HANDLERS
  const openEnforcementModal = (
    story: any,
    actionType: "UNPUBLISH" | "RATING_CHANGE" | "POLICY_WARNING",
    targetRating?: string
  ) => {
    let defaultPolicy = "FicForge TOS §3.1 — Inaccurate / Misleading Age Rating";
    let defaultReason = "";

    if (actionType === "UNPUBLISH") {
      defaultPolicy = "FicForge Community Guidelines §2.4 — Temporary Content Suspension";
      defaultReason = `Your story "${story.title}" has been temporarily unpublished and hidden from public discovery pending safety review. Your original written chapter text remains 100% intact and preserved in your account.`;
    } else if (actionType === "RATING_CHANGE") {
      const r = targetRating || "EXPLICIT";
      defaultPolicy = "FicForge TOS §3.1 — Inaccurate / Misleading Age Rating";
      defaultReason = `Following content inspection and reader reports, the content rating for "${story.title}" has been updated to ${r} to ensure proper safety labeling for mature themes. Chapter prose remains untouched.`;
    } else {
      defaultPolicy = "FicForge Community Guidelines §2.0 — Content Compliance Advisory";
      defaultReason = `An official Trust & Safety policy advisory has been issued regarding "${story.title}". Please review your manuscript and tags to ensure compliance with FicForge publishing standards.`;
    }

    setEnforcementModal({
      isOpen: true,
      storySlug: story.slug,
      storyTitle: story.title,
      authorName: story.author?.name || "Author",
      authorUsername: story.author?.username || "creator",
      actionType,
      targetRating: targetRating || story.rating || "GENERAL",
      policyViolated: defaultPolicy,
      reason: defaultReason,
      isAppealable: true,
      isLoading: false,
    });
  };

  const handleExecuteEnforcement = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!enforcementModal.storySlug) return;

    setEnforcementModal((prev) => ({ ...prev, isLoading: true }));
    try {
      let action = "DISPATCH_OFFICIAL_NOTICE";
      let payload: any = {
        storySlug: enforcementModal.storySlug,
        policyViolated: enforcementModal.policyViolated,
        reason: enforcementModal.reason,
        isAppealable: enforcementModal.isAppealable,
        notifyAuthor: true,
      };

      if (enforcementModal.actionType === "UNPUBLISH") {
        action = "UPDATE_STORY_STATUS";
        payload.action = action;
        payload.status = "DRAFT";
      } else if (enforcementModal.actionType === "RATING_CHANGE") {
        action = "UPDATE_STORY_RATING";
        payload.action = action;
        payload.rating = enforcementModal.targetRating;
      } else {
        payload.action = "DISPATCH_OFFICIAL_NOTICE";
        payload.actionTaken = "Official Policy Warning & Remediation Notice";
        payload.title = `Official Trust & Safety Notice: "${enforcementModal.storyTitle}"`;
      }

      const res = await fetch("/api/admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (data.success) {
        if (enforcementModal.actionType === "UNPUBLISH") {
          setStories((prev) =>
            prev.map((s) => (s.slug === enforcementModal.storySlug ? { ...s, status: "DRAFT" as any } : s))
          );
        } else if (enforcementModal.actionType === "RATING_CHANGE") {
          setStories((prev) =>
            prev.map((s) =>
              s.slug === enforcementModal.storySlug ? { ...s, rating: enforcementModal.targetRating as any } : s
            )
          );
        }
        setFeedback({
          type: "success",
          message: `Official policy violation notice dispatched to author (@${enforcementModal.authorUsername}). Enforcement applied.`,
        });
        setEnforcementModal((prev) => ({ ...prev, isOpen: false, isLoading: false }));
      } else {
        setFeedback({ type: "error", message: data.message || "Failed to dispatch official notice." });
        setEnforcementModal((prev) => ({ ...prev, isLoading: false }));
      }
    } catch (err: any) {
      setFeedback({ type: "error", message: err.message || "Network error" });
      setEnforcementModal((prev) => ({ ...prev, isLoading: false }));
    }
    setTimeout(() => setFeedback(null), 5000);
  };

  // 4. DEEP CHAPTER INSPECTION
  const handleInspectStory = async (slug: string) => {
    setInspectLoading(true);
    try {
      const res = await fetch(`/api/admin?tab=chapters&slug=${encodeURIComponent(slug)}`);
      const data = await res.json();
      if (data.success && data.story) {
        setInspectedStory(data.story);
      } else {
        // Fallback to local memory representation if API is unavailable
        const local = stories.find((s) => s.slug === slug);
        setInspectedStory(local || null);
      }
    } catch (err) {
      console.warn("Inspect fetch fallback:", err);
      const local = stories.find((s) => s.slug === slug);
      setInspectedStory(local || null);
    } finally {
      setInspectLoading(false);
    }
  };

  // 4.1 STORY TAG MODERATION HANDLERS (WITHOUT ALTERING PROSE)
  const handleRemoveTag = (category: "warnings" | "general" | "characters" | "pairings", tagToRemove: string) => {
    if (!inspectedStory) return;
    const currentTags = inspectedStory.tags || { warnings: [], pairings: [], characters: [], general: [] };
    const updatedCategory = (currentTags[category] || []).filter((t: string) => t !== tagToRemove);
    const updatedTags = {
      ...currentTags,
      [category]: updatedCategory,
    };
    setInspectedStory({ ...inspectedStory, tags: updatedTags });
  };

  const handleAddTag = (category: "warnings" | "general" | "characters" | "pairings", tagToAdd: string) => {
    if (!inspectedStory || !tagToAdd.trim()) return;
    const clean = tagToAdd.trim();
    const currentTags = inspectedStory.tags || { warnings: [], pairings: [], characters: [], general: [] };
    if ((currentTags[category] || []).includes(clean)) return;
    const updatedTags = {
      ...currentTags,
      [category]: [...(currentTags[category] || []), clean],
    };
    setInspectedStory({ ...inspectedStory, tags: updatedTags });
    setNewTagInput("");
  };

  const handleSaveTags = async () => {
    if (!inspectedStory) return;
    setIsSavingTags(true);
    setTagFeedback(null);
    try {
      const res = await fetch("/api/admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "UPDATE_STORY_TAGS",
          storySlug: inspectedStory.slug,
          tags: inspectedStory.tags || { warnings: [], pairings: [], characters: [], general: [] },
        }),
      });
      const data = await res.json();
      if (data.success) {
        setTagFeedback("Story tags updated in PostgreSQL! Author chapter text remains untouched.");
        setStories((prev) =>
          prev.map((s) => (s.slug === inspectedStory.slug ? { ...s, tags: inspectedStory.tags } : s))
        );
      } else {
        setTagFeedback(`Error: ${data.message || "Failed to update tags"}`);
      }
    } catch (err: any) {
      setTagFeedback(`Error: ${err?.message || "Failed to save tags"}`);
    } finally {
      setIsSavingTags(false);
      setTimeout(() => setTagFeedback(null), 4000);
    }
  };

  // 5. USER ROSTER: UPDATE ROLE (RBAC)
  const handleUpdateUserRole = async (userId: string, newRole: string) => {
    try {
      const res = await fetch("/api/admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "UPDATE_USER_ROLE",
          userId,
          role: newRole,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setUsers((prev) =>
          prev.map((u) => (u.id === userId ? { ...u, role: newRole } : u))
        );
        setFeedback({ type: "success", message: data.message });
      } else {
        setFeedback({ type: "error", message: data.message });
      }
    } catch (err: any) {
      setFeedback({ type: "error", message: err.message });
    }
    setTimeout(() => setFeedback(null), 4000);
  };

  // 5.1 APPOINT MODERATOR
  const handleAppointModerator = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCandidateId) return;

    try {
      const res = await fetch("/api/admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "UPDATE_USER_ROLE",
          userId: selectedCandidateId,
          role: "MODERATOR",
        }),
      });
      const data = await res.json();
      if (data.success) {
        setUsers((prev) =>
          prev.map((u) => (u.id === selectedCandidateId ? { ...u, role: "MODERATOR" } : u))
        );
        setSelectedCandidateId("");
        setFeedback({ type: "success", message: data.message || "User successfully appointed as Platform Moderator." });
      } else {
        setFeedback({ type: "error", message: data.message });
      }
    } catch (err: any) {
      setFeedback({ type: "error", message: err.message });
    }
    setTimeout(() => setFeedback(null), 4000);
  };

  // 5.2 REVOKE MODERATOR
  const handleRevokeModerator = async (userId: string, userName: string) => {
    if (window.confirm(`Revoke moderator privileges from "${userName}" and return them to standard User?`)) {
      try {
        const res = await fetch("/api/admin", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "UPDATE_USER_ROLE",
            userId,
            role: "USER",
          }),
        });
        const data = await res.json();
        if (data.success) {
          setUsers((prev) =>
            prev.map((u) => (u.id === userId ? { ...u, role: "USER" } : u))
          );
          setFeedback({ type: "success", message: `Moderator privileges revoked for ${userName}.` });
        } else {
          setFeedback({ type: "error", message: data.message });
        }
      } catch (err: any) {
        setFeedback({ type: "error", message: err.message });
      }
      setTimeout(() => setFeedback(null), 4000);
    }
  };

  // 6. USER ROSTER: TOGGLE VERIFIED
  const handleToggleUserVerified = async (userId: string, current: boolean) => {
    try {
      const res = await fetch("/api/admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "TOGGLE_USER_VERIFIED",
          userId,
          isVerified: !current,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setUsers((prev) =>
          prev.map((u) => (u.id === userId ? { ...u, isVerified: !current } : u))
        );
        setFeedback({ type: "success", message: data.message });
      }
    } catch (err: any) {
      setFeedback({ type: "error", message: err.message });
    }
    setTimeout(() => setFeedback(null), 4000);
  };

  // 6c. ADMIN: UPDATE / CANCEL USER SUBSCRIPTION
  const handleUpdateUserMembership = async (
    userId: string,
    username: string,
    membershipTier: string,
    membershipAction: "SET_TIER" | "CANCEL"
  ) => {
    const confirmMsg =
      membershipAction === "CANCEL" || membershipTier === "FREE"
        ? `Cancel active subscription for @${username} and set to FREE? (Existing Sparks remain preserved)`
        : `Change @${username}'s subscription tier to ${membershipTier}?`;
    if (!window.confirm(confirmMsg)) return;

    try {
      const res = await fetch("/api/admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "UPDATE_USER_MEMBERSHIP",
          userId,
          membershipTier,
          membershipAction,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setUsers((prev) =>
          prev.map((u) =>
            u.id === userId
              ? {
                  ...u,
                  membershipTier: data.membershipTier,
                  membershipStatus: data.membershipStatus,
                  membershipPeriodEnd: data.membershipPeriodEnd,
                }
              : u
          )
        );
        setFeedback({ type: "success", message: data.message });
      } else {
        setFeedback({ type: "error", message: data.message || "Failed to update subscription." });
      }
    } catch (err: any) {
      setFeedback({ type: "error", message: err.message });
    }
    setTimeout(() => setFeedback(null), 4000);
  };

  // 7. SPOTLIGHT: STAFF MANUAL PIN
  const handleStaffPinSpotlight = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pinStorySlug) return;

    try {
      const res = await fetch("/api/admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "PIN_SPOTLIGHT",
          storySlug: pinStorySlug,
          pinDays: pinDurationDays,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setFeedback({ type: "success", message: data.message });
        setPinModalOpen(false);
        setPinStorySlug("");
        fetchAdminData();
      } else {
        setFeedback({ type: "error", message: data.message });
      }
    } catch (err: any) {
      setFeedback({ type: "error", message: err.message });
    }
    setTimeout(() => setFeedback(null), 4000);
  };

  // 8. SPOTLIGHT: TERMINATE
  const handleEndCampaignEarly = async (campaignId: string) => {
    if (window.confirm("End this spotlight campaign immediately?")) {
      await endSpotlightCampaign(campaignId);
      const updated = await syncSpotlightsWithServer();
      setCampaigns(updated || getAllSpotlightCampaigns());
      setFeedback({ type: "success", message: "Spotlight campaign terminated." });
      setTimeout(() => setFeedback(null), 3000);
    }
  };

  // 8.1 SPOTLIGHT: APPROVE EXPLICIT CAMPAIGN
  const handleApproveCampaign = async (campaignId: string) => {
    try {
      const res = await fetch("/api/spotlight", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "approve", campaignId }),
      });
      const data = await res.json();
      const updated = await syncSpotlightsWithServer();
      setCampaigns(updated || getAllSpotlightCampaigns());
      setFeedback({ type: "success", message: data.message || "Explicit spotlight approved and now live on homepage!" });
      setTimeout(() => setFeedback(null), 3500);
    } catch {
      setFeedback({ type: "error", message: "Failed to approve campaign." });
    }
  };

  // 8.2 SPOTLIGHT: REJECT EXPLICIT CAMPAIGN
  const handleRejectCampaign = async (campaignId: string) => {
    if (window.confirm("Reject this spotlight request and refund author promo credits?")) {
      try {
        const res = await fetch("/api/spotlight", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "reject", campaignId }),
        });
        const data = await res.json();
        const updated = await syncSpotlightsWithServer();
        setCampaigns(updated || getAllSpotlightCampaigns());
        setFeedback({ type: "success", message: data.message || "Spotlight request rejected. Promo credits refunded." });
        setTimeout(() => setFeedback(null), 3500);
      } catch {
        setFeedback({ type: "error", message: "Failed to reject campaign." });
      }
    }
  };

  // 9. SPOTLIGHT: RESET COOLDOWNS
  const handleResetCooldowns = () => {
    resetTestCooldowns();
    setCampaigns(getAllSpotlightCampaigns());
    setFeedback({ type: "success", message: "Spotlight fair discovery cooldowns reset." });
    setTimeout(() => setFeedback(null), 3000);
  };

  // 10. COMPLIANCE: RESOLVE TICKET
  const handleUpdateTicketStatus = async (ticketId: string, newStatus: ComplianceTicket["status"], notes: string) => {
    try {
      const res = await fetch("/api/admin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "UPDATE_TICKET",
          ticketId,
          ticketStatus: newStatus,
          notes,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setTickets((prev) =>
          prev.map((t) => (t.id === ticketId ? { ...t, status: newStatus, moderatorNotes: notes } : t))
        );
        setFeedback({ type: "success", message: `Ticket ${ticketId} status updated to ${newStatus}.` });
      }
    } catch (err: any) {
      setFeedback({ type: "error", message: err.message });
    }
    setTimeout(() => setFeedback(null), 4000);
  };

  // Auth gate check
  if (!hasCheckedAuth || !currentUser || !isUserAdmin(currentUser)) {
    return (
      <div className="min-h-screen bg-[#030712] flex items-center justify-center text-slate-500">
        <div className="flex flex-col items-center space-y-3">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-red-500 border-t-transparent" />
          <span className="text-xs font-mono tracking-wider text-slate-400">VERIFYING ADMINISTRATIVE ACCESS...</span>
        </div>
      </div>
    );
  }

  // Filtered stories for moderation
  const filteredStories = stories.filter((s) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      s.title.toLowerCase().includes(q) ||
      (s.author?.name || "").toLowerCase().includes(q) ||
      (s.author?.username || "").toLowerCase().includes(q) ||
      (s.fandom || "").toLowerCase().includes(q)
    );
  });

  // Filtered users for roster
  const filteredUsers = users.filter((u) => {
    if (!userSearchQuery.trim()) return true;
    const q = userSearchQuery.toLowerCase();
    return (
      u.name.toLowerCase().includes(q) ||
      u.username.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q)
    );
  });

  const totalWords = stories.reduce((acc, s) => acc + (s.stats?.words || 0), 0);
  const totalChapters = stories.reduce((acc, s) => acc + (s.chapters?.length || 0), 0);
  const activeSpotlightsCount = campaigns.filter((c) => c.status === "ACTIVE" && Date.now() < c.endTimestamp).length;
  const pendingApprovalsCount = campaigns.filter((c) => c.status === "PENDING_APPROVAL").length;

  return (
    <div className="min-h-screen bg-[#030712] text-white flex flex-col lg:flex-row relative">
      
      {/* 1. Mobile Top Header (Screens < lg) */}
      <div className="lg:hidden border-b border-white/10 bg-slate-950/95 px-4 py-3 flex items-center justify-between sticky top-0 z-40 backdrop-blur-md">
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-xl bg-gradient-to-tr from-red-600 to-orange-600 flex items-center justify-center text-white shadow-md shadow-red-950/50">
            <ShieldCheck className="h-4.5 w-4.5" />
          </div>
          <div>
            <div className="text-sm font-black text-white flex items-center gap-1.5">
              FicForge Admin
              <span className="text-[9px] font-mono bg-red-500/20 text-red-300 border border-red-500/40 px-1.5 py-0.2 rounded font-bold">
                {currentUser.role}
              </span>
            </div>
            <div className="text-[10px] text-slate-400 font-mono flex items-center gap-1">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
              Neon DB Online
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setSidebarOpen(!sidebarOpen)}
          className="p-2 rounded-xl border border-white/10 bg-white/5 text-slate-300 hover:text-white cursor-pointer"
          aria-label="Toggle Navigation"
        >
          {sidebarOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Mobile Backdrop Overlay */}
      {sidebarOpen && (
        <div
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 bg-black/70 backdrop-blur-xs z-40 lg:hidden animate-in fade-in duration-200"
        />
      )}

      {/* 2. Left Sidebar Navigation Panel */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-72 bg-[#060B15] border-r border-white/10 flex flex-col justify-between transition-transform duration-300 ease-in-out lg:static lg:translate-x-0 shrink-0 h-screen lg:sticky lg:top-0 overflow-y-auto no-scrollbar ${
          sidebarOpen ? "translate-x-0 shadow-2xl" : "-translate-x-full"
        }`}
      >
        <div className="flex flex-col">
          {/* Sidebar Brand Header */}
          <div className="p-5 border-b border-white/10">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="h-10 w-10 rounded-2xl bg-gradient-to-tr from-red-600 via-orange-600 to-amber-600 flex items-center justify-center text-white shadow-lg shadow-red-950/60 ring-1 ring-white/20">
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <div>
                  <h1 className="text-base font-black tracking-tight text-white leading-tight">
                    FicForge Admin
                  </h1>
                  <span className="text-[10px] font-mono text-slate-400 font-bold block uppercase tracking-wider">
                    Governance Suite v4.6
                  </span>
                </div>
              </div>

              {/* Close Button on Mobile */}
              <button
                type="button"
                onClick={() => setSidebarOpen(false)}
                className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/5 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Neon PostgreSQL Live Indicator */}
            <div className="mt-4 rounded-xl border border-emerald-500/30 bg-emerald-950/20 px-3 py-2 flex items-center justify-between text-xs">
              <div className="flex items-center gap-2">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
                </span>
                <span className="font-mono text-[11px] font-bold text-emerald-300">Neon PostgreSQL</span>
              </div>
              <span className="font-mono text-[10px] text-emerald-400 font-bold">
                {telemetry?.latencyMs ? `${telemetry.latencyMs}ms` : "100% ONLINE"}
              </span>
            </div>
          </div>

          {/* Navigation Links Grouped by Category */}
          <nav className="p-3.5 space-y-6">
            
            {/* GROUP 1: CORE GOVERNANCE */}
            <div>
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 px-3 block mb-1.5">
                Core Governance
              </span>
              <div className="space-y-1">
                <button
                  type="button"
                  onClick={() => { setActiveTab("overview"); setSidebarOpen(false); }}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    activeTab === "overview"
                      ? "bg-red-600 text-white shadow-lg shadow-red-950/50"
                      : "text-slate-400 hover:text-white hover:bg-white/5"
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Activity className="h-4 w-4 shrink-0" />
                    <span>4.1 System Overview</span>
                  </div>
                  <ChevronRight className={`h-3 w-3 ${activeTab === "overview" ? "text-white" : "text-slate-600"}`} />
                </button>

                <button
                  type="button"
                  onClick={() => { setActiveTab("stories"); setSidebarOpen(false); }}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    activeTab === "stories"
                      ? "bg-red-600 text-white shadow-lg shadow-red-950/50"
                      : "text-slate-400 hover:text-white hover:bg-white/5"
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <BookOpen className="h-4 w-4 shrink-0" />
                    <span>4.2 Story Moderation</span>
                  </div>
                  <span className={`text-[10px] font-mono px-2 py-0.5 rounded-full font-bold ${
                    activeTab === "stories" ? "bg-white/20 text-white" : "bg-white/10 text-slate-300"
                  }`}>
                    {stories.length}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => { setActiveTab("users"); setSidebarOpen(false); }}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    activeTab === "users"
                      ? "bg-red-600 text-white shadow-lg shadow-red-950/50"
                      : "text-slate-400 hover:text-white hover:bg-white/5"
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Users className="h-4 w-4 shrink-0" />
                    <span>4.3 User Directory</span>
                  </div>
                  <span className={`text-[10px] font-mono px-2 py-0.5 rounded-full font-bold ${
                    activeTab === "users" ? "bg-white/20 text-white" : "bg-white/10 text-slate-300"
                  }`}>
                    {users.length || 3}
                  </span>
                </button>
              </div>
            </div>

            {/* GROUP 2: COMMUNITY & OPERATIONS */}
            <div>
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 px-3 block mb-1.5">
                Community & Operations
              </span>
              <div className="space-y-1">
                <button
                  type="button"
                  onClick={() => { setActiveTab("spotlights"); setSidebarOpen(false); }}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    activeTab === "spotlights"
                      ? "bg-red-600 text-white shadow-lg shadow-red-950/50"
                      : "text-slate-400 hover:text-white hover:bg-white/5"
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Sparkles className="h-4 w-4 shrink-0" />
                    <span>4.4 Spotlight Command</span>
                  </div>
                  <span className={`text-[10px] font-mono px-2 py-0.5 rounded-full font-bold ${
                    activeTab === "spotlights"
                      ? "bg-white/20 text-white"
                      : pendingApprovalsCount > 0
                      ? "bg-rose-500/20 text-rose-300 border border-rose-500/40"
                      : "bg-amber-500/20 text-amber-300"
                  }`}>
                    {pendingApprovalsCount > 0 ? `${pendingApprovalsCount} Queued` : `${activeSpotlightsCount} Live`}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => { setActiveTab("compliance"); setSidebarOpen(false); }}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    activeTab === "compliance"
                      ? "bg-red-600 text-white shadow-lg shadow-red-950/50"
                      : "text-slate-400 hover:text-white hover:bg-white/5"
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <ShieldCheck className="h-4 w-4 shrink-0" />
                    <span>4.5 DMCA Safe Harbor</span>
                  </div>
                  <span className={`text-[10px] font-mono px-2 py-0.5 rounded-full font-bold ${
                    activeTab === "compliance" ? "bg-white/20 text-white" : "bg-purple-500/20 text-purple-300"
                  }`}>
                    {tickets.length || 2}
                  </span>
                </button>

                {/* 4.6 Financial Audit Desk (SUPER_ADMIN Only) */}
                {currentUser?.role === "SUPER_ADMIN" && (
                  <button
                    type="button"
                    onClick={() => { setActiveTab("finance"); setSidebarOpen(false); }}
                    className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                      activeTab === "finance"
                        ? "bg-red-600 text-white shadow-lg shadow-red-950/50"
                        : "text-slate-400 hover:text-white hover:bg-white/5"
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <DollarSign className="h-4 w-4 shrink-0" />
                      <span>4.6 Financial Audit Desk</span>
                    </div>
                    <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded-md ${
                      activeTab === "finance" ? "bg-red-700/60 text-white" : "text-emerald-400 font-bold"
                    }`}>
                      82/18 Split
                    </span>
                  </button>
                )}

                {/* 4.7 Staff & Moderators (SUPER_ADMIN Only) */}
                {currentUser?.role === "SUPER_ADMIN" && (
                  <button
                    type="button"
                    onClick={() => { setActiveTab("moderators"); setSidebarOpen(false); }}
                    className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                      activeTab === "moderators"
                        ? "bg-red-600 text-white shadow-lg shadow-red-950/50"
                        : "text-slate-400 hover:text-white hover:bg-white/5"
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <UserCheck className="h-4 w-4 shrink-0" />
                      <span>4.7 Staff & Moderators</span>
                    </div>
                    <span className={`text-[10px] font-mono px-2 py-0.5 rounded-full font-bold ${
                      activeTab === "moderators" ? "bg-white/20 text-white" : "bg-indigo-500/20 text-indigo-300"
                    }`}>
                      {users.filter((u) => u.role === "MODERATOR" || u.role === "SUPER_ADMIN").length} Staff
                    </span>
                  </button>
                )}

                {/* 4.8 Staff Audit Log (Immutable Tamper-Proof Audit Trail) */}
                <button
                  type="button"
                  onClick={() => { setActiveTab("audit"); setSidebarOpen(false); fetchAuditLogs(); }}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    activeTab === "audit"
                      ? "bg-red-600 text-white shadow-lg shadow-red-950/50"
                      : "text-slate-400 hover:text-white hover:bg-white/5"
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <History className="h-4 w-4 shrink-0" />
                    <span>4.8 Staff Audit Log</span>
                  </div>
                  <span className={`text-[10px] font-mono px-2 py-0.5 rounded-full font-bold ${
                    activeTab === "audit" ? "bg-white/20 text-white" : "bg-emerald-500/20 text-emerald-300"
                  }`}>
                    {totalAuditLogsCount || auditLogs.length} Logs
                  </span>
                </button>

                {/* 4.9 Chapter Comment Moderation Queue */}
                <button
                  type="button"
                  onClick={() => { setActiveTab("comments"); setSidebarOpen(false); fetchCommentsQueue(); }}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    activeTab === "comments"
                      ? "bg-red-600 text-white shadow-lg shadow-red-950/50"
                      : "text-slate-400 hover:text-white hover:bg-white/5"
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <MessageSquare className="h-4 w-4 shrink-0" />
                    <span>4.9 Comment Queue</span>
                  </div>
                  <span className={`text-[10px] font-mono px-2 py-0.5 rounded-full font-bold ${
                    activeTab === "comments"
                      ? "bg-white/20 text-white"
                      : commentCounts.flagged > 0
                      ? "bg-rose-500/20 text-rose-300 border border-rose-500/30"
                      : "bg-purple-500/20 text-purple-300"
                  }`}>
                    {commentCounts.flagged > 0 ? `${commentCounts.flagged} Flagged` : `${commentCounts.total || commentsQueue.length} Logs`}
                  </span>
                </button>

                {/* 4.10 Support Tickets Desk (Admins & Moderators) */}
                <button
                  type="button"
                  onClick={() => { setActiveTab("tickets"); setSidebarOpen(false); fetchSupportTickets(); }}
                  className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                    activeTab === "tickets"
                      ? "bg-red-600 text-white shadow-lg shadow-red-950/50"
                      : "text-slate-400 hover:text-white hover:bg-white/5"
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Mail className="h-4 w-4 shrink-0" />
                    <span>4.10 Support Tickets</span>
                  </div>
                  <span className={`text-[10px] font-mono px-2 py-0.5 rounded-full font-bold ${
                    activeTab === "tickets" ? "bg-white/20 text-white" : "bg-amber-500/20 text-amber-300"
                  }`}>
                    {supportTickets.filter((t) => t.status === "OPEN").length} Open
                  </span>
                </button>
              </div>
            </div>

            {/* GROUP 3: SHORTCUTS & ACTIONS */}
            <div>
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 px-3 block mb-1.5">
                Staff Quick Actions
              </span>
              <div className="space-y-1">
                <button
                  type="button"
                  onClick={() => { setPinModalOpen(true); setSidebarOpen(false); }}
                  className="w-full flex items-center gap-2.5 px-3.5 py-2 rounded-xl text-xs font-bold text-orange-300 hover:bg-orange-500/10 border border-orange-500/20 transition-all cursor-pointer"
                >
                  <Pin className="h-3.5 w-3.5 text-orange-400 shrink-0" />
                  <span>Staff Manual Pin</span>
                </button>

                <button
                  type="button"
                  onClick={handleResetCooldowns}
                  className="w-full flex items-center gap-2.5 px-3.5 py-2 rounded-xl text-xs font-bold text-slate-400 hover:text-white hover:bg-white/5 border border-white/5 transition-all cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                  <span>Reset Cooldowns</span>
                </button>
              </div>
            </div>

          </nav>
        </div>

        {/* Sidebar Footer: Admin Profile & Logout */}
        <div className="p-4 border-t border-white/10 space-y-3 bg-[#040810]">
          <div className="flex items-center gap-3 p-2.5 rounded-xl bg-white/5 border border-white/10">
            <div className="h-9 w-9 rounded-full bg-gradient-to-tr from-red-500 to-amber-500 flex items-center justify-center font-black text-sm text-white shrink-0 overflow-hidden">
              {currentUser.avatarUrl ? (
                <img src={currentUser.avatarUrl} alt={currentUser.name} className="h-full w-full object-cover" />
              ) : (
                <span>A</span>
              )}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-black text-white truncate block">
                  {currentUser.name || "Valerius Frost"}
                </span>
                <span className="text-[9px] font-mono font-bold bg-red-500/30 text-red-300 px-1.5 py-0.2 rounded shrink-0">
                  ADMIN
                </span>
              </div>
              <span className="text-[10px] text-slate-400 truncate block font-mono">
                {currentUser.email || "admin@ficforge.org"}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <Link
              href="/"
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/5 py-2 text-xs font-bold text-slate-300 hover:text-white hover:bg-white/10 transition-all text-center"
            >
              <ExternalLink className="h-3.5 w-3.5" /> Public Site
            </Link>

            <button
              type="button"
              onClick={handleAdminLogout}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-red-500/30 bg-red-500/10 py-2 text-xs font-bold text-red-300 hover:bg-red-500/20 transition-all cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" /> Exit
            </button>
          </div>
        </div>
      </aside>

      {/* 3. Main Workspace Area */}
      <div className="flex-1 min-w-0 flex flex-col min-h-screen">
        
        {/* Workspace Sticky Topbar (Desktop) */}
        <header className="border-b border-white/10 bg-slate-950/80 backdrop-blur-md sticky top-0 z-30 px-6 py-4 hidden lg:flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2 text-xs text-slate-400 font-mono">
              <span>FicForge Governance</span>
              <ChevronRight className="h-3 w-3 text-slate-600" />
              <span className="text-white font-bold uppercase tracking-wider">
                {activeTab === "overview" && "4.1 System Overview & Telemetry"}
                {activeTab === "stories" && "4.2 Content Moderation"}
                {activeTab === "users" && "4.3 User Directory"}
                {activeTab === "spotlights" && "4.4 Spotlight Command Center"}
                {activeTab === "compliance" && "4.5 DMCA Safe Harbor"}
                {activeTab === "finance" && "4.6 Financial Audit Desk"}
                {activeTab === "moderators" && "4.7 Staff & Moderation Governance"}
                {activeTab === "audit" && "4.8 Immutable Staff Audit Trail"}
                {activeTab === "comments" && "4.9 Chapter Comment Moderation Queue"}
                {activeTab === "tickets" && "4.10 User Support Helpdesk"}
              </span>
            </div>
            <h2 className="text-xl font-black text-white tracking-tight mt-0.5">
              {activeTab === "overview" && "Executive Telemetry & Infrastructure Control"}
              {activeTab === "stories" && "Published Manuscripts & Moderation Audit"}
              {activeTab === "users" && "Universal User Roster & Directory"}
              {activeTab === "spotlights" && "Creator Spotlight Promotions Command"}
              {activeTab === "compliance" && "DMCA Safe Harbor & Dispute Clearinghouse"}
              {activeTab === "finance" && "Financial Audit Desk & Platform Splits"}
              {activeTab === "moderators" && "Staff Team & Appointed Platform Moderators"}
              {activeTab === "audit" && "Tamper-Proof Governance Log & Administrative History"}
              {activeTab === "comments" && "Chapter Discussion Stream & Community Standards Enforcement"}
              {activeTab === "tickets" && "User Support Queries & Staff Ticketing Desk"}
            </h2>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={fetchAdminData}
              disabled={isLoading}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3.5 py-2 text-xs font-bold text-slate-300 hover:text-white hover:bg-white/10 transition-all cursor-pointer"
              title="Refresh All Database Records"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? "animate-spin text-orange-400" : ""}`} />
              Sync DB
            </button>

            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-slate-900/80 px-3.5 py-2 text-xs font-bold text-slate-300 hover:text-white hover:border-white/20 transition-all"
            >
              <ExternalLink className="h-3.5 w-3.5" /> Public Site
            </Link>

            <button
              type="button"
              onClick={handleAdminLogout}
              className="inline-flex items-center gap-1.5 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2 text-xs font-bold text-red-300 hover:bg-red-500/20 transition-all cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" /> Exit
            </button>
          </div>
        </header>

        {/* Scrollable Main Content Body */}
        <main className="p-4 sm:p-6 lg:p-8 space-y-8 flex-1">
          
          {/* Toast Feedback Notification */}
          {feedback && (
            <div
              className={`p-4 rounded-2xl border text-sm font-bold flex items-center justify-between shadow-xl animate-in fade-in duration-150 ${
                feedback.type === "success"
                  ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-300"
                  : "bg-red-500/15 border-red-500/40 text-red-300"
              }`}
            >
              <span>{feedback.message}</span>
              <button
                onClick={() => setFeedback(null)}
                className="text-xs uppercase tracking-wider underline hover:opacity-80 cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Global Operational Metrics Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3.5">
            <div className="rounded-2xl border border-white/10 bg-slate-900/80 p-4">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Total Stories</span>
                <BookOpen className="h-4 w-4 text-indigo-400" />
              </div>
              <p className="text-2xl font-black text-white mt-1.5">{stories.length}</p>
              <span className="text-[10px] text-emerald-400 font-mono mt-0.5 inline-block">
                ● Neon Database Synced
              </span>
            </div>

            <div className="rounded-2xl border border-white/10 bg-slate-900/80 p-4">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Total Chapters</span>
                <FileText className="h-4 w-4 text-purple-400" />
              </div>
              <p className="text-2xl font-black text-white mt-1.5">{totalChapters}</p>
              <span className="text-[10px] text-slate-400 font-mono mt-0.5 inline-block">
                Manuscripts published
              </span>
            </div>

            <div className="rounded-2xl border border-white/10 bg-slate-900/80 p-4">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Registered Users</span>
                <Users className="h-4 w-4 text-emerald-400" />
              </div>
              <p className="text-2xl font-black text-white mt-1.5">{users.length || 3}</p>
              <span className="text-[10px] text-emerald-400 font-mono mt-0.5 inline-block">
                Universal Consumer Roster
              </span>
            </div>

            <div className="rounded-2xl border border-white/10 bg-slate-900/80 p-4">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Word Volume</span>
                <Database className="h-4 w-4 text-amber-400" />
              </div>
              <p className="text-2xl font-black text-white mt-1.5">{totalWords.toLocaleString()}</p>
              <span className="text-[10px] text-amber-400 font-mono mt-0.5 inline-block">
                Active story text
              </span>
            </div>

            <div className="rounded-2xl border border-white/10 bg-slate-900/80 p-4 col-span-2 sm:col-span-1">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Live Spotlights</span>
                <Sparkles className="h-4 w-4 text-orange-400" />
              </div>
              <p className="text-2xl font-black text-white mt-1.5">{activeSpotlightsCount}</p>
              <span className="text-[10px] text-orange-400 font-mono mt-0.5 inline-block">
                2 credits / day rule active
              </span>
            </div>
          </div>

        {/* ========================================================= */}
        {/* TAB 1: 4.1 SYSTEM OVERVIEW & TELEMETRY                    */}
        {/* ========================================================= */}
        {!hasLoadedAdminData ? (
          <div className="rounded-2xl border border-white/10 bg-slate-900/60 p-12 text-center space-y-3">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-red-500 border-t-transparent mx-auto" />
            <p className="text-sm font-bold text-white">Syncing Live Platform Telemetry...</p>
            <p className="text-xs text-slate-400">
              Loading authoritative stories, users, moderation queues, and financial ledger from Neon PostgreSQL.
            </p>
          </div>
        ) : (
        <>
        {activeTab === "overview" && (
          <div className="space-y-6">
            {pendingApprovalsCount > 0 && (
              <div className="rounded-2xl border border-rose-500/50 bg-gradient-to-r from-rose-950/70 via-slate-900 to-rose-950/40 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xl">
                <div className="flex items-center gap-3.5">
                  <div className="h-10 w-10 rounded-xl bg-rose-500/20 border border-rose-500/40 flex items-center justify-center text-rose-400 shrink-0 animate-pulse">
                    <AlertTriangle className="h-5 w-5" />
                  </div>
                  <div>
                    <h4 className="text-sm font-black text-white flex items-center gap-2">
                      Explicit (18+) Spotlight Moderation Required
                      <span className="text-[10px] font-mono font-bold bg-rose-500 text-white px-2 py-0.5 rounded-full">
                        {pendingApprovalsCount} {pendingApprovalsCount === 1 ? "Story" : "Stories"} Waiting
                      </span>
                    </h4>
                    <p className="text-xs text-slate-300 mt-0.5">
                      Explicit stories are blocked from the homepage discovery rotation until verified and approved by staff.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab("spotlights")}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-xs font-black text-white shadow-lg shadow-rose-950/50 transition-all cursor-pointer shrink-0"
                >
                  <span>Open Moderation Queue</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            )}



            {/* Quick Action Matrix */}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
              <button
                type="button"
                onClick={() => setActiveTab("stories")}
                className="p-5 rounded-2xl border border-white/10 bg-slate-900/60 hover:bg-slate-900 hover:border-red-500/40 text-left transition-all group cursor-pointer"
              >
                <BookOpen className="h-5 w-5 text-indigo-400 group-hover:scale-110 transition-transform mb-2" />
                <strong className="text-sm font-bold text-white block">Moderate Stories</strong>
                <span className="text-xs text-slate-400">Inspect chapters, change ratings, or unpublish stories.</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("users")}
                className="p-5 rounded-2xl border border-white/10 bg-slate-900/60 hover:bg-slate-900 hover:border-red-500/40 text-left transition-all group cursor-pointer"
              >
                <Users className="h-5 w-5 text-emerald-400 group-hover:scale-110 transition-transform mb-2" />
                <strong className="text-sm font-bold text-white block">Manage User Roles</strong>
                <span className="text-xs text-slate-400">Elevate to Moderator / Admin or adjust verification status.</span>
              </button>

              <button
                type="button"
                onClick={() => setPinModalOpen(true)}
                className="p-5 rounded-2xl border border-white/10 bg-slate-900/60 hover:bg-slate-900 hover:border-red-500/40 text-left transition-all group cursor-pointer"
              >
                <Pin className="h-5 w-5 text-orange-400 group-hover:scale-110 transition-transform mb-2" />
                <strong className="text-sm font-bold text-white block">Staff Manual Pin</strong>
                <span className="text-xs text-slate-400">Feature any story on homepage spotlight without credit deductions.</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("compliance")}
                className="p-5 rounded-2xl border border-white/10 bg-slate-900/60 hover:bg-slate-900 hover:border-red-500/40 text-left transition-all group cursor-pointer"
              >
                <ShieldCheck className="h-5 w-5 text-red-400 group-hover:scale-110 transition-transform mb-2" />
                <strong className="text-sm font-bold text-white block">DMCA & Appeals</strong>
                <span className="text-xs text-slate-400">Review copyright takedown claims and author appeal hearings.</span>
              </button>
            </div>

            {/* Visual Analytics & Governance Trajectory Charts */}
            <AdminOverviewCharts
              stories={stories}
              users={users as any}
              campaigns={campaigns}
              telemetry={telemetry}
            />
          </div>
        )}

        {/* ========================================================= */}
        {/* TAB 2: 4.2 CONTENT MODERATION & DEEP CHAPTER INSPECTION   */}
        {/* ========================================================= */}
        {activeTab === "stories" && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-black text-white">Master Story Catalog & Editorial Controls</h2>
                <p className="text-xs text-slate-400">
                  Search, review chapters, escalate content ratings, unpublish/hide, or permanently delete violating works.
                </p>
              </div>

              <div className="relative w-full sm:w-80">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-500" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter by title, author, fandom..."
                  className="w-full h-10 rounded-xl border border-white/10 bg-slate-900/80 pl-9 pr-3 text-xs text-white placeholder-slate-500 outline-none focus:border-red-500 transition-all"
                />
              </div>
            </div>

            <div className="rounded-2xl border border-white/10 bg-slate-900/80 overflow-hidden shadow-2xl">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-white/10 text-[11px] font-black uppercase tracking-wider text-slate-400 bg-slate-950/60">
                      <th className="py-3 px-4">Story & Author</th>
                      <th className="py-3 px-4">Classification</th>
                      <th className="py-3 px-4">Rating (Escalate)</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">Chapters</th>
                      <th className="py-3 px-4">Words</th>
                      <th className="py-3 px-4 text-right">Admin Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5 text-xs">
                    {filteredStories.map((story) => (
                      <tr key={story.id || story.slug} className="hover:bg-white/5 transition-colors">
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-3">
                            <img
                              src={story.coverImageUrl}
                              alt={story.title}
                              className="h-12 w-9 rounded-lg object-cover border border-white/10 shrink-0"
                            />
                            <div>
                              <strong className="text-sm font-bold text-white block">{story.title}</strong>
                              <span className="text-[11px] text-slate-400">
                                by {story.author.name} (@{story.author.username})
                              </span>
                            </div>
                          </div>
                        </td>

                        <td className="py-3.5 px-4">
                          {story.classification === "FANFICTION" ? (
                            <span className="inline-block rounded-md bg-emerald-500/10 border border-emerald-500/30 px-2 py-0.5 text-[10px] font-bold text-emerald-400">
                              Free Fanfiction
                            </span>
                          ) : (
                            <span className="inline-block rounded-md bg-purple-500/10 border border-purple-500/30 px-2 py-0.5 text-[10px] font-bold text-purple-300">
                              Original Webnovel
                            </span>
                          )}
                        </td>

                        {/* Rating Escalation Dropdown */}
                        <td className="py-3.5 px-4">
                          <select
                            value={story.rating}
                            onChange={(e) => {
                              const nextVal = e.target.value;
                              if (nextVal !== story.rating && (nextVal === "MATURE" || nextVal === "EXPLICIT")) {
                                openEnforcementModal(story, "RATING_CHANGE", nextVal);
                              } else {
                                handleUpdateRating(story.slug, nextVal);
                              }
                            }}
                            style={{ colorScheme: "dark" }}
                            className={`h-7 rounded-lg border text-[11px] font-bold px-2 outline-none cursor-pointer transition-all ${
                              story.rating === "EXPLICIT"
                                ? "border-red-500/40 text-red-400 bg-red-950/30"
                                : story.rating === "MATURE"
                                ? "border-amber-500/40 text-amber-300 bg-amber-950/30"
                                : "border-white/15 text-slate-300 bg-slate-900/90 hover:border-white/30"
                            }`}
                          >
                            <option value="GENERAL" className="bg-[#0A1020] text-slate-200">General</option>
                            <option value="TEEN" className="bg-[#0A1020] text-slate-200">Teen</option>
                            <option value="MATURE" className="bg-[#0A1020] text-amber-300">Mature</option>
                            <option value="EXPLICIT" className="bg-[#0A1020] text-red-300">Explicit 18+</option>
                          </select>
                        </td>

                        {/* Publication Status Toggle */}
                        <td className="py-3.5 px-4">
                          <button
                            type="button"
                            onClick={() => {
                              if (story.status !== "DRAFT") {
                                openEnforcementModal(story, "UNPUBLISH");
                              } else {
                                handleToggleStoryStatus(story.slug, story.status);
                              }
                            }}
                            className={`px-2.5 py-1 rounded-xl text-[10px] font-black uppercase tracking-wider border cursor-pointer transition-all inline-flex items-center gap-1.5 ${
                              story.status === "DRAFT"
                                ? "bg-amber-500/15 border-amber-500/40 text-amber-300 hover:bg-amber-500/25"
                                : "bg-emerald-500/15 border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/25"
                            }`}
                            title={story.status === "DRAFT" ? "Click to Publish / Restore to Public" : "Click to Temporarily Hide / Unpublish Story"}
                          >
                            <span className={`h-1.5 w-1.5 rounded-full ${story.status === "DRAFT" ? "bg-amber-400" : "bg-emerald-400"}`} />
                            <span>{story.status === "DRAFT" ? "Hidden / Draft" : "Live Published"}</span>
                          </button>
                        </td>

                        <td className="py-3.5 px-4 font-mono">{story.chapters?.length || 0}</td>
                        <td className="py-3.5 px-4 font-mono">{story.stats.words.toLocaleString()}</td>

                        {/* Admin Action Buttons */}
                        <td className="py-3.5 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            {/* Explicit Unpublish / Publish Action Button */}
                            <button
                              type="button"
                              onClick={() => {
                                if (story.status !== "DRAFT") {
                                  openEnforcementModal(story, "UNPUBLISH");
                                } else {
                                  handleToggleStoryStatus(story.slug, story.status);
                                }
                              }}
                              className={`px-2 py-1 rounded-lg border text-[11px] font-bold transition-all cursor-pointer inline-flex items-center gap-1 ${
                                story.status === "DRAFT"
                                  ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20"
                                  : "border-amber-500/40 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20"
                              }`}
                              title={story.status === "DRAFT" ? "Publish Story (Restore to Public)" : "Temporarily Hide / Unpublish Story with Official Author Notice"}
                            >
                              {story.status === "DRAFT" ? (
                                <>
                                  <Eye className="h-3 w-3" />
                                  <span>Publish</span>
                                </>
                              ) : (
                                <>
                                  <EyeOff className="h-3 w-3" />
                                  <span>Unpublish</span>
                                </>
                              )}
                            </button>

                            {/* Dispatch Official Policy Notice Button */}
                            <button
                              type="button"
                              onClick={() => openEnforcementModal(story, "POLICY_WARNING")}
                              className="p-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20 cursor-pointer transition-colors"
                              title="Dispatch Official Policy Violation Notice to Author"
                            >
                              <Mail className="h-3.5 w-3.5" />
                            </button>

                            {/* Inspect Chapters Drawer Button */}
                            <button
                              type="button"
                              onClick={() => handleInspectStory(story.slug)}
                              className="p-1.5 rounded-lg border border-indigo-500/30 bg-indigo-500/10 text-indigo-300 hover:bg-indigo-500/20 cursor-pointer transition-colors"
                              title="Deep Chapter Inspection & Tag Moderation"
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </button>

                            {/* View Live Story Link */}
                            <Link
                              href={`/story/${story.slug}`}
                              target="_blank"
                              className="p-1.5 rounded-lg border border-white/10 text-slate-300 hover:text-white hover:bg-white/10 transition-colors"
                              title="Open Live Story Reader"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                            </Link>

                            {/* Permanent Purge (SUPER_ADMIN ONLY) */}
                            {currentUser?.role === "SUPER_ADMIN" && (
                              <button
                                type="button"
                                onClick={() => handleAdminDeleteStory(story)}
                                className="p-1.5 rounded-lg border border-red-500/30 bg-red-500/10 text-red-400 hover:bg-red-500/20 hover:text-red-300 transition-colors cursor-pointer"
                                title="Super Admin Only: Permanently delete story from PostgreSQL"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* TAB 3: 4.3 USER DIRECTORY & ROSTER                        */}
        {/* ========================================================= */}
        {activeTab === "users" && (
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-black text-white">Universal User Directory</h2>
                <p className="text-xs text-slate-400">
                  Universal User accounts registered in Neon PostgreSQL. Every account can both read and write stories.
                </p>
              </div>

              <div className="relative w-full sm:w-80">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-500" />
                <input
                  type="text"
                  value={userSearchQuery}
                  onChange={(e) => setUserSearchQuery(e.target.value)}
                  placeholder="Filter users by name, handle, email..."
                  className="w-full h-10 rounded-xl border border-white/10 bg-slate-900/80 pl-9 pr-3 text-xs text-white placeholder-slate-500 outline-none focus:border-red-500 transition-all"
                />
              </div>
            </div>

            {/* Staff Governance Quick Link */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl border border-indigo-500/30 bg-indigo-950/20 text-xs">
              <div className="flex items-center gap-2.5 text-indigo-200">
                <UserCheck className="h-4 w-4 text-indigo-400 shrink-0" />
                <span>
                  Staff & Moderator permissions are strictly isolated for security. To appoint or manage moderators, visit the dedicated{" "}
                  <strong className="text-white">Staff & Moderators</strong> console.
                </span>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab("moderators")}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600/30 hover:bg-indigo-600/50 border border-indigo-500/40 text-xs font-bold text-indigo-200 transition-all cursor-pointer self-start sm:self-auto shrink-0"
              >
                <span>Staff & Moderators</span>
                <ArrowRight className="h-3 w-3" />
              </button>
            </div>

            <div className="rounded-2xl border border-white/10 bg-slate-900/80 overflow-hidden shadow-2xl">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-white/10 text-[11px] font-black uppercase tracking-wider text-slate-400 bg-slate-950/60">
                      <th className="py-3 px-4">User</th>
                      <th className="py-3 px-4">Email</th>
                      <th className="py-3 px-4">Role / Account Type</th>
                      <th className="py-3 px-4">Standing / Access</th>
                      <th className="py-3 px-4">Verified</th>
                      <th className="py-3 px-4">Comment Privileges</th>
                      <th className="py-3 px-4">Moderation History</th>
                      <th className="py-3 px-4">Stories Authored</th>
                      <th className="py-3 px-4">Sparks Balance</th>
                      <th className="py-3 px-4">Membership / Plan</th>
                      <th className="py-3 px-4 text-right">Registration</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5 text-xs">
                    {filteredUsers.map((u) => (
                      <tr key={u.id} className="hover:bg-white/5 transition-colors">
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-3">
                            <img
                              src={u.avatarUrl}
                              alt={u.name}
                              className="h-9 w-9 rounded-full object-cover border border-white/15"
                            />
                            <div>
                              <strong className="text-sm font-bold text-white block">{u.name}</strong>
                              <span className="text-[11px] text-slate-400 font-mono">@{u.username}</span>
                            </div>
                          </div>
                        </td>

                        <td className="py-3.5 px-4 font-mono text-slate-300">{u.email}</td>

                        {/* Read-Only Account Role Badge */}
                        <td className="py-3.5 px-4">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider border ${
                              u.role === "SUPER_ADMIN"
                                ? "border-red-500/40 text-red-300 bg-red-950/40"
                                : u.role === "MODERATOR"
                                ? "border-indigo-500/40 text-indigo-300 bg-indigo-950/40"
                                : "border-white/10 text-slate-300 bg-slate-800/80"
                            }`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                u.role === "SUPER_ADMIN"
                                  ? "bg-red-400"
                                  : u.role === "MODERATOR"
                                  ? "bg-indigo-400"
                                  : "bg-emerald-400"
                              }`}
                            />
                            {u.role === "SUPER_ADMIN"
                              ? "Super Admin"
                              : u.role === "MODERATOR"
                              ? "Moderator"
                              : "User (Universal)"}
                          </span>
                        </td>

                        {/* Account Standing / Suspension Status (4.7.3) */}
                        <td className="py-3.5 px-4">
                          {u.isSuspended || (u.suspendedUntil && new Date(u.suspendedUntil) > new Date()) ? (
                            <div className="flex items-center gap-1.5">
                              <span
                                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-red-500/20 text-red-300 border border-red-500/40"
                                title={`Suspended until ${new Date(u.suspendedUntil!).toLocaleString()} — Reason: ${u.suspensionReason || "Community Policy"}`}
                              >
                                <Lock className="h-3 w-3 text-red-400" />
                                <span>Locked ({new Date(u.suspendedUntil!).toLocaleDateString()})</span>
                              </span>
                              <button
                                type="button"
                                onClick={() => handleUnsuspendUser(u.id, u.username)}
                                className="text-[10px] text-red-300 hover:text-white underline cursor-pointer font-bold"
                                title="Lift login lock early"
                              >
                                Lift
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center gap-1.5">
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono text-emerald-400/80 bg-emerald-500/10 border border-emerald-500/20">
                                <CheckCircle2 className="h-2.5 w-2.5" />
                                <span>Active</span>
                              </span>
                              {u.role !== "SUPER_ADMIN" && (
                                <button
                                  type="button"
                                  onClick={() => handleOpenSuspendModal(u)}
                                  className="px-2 py-0.5 rounded text-[10px] font-bold text-slate-400 hover:text-red-300 hover:bg-red-500/10 border border-white/5 hover:border-red-500/30 transition-all cursor-pointer"
                                  title="Suspend account login (24h, 3d, 7d, 30d)"
                                >
                                  Lock
                                </button>
                              )}
                            </div>
                          )}
                        </td>

                        {/* Verified Badge Toggle */}
                        <td className="py-3.5 px-4">
                          <button
                            type="button"
                            onClick={() => handleToggleUserVerified(u.id, u.isVerified)}
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold border cursor-pointer transition-all ${
                              u.isVerified
                                ? "bg-emerald-500/10 border-emerald-500/40 text-emerald-400"
                                : "bg-slate-800 border-white/10 text-slate-400"
                            }`}
                          >
                            {u.isVerified ? "✓ Verified" : "Unverified"}
                          </button>
                        </td>

                        {/* Comment Privileges / Tiered Mute */}
                        <td className="py-3.5 px-4">
                          {u.commentMutedIndefinite ? (
                            <div className="flex items-center gap-1.5">
                              <span
                                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-red-500/20 text-red-300 border border-red-500/40"
                                title={
                                  u.indefiniteMuteApprovedBy
                                    ? `Signed off by Super Admin @${u.indefiniteMuteApprovedBy}`
                                    : "Indefinite Comment Mute"
                                }
                              >
                                <VolumeX className="h-3 w-3 text-red-400" />
                                <span>Indefinite</span>
                              </span>
                              {currentUser?.role === "SUPER_ADMIN" ? (
                                <button
                                  type="button"
                                  onClick={() => handleRevokeIndefiniteMute(u.id, u.username)}
                                  className="text-[10px] text-red-300 hover:text-white underline cursor-pointer font-bold"
                                  title="Revoke indefinite comment restriction (Super Admin)"
                                >
                                  Revoke
                                </button>
                              ) : (
                                <span className="text-[9px] text-slate-500 font-mono" title="Requires Super Admin to revoke">
                                  (Locked)
                                </span>
                              )}
                            </div>
                          ) : u.commentMutedUntil && new Date(u.commentMutedUntil) > new Date() ? (
                            <div className="flex items-center gap-1.5">
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-rose-500/20 text-rose-300 border border-rose-500/30">
                                <VolumeX className="h-3 w-3" />
                                <span>Muted ({new Date(u.commentMutedUntil).toLocaleDateString()})</span>
                              </span>
                              <button
                                type="button"
                                onClick={() => handleUnmuteUser(u.id, u.username)}
                                className="text-[10px] text-slate-400 hover:text-white underline cursor-pointer"
                                title="Lift restriction early"
                              >
                                Lift
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleOpenMuteUserModal(u)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[10px] font-bold border border-white/10 bg-white/5 hover:bg-purple-500/10 hover:border-purple-500/30 hover:text-purple-300 text-slate-400 transition-all cursor-pointer"
                              title="Apply Comment Mute (24h, 3d, 7d, 30d, Indefinite)"
                            >
                              <VolumeX className="h-3 w-3" />
                              <span>Mute</span>
                            </button>
                          )}
                        </td>

                        {/* Moderation History & Community Warnings */}
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-1.5">
                            {(u.warningsCount || 0) > 0 ? (
                              <button
                                type="button"
                                onClick={() => handleOpenModerationHistory(u)}
                                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40 hover:bg-amber-500/30 transition-all cursor-pointer"
                                title="Click to view warning records & moderation timeline"
                              >
                                <AlertTriangle className="h-3 w-3 text-amber-400" />
                                <span>{u.warningsCount} {u.warningsCount === 1 ? "Warning" : "Warnings"}</span>
                              </button>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono text-emerald-400/80 bg-emerald-500/10 border border-emerald-500/20">
                                <CheckCircle2 className="h-2.5 w-2.5" />
                                <span>Clean</span>
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => handleOpenIssueWarning(u)}
                              className="px-2 py-0.5 rounded text-[10px] font-bold text-slate-400 hover:text-amber-300 hover:bg-white/5 border border-white/5 hover:border-amber-500/30 transition-all cursor-pointer"
                              title="Issue Official Community Warning"
                            >
                              + Warn
                            </button>
                          </div>
                        </td>

                        <td className="py-3.5 px-4 font-mono">{u.storyCount}</td>
                        <td className="py-3.5 px-4 font-mono text-amber-300">⚡ {u.sparksBalance}</td>
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-1.5">
                            <select
                              value={u.membershipTier || "FREE"}
                              onChange={(e) => {
                                const next = e.target.value;
                                handleUpdateUserMembership(
                                  u.id,
                                  u.username,
                                  next,
                                  next === "FREE" ? "CANCEL" : "SET_TIER"
                                );
                              }}
                              className="rounded-lg border border-white/15 bg-slate-950 px-2 py-1 text-[11px] font-bold text-indigo-200 outline-none cursor-pointer"
                            >
                              <option value="FREE">FREE</option>
                              <option value="READER">READER ($6.99)</option>
                              <option value="SUPPORTER">SUPPORTER ($10.99)</option>
                              <option value="FORGE_PLUS">FORGE PLUS ($16.99)</option>
                              <option value="FORGE_ELITE">FORGE ELITE ($24.99)</option>
                            </select>
                            {u.membershipTier && u.membershipTier !== "FREE" && u.membershipStatus === "ACTIVE" && (
                              <button
                                type="button"
                                onClick={() => handleUpdateUserMembership(u.id, u.username, "FREE", "CANCEL")}
                                className="px-2 py-1 rounded-lg bg-rose-500/15 border border-rose-500/30 text-[10px] font-bold text-rose-300 hover:bg-rose-500/30 cursor-pointer"
                                title="Cancel active subscription"
                              >
                                Cancel
                              </button>
                            )}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 font-mono text-right text-slate-400">
                          {new Date(u.createdAt).toLocaleDateString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* TAB 4: 4.4 CREATOR SPOTLIGHT COMMAND CENTER               */}
        {/* ========================================================= */}
        {activeTab === "spotlights" && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-black text-white">Creator Spotlight Promotions Center</h2>
                <p className="text-xs text-slate-400">
                  Manage homepage promoted works, enforce 2 credits/day fair discovery limits, or manually pin featured titles.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPinModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-600 px-3.5 py-2 text-xs font-black text-slate-950 shadow-md shadow-orange-950/40 hover:opacity-95 transition-all cursor-pointer"
                >
                  <Pin className="h-3.5 w-3.5" /> Staff Manual Pin
                </button>

                <button
                  type="button"
                  onClick={handleResetCooldowns}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-xs font-bold text-slate-300 hover:text-white transition-all cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Reset Cooldowns
                </button>
              </div>
            </div>

            {/* Explicit Story Approval Moderation Queue */}
            <div className="rounded-2xl border border-rose-500/30 bg-gradient-to-r from-rose-950/30 via-slate-900 to-slate-950 p-6 space-y-4 shadow-xl">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-rose-500/20 pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="h-8 w-8 rounded-xl bg-rose-500/20 border border-rose-500/40 flex items-center justify-center text-rose-400 shrink-0">
                    <AlertTriangle className="h-4 w-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-black text-white flex items-center gap-2">
                      Explicit (18+) Spotlight Moderation Queue
                      <span className="text-[10px] font-mono font-bold bg-rose-500/20 text-rose-300 border border-rose-500/40 px-2 py-0.5 rounded-full">
                        {campaigns.filter((c) => c.status === "PENDING_APPROVAL").length} Pending
                      </span>
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      Stories rated Explicit (18+) are held in escrow and require staff verification before entering public homepage rotation.
                    </p>
                  </div>
                </div>
              </div>

              {campaigns.filter((c) => c.status === "PENDING_APPROVAL").length === 0 ? (
                <div className="text-center py-4 text-xs text-slate-400 flex items-center justify-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                  <span>No pending explicit spotlight requests. All promotions are verified.</span>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                  {campaigns
                    .filter((c) => c.status === "PENDING_APPROVAL")
                    .map((c) => (
                      <div
                        key={c.id}
                        className="rounded-xl border border-rose-500/30 bg-slate-950/80 p-4 space-y-3"
                      >
                        <div className="flex items-start gap-3">
                          <img
                            src={c.coverImageUrl}
                            alt={c.storyTitle}
                            className="h-16 w-12 rounded-lg object-cover border border-white/10 shrink-0"
                          />
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <strong className="text-sm font-bold text-white truncate block">
                                {c.storyTitle}
                              </strong>
                              <span className="text-[9px] font-mono font-black text-rose-400 bg-rose-500/20 border border-rose-500/40 px-1.5 py-0.5 rounded uppercase">
                                EXPLICIT 18+
                              </span>
                            </div>
                            <span className="text-xs text-slate-400 font-mono block mt-0.5">
                              Author: {c.authorName} · {c.creditsSpent || 2} Credits Held
                            </span>
                            <Link
                              href={`/story/${c.storySlug}`}
                              target="_blank"
                              className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-400 hover:text-indigo-300 mt-1"
                            >
                              Inspect Story <ExternalLink className="h-3 w-3" />
                            </Link>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 pt-2 border-t border-white/5">
                          <button
                            type="button"
                            onClick={() => handleApproveCampaign(c.id)}
                            className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-black text-white shadow-md shadow-emerald-950/40 transition-all cursor-pointer"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" /> Approve & Launch
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRejectCampaign(c.id)}
                            className="inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl border border-rose-500/40 bg-rose-500/10 hover:bg-rose-500/20 text-xs font-black text-rose-300 transition-all cursor-pointer"
                          >
                            <X className="h-3.5 w-3.5" /> Reject & Refund
                          </button>
                        </div>
                      </div>
                    ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-white/10 bg-slate-900/80 overflow-hidden shadow-2xl">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-white/10 text-[11px] font-black uppercase tracking-wider text-slate-400 bg-slate-950/60">
                      <th className="py-3 px-4">Story Title</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">Campaign Window / Expiry</th>
                      <th className="py-3 px-4">Credits Consumed</th>
                      <th className="py-3 px-4">Impressions</th>
                      <th className="py-3 px-4">Clicks</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5 text-xs">
                    {campaigns.map((c) => {
                      const now = Date.now();
                      const isActive = c.status === "ACTIVE" && now < c.endTimestamp;
                      const daysLeft = isActive ? Math.max(1, Math.ceil((c.endTimestamp - now) / (24 * 60 * 60 * 1000))) : 0;
                      const isPending = c.status === "PENDING_APPROVAL";
                      const isRejected = c.status === "REJECTED";

                      return (
                        <tr key={c.id} className="hover:bg-white/5 transition-colors">
                          <td className="py-3.5 px-4 font-bold text-white flex items-center gap-2">
                            <span>{c.storyTitle || c.storySlug}</span>
                            {c.isExplicit && (
                              <span className="text-[9px] font-mono font-black text-rose-400 bg-rose-500/15 border border-rose-500/30 px-1 py-0.2 rounded">
                                18+
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-4">
                            {isPending ? (
                              <span className="rounded-full bg-amber-500/15 border border-amber-500/40 px-2.5 py-0.5 text-[10px] font-bold text-amber-300">
                                AWAITING MODERATION
                              </span>
                            ) : isRejected ? (
                              <span className="rounded-full bg-rose-500/15 border border-rose-500/40 px-2.5 py-0.5 text-[10px] font-bold text-rose-300">
                                REJECTED
                              </span>
                            ) : isActive ? (
                              <span className="rounded-full bg-emerald-500/15 border border-emerald-500/40 px-2.5 py-0.5 text-[10px] font-bold text-emerald-300">
                                ACTIVE SPOTLIGHT ({daysLeft}d left)
                              </span>
                            ) : (
                              <span className="rounded-full bg-slate-800 border border-white/10 px-2.5 py-0.5 text-[10px] font-bold text-slate-400">
                                EXPIRED / COMPLETED
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-slate-300 font-mono text-[11px]">
                            {isPending ? (
                              <span className="text-amber-400/90 font-mono">Pending Staff Review</span>
                            ) : c.startDate && c.endDate ? (
                              <span>
                                {c.startDate} → <strong className={isActive ? "text-amber-300" : "text-slate-400"}>{c.endDate}</strong>
                              </span>
                            ) : (
                              <span className="text-slate-500">7-Day Window</span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 font-mono">{c.creditsSpent || 2} Credits</td>
                          <td className="py-3.5 px-4 font-mono">{c.impressions || 0}</td>
                          <td className="py-3.5 px-4 font-mono">{c.clicks || 0}</td>
                          <td className="py-3.5 px-4 text-right">
                            {isPending ? (
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleApproveCampaign(c.id)}
                                  className="px-2 py-1 rounded-lg text-xs font-bold text-emerald-300 bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 transition-colors cursor-pointer"
                                >
                                  Approve
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleRejectCampaign(c.id)}
                                  className="px-2 py-1 rounded-lg text-xs font-bold text-rose-300 bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/40 transition-colors cursor-pointer"
                                >
                                  Reject
                                </button>
                              </div>
                            ) : isActive ? (
                              <button
                                type="button"
                                onClick={() => handleEndCampaignEarly(c.id)}
                                className="px-2.5 py-1 rounded-lg text-xs font-bold text-red-400 hover:bg-red-500/10 border border-red-500/30 transition-colors cursor-pointer"
                              >
                                End Early
                              </button>
                            ) : null}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* TAB 5: 4.5 DMCA SAFE HARBOR & COMPLIANCE CLEARINGHOUSE    */}
        {/* ========================================================= */}
        {activeTab === "compliance" && (
          <div className="space-y-6">
            <div>
              <h2 className="text-xl font-black text-white">DMCA Safe Harbor & Dispute Clearinghouse</h2>
              <p className="text-xs text-slate-400">
                Official intake and review desk for copyright takedown notices and author appeals.
              </p>
            </div>

            {/* Tickets Table */}
            <div className="rounded-2xl border border-white/10 bg-slate-900/80 overflow-hidden shadow-2xl">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-white/10 text-[11px] font-black uppercase tracking-wider text-slate-400 bg-slate-950/60">
                      <th className="py-3 px-4">Ticket ID</th>
                      <th className="py-3 px-4">Claimant / Sender</th>
                      <th className="py-3 px-4">Target Story URL</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4">Moderator Review Notes</th>
                      <th className="py-3 px-4 text-right">Action Resolution</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5 text-xs">
                    {tickets.map((t) => (
                      <tr key={t.id} className="hover:bg-white/5 transition-colors align-top">
                        <td
                          className="py-3.5 px-4 font-mono font-bold text-slate-300 whitespace-nowrap"
                          title={t.id}
                        >
                          #{t.id.slice(-6).toUpperCase()}
                        </td>
                        <td className="py-3.5 px-4 min-w-[160px]">
                          <strong className="text-white block">{t.claimantName}</strong>
                          <span className="text-[11px] text-slate-400 font-mono break-all">{t.claimantEmail}</span>
                        </td>
                        <td className="py-3.5 px-4 min-w-[220px] max-w-[280px]">
                          <a
                            href={t.allegedInfringingUrls}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[11px] font-mono text-indigo-300 hover:text-indigo-200 hover:underline inline-flex items-center gap-1 max-w-full"
                            title={t.allegedInfringingUrls}
                          >
                            <span className="truncate">{t.allegedInfringingUrls}</span>
                            <ExternalLink className="h-3 w-3 shrink-0 text-slate-400" />
                          </a>
                          <span className="text-[10px] text-slate-400 block mt-1 whitespace-pre-line line-clamp-3 break-words">
                            {t.copyrightedWorkDescription}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span className={`inline-block whitespace-nowrap px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider border ${
                            t.status === "OPEN"
                              ? "bg-red-500/10 border-red-500/40 text-red-400"
                              : t.status === "UNDER_REVIEW"
                              ? "bg-amber-500/10 border-amber-500/40 text-amber-300"
                              : t.status === "ACCEPTED_REMOVED"
                              ? "bg-purple-500/10 border-purple-500/40 text-purple-300"
                              : "bg-emerald-500/10 border-emerald-500/40 text-emerald-400"
                          }`}>
                            {t.status.replace(/_/g, " ")}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-[11px] text-slate-300 min-w-[180px] max-w-[240px]">
                          <div className="flex items-start justify-between gap-1.5">
                            <span className="italic break-words">{t.moderatorNotes || "No notes logged yet."}</span>
                            <button
                              type="button"
                              onClick={() => {
                                const newNote = window.prompt("Update internal moderator notes (visible to staff only):", t.moderatorNotes || "");
                                if (newNote !== null) {
                                  handleUpdateTicketStatus(t.id, t.status, newNote);
                                }
                              }}
                              className="p-1 rounded hover:bg-white/10 text-slate-400 hover:text-white cursor-pointer shrink-0"
                              title="Edit internal staff note"
                            >
                              <Pencil className="h-3 w-3" />
                            </button>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-1.5 flex-wrap">
                            {t.status === "OPEN" && (
                              <button
                                type="button"
                                onClick={() => {
                                  const note = window.prompt("Enter review note (or press OK to keep default):", "Staff reviewing alleged text.");
                                  if (note !== null) handleUpdateTicketStatus(t.id, "UNDER_REVIEW", note);
                                }}
                                className="px-2 py-1 rounded-lg text-[10px] font-bold bg-amber-500/10 border border-amber-500/30 text-amber-300 hover:bg-amber-500/20 cursor-pointer"
                              >
                                Review
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                const note = window.prompt("Enter takedown reason note:", "Content removed under statutory DMCA rule.");
                                if (note !== null) handleUpdateTicketStatus(t.id, "ACCEPTED_REMOVED", note);
                              }}
                              className="px-2 py-1 rounded-lg text-[10px] font-bold bg-red-500/10 border border-red-500/30 text-red-300 hover:bg-red-500/20 cursor-pointer"
                            >
                              Takedown
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const note = window.prompt("Enter rejection reason note:", "Claim rejected: Valid original work or parody fair use.");
                                if (note !== null) handleUpdateTicketStatus(t.id, "REJECTED", note);
                              }}
                              className="px-2 py-1 rounded-lg text-[10px] font-bold bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/20 cursor-pointer"
                            >
                              Reject
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Statutory Compliance Guidelines */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-2xl border border-white/10 bg-slate-900/80 p-6 space-y-2">
                <div className="flex items-center gap-2 text-emerald-400 font-bold text-sm">
                  <ShieldCheck className="h-5 w-5" /> 100% Free Fanfiction Safe Harbor
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Fanfiction stories are hard-locked against Fast Pass paywalls and monetization subscriptions. All chapters remain 100% free to read to comply with DMCA non-commercial protections.
                </p>
              </div>

              <div className="rounded-2xl border border-white/10 bg-slate-900/80 p-6 space-y-2">
                <div className="flex items-center gap-2 text-purple-400 font-bold text-sm">
                  <Clock className="h-5 w-5" /> Statutory Counter-Notice Timer
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Under statutory 17 U.S.C. § 512, authors have 10–14 business days to submit a counter-notice before takedowns become permanent. All appeals are logged with immutable audit timestamps.
                </p>
              </div>
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* TAB 6: 4.6 FINANCIAL AUDIT & PAYOUT STAGING               */}
        {/* ========================================================= */}
        {activeTab === "finance" && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-black text-white">Financial Audit &amp; PayPal Payout Approval Desk</h2>
                <p className="text-xs text-slate-400">
                  Live Sparks circulation, PayPal Financial Ledger, 7-day Creator Vault holding buffers, and batched payouts.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-mono font-bold border ${
                    financeData?.paypalConfigured
                      ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                      : "border-amber-500/40 bg-amber-500/15 text-amber-300"
                  }`}
                >
                  PayPal {financeData?.paypalMode === "live" ? "LIVE" : "SANDBOX"}{" "}
                  {financeData?.paypalConfigured ? "CONNECTED" : "KEYS MISSING"}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div className="rounded-2xl border border-white/10 bg-slate-900/80 p-5">
                <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">
                  Total Circulating Sparks
                </span>
                <p className="text-2xl font-black text-amber-400 mt-2">
                  {(financeData?.circulatingSparks ?? 0).toLocaleString()} ⚡
                </p>
                <p className="text-[11px] text-slate-400 mt-1">
                  Spendable: {(financeData?.spendableSparksPool ?? ((financeData?.circulatingSparks ?? 0) - (financeData?.earnedSparksPool ?? 0))).toLocaleString()} ⚡ + Earned Vault: {(financeData?.earnedSparksPool ?? 0).toLocaleString()} ⚡
                </p>
              </div>

              <div className="rounded-2xl border border-white/10 bg-slate-900/80 p-5">
                <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">Gross PayPal Revenue</span>
                <p className="text-2xl font-black text-emerald-400 mt-2">
                  ${(financeData?.totalGrossUsd ?? 0).toFixed(2)}
                </p>
                <p className="text-[11px] text-slate-400 mt-1">Net platform: ${(financeData?.totalNetPlatformUsd ?? 0).toFixed(2)}</p>
              </div>

              <div className="rounded-2xl border border-white/10 bg-slate-900/80 p-5">
                <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">Creator Vault Cleared</span>
                <p className="text-2xl font-black text-purple-400 mt-2">
                  ${(financeData?.totalClearedVaultUsd ?? 0).toFixed(2)}
                </p>
                <p className="text-[11px] text-slate-400 mt-1">Pending buffer: ${(financeData?.totalPendingHoldingUsd ?? 0).toFixed(2)}</p>
              </div>

              <div className="rounded-2xl border border-white/10 bg-slate-900/80 p-5">
                <span className="text-xs font-bold text-slate-400 uppercase tracking-wider block">Revenue Split &amp; Schedule</span>
                <p className="text-2xl font-black text-white mt-2">82% / 18%</p>
                <p className="text-[11px] text-slate-400 mt-1">Payouts: 1st &amp; 15th ($50 min)</p>
              </div>
            </div>

            {/* Funding Reserve & Tax Reconciliation Ledger (FF-CP-01 §7 & §8) */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <div className="rounded-2xl border border-sky-500/25 bg-slate-900/80 p-5">
                <span className="text-xs font-bold text-sky-300 uppercase tracking-wider block">Taxes Payable (Collected)</span>
                <p className="text-2xl font-black text-sky-400 mt-2">
                  ${(financeData?.totalTaxCollectedUsd ?? 0).toFixed(2)}
                </p>
                <p className="text-[11px] text-slate-400 mt-1">Separated from creator &amp; platform revenue</p>
              </div>

              <div className="rounded-2xl border border-indigo-500/25 bg-slate-900/80 p-5">
                <span className="text-xs font-bold text-indigo-300 uppercase tracking-wider block">Issued Reserve Obligation</span>
                <p className="text-2xl font-black text-indigo-400 mt-2">
                  ${(financeData?.totalEntitlementReserveUsd ?? 0).toFixed(2)}
                </p>
                <p className="text-[11px] text-slate-400 mt-1">Sparks + Chapter Passes funded at issuance</p>
              </div>

              <div className="rounded-2xl border border-amber-500/25 bg-slate-900/80 p-5">
                <span className="text-xs font-bold text-amber-300 uppercase tracking-wider block">Unredeemed Live Liability</span>
                <p className="text-2xl font-black text-amber-400 mt-2">
                  ${((financeData?.outstandingSparksReserveUsd ?? 0) + (financeData?.outstandingPassesReserveUsd ?? 0)).toFixed(2)}
                </p>
                <p className="text-[11px] text-slate-400 mt-1">
                  Sparks: ${(financeData?.outstandingSparksReserveUsd ?? 0).toFixed(2)} · Passes: ${(financeData?.outstandingPassesReserveUsd ?? 0).toFixed(2)}
                </p>
              </div>

              <div className="rounded-2xl border border-rose-500/25 bg-slate-900/80 p-5">
                <span className="text-xs font-bold text-rose-300 uppercase tracking-wider block">Gateway Fees &amp; Reversals</span>
                <p className="text-2xl font-black text-rose-400 mt-2">
                  ${((financeData?.totalGatewayFeesUsd ?? 0) + (financeData?.totalReversalsUsd ?? 0)).toFixed(2)}
                </p>
                <p className="text-[11px] text-slate-400 mt-1">
                  Fees: ${(financeData?.totalGatewayFeesUsd ?? 0).toFixed(2)} · Reversals: ${(financeData?.totalReversalsUsd ?? 0).toFixed(2)}
                </p>
              </div>
            </div>

            {/* Super Admin PayPal Controls */}
            {currentUser?.role === "SUPER_ADMIN" && (
              <div className="rounded-2xl border border-indigo-500/30 bg-indigo-950/20 p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-xl bg-indigo-500/20 border border-indigo-500/40 flex items-center justify-center text-indigo-400 shrink-0">
                    <DollarSign className="h-5 w-5" />
                  </div>
                  <div>
                    <h4 className="text-sm font-black text-white">PayPal Batch Payout Controls</h4>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Dispatch all queued withdrawal requests together, or use per-creator Approve &amp; Clear / Dispatch buttons below.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    disabled={isFinanceActionLoading}
                    onClick={handleDispatchPayPalPayouts}
                    className="px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:opacity-95 text-xs font-black text-white shadow-lg cursor-pointer disabled:opacity-50"
                  >
                    Dispatch PayPal Payout Batch
                  </button>
                </div>
              </div>
            )}

            {/* Per-Creator Incoming Funds & Clearance Approval Queue */}
            <div className="rounded-2xl border border-white/10 bg-slate-900/80 p-5 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/10 pb-3">
                <div>
                  <h3 className="text-sm font-black text-white uppercase tracking-wider">
                    Incoming Creator Funds &amp; Clearance Approval
                  </h3>
                  <p className="text-xs text-slate-400">
                    Inspect incoming Fast Pass &amp; Tip earnings per creator and approve/clear pending balances for payout days.
                  </p>
                </div>
                <span className="text-[11px] font-mono text-slate-400">
                  {financeData?.creatorVaults?.length || 0} active creator vault(s)
                </span>
              </div>

              {!financeData?.creatorVaults || financeData.creatorVaults.length === 0 ? (
                <p className="text-xs text-slate-400 py-4">No creator earnings recorded yet.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-950/60 text-slate-400 uppercase text-[10px]">
                      <tr>
                        <th className="py-2.5 px-3">Creator</th>
                        <th className="py-2.5 px-3">PayPal Email</th>
                        <th className="py-2.5 px-3">Pending Holding</th>
                        <th className="py-2.5 px-3">Cleared Vault</th>
                        <th className="py-2.5 px-3">Payout Eligibility ($50)</th>
                        <th className="py-2.5 px-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5">
                      {financeData.creatorVaults.map((v: any) => (
                        <tr key={v.vaultId} className="hover:bg-white/5">
                          <td className="py-2.5 px-3 font-bold text-white">@{v.username}</td>
                          <td className="py-2.5 px-3 font-mono text-slate-300">{v.email}</td>
                          <td className="py-2.5 px-3 font-mono font-bold text-amber-300">
                            ${Number(v.pendingHoldingUsd || 0).toFixed(3)}
                          </td>
                          <td className="py-2.5 px-3 font-mono font-bold text-emerald-400">
                            ${Number(v.clearedBalanceUsd || 0).toFixed(3)}
                          </td>
                          <td className="py-2.5 px-3">
                            {v.isEligibleForPayout ? (
                              <span className="rounded-full bg-emerald-500/20 text-emerald-300 px-2 py-0.5 text-[10px] font-bold">
                                Eligible ($50+)
                              </span>
                            ) : (
                              <span className="rounded-full bg-slate-800 text-slate-400 px-2 py-0.5 text-[10px] font-bold">
                                Below $50
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            {v.pendingHoldingUsd > 0 && currentUser?.role === "SUPER_ADMIN" ? (
                              <button
                                type="button"
                                disabled={isFinanceActionLoading}
                                onClick={() =>
                                  handleReleaseSingleVault(v.vaultId, v.username, v.pendingHoldingUsd)
                                }
                                className="rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 px-3 py-1 text-[11px] font-black text-slate-950 cursor-pointer"
                              >
                                Approve &amp; Clear
                              </button>
                            ) : (
                              <span className="text-[11px] text-slate-500">Cleared</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Pending & Recent Payout Requests */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="rounded-2xl border border-white/10 bg-slate-900/80 p-5 space-y-3">
                <h3 className="text-sm font-black text-white uppercase tracking-wider">Creator Payout Requests</h3>
                {!financeData?.payoutRequests || financeData.payoutRequests.length === 0 ? (
                  <p className="text-xs text-slate-400 py-4">No creator withdrawal requests yet.</p>
                ) : (
                  <div className="divide-y divide-white/5 text-xs">
                    {financeData.payoutRequests.map((p: any) => (
                      <div key={p.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <strong className="text-white block">@{p.username} · ${p.amountUsd.toFixed(2)} USD</strong>
                          <span className="text-[11px] font-mono text-slate-400">
                            {p.paypalEmail} {p.paypalPayoutBatchId ? `· Batch ${p.paypalPayoutBatchId}` : ""}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                              p.status === "COMPLETED"
                                ? "bg-emerald-500/20 text-emerald-300"
                                : p.status === "FAILED"
                                ? "bg-red-500/20 text-red-300"
                                : "bg-amber-500/20 text-amber-300"
                            }`}
                          >
                            {p.status}
                          </span>
                          {p.status === "PENDING" && currentUser?.role === "SUPER_ADMIN" && (
                            <>
                              <button
                                type="button"
                                disabled={isFinanceActionLoading}
                                onClick={() => handleDispatchSinglePayout(p.id, p.username, p.amountUsd)}
                                className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-[10px] font-black text-white cursor-pointer"
                              >
                                Dispatch
                              </button>
                              <button
                                type="button"
                                disabled={isFinanceActionLoading}
                                onClick={() => handleRejectPayoutRequest(p.id, p.username, p.amountUsd)}
                                className="px-2.5 py-1 rounded-lg bg-rose-500/20 border border-rose-500/35 hover:bg-rose-500/35 disabled:opacity-50 text-[10px] font-black text-rose-300 cursor-pointer"
                              >
                                Reject
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-white/10 bg-slate-900/80 p-5 space-y-3">
                <h3 className="text-sm font-black text-white uppercase tracking-wider">Recent PayPal Ledger</h3>
                {!financeData?.ledgerEntries || financeData.ledgerEntries.length === 0 ? (
                  <p className="text-xs text-slate-400 py-4">No PayPal transactions recorded yet.</p>
                ) : (
                  <div className="divide-y divide-white/5 text-xs">
                    {financeData.ledgerEntries.map((l: any) => (
                      <div key={l.id} className="py-2.5 flex items-center justify-between gap-2">
                        <div>
                          <strong className="text-white block">{l.transactionType}</strong>
                          <span className="text-[11px] font-mono text-slate-400">
                            {l.paypalTransactionId || l.id} · {new Date(l.createdAt).toLocaleDateString()}
                          </span>
                        </div>
                        <div className="text-right font-mono">
                          <span className="text-emerald-400 font-bold block">${l.grossAmountUsd.toFixed(2)}</span>
                          <span className="text-[10px] text-slate-400">Fee ${l.gatewayFeeUsd.toFixed(2)}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="rounded-2xl border border-white/10 bg-slate-900/80 p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-black text-white uppercase tracking-wider">
                  Recent Chapter Unlocks &amp; Creator Tips Ledger
                </h3>
                <span className="text-[11px] font-mono text-slate-400">
                  {financeData?.unlockLedger?.length || 0} recent entr{financeData?.unlockLedger?.length === 1 ? "y" : "ies"}
                </span>
              </div>
              {!financeData?.unlockLedger || financeData.unlockLedger.length === 0 ? (
                <p className="text-xs text-slate-400 py-4">No chapter unlocks or creator tips recorded yet.</p>
              ) : (
                <div className="divide-y divide-white/5 text-xs">
                  {financeData.unlockLedger.map((u: any) => (
                    <div key={u.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <strong className="text-white block truncate">
                          {u.entryType === "TIP"
                            ? `Tip: ${u.chapterTitle}`
                            : `${u.storyTitle} — Ch. ${u.chapterNumber}: ${u.chapterTitle}`}
                        </strong>
                        <span className="text-[11px] font-mono text-slate-400">
                          {u.entryType === "TIP" ? "Tipper" : "Reader"} @{u.readerUsername} → Creator @{u.authorUsername} · {new Date(u.unlockedAt).toLocaleDateString()}
                        </span>
                      </div>
                      <div className="text-right font-mono shrink-0">
                        <span className="text-amber-300 font-bold block">
                          {u.entryType === "TIP"
                            ? `${u.sparksValue} ⚡ Tip`
                            : u.sparksSpent > 0
                              ? `${u.sparksSpent} ⚡`
                              : `Chapter Pass (${u.sparksValue || 0} ⚡)`}
                        </span>
                        <span className="text-[10px] text-emerald-400">
                          82% Creator ${Number(u.creatorShareUsd || 0).toFixed(3)} · 18% Fee ${Number(u.platformFeeUsd || 0).toFixed(3)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* TAB 7: 4.7 STAFF & MODERATION GOVERNANCE                  */}
        {/* ========================================================= */}
        {activeTab === "moderators" && (
          currentUser?.role !== "SUPER_ADMIN" ? (
            <div className="rounded-3xl border border-red-500/20 bg-slate-900/80 p-12 text-center space-y-3 shadow-2xl">
              <Lock className="h-10 w-10 text-red-400 mx-auto" />
              <h3 className="text-xl font-black text-white">Super Administrator Privileges Required</h3>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                Staff appointment and moderator governance are strictly restricted to Super Administrators. Platform moderators cannot elevate user accounts or assign staff privileges.
              </p>
            </div>
          ) : (
          <div className="space-y-6">
            {/* Header & Role Overview */}
            <div className="rounded-3xl border border-white/10 bg-slate-900/80 p-6 sm:p-8 shadow-2xl relative overflow-hidden">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 border-b border-white/10 pb-6">
                <div>
                  <span className="text-xs font-mono font-bold tracking-widest uppercase text-indigo-400 bg-indigo-500/10 border border-indigo-500/30 px-3 py-1 rounded-full">
                    SECURITY & ACCESS GOVERNANCE
                  </span>
                  <h2 className="text-2xl sm:text-3xl font-black text-white mt-2">
                    Staff & Moderation Team Roster
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-400 mt-1 max-w-2xl">
                    Appoint verified community moderators to review explicit stories, inspect flagged manuscripts, and handle copyright disputes. Staff permissions are strictly audited.
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <div className="rounded-2xl border border-indigo-500/30 bg-indigo-950/30 px-4 py-3 text-center">
                    <span className="text-[10px] font-bold text-indigo-400 uppercase tracking-wider block">Active Moderators</span>
                    <strong className="text-xl font-black text-white">
                      {users.filter((u) => u.role === "MODERATOR").length}
                    </strong>
                  </div>
                  <div className="rounded-2xl border border-red-500/30 bg-red-950/30 px-4 py-3 text-center">
                    <span className="text-[10px] font-bold text-red-400 uppercase tracking-wider block">Super Admins</span>
                    <strong className="text-xl font-black text-white">
                      {users.filter((u) => u.role === "SUPER_ADMIN").length}
                    </strong>
                  </div>
                </div>
              </div>

              {/* Form: Appoint New Moderator */}
              <div className="pt-6">
                <h3 className="text-base font-black text-white mb-2 flex items-center gap-2">
                  <UserCheck className="h-5 w-5 text-indigo-400" />
                  Appoint a Community Moderator
                </h3>
                <p className="text-xs text-slate-400 mb-4 max-w-2xl leading-relaxed">
                  Select an eligible registered user to elevate to Moderator. Moderators gain access to the Explicit Spotlight Queue, chapter moderation drawer, and DMCA disputes. They cannot alter platform revenue splits or elevate users to Super Admin.
                </p>

                <form onSubmit={handleAppointModerator} className="grid grid-cols-1 md:grid-cols-12 gap-4">
                  <div className="md:col-span-9">
                    <label className="block text-[11px] font-black uppercase tracking-wider text-slate-300 mb-1.5">
                      Select Registered User
                    </label>
                    <select
                      value={selectedCandidateId}
                      onChange={(e) => setSelectedCandidateId(e.target.value)}
                      required
                      style={{ colorScheme: "dark" }}
                      className="w-full h-11 rounded-xl border border-white/15 bg-slate-950 px-3 text-xs font-bold text-white outline-none focus:border-indigo-500 transition-colors"
                    >
                      <option value="" className="bg-[#0A1020] text-slate-400">
                        -- Choose a Registered User ({users.filter((u) => u.role !== "MODERATOR" && u.role !== "SUPER_ADMIN").length} Available) --
                      </option>
                      {users
                        .filter((u) => u.role !== "MODERATOR" && u.role !== "SUPER_ADMIN")
                        .map((u) => (
                          <option key={u.id} value={u.id} className="bg-[#0A1020] text-slate-200">
                            {u.name} (@{u.username}) • {u.email}
                          </option>
                        ))}
                    </select>
                  </div>

                  <div className="md:col-span-3 flex items-end">
                    <button
                      type="submit"
                      disabled={!selectedCandidateId}
                      className="w-full h-11 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 disabled:opacity-50 disabled:cursor-not-allowed text-xs font-black text-white shadow-lg shadow-indigo-950/50 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <UserCheck className="h-4 w-4" />
                      Appoint Moderator
                    </button>
                  </div>
                </form>
              </div>
            </div>

            {/* Active Staff & Moderation Team Table */}
            <div className="rounded-3xl border border-white/10 bg-slate-900/80 p-6 sm:p-8 shadow-2xl space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-4">
                <div>
                  <h3 className="text-lg font-black text-white">Active Staff & Moderation Team</h3>
                  <p className="text-xs text-slate-400">
                    Personnel with elevated administrative or moderation privileges on FicForge.
                  </p>
                </div>
                <span className="text-xs font-mono font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 px-3 py-1 rounded-full self-start sm:self-auto">
                  {users.filter((u) => u.role === "MODERATOR" || u.role === "SUPER_ADMIN").length} Staff Members
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-white/10 text-[11px] font-black uppercase tracking-wider text-slate-400 bg-slate-950/60">
                      <th className="py-3 px-4">Staff Member</th>
                      <th className="py-3 px-4">Email</th>
                      <th className="py-3 px-4">Role / Scope</th>
                      <th className="py-3 px-4">Access Level</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5 text-xs">
                    {users
                      .filter((u) => u.role === "MODERATOR" || u.role === "SUPER_ADMIN")
                      .map((u) => (
                        <tr key={u.id} className="hover:bg-white/5 transition-colors">
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-3">
                              <img
                                src={u.avatarUrl}
                                alt={u.name}
                                className="h-9 w-9 rounded-full object-cover border border-white/15"
                              />
                              <div>
                                <strong className="text-sm font-bold text-white block">{u.name}</strong>
                                <span className="text-[11px] text-slate-400 font-mono">@{u.username}</span>
                              </div>
                            </div>
                          </td>

                          <td className="py-3.5 px-4 font-mono text-slate-300">{u.email}</td>

                          <td className="py-3.5 px-4">
                            <span
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider border ${
                                u.role === "SUPER_ADMIN"
                                  ? "border-red-500/40 text-red-300 bg-red-950/40"
                                  : "border-indigo-500/40 text-indigo-300 bg-indigo-950/40"
                              }`}
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  u.role === "SUPER_ADMIN" ? "bg-red-400" : "bg-indigo-400"
                                }`}
                              />
                              {u.role === "SUPER_ADMIN" ? "SUPER_ADMIN (Staff)" : "MODERATOR"}
                            </span>
                          </td>

                          <td className="py-3.5 px-4 text-[11px] text-slate-400">
                            {u.role === "SUPER_ADMIN"
                              ? "Full Platform Operations, RBAC & Financial Control"
                              : "Content Moderation, Spotlight Queue & DMCA Desk"}
                          </td>

                          <td className="py-3.5 px-4 text-right">
                            {u.role === "MODERATOR" ? (
                              <button
                                type="button"
                                onClick={() => handleRevokeModerator(u.id, u.name)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-rose-500/30 bg-rose-500/10 hover:bg-rose-500/20 text-xs font-bold text-rose-300 transition-all cursor-pointer"
                              >
                                <UserX className="h-3.5 w-3.5" />
                                <span>Revoke Moderator</span>
                              </button>
                            ) : (
                              <span className="text-[10px] font-mono text-slate-500 border border-white/5 bg-white/5 px-2.5 py-1 rounded-lg">
                                Protected Staff
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
          )
        )}

        {/* ========================================================= */}
        {/* TAB 8: 4.8 IMMUTABLE STAFF AUDIT LOG & GOVERNANCE LEDGER   */}
        {/* ========================================================= */}
        {activeTab === "audit" && (
          <div className="space-y-6">
            {/* Header Banner */}
            <div className="rounded-3xl border border-white/10 bg-gradient-to-r from-slate-900/90 via-indigo-950/30 to-slate-900/90 p-6 sm:p-8 relative overflow-hidden backdrop-blur-xl shadow-2xl">
              <div className="absolute top-0 right-0 p-8 opacity-10 pointer-events-none">
                <Lock className="w-48 h-48 text-indigo-400" />
              </div>
              <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div className="space-y-2 max-w-2xl">
                  <div className="flex items-center gap-2">
                    <span className="px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 font-mono text-xs font-black uppercase tracking-wider flex items-center gap-1.5">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Zero-Mutation Ledger
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-white/5 border border-white/10 text-slate-400 font-mono text-[11px]">
                      Neon PostgreSQL Synced
                    </span>
                  </div>
                  <h3 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                    Immutable Staff Audit Trail & Governance History
                  </h3>
                  <p className="text-sm text-slate-300 leading-relaxed">
                    Permanent append-only record tracking all administrative operations, rating corrections, tag sanitizations, story suspensions, takedowns, and user permission changes. Staff cannot alter or delete log history.
                  </p>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <button
                    type="button"
                    onClick={fetchAuditLogs}
                    disabled={isAuditLoading}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-bold text-white transition-all cursor-pointer shadow-lg"
                  >
                    <RefreshCw className={`h-4 w-4 ${isAuditLoading ? "animate-spin text-indigo-400" : ""}`} />
                    <span>Sync Audit Log</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Metric Summary Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="rounded-2xl border border-white/10 bg-slate-900/60 p-5 space-y-2">
                <div className="flex items-center justify-between text-slate-400">
                  <span className="text-xs font-black uppercase tracking-wider">Total Audit Records</span>
                  <History className="h-4 w-4 text-indigo-400" />
                </div>
                <div className="text-2xl sm:text-3xl font-black text-white font-mono">
                  {totalAuditLogsCount || auditLogs.length}
                </div>
                <div className="text-[11px] text-slate-400 flex items-center gap-1">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                  Append-only database ledger
                </div>
              </div>

              <div className="rounded-2xl border border-white/10 bg-slate-900/60 p-5 space-y-2">
                <div className="flex items-center justify-between text-slate-400">
                  <span className="text-xs font-black uppercase tracking-wider">Content Moderation</span>
                  <BookOpen className="h-4 w-4 text-amber-400" />
                </div>
                <div className="text-2xl sm:text-3xl font-black text-amber-400 font-mono">
                  {auditLogs.filter((l) =>
                    ["STORY_UNPUBLISH", "STORY_PUBLISH", "RATING_ESCALATION", "TAG_MODERATION", "STORY_DELETED"].includes(l.actionType)
                  ).length}
                </div>
                <div className="text-[11px] text-slate-400">
                  Rating, unpublish, tag & delete actions
                </div>
              </div>

              <div className="rounded-2xl border border-white/10 bg-slate-900/60 p-5 space-y-2">
                <div className="flex items-center justify-between text-slate-400">
                  <span className="text-xs font-black uppercase tracking-wider">Staff & Governance</span>
                  <UserCheck className="h-4 w-4 text-purple-400" />
                </div>
                <div className="text-2xl sm:text-3xl font-black text-purple-400 font-mono">
                  {auditLogs.filter((l) =>
                    ["USER_ROLE_CHANGE", "USER_VERIFIED_TOGGLE", "OFFICIAL_NOTICE_DISPATCHED"].includes(l.actionType)
                  ).length}
                </div>
                <div className="text-[11px] text-slate-400">
                  Role assignments & official notices
                </div>
              </div>

              <div className="rounded-2xl border border-white/10 bg-slate-900/60 p-5 space-y-2">
                <div className="flex items-center justify-between text-slate-400">
                  <span className="text-xs font-black uppercase tracking-wider">Legal & Appeals</span>
                  <ShieldCheck className="h-4 w-4 text-rose-400" />
                </div>
                <div className="text-2xl sm:text-3xl font-black text-rose-400 font-mono">
                  {auditLogs.filter((l) =>
                    ["TAKEDOWN_ISSUED", "TICKET_RESOLVED", "TICKET_REJECTED", "APPEAL_SUBMITTED", "APPEAL_REVIEWED"].includes(l.actionType)
                  ).length}
                </div>
                <div className="text-[11px] text-slate-400">
                  DMCA safe harbor & dispute actions
                </div>
              </div>
            </div>

            {/* Filter and Search Bar */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-4 rounded-2xl border border-white/10 bg-slate-900/80 backdrop-blur-md">
              <div className="flex-1 relative">
                <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={auditSearchQuery}
                  onChange={(e) => setAuditSearchQuery(e.target.value)}
                  placeholder="Search logs by staff name, story title, action, or reason..."
                  className="w-full h-10 pl-10 pr-4 rounded-xl border border-white/10 bg-slate-950/80 text-xs font-medium text-white placeholder-slate-500 outline-none focus:border-indigo-500 transition-colors"
                />
              </div>

              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-white/10 bg-slate-950 text-xs text-slate-300">
                  <Filter className="h-3.5 w-3.5 text-slate-400" />
                  <span className="font-bold text-slate-400 text-[11px]">Action:</span>
                  <select
                    value={auditFilterAction}
                    onChange={(e) => setAuditFilterAction(e.target.value)}
                    style={{ colorScheme: "dark" }}
                    className="bg-transparent font-bold text-xs text-white outline-none cursor-pointer pr-1"
                  >
                    <option value="ALL" className="bg-[#0A1020] text-white">All Action Types</option>
                    <option value="RATING_ESCALATION" className="bg-[#0A1020] text-purple-300">Rating Escalation</option>
                    <option value="STORY_UNPUBLISH" className="bg-[#0A1020] text-amber-300">Story Unpublish</option>
                    <option value="STORY_PUBLISH" className="bg-[#0A1020] text-emerald-300">Story Publish</option>
                    <option value="TAG_MODERATION" className="bg-[#0A1020] text-sky-300">Tag Moderation</option>
                    <option value="USER_ROLE_CHANGE" className="bg-[#0A1020] text-rose-300">Role Privilege Change</option>
                    <option value="OFFICIAL_NOTICE_DISPATCHED" className="bg-[#0A1020] text-blue-300">Official Notice Dispatched</option>
                    <option value="TAKEDOWN_ISSUED" className="bg-[#0A1020] text-red-300">DMCA Takedown</option>
                    <option value="TICKET_RESOLVED" className="bg-[#0A1020] text-teal-300">Ticket Resolved</option>
                    <option value="TICKET_REJECTED" className="bg-[#0A1020] text-slate-300">Ticket Rejected</option>
                    <option value="APPEAL_SUBMITTED" className="bg-[#0A1020] text-orange-300">Appeal Submitted</option>
                    <option value="SPOTLIGHT_PIN" className="bg-[#0A1020] text-amber-300">Spotlight Manual Pin</option>
                    <option value="STORY_DELETED" className="bg-[#0A1020] text-red-400">Story Permanent Purge</option>
                    <option value="USER_REGISTERED" className="bg-[#0A1020] text-emerald-300">User Registered</option>
                    <option value="STORY_PUBLISHED" className="bg-[#0A1020] text-indigo-300">Story Published</option>
                    <option value="CHAPTER_PUBLISHED" className="bg-[#0A1020] text-cyan-300">Chapter Published</option>
                    <option value="COMMENT_POSTED" className="bg-[#0A1020] text-slate-300">Comment Posted</option>
                  </select>
                </div>

                {(auditFilterAction !== "ALL" || auditSearchQuery) && (
                  <button
                    type="button"
                    onClick={() => {
                      setAuditFilterAction("ALL");
                      setAuditSearchQuery("");
                    }}
                    className="px-3 py-2 rounded-xl text-xs font-bold text-slate-400 hover:text-white transition-colors"
                  >
                    Reset
                  </button>
                )}
              </div>
            </div>

            {/* Audit Logs Table */}
            <div className="rounded-3xl border border-white/10 bg-slate-900/60 overflow-hidden shadow-2xl">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-white/10 bg-slate-950/80 text-[10px] font-black uppercase tracking-wider text-slate-400">
                      <th className="py-4 px-4 sm:px-6">Timestamp (UTC)</th>
                      <th className="py-4 px-4">Staff Operator</th>
                      <th className="py-4 px-4">Action Event</th>
                      <th className="py-4 px-4">Target Entity</th>
                      <th className="py-4 px-4">Enforcement Details & Findings</th>
                      <th className="py-4 px-4 sm:px-6 text-right">Integrity Verification</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5 text-xs">
                    {auditLogs
                      .filter((log) => {
                        const matchesAction = auditFilterAction === "ALL" || log.actionType === auditFilterAction;
                        const q = auditSearchQuery.toLowerCase().trim();
                        const matchesSearch =
                          !q ||
                          log.moderatorName?.toLowerCase().includes(q) ||
                          log.moderatorEmail?.toLowerCase().includes(q) ||
                          log.targetTitle?.toLowerCase().includes(q) ||
                          log.targetId?.toLowerCase().includes(q) ||
                          log.details?.toLowerCase().includes(q) ||
                          log.reason?.toLowerCase().includes(q) ||
                          log.actionType?.toLowerCase().includes(q);
                        return matchesAction && matchesSearch;
                      })
                      .map((log) => {
                        // Badge styling per action type
                        let badgeColor = "bg-slate-500/15 border-slate-500/30 text-slate-300";
                        let actionLabel = log.actionType;

                        if (log.actionType === "RATING_ESCALATION") {
                          badgeColor = "bg-purple-500/15 border-purple-500/40 text-purple-300";
                          actionLabel = "Rating Reclassified";
                        } else if (log.actionType === "STORY_UNPUBLISH") {
                          badgeColor = "bg-amber-500/15 border-amber-500/40 text-amber-300";
                          actionLabel = "Story Unpublished";
                        } else if (log.actionType === "STORY_PUBLISH") {
                          badgeColor = "bg-emerald-500/15 border-emerald-500/40 text-emerald-300";
                          actionLabel = "Story Restored";
                        } else if (log.actionType === "TAG_MODERATION") {
                          badgeColor = "bg-sky-500/15 border-sky-500/40 text-sky-300";
                          actionLabel = "Tag Sanitization";
                        } else if (log.actionType === "USER_ROLE_CHANGE") {
                          badgeColor = "bg-rose-500/15 border-rose-500/40 text-rose-300";
                          actionLabel = "Staff Role Changed";
                        } else if (log.actionType === "OFFICIAL_NOTICE_DISPATCHED") {
                          badgeColor = "bg-blue-500/15 border-blue-500/40 text-blue-300";
                          actionLabel = "Official Notice Sent";
                        } else if (log.actionType === "TAKEDOWN_ISSUED") {
                          badgeColor = "bg-red-500/15 border-red-500/40 text-red-300";
                          actionLabel = "DMCA Takedown";
                        } else if (log.actionType === "TICKET_RESOLVED") {
                          badgeColor = "bg-teal-500/15 border-teal-500/40 text-teal-300";
                          actionLabel = "Dispute Resolved";
                        } else if (log.actionType === "TICKET_REJECTED") {
                          badgeColor = "bg-slate-500/15 border-slate-500/40 text-slate-300";
                          actionLabel = "Dispute Dismissed";
                        } else if (log.actionType === "STORY_DELETED") {
                          badgeColor = "bg-rose-600/20 border-rose-600/40 text-rose-300";
                          actionLabel = "Story Purged";
                        } else if (log.actionType === "APPEAL_SUBMITTED") {
                          badgeColor = "bg-orange-500/15 border-orange-500/40 text-orange-300";
                          actionLabel = "Author Counter-Appeal";
                        } else if (log.actionType === "SPOTLIGHT_PIN") {
                          badgeColor = "bg-amber-500/15 border-amber-500/40 text-amber-300";
                          actionLabel = "Spotlight Manual Pin";
                        }

                        return (
                          <tr key={log.id} className="hover:bg-white/[0.02] transition-colors">
                            {/* Timestamp */}
                            <td className="py-4 px-4 sm:px-6 align-top whitespace-nowrap">
                              <div className="font-mono text-xs text-white font-bold">
                                {new Date(log.timestamp).toLocaleDateString("en-US", {
                                  year: "numeric",
                                  month: "short",
                                  day: "numeric",
                                })}
                              </div>
                              <div className="font-mono text-[10px] text-slate-400">
                                {new Date(log.timestamp).toLocaleTimeString("en-US", {
                                  hour: "2-digit",
                                  minute: "2-digit",
                                  second: "2-digit",
                                })}
                              </div>
                            </td>

                            {/* Staff Operator */}
                            <td className="py-4 px-4 align-top">
                              <div className="flex items-center gap-2">
                                <div className="h-7 w-7 rounded-full bg-gradient-to-tr from-red-500 to-amber-500 flex items-center justify-center font-black text-[11px] text-white shrink-0">
                                  {log.moderatorName ? log.moderatorName[0]?.toUpperCase() : "M"}
                                </div>
                                <div className="min-w-0">
                                  <span className="font-bold text-white block truncate text-xs">
                                    {log.moderatorName}
                                  </span>
                                  <span className="text-[10px] text-slate-400 block truncate font-mono">
                                    {log.moderatorEmail}
                                  </span>
                                </div>
                              </div>
                            </td>

                            {/* Action Event */}
                            <td className="py-4 px-4 align-top whitespace-nowrap">
                              <span
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border ${badgeColor}`}
                              >
                                <span className="h-1.5 w-1.5 rounded-full bg-current" />
                                {actionLabel}
                              </span>
                            </td>

                            {/* Target Entity */}
                            <td className="py-4 px-4 align-top">
                              <div className="space-y-1">
                                <div className="flex items-center gap-1.5">
                                  <span className="text-[9px] font-mono uppercase font-black px-1.5 py-0.2 rounded bg-white/10 text-slate-300">
                                    {log.targetType}
                                  </span>
                                  <span className="font-bold text-white text-xs truncate max-w-[200px] block">
                                    {log.targetTitle || log.targetId}
                                  </span>
                                </div>
                                {log.targetTitle && log.targetId && (
                                  <div className="font-mono text-[10px] text-slate-500 truncate max-w-[200px]">
                                    ID: {log.targetId}
                                  </div>
                                )}
                              </div>
                            </td>

                            {/* Enforcement Details & Findings */}
                            <td className="py-4 px-4 align-top max-w-md">
                              <div className="space-y-1.5">
                                <p className="text-xs text-slate-200 leading-relaxed font-sans">
                                  {log.details}
                                </p>
                                {log.reason && (
                                  <div className="p-2 rounded-lg bg-white/[0.03] border border-white/5 text-[11px] text-slate-400 italic">
                                    <strong className="text-slate-300 not-italic font-mono text-[10px] block">
                                      Finding / Reason:
                                    </strong>
                                    {log.reason}
                                  </div>
                                )}
                              </div>
                            </td>

                            {/* Integrity Verification */}
                            <td className="py-4 px-4 sm:px-6 align-top text-right whitespace-nowrap">
                              <div className="inline-flex flex-col items-end gap-1">
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 font-mono text-[10px] font-bold">
                                  <Lock className="h-2.5 w-2.5" />
                                  Immutable
                                </span>
                                <span className="font-mono text-[9px] text-slate-500">
                                  #{log.id.slice(0, 12)}...
                                </span>
                              </div>
                            </td>
                          </tr>
                        );
                      })}

                    {auditLogs.length === 0 && !isAuditLoading && (
                      <tr>
                        <td colSpan={6} className="py-12 text-center text-slate-400">
                          <History className="h-10 w-10 text-slate-600 mx-auto mb-3" />
                          <p className="text-sm font-bold text-slate-300">No Audit Logs Recorded Yet</p>
                          <p className="text-xs text-slate-500 mt-1">
                            Any moderation, rating change, tag update, or role edit will generate permanent entries here.
                          </p>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Bottom Security Note */}
            <div className="p-4 rounded-2xl border border-white/10 bg-slate-900/40 flex items-center justify-between text-xs text-slate-400">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-emerald-400 shrink-0" />
                <span>
                  <strong>Statutory Append-Only Ledger:</strong> Every staff intervention creates a permanent audit row with immutable timestamps. Tampering, updating, or deleting audit logs is strictly prevented by database access rules.
                </span>
              </div>
              <span className="font-mono text-[10px] text-slate-500 shrink-0 hidden md:block">
                Retention: Permanent / Indefinite
              </span>
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* TAB 9: 4.9 CHAPTER COMMENT MODERATION QUEUE               */}
        {/* ========================================================= */}
        {activeTab === "comments" && (
          <div className="space-y-6">
            {/* Header Banner */}
            <div className="rounded-3xl border border-white/10 bg-gradient-to-r from-slate-900/90 via-purple-950/20 to-slate-900/90 p-6 sm:p-8 relative overflow-hidden backdrop-blur-xl shadow-2xl">
              <div className="absolute top-0 right-0 p-8 opacity-10 pointer-events-none">
                <MessageSquare className="w-48 h-48 text-purple-400" />
              </div>
              <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div className="space-y-2 max-w-2xl">
                  <div className="flex items-center gap-2">
                    <span className="px-3 py-1 rounded-full bg-purple-500/10 border border-purple-500/30 text-purple-300 font-mono text-xs font-black uppercase tracking-wider flex items-center gap-1.5">
                      <MessageSquare className="h-3.5 w-3.5" />
                      Community Interaction Queue
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-white/5 border border-white/10 text-slate-400 font-mono text-[11px]">
                      Live Discussion Moderation
                    </span>
                  </div>
                  <h3 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                    Chapter Comment Moderation Queue
                  </h3>
                  <p className="text-sm text-slate-300 leading-relaxed">
                    Live stream of chapter discussion comments, reader abuse reports, harassment and spam flags, and inappropriate comment removal controls. Removing a comment immediately hides it from chapter readers and logs an immutable audit event.
                  </p>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <button
                    type="button"
                    onClick={() => fetchCommentsQueue()}
                    disabled={isCommentsLoading}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-bold text-white transition-all cursor-pointer shadow-lg"
                  >
                    <RefreshCw className={`h-4 w-4 ${isCommentsLoading ? "animate-spin text-purple-400" : ""}`} />
                    <span>Sync Comments</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Metric Summary Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              <div className="rounded-2xl border border-rose-500/30 bg-rose-950/20 p-5 space-y-2">
                <div className="flex items-center justify-between text-rose-300">
                  <span className="text-xs font-black uppercase tracking-wider">Flagged & Needs Review</span>
                  <AlertTriangle className="h-4 w-4 text-rose-400" />
                </div>
                <div className="text-2xl sm:text-3xl font-black text-rose-400 font-mono">
                  {commentCounts.flagged}
                </div>
                <div className="text-[11px] text-slate-400 flex items-center gap-1">
                  <span className="h-1.5 w-1.5 rounded-full bg-rose-400 animate-pulse" />
                  Reported by readers or policy flags
                </div>
              </div>

              <div
                onClick={() => {
                  setCommentsFilter("SIGN_OFF_QUEUE");
                  fetchIndefiniteMuteRequests();
                }}
                className={`rounded-2xl border p-5 space-y-2 cursor-pointer transition-all ${
                  commentsFilter === "SIGN_OFF_QUEUE"
                    ? "border-amber-500 bg-amber-950/40 shadow-lg shadow-amber-950/50"
                    : pendingIndefiniteCount > 0
                    ? "border-amber-500/40 bg-amber-950/20 hover:border-amber-500/60"
                    : "border-white/10 bg-slate-900/60 hover:border-white/20"
                }`}
              >
                <div className="flex items-center justify-between text-amber-300">
                  <span className="text-xs font-black uppercase tracking-wider">Sign-Off Queue</span>
                  <ShieldAlert className="h-4 w-4 text-amber-400" />
                </div>
                <div className="text-2xl sm:text-3xl font-black text-amber-400 font-mono">
                  {pendingIndefiniteCount}
                </div>
                <div className="text-[11px] text-slate-400 flex items-center gap-1">
                  {pendingIndefiniteCount > 0 ? (
                    <>
                      <span className="h-1.5 w-1.5 rounded-full bg-amber-400 animate-pulse" />
                      <span className="text-amber-300 font-medium">Pending Super Admin Sign-off</span>
                    </>
                  ) : (
                    "0 pending indefinite mutes"
                  )}
                </div>
              </div>

              <div className="rounded-2xl border border-white/10 bg-slate-900/60 p-5 space-y-2">
                <div className="flex items-center justify-between text-slate-400">
                  <span className="text-xs font-black uppercase tracking-wider">Clean / Active</span>
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                </div>
                <div className="text-2xl sm:text-3xl font-black text-emerald-400 font-mono">
                  {commentCounts.clean}
                </div>
                <div className="text-[11px] text-slate-400">
                  Live on public chapter discussions
                </div>
              </div>

              <div className="rounded-2xl border border-white/10 bg-slate-900/60 p-5 space-y-2">
                <div className="flex items-center justify-between text-slate-400">
                  <span className="text-xs font-black uppercase tracking-wider">Removed by Staff</span>
                  <ShieldAlert className="h-4 w-4 text-amber-400" />
                </div>
                <div className="text-2xl sm:text-3xl font-black text-amber-400 font-mono">
                  {commentCounts.removed}
                </div>
                <div className="text-[11px] text-slate-400">
                  Hidden due to policy violations
                </div>
              </div>

              <div className="rounded-2xl border border-white/10 bg-slate-900/60 p-5 space-y-2">
                <div className="flex items-center justify-between text-slate-400">
                  <span className="text-xs font-black uppercase tracking-wider">Total Tracked</span>
                  <MessageSquare className="h-4 w-4 text-purple-400" />
                </div>
                <div className="text-2xl sm:text-3xl font-black text-white font-mono">
                  {commentCounts.total || commentsQueue.length}
                </div>
                <div className="text-[11px] text-slate-400">
                  Total comments in database
                </div>
              </div>
            </div>

            {/* Filter and Search Bar */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-4 rounded-2xl border border-white/10 bg-slate-900/80 backdrop-blur-md">
              <div className="flex-1 relative">
                <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={commentSearchQuery}
                  onChange={(e) => setCommentSearchQuery(e.target.value)}
                  placeholder="Search comments by author, text, story title, or chapter..."
                  className="w-full h-10 pl-10 pr-4 rounded-xl border border-white/10 bg-slate-950/80 text-xs font-medium text-white placeholder-slate-500 outline-none focus:border-purple-500 transition-colors"
                />
              </div>

              <div className="flex items-center gap-2">
                <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-xl border border-white/10">
                  <button
                    type="button"
                    onClick={() => {
                      setCommentsFilter("FLAGGED");
                      fetchCommentsQueue("FLAGGED");
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                      commentsFilter === "FLAGGED"
                        ? "bg-rose-600 text-white shadow-md shadow-rose-950/40"
                        : "text-slate-400 hover:text-white"
                    }`}
                  >
                    <AlertTriangle className="h-3 w-3" />
                    <span>Flagged</span>
                    {commentCounts.flagged > 0 && (
                      <span className="px-1.5 py-0.2 rounded-full bg-white/20 text-[10px] font-mono">
                        {commentCounts.flagged}
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setCommentsFilter("SIGN_OFF_QUEUE");
                      fetchIndefiniteMuteRequests();
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                      commentsFilter === "SIGN_OFF_QUEUE"
                        ? "bg-amber-600 text-white shadow-md shadow-amber-950/40"
                        : "text-slate-400 hover:text-white"
                    }`}
                  >
                    <ShieldAlert className="h-3 w-3" />
                    <span>Sign-Off Queue</span>
                    {pendingIndefiniteCount > 0 && (
                      <span className="px-1.5 py-0.2 rounded-full bg-white/20 text-[10px] font-mono font-bold">
                        {pendingIndefiniteCount}
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setCommentsFilter("ALL");
                      fetchCommentsQueue("ALL");
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      commentsFilter === "ALL"
                        ? "bg-purple-600 text-white shadow-md shadow-purple-950/40"
                        : "text-slate-400 hover:text-white"
                    }`}
                  >
                    All Comments
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setCommentsFilter("REMOVED");
                      fetchCommentsQueue("REMOVED");
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      commentsFilter === "REMOVED"
                        ? "bg-amber-600 text-white shadow-md shadow-amber-950/40"
                        : "text-slate-400 hover:text-white"
                    }`}
                  >
                    Removed
                  </button>
                </div>
              </div>
            </div>

            {/* Conditionally Render Super Admin Sign-Off Queue OR Normal Comments Stream */}
            {commentsFilter === "SIGN_OFF_QUEUE" ? (
              <div className="space-y-4">
                {/* Executive Pipeline Banner */}
                <div className="rounded-2xl border border-amber-500/30 bg-amber-950/20 p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-300 font-mono text-[10px] font-bold uppercase tracking-wider flex items-center gap-1">
                        <ShieldAlert className="h-3 w-3" />
                        Executive Sign-Off Desk
                      </span>
                      <span className="text-xs text-slate-400 font-mono">
                        {pendingIndefiniteCount} Pending Requests
                      </span>
                    </div>
                    <p className="text-xs text-amber-200/90 leading-relaxed max-w-2xl">
                      Standard moderators cannot unilaterally impose permanent comment bans. Escalation requests remain pending in this queue until a Super Admin executes sign-off or downgrades the restriction to a temporary tier.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => fetchIndefiniteMuteRequests()}
                    disabled={isIndefiniteRequestsLoading}
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-amber-500/30 bg-amber-500/10 hover:bg-amber-500/20 text-xs font-bold text-amber-300 transition-all shrink-0 cursor-pointer"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${isIndefiniteRequestsLoading ? "animate-spin text-amber-400" : ""}`} />
                    <span>Refresh Queue</span>
                  </button>
                </div>

                {/* Requests Stream */}
                {indefiniteMuteRequests
                  .filter((req) => {
                    const q = commentSearchQuery.toLowerCase().trim();
                    if (!q) return true;
                    return (
                      req.targetUser?.username?.toLowerCase().includes(q) ||
                      req.targetUser?.email?.toLowerCase().includes(q) ||
                      req.requestedByName?.toLowerCase().includes(q) ||
                      req.reason?.toLowerCase().includes(q) ||
                      req.notes?.toLowerCase().includes(q) ||
                      req.status?.toLowerCase().includes(q)
                    );
                  })
                  .map((req) => (
                    <div
                      key={req.id}
                      className={`rounded-2xl border p-5 sm:p-6 transition-all ${
                        req.status === "PENDING"
                          ? "border-amber-500/40 bg-amber-950/15 shadow-lg shadow-amber-950/20"
                          : req.status === "APPROVED"
                          ? "border-rose-500/30 bg-rose-950/10"
                          : "border-white/10 bg-slate-900/60 opacity-80"
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                        {/* User Info & Escalation Metadata */}
                        <div className="flex items-start gap-3">
                          <div className="h-10 w-10 rounded-full bg-gradient-to-tr from-rose-500 to-amber-500 flex items-center justify-center font-black text-sm text-white shrink-0 overflow-hidden">
                            {req.targetUser?.profile?.avatarUrl ? (
                              <img
                                src={req.targetUser.profile.avatarUrl}
                                alt={req.targetUser?.username || "Reader"}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <span>{req.targetUser?.username?.[0]?.toUpperCase() || "U"}</span>
                            )}
                          </div>

                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-bold text-white text-sm">
                                {req.targetUser?.profile?.displayName || `@${req.targetUser?.username || "reader"}`}
                              </span>
                              <span className="text-[10px] font-mono text-purple-300">
                                @{req.targetUser?.username || "reader"}
                              </span>
                              <span className="text-[9px] font-mono font-bold px-1.5 py-0.2 rounded bg-white/10 text-slate-300">
                                {req.targetUser?.role || "READER"}
                              </span>
                              <span className="text-[11px] text-slate-500 font-mono">
                                ({req.targetUser?.email})
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                              <span>Escalated by:</span>
                              <strong className="text-amber-300 font-medium">{req.requestedByName}</strong>
                              <span className="px-1.5 py-0.2 rounded bg-white/10 text-[9px] font-mono text-slate-300">
                                {req.requestedByRole}
                              </span>
                              <span>·</span>
                              <span className="font-mono text-[11px] text-slate-500">
                                {new Date(req.createdAt).toLocaleString()}
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Status Badge */}
                        <div className="flex items-center gap-2 shrink-0">
                          {req.status === "PENDING" && (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40 animate-pulse">
                              <span className="h-2 w-2 rounded-full bg-amber-400" />
                              <span>Awaiting Super Admin Review</span>
                            </span>
                          )}
                          {req.status === "APPROVED" && (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-rose-500/20 text-rose-300 border border-rose-500/40">
                              <ShieldAlert className="h-3.5 w-3.5 text-rose-400" />
                              <span>Approved & Signed Off</span>
                            </span>
                          )}
                          {req.status === "REJECTED" && (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-slate-500/20 text-slate-300 border border-slate-500/40">
                              <X className="h-3.5 w-3.5 text-slate-400" />
                              <span>Rejected / Downgraded</span>
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Finding Details */}
                      <div className="mt-4 p-4 rounded-xl bg-slate-950/80 border border-white/5 space-y-2">
                        <div className="text-xs font-bold text-rose-300 flex items-center gap-1.5">
                          <AlertTriangle className="h-3.5 w-3.5 text-rose-400" />
                          <span>Alleged Conduct Violation: {req.reason}</span>
                        </div>
                        {req.notes && (
                          <p className="text-xs text-slate-300 font-sans leading-relaxed whitespace-pre-wrap pl-4 border-l-2 border-rose-500/30">
                            "{req.notes}"
                          </p>
                        )}

                        {/* Resolution Trail */}
                        {req.status !== "PENDING" && (
                          <div className="mt-3 pt-3 border-t border-white/5 space-y-1 text-xs">
                            <div className="text-slate-400 font-mono text-[11px]">
                              Reviewed by Super Admin <strong className="text-white">@{req.reviewedByName}</strong> on{" "}
                              {req.resolvedAt ? new Date(req.resolvedAt).toLocaleString() : "recently"}:
                            </div>
                            {req.decisionNotes && (
                              <p className="text-slate-300 italic pl-3 border-l-2 border-white/20">
                                "{req.decisionNotes}"
                              </p>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Super Admin Action Toolbar */}
                      <div className="mt-4 pt-3 border-t border-white/5 flex flex-wrap items-center justify-between gap-3">
                        <div className="text-[11px] font-mono text-slate-500">
                          Request ID: <span className="text-slate-400">#{req.id.slice(0, 14)}...</span>
                        </div>

                        {req.status === "PENDING" && (
                          <div className="flex items-center gap-2">
                            {currentUser?.role === "SUPER_ADMIN" ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleOpenSignOffModal(req, "APPROVE")}
                                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-red-600 to-rose-600 hover:from-red-500 hover:to-rose-500 text-xs font-bold text-white shadow-md shadow-red-950/40 transition-all cursor-pointer"
                                >
                                  <ShieldAlert className="h-3.5 w-3.5" />
                                  <span>Approve & Sign-Off Indefinite Mute</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleOpenSignOffModal(req, "REJECT")}
                                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 text-xs font-bold text-amber-300 transition-all cursor-pointer"
                                >
                                  <Check className="h-3.5 w-3.5" />
                                  <span>Reject / Downgrade</span>
                                </button>
                              </>
                            ) : (
                              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/5 border border-white/10 text-slate-400 text-xs font-mono">
                                <ShieldAlert className="h-3.5 w-3.5 text-amber-400" />
                                <span>Super Admin Sign-Off Required (Read-Only)</span>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}

                {indefiniteMuteRequests.length === 0 && !isIndefiniteRequestsLoading && (
                  <div className="py-16 text-center text-slate-400 rounded-3xl border border-white/10 bg-slate-900/40 p-8 space-y-3">
                    <CheckCircle2 className="h-12 w-12 text-emerald-400 mx-auto" />
                    <h4 className="text-base font-bold text-white">
                      Zero Pending Escalation Requests
                    </h4>
                    <p className="text-xs text-slate-400 max-w-md mx-auto">
                      No indefinite comment mute requests are currently pending Super Admin review. When staff moderators escalate permanent bans, they will queue here.
                    </p>
                  </div>
                )}
              </div>
            ) : (
              /* Comments Stream List */
              <div className="space-y-4">
                {commentsQueue
                  .filter((c) => {
                    const q = commentSearchQuery.toLowerCase().trim();
                    if (!q) return true;
                    return (
                      c.content?.toLowerCase().includes(q) ||
                      c.user?.username?.toLowerCase().includes(q) ||
                      c.user?.profile?.displayName?.toLowerCase().includes(q) ||
                      c.user?.email?.toLowerCase().includes(q) ||
                      c.chapter?.story?.title?.toLowerCase().includes(q) ||
                      c.flagReason?.toLowerCase().includes(q) ||
                      c.removalReason?.toLowerCase().includes(q)
                    );
                  })
                  .map((c) => (
                    <div
                      key={c.id}
                      className={`rounded-2xl border p-5 sm:p-6 transition-all ${
                        c.isFlagged
                          ? "border-rose-500/40 bg-rose-950/15 shadow-lg shadow-rose-950/20"
                          : c.isRemoved
                          ? "border-amber-500/30 bg-amber-950/10 opacity-75"
                          : "border-white/10 bg-slate-900/60"
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                        {/* User Info & Target Metadata */}
                        <div className="flex items-start gap-3">
                          <div className="h-10 w-10 rounded-full bg-gradient-to-tr from-purple-500 to-indigo-500 flex items-center justify-center font-black text-sm text-white shrink-0 overflow-hidden">
                            {c.user?.profile?.avatarUrl ? (
                              <img
                                src={c.user.profile.avatarUrl}
                                alt={c.user?.username || "Reader"}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <span>{c.user?.username?.[0]?.toUpperCase() || "R"}</span>
                            )}
                          </div>

                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-bold text-white text-sm">
                                {c.user?.profile?.displayName || `@${c.user?.username || "reader"}`}
                              </span>
                              <span className="text-[10px] font-mono text-slate-400">
                                @{c.user?.username || "reader"}
                              </span>
                              <span className="text-[9px] font-mono font-bold px-1.5 py-0.2 rounded bg-white/10 text-slate-300">
                                {c.user?.role || "READER"}
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                              <span>Posted on:</span>
                              <strong className="text-indigo-300">
                                {c.chapter?.story?.title || "Story"}
                              </strong>
                              <span>·</span>
                              <span className="font-mono text-slate-300">
                                Chapter {c.chapter?.chapterNumber || 1}: {c.chapter?.title || "Chapter"}
                              </span>
                              <span>·</span>
                              <span className="font-mono text-[11px] text-slate-500">
                                {new Date(c.createdAt).toLocaleString()}
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Status Badges */}
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          {c.isFlagged && (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-rose-500/20 text-rose-300 border border-rose-500/40 animate-pulse">
                              <AlertTriangle className="h-3.5 w-3.5 text-rose-400" />
                              <span>Reported: {c.flagReason || "Policy Violation"}</span>
                            </span>
                          )}

                          {c.isRemoved && (
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40">
                              <ShieldAlert className="h-3.5 w-3.5 text-amber-400" />
                              <span>Removed</span>
                            </span>
                          )}

                          {c.isSpoiler && (
                            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-white/10 text-slate-300">
                              Spoiler
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Comment Body */}
                      <div className="mt-4 p-4 rounded-xl bg-slate-950/80 border border-white/5 space-y-2">
                        {c.content && (
                          <p className="text-xs sm:text-sm text-slate-200 leading-relaxed font-sans whitespace-pre-wrap">
                            {c.content}
                          </p>
                        )}

                        {c.gifUrl && (
                          <div className="mt-2.5 max-w-xs rounded-xl overflow-hidden border border-white/10 shadow bg-black/40">
                            <div className="px-2.5 py-1 bg-white/5 border-b border-white/5 text-[10px] font-mono text-purple-400 font-bold flex items-center justify-between">
                              <span>Attached Reaction GIF</span>
                              <a href={c.gifUrl} target="_blank" rel="noopener noreferrer" className="hover:underline text-[9px] text-slate-400">
                                Open Link ↗
                              </a>
                            </div>
                            <img src={c.gifUrl} alt="Reaction GIF" className="max-h-48 w-full object-contain p-1" />
                          </div>
                        )}

                        {c.isRemoved && c.removalReason && (
                          <div className="p-2.5 rounded-lg bg-rose-950/20 border border-rose-500/20 text-xs text-rose-300 mt-2">
                            <strong className="block font-mono text-[10px] uppercase text-rose-400">
                              Moderator Removal Finding:
                            </strong>
                            {c.removalReason}
                            {c.removedBy && (
                              <span className="block text-[10px] text-slate-400 font-mono mt-0.5">
                                Actioned by {c.removedBy} on {c.removedAt ? new Date(c.removedAt).toLocaleString() : "recently"}
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Moderator Action Toolbar */}
                      <div className="mt-4 pt-3 border-t border-white/5 flex flex-wrap items-center justify-between gap-3">
                        <div className="text-[11px] font-mono text-slate-500">
                          Comment ID: <span className="text-slate-400">#{c.id.slice(0, 14)}...</span>
                        </div>

                        <div className="flex items-center gap-2">
                          {/* Remove Action */}
                          {!c.isRemoved ? (
                            <button
                              type="button"
                              onClick={() => handleOpenRemoveCommentModal(c)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-red-600 to-rose-600 hover:from-red-500 hover:to-rose-500 text-xs font-bold text-white shadow-md shadow-red-950/40 transition-all cursor-pointer"
                            >
                              <ShieldAlert className="h-3.5 w-3.5" />
                              <span>Remove Comment</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleRestoreComment(c.id)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 text-xs font-bold text-emerald-300 transition-all cursor-pointer"
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              <span>Restore Comment</span>
                            </button>
                          )}

                          {/* Comment Mute Action */}
                          {c.user?.commentMutedIndefinite ? (
                            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-red-950/40 border border-red-500/50 text-red-300 text-xs font-mono">
                              <VolumeX className="h-3.5 w-3.5 text-red-400" />
                              <span>Indefinitely Muted</span>
                              {currentUser?.role === "SUPER_ADMIN" && (
                                <button
                                  type="button"
                                  onClick={() => handleRevokeIndefiniteMute(c.userId, c.user?.username)}
                                  className="ml-1 text-[10px] text-white underline hover:text-red-200 cursor-pointer font-bold"
                                  title="Revoke indefinite comment restriction (Super Admin)"
                                >
                                  Revoke
                                </button>
                              )}
                            </div>
                          ) : c.user?.commentMutedUntil && new Date(c.user.commentMutedUntil) > new Date() ? (
                            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs font-mono">
                              <VolumeX className="h-3.5 w-3.5" />
                              <span>Muted ({new Date(c.user.commentMutedUntil).toLocaleDateString()})</span>
                              <button
                                type="button"
                                onClick={() => handleUnmuteUser(c.userId, c.user?.username)}
                                className="ml-1 text-[10px] text-white underline hover:text-rose-200 cursor-pointer"
                                title="Lift comment restriction early"
                              >
                                Lift
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleOpenMuteUserModal({ id: c.userId, username: c.user?.username, name: c.user?.profile?.displayName })}
                              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-purple-500/30 bg-purple-500/10 hover:bg-purple-500/20 text-xs font-bold text-purple-300 transition-all cursor-pointer"
                              title="Apply Comment Mute (24h, 3d, 7d, 30d, Indefinite)"
                            >
                              <VolumeX className="h-3.5 w-3.5" />
                              <span>Mute</span>
                            </button>
                          )}

                          {/* Issue Community Warning Action */}
                          <button
                            type="button"
                            onClick={() => handleOpenIssueWarning(
                              { id: c.userId, username: c.user?.username || "user", name: c.user?.profile?.displayName },
                              "COMMUNITY_CONDUCT",
                              c.content ? `Inappropriate chapter comment: "${c.content.slice(0, 80)}${c.content.length > 80 ? "..." : ""}"` : "Violation of community standards in chapter comment."
                            )}
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-amber-500/30 bg-amber-500/10 hover:bg-amber-500/20 text-xs font-bold text-amber-300 transition-all cursor-pointer"
                            title="Issue Official Community Guidelines Warning to Author"
                          >
                            <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
                            <span>Warn</span>
                          </button>

                          {/* Dismiss Flag Action */}
                          {c.isFlagged && (
                            <button
                              type="button"
                              onClick={() => handleApproveComment(c.id)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 text-xs font-bold text-slate-300 hover:text-white transition-all cursor-pointer"
                            >
                              <Check className="h-3.5 w-3.5" />
                              <span>Dismiss Flag</span>
                            </button>
                          )}

                          {/* Permanent Purge */}
                          <button
                            type="button"
                            onClick={() => handleDeleteComment(c.id)}
                            className="p-2 rounded-xl border border-rose-500/20 bg-rose-500/5 hover:bg-rose-500/15 text-rose-400 transition-colors cursor-pointer"
                            title="Permanently Purge from Neon PostgreSQL"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}

                {commentsQueue.length === 0 && !isCommentsLoading && (
                  <div className="py-16 text-center text-slate-400 rounded-3xl border border-white/10 bg-slate-900/40 p-8 space-y-3">
                    <CheckCircle2 className="h-12 w-12 text-emerald-400 mx-auto" />
                    <h4 className="text-base font-bold text-white">
                      {commentsFilter === "FLAGGED"
                        ? "Zero Pending Flags in Comment Queue"
                        : "No Comments Logged in Queue"}
                    </h4>
                    <p className="text-xs text-slate-400 max-w-md mx-auto">
                      {commentsFilter === "FLAGGED"
                        ? "All reader comments are currently clean and compliant with community safety standards. New reports will appear here automatically."
                        : "Reader comments posted across published chapters will appear here for staff moderation."}
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* ========================================================= */}
        {/* TAB 10: 4.10 SUPPORT TICKETS DESK (ADMIN & MODERATORS)    */}
        {/* ========================================================= */}
        {activeTab === "tickets" && (() => {
          const filteredTickets = supportTickets.filter((t) =>
            supportFilter === "ALL" ? true : t.status === supportFilter
          );
          const activeTicket =
            filteredTickets.find((t) => t.id === selectedSupportTicketId) ||
            filteredTickets[0] ||
            null;

          return (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-2">
                  {(["ALL", "OPEN", "IN_PROGRESS", "RESOLVED", "CLOSED"] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setSupportFilter(st)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition-all ${
                        supportFilter === st
                          ? "bg-red-600 text-white"
                          : "bg-slate-900 border border-white/10 text-slate-300 hover:text-white"
                      }`}
                    >
                      {st.replace("_", " ")} (
                      {st === "ALL"
                        ? supportTickets.length
                        : supportTickets.filter((t) => t.status === st).length}
                      )
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={fetchSupportTickets}
                  className="px-3 py-1.5 rounded-xl border border-white/15 bg-slate-900 text-xs font-bold text-slate-200 hover:text-white cursor-pointer"
                >
                  Refresh Queue
                </button>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                {/* Ticket List */}
                <div className="lg:col-span-5 rounded-2xl border border-white/10 bg-slate-900/80 divide-y divide-white/5 max-h-[600px] overflow-y-auto">
                  {filteredTickets.length === 0 ? (
                    <div className="p-8 text-center text-xs text-slate-400">
                      No support tickets in this queue.
                    </div>
                  ) : (
                    filteredTickets.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setSelectedSupportTicketId(t.id)}
                        className={`w-full p-4 text-left space-y-1 transition-all cursor-pointer ${
                          activeTicket?.id === t.id
                            ? "bg-indigo-950/35 border-l-2 border-indigo-400"
                            : "hover:bg-white/5"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="font-mono font-black text-[#F97316]">
                            #{t.ticketNumber}
                          </span>
                          <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-bold text-slate-200">
                            {t.status}
                          </span>
                        </div>
                        <strong className="block text-sm text-white truncate">{t.subject}</strong>
                        <div className="text-[11px] text-slate-400 flex items-center justify-between">
                          <span>
                            {t.requesterName} ({t.requesterEmail})
                          </span>
                          <span>{t.category}</span>
                        </div>
                      </button>
                    ))
                  )}
                </div>

                {/* Conversation Thread */}
                <div className="lg:col-span-7 rounded-2xl border border-white/10 bg-slate-900/80 p-5 space-y-4">
                  {!activeTicket ? (
                    <div className="py-12 text-center text-xs text-slate-400">
                      Select a support ticket from the left to view conversation &amp; reply.
                    </div>
                  ) : (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
                        <div>
                          <span className="text-[11px] font-mono text-[#F97316] font-bold">
                            #{activeTicket.ticketNumber} · {activeTicket.category} · Priority:{" "}
                            {activeTicket.priority}
                          </span>
                          <h3 className="text-base font-black text-white mt-0.5">
                            {activeTicket.subject}
                          </h3>
                          <p className="text-xs text-slate-400">
                            From: {activeTicket.requesterName} ({activeTicket.requesterEmail})
                          </p>
                        </div>

                        <select
                          value={activeTicket.status}
                          onChange={(e) =>
                            handleUpdateSupportTicketStatus(activeTicket.id, e.target.value)
                          }
                          className="rounded-xl border border-white/15 bg-slate-950 px-3 py-1.5 text-xs font-bold text-white outline-none"
                        >
                          <option value="OPEN">OPEN</option>
                          <option value="IN_PROGRESS">IN PROGRESS</option>
                          <option value="RESOLVED">RESOLVED</option>
                          <option value="CLOSED">CLOSED</option>
                        </select>
                      </div>

                      <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
                        {(activeTicket.messages || []).map((m: any) => (
                          <div
                            key={m.id}
                            className={`rounded-xl border p-3 text-xs space-y-1 ${
                              m.isStaff
                                ? "border-indigo-500/35 bg-indigo-950/30"
                                : "border-white/10 bg-slate-950/70"
                            }`}
                          >
                            <div className="flex items-center justify-between text-[10px]">
                              <span className="font-black text-white">
                                {m.senderName}{" "}
                                {m.isStaff && (
                                  <span className="ml-1 rounded bg-indigo-500/30 px-1.5 py-0.5 text-indigo-200">
                                    STAFF ({m.senderRole})
                                  </span>
                                )}
                              </span>
                              <span className="text-slate-400">
                                {new Date(m.createdAt).toLocaleString()}
                              </span>
                            </div>
                            <p className="text-slate-200 whitespace-pre-wrap">{m.body}</p>
                          </div>
                        ))}
                      </div>

                      <form
                        onSubmit={handleReplySupportTicket}
                        className="flex gap-2 pt-3 border-t border-white/10"
                      >
                        <input
                          type="text"
                          value={supportReplyText}
                          onChange={(e) => setSupportReplyText(e.target.value)}
                          placeholder="Reply to user as FicForge Support..."
                          className="flex-1 rounded-xl border border-white/15 bg-slate-950 px-3 py-2 text-xs text-white outline-none focus:border-indigo-500"
                        />
                        <button
                          type="submit"
                          disabled={isSupportSubmitting || !supportReplyText.trim()}
                          className="rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 px-4 py-2 text-xs font-black text-white cursor-pointer"
                        >
                          {isSupportSubmitting ? "Sending..." : "Send Reply"}
                        </button>
                      </form>
                    </>
                  )}
                </div>
              </div>
            </div>
          );
        })()}
        </>
        )}

        </main>
      </div>

      {/* ========================================================= */}
      {/* MODAL 1: DEEP CHAPTER INSPECTION DRAWER                    */}
      {/* ========================================================= */}
      {inspectedStory && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 sm:p-6 animate-in fade-in duration-150">
          <div className="w-full max-w-4xl max-h-[90vh] rounded-3xl border border-white/15 bg-slate-950 p-6 sm:p-8 flex flex-col shadow-2xl overflow-hidden">
            <div className="flex items-start justify-between border-b border-white/10 pb-4 shrink-0">
              <div>
                <span className="text-[11px] font-mono text-indigo-400 uppercase tracking-widest font-bold">
                  DEEP CHAPTER AUDIT · STORY INSPECTION
                </span>
                <h3 className="text-xl sm:text-2xl font-black text-white mt-1">
                  {inspectedStory.title}
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Author: <strong>{inspectedStory.author?.name}</strong> (@{inspectedStory.author?.username}) · Classification: {inspectedStory.classification} · Rating: {inspectedStory.rating}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const localStory = stories.find((s) => s.slug === inspectedStory.slug) || inspectedStory;
                    openEnforcementModal(localStory, "POLICY_WARNING");
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-amber-500/40 bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 text-xs font-bold transition-all cursor-pointer"
                  title="Dispatch Official Policy Violation Notice to Author"
                >
                  <Mail className="h-3.5 w-3.5" />
                  <span>Dispatch Notice</span>
                </button>
                <button
                  type="button"
                  onClick={() => setInspectedStory(null)}
                  className="p-2 rounded-xl border border-white/10 bg-white/5 text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {/* TAG MODERATION PANEL (CORRECT TAGS WITHOUT ALTERING AUTHOR TEXT) */}
            <div className="border-b border-white/10 pb-4 pt-4 space-y-3 shrink-0">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="p-1.5 rounded-lg bg-indigo-500/10 border border-indigo-500/20 text-indigo-400">
                    <Tag className="h-4 w-4" />
                  </div>
                  <div>
                    <h4 className="text-xs font-black uppercase tracking-wider text-white flex items-center gap-2">
                      Story Tags & Content Warnings Moderation
                      <span className="text-[10px] font-mono font-bold text-emerald-400 bg-emerald-500/10 border border-emerald-500/30 px-2 py-0.5 rounded-full">
                        Prose Untouched
                      </span>
                    </h4>
                    <p className="text-[11px] text-slate-400">
                      Strip misleading/prohibited tags or add mandatory warnings without altering author written text.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleSaveTags}
                  disabled={isSavingTags}
                  className="px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 disabled:opacity-50 text-xs font-black text-white shadow-md shadow-indigo-950/40 transition-all flex items-center gap-1.5 cursor-pointer self-start sm:self-auto shrink-0"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {isSavingTags ? "Saving..." : "Save Tag Corrections"}
                </button>
              </div>

              {tagFeedback && (
                <div className={`p-2.5 rounded-xl text-xs font-bold flex items-center gap-2 ${
                  tagFeedback.startsWith("Error")
                    ? "bg-rose-500/10 border border-rose-500/30 text-rose-300"
                    : "bg-emerald-500/10 border border-emerald-500/30 text-emerald-300"
                }`}>
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{tagFeedback}</span>
                </div>
              )}

              {/* Tags Display Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                {/* 1. Content Warnings */}
                <div className="p-2.5 rounded-2xl bg-rose-950/20 border border-rose-500/20 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black uppercase tracking-wider text-rose-400 flex items-center gap-1">
                      <span>⚠️</span> Content Warnings ({inspectedStory.tags?.warnings?.length || 0})
                    </span>
                    <span className="text-[9px] font-mono text-slate-400">Mandatory Safety</span>
                  </div>
                  <div className="flex flex-wrap gap-1 min-h-[26px]">
                    {inspectedStory.tags?.warnings && inspectedStory.tags.warnings.length > 0 ? (
                      inspectedStory.tags.warnings.map((tag: string) => (
                        <span
                          key={tag}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-rose-500/15 border border-rose-500/30 text-rose-300"
                        >
                          {tag}
                          <button
                            type="button"
                            onClick={() => handleRemoveTag("warnings", tag)}
                            className="hover:text-white p-0.5 rounded hover:bg-rose-500/30 transition-colors cursor-pointer"
                            title={`Strip tag "${tag}"`}
                          >
                            <X className="h-2.5 w-2.5" />
                          </button>
                        </span>
                      ))
                    ) : (
                      <span className="text-[10px] text-slate-500 italic">No warning tags applied.</span>
                    )}
                  </div>
                  {/* Quick-add mandatory warning pills */}
                  <div className="flex flex-wrap gap-1 pt-1 border-t border-rose-500/10">
                    {["Graphic Violence", "Major Character Death", "Sensitive Themes", "Strong Language"].map((w) => (
                      <button
                        key={w}
                        type="button"
                        onClick={() => handleAddTag("warnings", w)}
                        className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/20 transition-all cursor-pointer"
                      >
                        + {w}
                      </button>
                    ))}
                  </div>
                </div>

                {/* 2. General Tags */}
                <div className="p-2.5 rounded-2xl bg-slate-900/80 border border-white/10 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black uppercase tracking-wider text-indigo-400 flex items-center gap-1">
                      <span>🏷️</span> General Tags ({inspectedStory.tags?.general?.length || 0})
                    </span>
                    <span className="text-[9px] font-mono text-slate-400">Search & Themes</span>
                  </div>
                  <div className="flex flex-wrap gap-1 min-h-[26px]">
                    {inspectedStory.tags?.general && inspectedStory.tags.general.length > 0 ? (
                      inspectedStory.tags.general.map((tag: string) => (
                        <span
                          key={tag}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-indigo-500/10 border border-indigo-500/25 text-indigo-300"
                        >
                          {tag}
                          <button
                            type="button"
                            onClick={() => handleRemoveTag("general", tag)}
                            className="hover:text-white p-0.5 rounded hover:bg-indigo-500/30 transition-colors cursor-pointer"
                            title={`Strip tag "${tag}"`}
                          >
                            <X className="h-2.5 w-2.5" />
                          </button>
                        </span>
                      ))
                    ) : (
                      <span className="text-[10px] text-slate-500 italic">No general tags.</span>
                    )}
                  </div>
                  {/* Quick-add general tags */}
                  <div className="flex flex-wrap gap-1 pt-1 border-t border-white/5">
                    {["Slow Burn", "Worldbuilding", "Canon Divergence", "Action/Adventure"].map((g) => (
                      <button
                        key={g}
                        type="button"
                        onClick={() => handleAddTag("general", g)}
                        className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-white/5 hover:bg-white/10 text-slate-300 border border-white/10 transition-all cursor-pointer"
                      >
                        + {g}
                      </button>
                    ))}
                  </div>
                </div>

                {/* 3. Characters */}
                <div className="p-2.5 rounded-2xl bg-sky-950/20 border border-sky-500/20 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black uppercase tracking-wider text-sky-400 flex items-center gap-1">
                      <span>👤</span> Characters ({inspectedStory.tags?.characters?.length || 0})
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1 min-h-[26px]">
                    {inspectedStory.tags?.characters && inspectedStory.tags.characters.length > 0 ? (
                      inspectedStory.tags.characters.map((tag: string) => (
                        <span
                          key={tag}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-sky-500/10 border border-sky-500/30 text-sky-300"
                        >
                          {tag}
                          <button
                            type="button"
                            onClick={() => handleRemoveTag("characters", tag)}
                            className="hover:text-white p-0.5 rounded hover:bg-sky-500/30 transition-colors cursor-pointer"
                            title={`Strip character "${tag}"`}
                          >
                            <X className="h-2.5 w-2.5" />
                          </button>
                        </span>
                      ))
                    ) : (
                      <span className="text-[10px] text-slate-500 italic">No character tags.</span>
                    )}
                  </div>
                </div>

                {/* 4. Relationships / Pairings */}
                <div className="p-2.5 rounded-2xl bg-purple-950/20 border border-purple-500/20 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black uppercase tracking-wider text-purple-400 flex items-center gap-1">
                      <span>💕</span> Pairings / Relationships ({inspectedStory.tags?.pairings?.length || 0})
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1 min-h-[26px]">
                    {inspectedStory.tags?.pairings && inspectedStory.tags.pairings.length > 0 ? (
                      inspectedStory.tags.pairings.map((tag: string) => (
                        <span
                          key={tag}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-purple-500/10 border border-purple-500/30 text-purple-300"
                        >
                          {tag}
                          <button
                            type="button"
                            onClick={() => handleRemoveTag("pairings", tag)}
                            className="hover:text-white p-0.5 rounded hover:bg-purple-500/30 transition-colors cursor-pointer"
                            title={`Strip pairing "${tag}"`}
                          >
                            <X className="h-2.5 w-2.5" />
                          </button>
                        </span>
                      ))
                    ) : (
                      <span className="text-[10px] text-slate-500 italic">Gen (No pairings specified).</span>
                    )}
                  </div>
                </div>
              </div>

              {/* Custom Tag Input Bar */}
              <div className="flex flex-col sm:flex-row items-center gap-2 pt-2 border-t border-white/5">
                <select
                  value={tagCategory}
                  onChange={(e) => setTagCategory(e.target.value as any)}
                  style={{ colorScheme: "dark" }}
                  className="h-9 rounded-xl border border-white/10 bg-slate-900 px-3 text-xs font-bold text-white outline-none focus:border-indigo-500 shrink-0"
                >
                  <option value="warnings" className="bg-[#0A1020] text-rose-300">Content Warning</option>
                  <option value="general" className="bg-[#0A1020] text-indigo-300">General Tag</option>
                  <option value="characters" className="bg-[#0A1020] text-sky-300">Character</option>
                  <option value="pairings" className="bg-[#0A1020] text-purple-300">Pairing / Relationship</option>
                </select>

                <input
                  type="text"
                  value={newTagInput}
                  onChange={(e) => setNewTagInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddTag(tagCategory, newTagInput);
                    }
                  }}
                  placeholder={`Type custom ${tagCategory === "warnings" ? "warning" : "tag"} & press Enter...`}
                  className="flex-1 h-9 rounded-xl border border-white/10 bg-slate-900/90 px-3 text-xs text-white placeholder-slate-500 outline-none focus:border-indigo-500 w-full"
                />

                <button
                  type="button"
                  onClick={() => handleAddTag(tagCategory, newTagInput)}
                  disabled={!newTagInput.trim()}
                  className="h-9 px-4 rounded-xl border border-indigo-500/30 bg-indigo-500/10 hover:bg-indigo-500/20 disabled:opacity-40 text-xs font-bold text-indigo-300 transition-colors flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Tag</span>
                </button>
              </div>
            </div>

            {/* Chapters List */}
            <div className="flex-1 overflow-y-auto py-4 space-y-4 pr-1">
              {inspectedStory.chapters && inspectedStory.chapters.length > 0 ? (
                inspectedStory.chapters.map((ch: any, idx: number) => (
                  <div key={ch.id || idx} className="rounded-2xl border border-white/10 bg-slate-900/70 p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="rounded-lg bg-indigo-500/20 border border-indigo-500/40 px-2 py-0.5 text-xs font-black text-indigo-300 font-mono">
                          Chapter {ch.number || idx + 1}
                        </span>
                        <strong className="text-sm font-bold text-white">{ch.title}</strong>
                      </div>
                      <span className="rounded-lg bg-amber-500/10 border border-amber-500/30 px-2 py-0.5 text-xs font-bold text-amber-300 font-mono">
                        {ch.wordCount?.toLocaleString() || 0} words
                      </span>
                    </div>

                    {ch.topAuthorNote && (
                      <div className="rounded-lg bg-indigo-950/30 border border-indigo-500/20 p-2.5 text-xs text-indigo-200">
                        <strong>Top Author Note:</strong> {ch.topAuthorNote}
                      </div>
                    )}

                    <div className="rounded-xl bg-[#020617] p-3 text-xs text-slate-300 font-serif leading-relaxed max-h-36 overflow-y-auto border border-white/5">
                      {Array.isArray(ch.content) ? ch.content.join("\n\n") : (ch.content || "No body content.")}
                    </div>

                    {ch.bottomAuthorNote && (
                      <div className="rounded-lg bg-indigo-950/30 border border-indigo-500/20 p-2.5 text-xs text-indigo-200">
                        <strong>Bottom Author Note:</strong> {ch.bottomAuthorNote}
                      </div>
                    )}
                  </div>
                ))
              ) : (
                <div className="p-8 text-center text-slate-400 text-xs">
                  No published chapters logged for this title yet.
                </div>
              )}
            </div>

            <div className="border-t border-white/10 pt-4 flex items-center justify-between shrink-0">
              <span className="text-xs text-slate-400 font-mono">
                Total Chapters: {inspectedStory.chapters?.length || 0}
              </span>
              <button
                type="button"
                onClick={() => setInspectedStory(null)}
                className="px-5 py-2 rounded-xl bg-white/10 text-xs font-bold text-white hover:bg-white/20 transition-all cursor-pointer"
              >
                Close Drawer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL 2: STAFF MANUAL SPOTLIGHT PIN MODAL                 */}
      {/* ========================================================= */}
      {pinModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="w-full max-w-md rounded-3xl border border-white/15 bg-slate-950 p-6 sm:p-8 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2 text-orange-400">
                <Pin className="h-5 w-5" />
                <h3 className="text-lg font-black text-white">Staff Manual Spotlight Pin</h3>
              </div>
              <button
                onClick={() => setPinModalOpen(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleStaffPinSpotlight} className="space-y-4">
              <div>
                <label className="block text-xs font-black uppercase tracking-wider text-slate-300 mb-1.5">
                  Select Story to Feature
                </label>
                <select
                  value={pinStorySlug}
                  onChange={(e) => setPinStorySlug(e.target.value)}
                  required
                  style={{ colorScheme: "dark" }}
                  className="w-full h-11 rounded-xl border border-white/15 bg-slate-900 px-3 text-xs font-bold text-white outline-none focus:border-orange-500"
                >
                  <option value="" className="bg-[#0A1020] text-slate-400">-- Choose a Story --</option>
                  {stories.map((s) => (
                    <option key={s.slug} value={s.slug} className="bg-[#0A1020] text-slate-200">
                      {s.title} ({s.classification}) by {s.author.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-black uppercase tracking-wider text-slate-300 mb-1.5">
                  Pin Duration
                </label>
                <select
                  value={pinDurationDays}
                  onChange={(e) => setPinDurationDays(Number(e.target.value))}
                  style={{ colorScheme: "dark" }}
                  className="w-full h-11 rounded-xl border border-white/15 bg-slate-900 px-3 text-xs font-bold text-white outline-none focus:border-orange-500"
                >
                  <option value={1} className="bg-[#0A1020] text-slate-200">1 Day (24 Hours)</option>
                  <option value={3} className="bg-[#0A1020] text-slate-200">3 Days (Standard Staff Pin)</option>
                  <option value={7} className="bg-[#0A1020] text-slate-200">7 Days (Full Week Feature)</option>
                </select>
              </div>

              <div className="rounded-xl border border-orange-500/30 bg-orange-500/10 p-3 text-[11px] text-orange-200">
                Staff manual pins appear on the homepage Hero Spotlight carousel without deducting user credits.
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setPinModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-400 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!pinStorySlug}
                  className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-orange-500 to-amber-600 text-xs font-black text-slate-950 shadow-lg shadow-orange-950/40 hover:opacity-95 disabled:opacity-40 transition-all cursor-pointer"
                >
                  Pin Story
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL 3: OFFICIAL POLICY ENFORCEMENT & NOTICE DISPATCH    */}
      {/* ========================================================= */}
      {enforcementModal.isOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="w-full max-w-xl rounded-3xl border border-white/15 bg-slate-950 p-6 sm:p-8 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2.5">
                <div
                  className={`p-2 rounded-xl ${
                    enforcementModal.actionType === "UNPUBLISH"
                      ? "bg-amber-500/10 text-amber-400 border border-amber-500/30"
                      : enforcementModal.actionType === "RATING_CHANGE"
                      ? "bg-rose-500/10 text-rose-400 border border-rose-500/30"
                      : "bg-indigo-500/10 text-indigo-400 border border-indigo-500/30"
                  }`}
                >
                  <AlertTriangle className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-black text-white">
                    Official Policy Enforcement & Notice Dispatch
                  </h3>
                  <p className="text-[11px] text-slate-400 font-mono">
                    Target Story: <span className="text-white font-bold">{enforcementModal.storyTitle}</span> (Author: @{enforcementModal.authorUsername})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEnforcementModal((prev) => ({ ...prev, isOpen: false }))}
                className="text-slate-400 hover:text-white p-1 rounded-lg"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleExecuteEnforcement} className="space-y-4">
              {/* Action Preview Banner */}
              <div className="rounded-2xl border border-white/10 bg-slate-900/80 p-3.5 flex items-center justify-between gap-3 text-xs">
                <div>
                  <span className="text-[10px] font-mono text-slate-400 uppercase tracking-wider block">Action to Apply:</span>
                  <span className="font-bold text-white flex items-center gap-1.5 mt-0.5">
                    {enforcementModal.actionType === "UNPUBLISH" && (
                      <span className="text-amber-400">⚠️ Temporarily Unpublish / Hide Story</span>
                    )}
                    {enforcementModal.actionType === "RATING_CHANGE" && (
                      <span className="text-rose-400">🏷️ Escalate Content Rating to {enforcementModal.targetRating}</span>
                    )}
                    {enforcementModal.actionType === "POLICY_WARNING" && (
                      <span className="text-indigo-400">📢 Issue Official Policy Warning & Remediation Advisory</span>
                    )}
                  </span>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-[10px] font-mono font-bold text-emerald-400 shrink-0">
                  Prose Untouched
                </span>
              </div>

              {/* Policy Category Preset */}
              <div>
                <label className="block text-xs font-black uppercase tracking-wider text-slate-300 mb-1.5">
                  FicForge Policy Violation Reference
                </label>
                <select
                  value={enforcementModal.policyViolated}
                  onChange={(e) => {
                    const selected = e.target.value;
                    let newReason = enforcementModal.reason;
                    if (selected.includes("3.1")) {
                      newReason = `Following content inspection and reader reports, the content rating for "${enforcementModal.storyTitle}" has been reclassified to ${enforcementModal.targetRating || "EXPLICIT"} to ensure proper safety labeling for mature themes. Chapter prose remains untouched.`;
                    } else if (selected.includes("4.2")) {
                      newReason = `This manuscript contains graphic violence or sensitive themes that violate guidelines without mandatory warning labels. Content has been restricted pending rectification.`;
                    } else if (selected.includes("5.1")) {
                      newReason = `Fanfiction works must remain 100% free under FicForge Safe Harbor terms. Placing fanfiction chapters behind monetary paywalls is strictly prohibited.`;
                    } else if (selected.includes("6.3")) {
                      newReason = `A formal complaint has been filed regarding suspected unauthorized reproduction or plagiarism. Story is temporarily suspended while claims are investigated.`;
                    } else if (selected.includes("7.0")) {
                      newReason = `Story tags have been modified by moderation staff to ensure accurate catalog discovery and compliance with community safety standards.`;
                    } else if (selected.includes("2.4")) {
                      newReason = `Your story "${enforcementModal.storyTitle}" has been temporarily unpublished and hidden from public discovery pending safety review. Your original written chapter text remains 100% intact and preserved in your account.`;
                    }
                    setEnforcementModal((prev) => ({
                      ...prev,
                      policyViolated: selected,
                      reason: newReason,
                    }));
                  }}
                  style={{ colorScheme: "dark" }}
                  className="w-full h-11 rounded-xl border border-white/15 bg-slate-900 px-3 text-xs font-bold text-white outline-none focus:border-indigo-500"
                >
                  <option value="FicForge TOS §3.1 — Inaccurate / Misleading Age Rating" className="bg-[#0A1020] text-slate-200">
                    FicForge TOS §3.1 — Inaccurate / Misleading Age Rating
                  </option>
                  <option value="FicForge Community Guidelines §2.4 — Temporary Content Suspension" className="bg-[#0A1020] text-slate-200">
                    FicForge Community Guidelines §2.4 — Temporary Content Suspension
                  </option>
                  <option value="FicForge TOS §4.2 — Graphic Violence / Unlabeled Sensitive Themes" className="bg-[#0A1020] text-slate-200">
                    FicForge TOS §4.2 — Graphic Violence / Unlabeled Sensitive Themes
                  </option>
                  <option value="FicForge TOS §5.1 — Prohibited Commercialization / Paid Fanfiction Lock" className="bg-[#0A1020] text-slate-200">
                    FicForge TOS §5.1 — Prohibited Commercialization / Paid Fanfiction Lock
                  </option>
                  <option value="FicForge TOS §6.3 — Plagiarism / Suspected Stolen Content" className="bg-[#0A1020] text-slate-200">
                    FicForge TOS §6.3 — Plagiarism / Suspected Stolen Content
                  </option>
                  <option value="FicForge TOS §7.0 — Misleading / Prohibited Content Tags" className="bg-[#0A1020] text-slate-200">
                    FicForge TOS §7.0 — Misleading / Prohibited Content Tags
                  </option>
                  <option value="Custom Policy Violation Notice" className="bg-[#0A1020] text-slate-200">
                    Custom Policy Violation Notice
                  </option>
                </select>
              </div>

              {/* Notice Explanation to Author */}
              <div>
                <label className="block text-xs font-black uppercase tracking-wider text-slate-300 mb-1.5 flex items-center justify-between">
                  <span>Official Notice & Finding Explanation (Dispatched to Author)</span>
                  <span className="text-[10px] font-mono text-slate-400 lowercase">editable markdown</span>
                </label>
                <textarea
                  value={enforcementModal.reason}
                  onChange={(e) => setEnforcementModal((prev) => ({ ...prev, reason: e.target.value }))}
                  required
                  rows={4}
                  className="w-full rounded-xl border border-white/15 bg-slate-900 p-3 text-xs text-slate-200 outline-none focus:border-indigo-500 leading-relaxed font-sans"
                  placeholder="Enter detailed explanation of the policy violation and required author action..."
                />
              </div>

              {/* Appeal Eligibility Toggle */}
              <label className="flex items-center gap-3 p-3 rounded-xl border border-white/10 bg-slate-900/60 cursor-pointer hover:bg-slate-900 transition-colors">
                <input
                  type="checkbox"
                  checked={enforcementModal.isAppealable}
                  onChange={(e) => setEnforcementModal((prev) => ({ ...prev, isAppealable: e.target.checked }))}
                  className="h-4 w-4 rounded border-white/20 text-indigo-600 focus:ring-0 bg-slate-800"
                />
                <div className="text-xs">
                  <span className="font-bold text-white block">Allow In-App Author Appeal</span>
                  <span className="text-[11px] text-slate-400">Author can submit a formal counter-explanation from their account dashboard.</span>
                </div>
              </label>

              {/* Actions */}
              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setEnforcementModal((prev) => ({ ...prev, isOpen: false }))}
                  className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-400 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={enforcementModal.isLoading || !enforcementModal.reason.trim()}
                  className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-r from-red-600 to-rose-600 text-xs font-black text-white shadow-lg shadow-red-950/50 hover:opacity-95 disabled:opacity-40 transition-all cursor-pointer"
                >
                  {enforcementModal.isLoading ? (
                    <>
                      <div className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                      <span>Dispatching Notice...</span>
                    </>
                  ) : (
                    <>
                      <Send className="h-3.5 w-3.5" />
                      <span>Dispatch Notice & Apply Enforcement</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL 4: INAPPROPRIATE COMMENT REMOVAL MODAL              */}
      {/* ========================================================= */}
      {removeCommentModal.isOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="w-full max-w-lg rounded-3xl border border-white/15 bg-slate-950 p-6 sm:p-8 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <div className="flex items-center gap-2 text-rose-400">
                <ShieldAlert className="h-5 w-5" />
                <h3 className="text-lg font-black text-white">Remove Inappropriate Comment</h3>
              </div>
              <button
                type="button"
                onClick={() => setRemoveCommentModal((prev) => ({ ...prev, isOpen: false }))}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Target Comment Preview */}
            <div className="p-3.5 rounded-2xl bg-slate-900 border border-white/10 space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-white">Author: @{removeCommentModal.commentAuthor}</span>
                <span className="text-[11px] font-mono text-indigo-300">
                  {removeCommentModal.storyTitle} · Ch.{removeCommentModal.chapterNumber}
                </span>
              </div>
              <p className="text-xs text-slate-300 italic line-clamp-3 bg-black/30 p-2.5 rounded-xl border border-white/5 font-sans">
                "{removeCommentModal.commentText}"
              </p>
            </div>

            <form onSubmit={handleConfirmRemoveComment} className="space-y-4">
              {/* Policy Preset */}
              <div>
                <label className="block text-xs font-black uppercase tracking-wider text-slate-300 mb-1.5">
                  FicForge Community Violation Category
                </label>
                <select
                  value={removeCommentModal.reason}
                  onChange={(e) => setRemoveCommentModal((prev) => ({ ...prev, reason: e.target.value }))}
                  style={{ colorScheme: "dark" }}
                  className="w-full h-11 rounded-xl border border-white/15 bg-slate-900 px-3 text-xs font-bold text-white outline-none focus:border-rose-500"
                >
                  <option value="FicForge Community Guidelines §2.1 — Harassment, Hate Speech & Bullying" className="bg-[#0A1020] text-slate-200">
                    FicForge Community Guidelines §2.1 — Harassment, Hate Speech & Bullying
                  </option>
                  <option value="FicForge Community Guidelines §2.2 — Severe Unmarked Plot Spoilers" className="bg-[#0A1020] text-slate-200">
                    FicForge Community Guidelines §2.2 — Severe Unmarked Plot Spoilers
                  </option>
                  <option value="FicForge Community Guidelines §2.3 — Spam, Phishing, Scams or Unauthorized Advertising" className="bg-[#0A1020] text-slate-200">
                    FicForge Community Guidelines §2.3 — Spam, Phishing, Scams or Unauthorized Advertising
                  </option>
                  <option value="FicForge TOS §4.2 — Graphic Violence / Unsafe Explicit Themes" className="bg-[#0A1020] text-slate-200">
                    FicForge TOS §4.2 — Graphic Violence / Unsafe Explicit Themes
                  </option>
                  <option value="FicForge TOS §6.1 — Doxxing, Personal Threats or Impersonation" className="bg-[#0A1020] text-slate-200">
                    FicForge TOS §6.1 — Doxxing, Personal Threats or Impersonation
                  </option>
                  <option value="Custom Moderation Finding" className="bg-[#0A1020] text-slate-200">
                    Custom Moderation Finding
                  </option>
                </select>
              </div>

              {/* Finding details */}
              <div>
                <label className="block text-xs font-black uppercase tracking-wider text-slate-300 mb-1.5 flex items-center justify-between">
                  <span>Enforcement Finding & Justification (Logged to Audit Trail)</span>
                  <span className="text-[10px] font-mono text-emerald-400">immutable log</span>
                </label>
                <textarea
                  value={removeCommentModal.reason}
                  onChange={(e) => setRemoveCommentModal((prev) => ({ ...prev, reason: e.target.value }))}
                  required
                  rows={3}
                  className="w-full rounded-xl border border-white/15 bg-slate-900 p-3 text-xs text-slate-200 outline-none focus:border-rose-500 font-sans leading-relaxed"
                  placeholder="Enter specific finding reason for removing this comment..."
                />
              </div>

              {/* Actions */}
              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setRemoveCommentModal((prev) => ({ ...prev, isOpen: false }))}
                  className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-400 hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={removeCommentModal.isLoading || !removeCommentModal.reason.trim()}
                  className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-r from-red-600 to-rose-600 text-xs font-black text-white shadow-lg shadow-red-950/50 hover:opacity-95 disabled:opacity-40 transition-all cursor-pointer"
                >
                  {removeCommentModal.isLoading ? (
                    <>
                      <div className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                      <span>Removing...</span>
                    </>
                  ) : (
                    <>
                      <ShieldAlert className="h-3.5 w-3.5" />
                      <span>Confirm Removal & Log Audit</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL 5: TIERED USER COMMENT RESTRICTION (MUTE) MODAL     */}
      {/* ========================================================= */}
      {muteUserModal.isOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="w-full max-w-lg rounded-3xl border border-white/15 bg-slate-950 p-6 sm:p-8 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <div className="flex items-center gap-2 text-purple-400">
                <VolumeX className="h-5 w-5" />
                <h3 className="text-lg font-black text-white">Tiered Comment Restriction</h3>
              </div>
              <button
                type="button"
                onClick={() => setMuteUserModal((prev) => ({ ...prev, isOpen: false }))}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Target User Banner */}
            <div className="p-3.5 rounded-2xl bg-slate-900 border border-white/10 flex items-center justify-between">
              <div>
                <span className="text-xs text-slate-400 block">Target Account</span>
                <strong className="text-sm font-bold text-white block">
                  {muteUserModal.name} <span className="font-mono text-purple-300 font-normal">(@{muteUserModal.username})</span>
                </strong>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-purple-500/10 border border-purple-500/30 text-[10px] font-mono text-purple-300 font-bold">
                COMMUNITY ENFORCEMENT
              </span>
            </div>

            <form onSubmit={handleConfirmMuteUser} className="space-y-4">
              {/* Duration Tiers Selector */}
              <div>
                <label className="block text-xs font-black uppercase tracking-wider text-slate-300 mb-2">
                  Restriction Duration Tier
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  {[
                    { hours: 24, label: "24 Hours", tag: "⚡ Cool-off", desc: "First offense / heated dispute" },
                    { hours: 72, label: "3 Days", tag: "⏱️ Short Mute", desc: "Repeat disruption / flame wars" },
                    { hours: 168, label: "7 Days", tag: "📅 1 Week", desc: "Targeted harassment / slurs" },
                    { hours: 720, label: "30 Days", tag: "🛑 1 Month", desc: "Severe toxicity / persistent abuse" },
                    {
                      hours: -1,
                      label: "Indefinite Mute",
                      tag: "🛑 Super Admin Sign-Off",
                      desc:
                        currentUser?.role === "SUPER_ADMIN"
                          ? "Permanent restriction across all chapters (Direct Super Admin Executive Sign-off)"
                          : "Permanent restriction across all chapters (Escalates to Super Admin Review)",
                    },
                  ].map((tier) => (
                    <button
                      key={tier.hours}
                      type="button"
                      onClick={() => setMuteUserModal((prev) => ({ ...prev, durationHours: tier.hours }))}
                      className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                        tier.hours === -1 ? "col-span-2" : ""
                      } ${
                        muteUserModal.durationHours === tier.hours
                          ? tier.hours === -1
                            ? "border-red-500 bg-red-950/40 shadow-lg shadow-red-950/50"
                            : "border-purple-500 bg-purple-950/40 shadow-lg shadow-purple-950/50"
                          : tier.hours === -1
                          ? "border-red-500/30 bg-red-950/15 hover:bg-red-950/30 hover:border-red-500/50"
                          : "border-white/10 bg-slate-900/60 hover:bg-slate-900 hover:border-white/20"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <strong className="text-xs font-black text-white">{tier.label}</strong>
                        <span
                          className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full ${
                            tier.hours === -1
                              ? "text-red-300 bg-red-500/20 border border-red-500/40"
                              : "text-purple-300 bg-purple-500/20"
                          }`}
                        >
                          {tier.tag}
                        </span>
                      </div>
                      <span className="block text-[11px] text-slate-400 mt-1 leading-snug">{tier.desc}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Policy Preset */}
              <div>
                <label className="block text-xs font-black uppercase tracking-wider text-slate-300 mb-1.5">
                  Community Conduct Policy Violated
                </label>
                <select
                  value={muteUserModal.reason}
                  onChange={(e) => setMuteUserModal((prev) => ({ ...prev, reason: e.target.value }))}
                  style={{ colorScheme: "dark" }}
                  className="w-full h-11 rounded-xl border border-white/15 bg-slate-900 px-3 text-xs font-bold text-white outline-none focus:border-purple-500"
                >
                  <option value="FicForge Community Guidelines §2.1 — Harassment, Bullying or Abusive Language in Comments" className="bg-[#0A1020] text-slate-200">
                    FicForge Community Guidelines §2.1 — Harassment, Bullying or Abusive Language
                  </option>
                  <option value="FicForge Community Guidelines §2.2 — Severe Unmarked Plot Spoilers" className="bg-[#0A1020] text-slate-200">
                    FicForge Community Guidelines §2.2 — Severe Unmarked Plot Spoilers
                  </option>
                  <option value="FicForge Community Guidelines §2.3 — Hate Speech, Slurs or Targeted Toxicity" className="bg-[#0A1020] text-slate-200">
                    FicForge Community Guidelines §2.3 — Hate Speech, Slurs or Targeted Toxicity
                  </option>
                  <option value="FicForge Community Guidelines §2.4 — Spam, Self-Promotion, Scams or Unauthorized Advertising" className="bg-[#0A1020] text-slate-200">
                    FicForge Community Guidelines §2.4 — Spam, Scams or Advertising
                  </option>
                  <option value="FicForge TOS §6.1 — Doxxing, Personal Threats or Coordinated Trolling" className="bg-[#0A1020] text-slate-200">
                    FicForge TOS §6.1 — Doxxing, Personal Threats or Trolling
                  </option>
                  <option value="Custom Policy Violation Finding" className="bg-[#0A1020] text-slate-200">
                    Custom Policy Violation Finding
                  </option>
                </select>
              </div>

              {/* Staff Justification / Notes */}
              <div>
                <label className="block text-xs font-black uppercase tracking-wider text-slate-300 mb-1.5 flex items-center justify-between">
                  <span>Enforcement Finding & Justification</span>
                  <span className="text-[10px] font-mono text-purple-400">audit trail logged</span>
                </label>
                <textarea
                  value={muteUserModal.reason}
                  onChange={(e) => setMuteUserModal((prev) => ({ ...prev, reason: e.target.value }))}
                  required
                  rows={2}
                  className="w-full rounded-xl border border-white/15 bg-slate-900 p-3 text-xs text-slate-200 outline-none focus:border-purple-500 font-sans leading-relaxed"
                  placeholder="Enter specific justification for applying this mute..."
                />
              </div>

              {/* Dynamic Informational Guidance Notice */}
              {muteUserModal.durationHours === -1 ? (
                <div
                  className={`p-3.5 rounded-2xl border text-xs leading-relaxed space-y-1 ${
                    currentUser?.role === "SUPER_ADMIN"
                      ? "bg-amber-950/30 border-amber-500/40 text-amber-200"
                      : "bg-purple-950/30 border-purple-500/40 text-purple-200"
                  }`}
                >
                  <div className="font-bold flex items-center gap-1.5">
                    <ShieldAlert className="h-4 w-4 shrink-0 text-amber-400" />
                    <span>
                      {currentUser?.role === "SUPER_ADMIN"
                        ? "⚡ Direct Super Admin Executive Sign-Off"
                        : "🔒 Escalation to Super Admin Sign-Off Queue"}
                    </span>
                  </div>
                  <p className="text-[11px] opacity-90">
                    {currentUser?.role === "SUPER_ADMIN"
                      ? "As a Super Administrator, submitting this will immediately lock commenting privileges permanently and record executive sign-off in the immutable staff audit log."
                      : "As a Moderator, indefinite comment mutes require Super Admin approval. Submitting this will create a formal escalation request in the Super Admin Sign-Off Queue."}
                  </p>
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-purple-950/20 border border-purple-500/20 text-[11px] text-purple-200/90 leading-relaxed">
                  ℹ️ User will be blocked from posting comments on any chapter for the selected duration. Reading progress, library bookmarks, and author studio access remain completely unaffected.
                </div>
              )}

              {/* Actions */}
              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setMuteUserModal((prev) => ({ ...prev, isOpen: false }))}
                  className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-400 hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={muteUserModal.isLoading || !muteUserModal.reason.trim()}
                  className={`inline-flex items-center gap-2 px-6 py-2.5 rounded-xl text-xs font-black text-white shadow-lg transition-all cursor-pointer disabled:opacity-40 ${
                    muteUserModal.durationHours === -1
                      ? "bg-gradient-to-r from-red-600 to-rose-600 shadow-red-950/50 hover:opacity-95"
                      : "bg-gradient-to-r from-purple-600 to-indigo-600 shadow-purple-950/50 hover:opacity-95"
                  }`}
                >
                  {muteUserModal.isLoading ? (
                    <>
                      <div className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                      <span>Processing Restriction...</span>
                    </>
                  ) : (
                    <>
                      <VolumeX className="h-3.5 w-3.5" />
                      <span>
                        {muteUserModal.durationHours === -1
                          ? currentUser?.role === "SUPER_ADMIN"
                            ? "Sign-Off & Apply Indefinite Mute"
                            : "Escalate to Super Admin Queue"
                          : "Confirm Mute & Log Audit"}
                      </span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL 6: SUPER ADMIN INDEFINITE MUTE SIGN-OFF MODAL        */}
      {/* ========================================================= */}
      {signOffModal.isOpen && signOffModal.request && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="w-full max-w-lg rounded-3xl border border-white/15 bg-slate-950 p-6 sm:p-8 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <div className="flex items-center gap-2">
                {signOffModal.action === "APPROVE" ? (
                  <div className="p-2 rounded-xl bg-rose-500/10 text-rose-400 border border-rose-500/30">
                    <ShieldAlert className="h-5 w-5" />
                  </div>
                ) : (
                  <div className="p-2 rounded-xl bg-amber-500/10 text-amber-400 border border-amber-500/30">
                    <Check className="h-5 w-5" />
                  </div>
                )}
                <div>
                  <h3 className="text-base sm:text-lg font-black text-white">
                    {signOffModal.action === "APPROVE"
                      ? "Super Admin Sign-Off: Approve Indefinite Mute"
                      : "Super Admin Sign-Off: Reject / Downgrade Mute"}
                  </h3>
                  <p className="text-[11px] text-slate-400 font-mono">
                    Request ID: #{signOffModal.request.id.slice(0, 10)}...
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSignOffModal((prev) => ({ ...prev, isOpen: false }))}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Request Details Card */}
            <div className="p-4 rounded-2xl bg-slate-900 border border-white/10 space-y-2.5">
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-[10px] text-slate-400 font-mono uppercase">Target User</span>
                  <div className="text-sm font-bold text-white">
                    {signOffModal.request.targetUser?.profile?.displayName || `@${signOffModal.request.targetUser?.username}`}
                    <span className="text-xs font-mono text-purple-300 ml-1.5 font-normal">
                      (@{signOffModal.request.targetUser?.username})
                    </span>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-amber-500/10 border border-amber-500/30 text-[10px] font-mono text-amber-300 font-bold">
                  ESCALATED BY {signOffModal.request.requestedByName.toUpperCase()} ({signOffModal.request.requestedByRole})
                </span>
              </div>

              <div className="text-xs text-slate-300 pt-2 border-t border-white/5 space-y-1">
                <div className="text-[11px] font-bold text-rose-300">
                  Policy Violated: {signOffModal.request.reason}
                </div>
                {signOffModal.request.notes && (
                  <p className="text-[11px] text-slate-400 italic">
                    Moderator Findings: "{signOffModal.request.notes}"
                  </p>
                )}
              </div>
            </div>

            <form onSubmit={handleConfirmSignOff} className="space-y-4">
              {signOffModal.action === "REJECT" && (
                <div>
                  <label className="block text-xs font-black uppercase tracking-wider text-slate-300 mb-1.5">
                    Select Alternate Disposition
                  </label>
                  <select
                    value={signOffModal.downgradeHours}
                    onChange={(e) =>
                      setSignOffModal((prev) => ({ ...prev, downgradeHours: Number(e.target.value) }))
                    }
                    style={{ colorScheme: "dark" }}
                    className="w-full h-11 rounded-xl border border-white/15 bg-slate-900 px-3 text-xs font-bold text-white outline-none focus:border-amber-500"
                  >
                    <option value={0} className="bg-[#0A1020] text-slate-200">
                      Dismiss Completely (No Comment Restrictions)
                    </option>
                    <option value={72} className="bg-[#0A1020] text-slate-200">
                      Downgrade to 3 Days Temporary Mute (72 Hours)
                    </option>
                    <option value={168} className="bg-[#0A1020] text-slate-200">
                      Downgrade to 7 Days Temporary Mute (168 Hours)
                    </option>
                    <option value={720} className="bg-[#0A1020] text-slate-200">
                      Downgrade to 30 Days Temporary Mute (720 Hours)
                    </option>
                  </select>
                </div>
              )}

              <div>
                <label className="block text-xs font-black uppercase tracking-wider text-slate-300 mb-1.5 flex items-center justify-between">
                  <span>Super Admin Sign-Off Finding & Notes</span>
                  <span className="text-[10px] font-mono text-purple-400">audit trail logged</span>
                </label>
                <textarea
                  value={signOffModal.decisionNotes}
                  onChange={(e) => setSignOffModal((prev) => ({ ...prev, decisionNotes: e.target.value }))}
                  required
                  rows={3}
                  className="w-full rounded-xl border border-white/15 bg-slate-900 p-3 text-xs text-slate-200 outline-none focus:border-purple-500 font-sans leading-relaxed"
                  placeholder="Document Super Admin findings and justification for this final sign-off decision..."
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setSignOffModal((prev) => ({ ...prev, isOpen: false }))}
                  className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-400 hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={signOffModal.isLoading || !signOffModal.decisionNotes.trim()}
                  className={`inline-flex items-center gap-2 px-6 py-2.5 rounded-xl text-xs font-black text-white shadow-lg transition-all cursor-pointer disabled:opacity-40 ${
                    signOffModal.action === "APPROVE"
                      ? "bg-gradient-to-r from-red-600 to-rose-600 shadow-red-950/50 hover:opacity-95"
                      : "bg-gradient-to-r from-amber-600 to-orange-600 shadow-amber-950/50 hover:opacity-95"
                  }`}
                >
                  {signOffModal.isLoading ? (
                    <>
                      <div className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                      <span>Recording Sign-Off...</span>
                    </>
                  ) : signOffModal.action === "APPROVE" ? (
                    <>
                      <ShieldAlert className="h-3.5 w-3.5" />
                      <span>Approve & Sign-Off Indefinite Mute</span>
                    </>
                  ) : (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      <span>Reject / Downgrade Request</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL 7: ISSUE COMMUNITY GUIDELINES WARNING MODAL          */}
      {/* ========================================================= */}
      {warningModal.isOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="w-full max-w-lg rounded-3xl border border-amber-500/30 bg-slate-950 p-6 sm:p-8 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-400">
                  <AlertTriangle className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-black text-white">Issue Official Community Warning</h3>
                  <p className="text-[11px] text-slate-400">Formal conduct advisory placed on user moderation history</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setWarningModal((prev) => ({ ...prev, isOpen: false }))}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Target User Summary Card */}
            <div className="p-3.5 rounded-2xl bg-slate-900 border border-white/10 flex items-center justify-between">
              <div>
                <span className="text-[10px] text-slate-400 font-mono uppercase">Target Account</span>
                <div className="text-sm font-bold text-white">
                  {warningModal.name} <span className="text-xs text-amber-300 font-mono font-normal">(@{warningModal.username})</span>
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full text-[10px] font-mono bg-amber-500/10 border border-amber-500/30 text-amber-300 font-bold">
                OFFICIAL NOTICE
              </span>
            </div>

            <form onSubmit={handleConfirmIssueWarning} className="space-y-4">
              {/* Category Selector */}
              <div>
                <label className="block text-xs font-black uppercase tracking-wider text-slate-300 mb-1.5">
                  Select Violation Category
                </label>
                <select
                  value={warningModal.category}
                  onChange={(e) => handleWarningCategoryChange(e.target.value)}
                  style={{ colorScheme: "dark" }}
                  className="w-full h-11 rounded-xl border border-white/15 bg-slate-900 px-3 text-xs font-bold text-white outline-none focus:border-amber-500"
                >
                  <option value="HARASSMENT" className="bg-[#0A1020] text-slate-200">
                    Harassment, Bullying or Abusive Conduct (§3.1)
                  </option>
                  <option value="TOXICITY" className="bg-[#0A1020] text-slate-200">
                    Hate Speech, Slurs or Targeted Toxicity (§3.2)
                  </option>
                  <option value="UNMARKED_SPOILERS" className="bg-[#0A1020] text-slate-200">
                    Unmarked Major Story Spoilers in Public Space (§3.3)
                  </option>
                  <option value="SPAM_PROMOTION" className="bg-[#0A1020] text-slate-200">
                    Spam, Commercial Promotion, or Scams (§3.4)
                  </option>
                  <option value="INAPPROPRIATE_CONTENT" className="bg-[#0A1020] text-slate-200">
                    Explicit, Inappropriate or Unsafe Content (§3.5)
                  </option>
                  <option value="PLAGIARISM_COPYRIGHT" className="bg-[#0A1020] text-slate-200">
                    Suspected Plagiarism or Copyright Violation (§3.6)
                  </option>
                  <option value="COMMUNITY_CONDUCT" className="bg-[#0A1020] text-slate-200">
                    Violation of Community Conduct Standards (§3.7)
                  </option>
                </select>
              </div>

              {/* Policy Reference */}
              <div>
                <label className="block text-xs font-black uppercase tracking-wider text-slate-300 mb-1.5 flex items-center justify-between">
                  <span>Policy Reference Citation</span>
                  <span className="text-[10px] font-mono text-slate-400">official rules</span>
                </label>
                <input
                  type="text"
                  value={warningModal.policyRef}
                  onChange={(e) => setWarningModal((prev) => ({ ...prev, policyRef: e.target.value }))}
                  required
                  className="w-full h-10 rounded-xl border border-white/15 bg-slate-900 px-3 text-xs text-white outline-none focus:border-amber-500 font-mono"
                  placeholder="e.g. FicForge Community Guidelines §3.1"
                />
              </div>

              {/* Warning Reason / Staff Finding */}
              <div>
                <label className="block text-xs font-black uppercase tracking-wider text-slate-300 mb-1.5 flex items-center justify-between">
                  <span>Specific Infraction Reason & Notes</span>
                  <span className="text-[10px] font-mono text-amber-400">delivered to user</span>
                </label>
                <textarea
                  value={warningModal.reason}
                  onChange={(e) => setWarningModal((prev) => ({ ...prev, reason: e.target.value }))}
                  required
                  rows={3}
                  className="w-full rounded-xl border border-white/15 bg-slate-900 p-3 text-xs text-slate-200 outline-none focus:border-amber-500 font-sans leading-relaxed"
                  placeholder="Explain the specific violation context so the user understands how they breached conduct standards..."
                />
              </div>

              {/* Notice info */}
              <div className="p-3 rounded-xl bg-amber-950/20 border border-amber-500/20 text-[11px] text-amber-200/90 leading-relaxed space-y-1">
                <div className="font-bold flex items-center gap-1.5">
                  <AlertCircle className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                  <span>Permanent Moderation History Record</span>
                </div>
                <p>
                  This warning will increment the user's on-file warning count and send an official system notification to their in-app notification center. Repeated infractions escalate to tiered commenting mutes or temporary login suspensions.
                </p>
              </div>

              {/* Modal Actions */}
              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setWarningModal((prev) => ({ ...prev, isOpen: false }))}
                  className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-400 hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={warningModal.isLoading || !warningModal.reason.trim()}
                  className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-r from-amber-600 to-orange-600 text-xs font-black text-white hover:opacity-95 shadow-lg shadow-amber-950/50 transition-all cursor-pointer disabled:opacity-40"
                >
                  {warningModal.isLoading ? (
                    <>
                      <div className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                      <span>Dispatching Warning...</span>
                    </>
                  ) : (
                    <>
                      <AlertTriangle className="h-3.5 w-3.5" />
                      <span>Issue Official Warning</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL 8: USER MODERATION HISTORY & WARNINGS TIMELINE       */}
      {/* ========================================================= */}
      {historyModal.isOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="w-full max-w-2xl rounded-3xl border border-white/15 bg-slate-950 p-6 sm:p-8 space-y-5 shadow-2xl max-h-[85vh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between border-b border-white/10 pb-4 shrink-0">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-2xl bg-purple-500/10 border border-purple-500/30 text-purple-400">
                  <History className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-black text-white">
                    User Moderation History: @{historyModal.username}
                  </h3>
                  <p className="text-xs text-slate-400">
                    Chronological record of official warnings and conduct enforcement actions
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setHistoryModal((prev) => ({ ...prev, isOpen: false }))}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* User Standing Summary Card */}
            <div className="p-4 rounded-2xl bg-slate-900 border border-white/10 flex items-center justify-between shrink-0">
              <div>
                <span className="text-[10px] text-slate-400 font-mono uppercase">User Profile</span>
                <div className="text-sm font-bold text-white">
                  {historyModal.name} <span className="text-xs text-purple-300 font-mono font-normal">(@{historyModal.username})</span>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span
                  className={`px-3 py-1 rounded-full text-xs font-mono font-bold border ${
                    historyModal.warnings.length === 0
                      ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                      : historyModal.warnings.length < 3
                      ? "bg-amber-500/10 border-amber-500/30 text-amber-300"
                      : "bg-rose-500/15 border-rose-500/40 text-rose-300"
                  }`}
                >
                  {historyModal.warnings.length === 0
                    ? "✓ Clean Standing"
                    : `${historyModal.warnings.length} Active ${historyModal.warnings.length === 1 ? "Warning" : "Warnings"}`}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const target = { id: historyModal.userId, username: historyModal.username, name: historyModal.name };
                    setHistoryModal((prev) => ({ ...prev, isOpen: false }));
                    handleOpenIssueWarning(target);
                  }}
                  className="px-3 py-1 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-xs font-bold text-amber-300 transition-colors cursor-pointer"
                >
                  + Issue Warning
                </button>
              </div>
            </div>

            {/* Warnings Timeline List */}
            <div className="flex-1 overflow-y-auto space-y-3 pr-1">
              {historyModal.isLoading ? (
                <div className="py-12 text-center text-slate-400 space-y-2">
                  <div className="h-6 w-6 border-2 border-purple-500 border-t-transparent rounded-full animate-spin mx-auto" />
                  <p className="text-xs">Loading moderation records...</p>
                </div>
              ) : historyModal.warnings.length === 0 ? (
                <div className="py-12 text-center text-slate-400 rounded-2xl border border-white/5 bg-slate-900/40 p-6 space-y-2">
                  <CheckCircle2 className="h-10 w-10 text-emerald-400 mx-auto" />
                  <h4 className="text-sm font-bold text-white">Clean Moderation Record</h4>
                  <p className="text-xs text-slate-400 max-w-sm mx-auto">
                    This user has zero official community warnings on file. All community interactions adhere to platform standards.
                  </p>
                </div>
              ) : (
                historyModal.warnings.map((w, idx) => (
                  <div
                    key={w.id || idx}
                    className="p-4 rounded-2xl border border-white/10 bg-slate-900/70 space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40">
                          {w.category}
                        </span>
                        {w.policyRef && (
                          <span className="text-[11px] font-mono text-slate-400">
                            {w.policyRef}
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-slate-500 font-mono">
                        {new Date(w.createdAt).toLocaleString()}
                      </span>
                    </div>

                    <p className="text-xs text-slate-200 leading-relaxed font-sans whitespace-pre-wrap bg-slate-950/60 p-2.5 rounded-xl border border-white/5">
                      "{w.reason}"
                    </p>

                    <div className="flex items-center justify-between text-[10px] text-slate-400 font-mono pt-1">
                      <span>Issued By: <strong className="text-slate-300">{w.issuedBy}</strong></span>
                      <span className="text-emerald-400/80">Delivered to User Inbox</span>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Modal Footer */}
            <div className="flex items-center justify-end pt-3 border-t border-white/10 shrink-0">
              <button
                type="button"
                onClick={() => setHistoryModal((prev) => ({ ...prev, isOpen: false }))}
                className="px-5 py-2 rounded-xl text-xs font-bold text-slate-300 hover:text-white bg-white/5 hover:bg-white/10 transition-colors cursor-pointer"
              >
                Close History
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL 9: 4.7.3 TIERED ACCOUNT SUSPENSION MODAL             */}
      {/* ========================================================= */}
      {suspendModal.isOpen && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="w-full max-w-lg rounded-3xl border border-red-500/30 bg-slate-950 p-6 sm:p-8 space-y-5 shadow-2xl shadow-red-950/40">
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <div className="flex items-center gap-2.5 text-red-400">
                <div className="p-2 rounded-xl bg-red-500/10 border border-red-500/30">
                  <ShieldAlert className="h-5 w-5 text-red-400" />
                </div>
                <div>
                  <h3 className="text-lg font-black text-white">Tiered Account Suspension</h3>
                  <p className="text-xs text-slate-400">Full login lock & active session invalidation (4.7.3)</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSuspendModal((prev) => ({ ...prev, isOpen: false }))}
                className="text-slate-400 hover:text-white cursor-pointer p-1 rounded-lg hover:bg-white/5"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Target Account Badge */}
            <div className="p-3.5 rounded-2xl bg-slate-900 border border-white/10 flex items-center justify-between">
              <div>
                <span className="text-xs text-slate-400 block">Target Account</span>
                <strong className="text-sm font-bold text-white block">
                  {suspendModal.name} <span className="font-mono text-red-300 font-normal">(@{suspendModal.username})</span>
                </strong>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-red-500/10 border border-red-500/30 text-[10px] font-mono text-red-300 font-bold">
                LOGIN LOCKOUT
              </span>
            </div>

            <form onSubmit={handleConfirmSuspendUser} className="space-y-4">
              {/* Duration Tiers */}
              <div>
                <label className="block text-xs font-black uppercase tracking-wider text-slate-300 mb-2">
                  Suspension Duration Tier
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  {[
                    { hours: 24, label: "24 Hours", tag: "1 Day Lock", desc: "First severe offense or safety cool-off" },
                    { hours: 72, label: "3 Days", tag: "72h Lock", desc: "Repeated conduct breaches or toxicity" },
                    { hours: 168, label: "7 Days", tag: "1 Week Lock", desc: "Targeted harassment or ban evasion" },
                    { hours: 720, label: "30 Days", tag: "1 Month Lock", desc: "Persistent severe platform misconduct" },
                  ].map((tier) => (
                    <button
                      key={tier.hours}
                      type="button"
                      onClick={() => setSuspendModal((prev) => ({ ...prev, durationHours: tier.hours }))}
                      className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                        suspendModal.durationHours === tier.hours
                          ? "border-red-500 bg-red-950/50 shadow-lg shadow-red-950/60 ring-1 ring-red-500/50"
                          : "border-white/10 bg-slate-900/60 hover:bg-slate-900 hover:border-white/20"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <strong className="text-xs font-black text-white">{tier.label}</strong>
                        <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full text-red-300 bg-red-500/20 border border-red-500/30">
                          {tier.tag}
                        </span>
                      </div>
                      <span className="block text-[11px] text-slate-400 mt-1 leading-snug">{tier.desc}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Policy Reason */}
              <div>
                <label className="block text-xs font-black uppercase tracking-wider text-slate-300 mb-1.5">
                  Enforcement Policy Reason
                </label>
                <select
                  value={suspendModal.reason}
                  onChange={(e) => setSuspendModal((prev) => ({ ...prev, reason: e.target.value }))}
                  style={{ colorScheme: "dark" }}
                  className="w-full h-11 rounded-xl border border-white/15 bg-slate-900 px-3 text-xs font-bold text-white outline-none focus:border-red-500"
                >
                  <option value="FicForge Community Guidelines §3.1 — Severe Harassment, Bullying or Abusive Conduct" className="bg-[#0A1020] text-slate-200">
                    FicForge Community Guidelines §3.1 — Severe Harassment or Bullying
                  </option>
                  <option value="FicForge Community Guidelines §3.2 — Hate Speech, Slurs or Targeted Toxicity" className="bg-[#0A1020] text-slate-200">
                    FicForge Community Guidelines §3.2 — Hate Speech or Targeted Toxicity
                  </option>
                  <option value="FicForge TOS §6.1 — Doxxing, Personal Threats or Impersonation" className="bg-[#0A1020] text-slate-200">
                    FicForge TOS §6.1 — Doxxing, Personal Threats or Impersonation
                  </option>
                  <option value="FicForge Community Guidelines §3.4 — Systematic Spam, Scams or Coordinated Abuse" className="bg-[#0A1020] text-slate-200">
                    FicForge Community Guidelines §3.4 — Systematic Spam or Coordinated Abuse
                  </option>
                  <option value="FicForge Community Guidelines §3.6 — Egregious Plagiarism or DMCA Evasion" className="bg-[#0A1020] text-slate-200">
                    FicForge Community Guidelines §3.6 — Egregious Plagiarism or DMCA Evasion
                  </option>
                  <option value="Custom Trust & Safety Executive Determination" className="bg-[#0A1020] text-slate-200">
                    Custom Trust & Safety Executive Determination
                  </option>
                </select>
              </div>

              {/* Moderator Explanation */}
              <div>
                <label className="block text-xs font-black uppercase tracking-wider text-slate-300 mb-1.5">
                  Internal Staff Notes & Evidence
                </label>
                <textarea
                  value={suspendModal.notes}
                  onChange={(e) => setSuspendModal((prev) => ({ ...prev, notes: e.target.value }))}
                  rows={2}
                  placeholder="Reference incident tickets, warning records, or moderator observations..."
                  className="w-full rounded-xl border border-white/15 bg-slate-900 p-3 text-xs text-white placeholder-slate-500 outline-none focus:border-red-500"
                />
              </div>

              {/* Warning Notice Box */}
              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-300/90 flex items-start gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-400" />
                <span>
                  Suspending this user will immediately invalidate active sessions and reject subsequent login attempts with a 403 Forbidden code until the expiration timestamp.
                </span>
              </div>

              {/* Actions */}
              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setSuspendModal((prev) => ({ ...prev, isOpen: false }))}
                  className="px-4 py-2.5 rounded-xl border border-white/10 text-xs font-bold text-slate-300 hover:bg-white/5 transition-all cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={suspendModal.isLoading}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-red-600 to-rose-700 text-xs font-black text-white shadow-lg shadow-red-950/60 hover:opacity-95 transition-all disabled:opacity-50 cursor-pointer"
                >
                  {suspendModal.isLoading ? (
                    <RefreshCw className="h-4 w-4 animate-spin" />
                  ) : (
                    <Lock className="h-4 w-4" />
                  )}
                  <span>Confirm Account Suspension</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
