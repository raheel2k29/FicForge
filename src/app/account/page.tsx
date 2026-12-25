"use client";

import Link from "next/link";
import { useState, useEffect, useMemo } from "react";
import {
  getCurrentUser,
  logoutUserAsync,
  syncServerSession,
  clearLocalAuthState,
  AUTH_CHANNEL_NAME,
  AUTH_STORAGE_KEY,
  LEGACY_AUTH_STORAGE_KEY,
  UserSession,
  isUserAdmin,
} from "@/lib/authStore";
import { getBookmarkCount, syncUserBookmarksWithServer } from "@/lib/bookmarkStore";
import { getAllStories, syncStoriesWithServer, filterStoriesForAuthor } from "@/lib/storyStore";
import {
  categorizeNotification,
  getNotificationHref,
  NotificationCategory,
} from "@/lib/notificationCategories";
import { RARITY_STYLES, BadgeRarity } from "@/lib/badges";
import {
  User,
  ShieldCheck,
  Bookmark,
  BookOpen,
  DollarSign,
  Sparkles,
  ArrowRight,
  LogOut,
  Edit3,
  HelpCircle,
  Crown,
  Lock,
  PenTool,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Send,
  Check,
  Heart,
  Zap,
  Bell,
  Users,
  UserCheck,
  Settings,
  LayoutDashboard,
  Award,
} from "lucide-react";

interface FollowedAuthor {
  id: string;
  username: string;
  name: string;
  avatarUrl: string;
  bio: string;
  isVerified: boolean;
  storiesCount: number;
  followersCount: number;
  totalViews: number;
  followedAt: string;
}

interface ModerationNotice {
  id: string;
  type: string;
  title: string;
  message: string;
  storyId?: string;
  storyTitle?: string;
  storySlug?: string;
  policyViolated?: string;
  actionTaken?: string;
  reason?: string;
  moderatorNotes?: string;
  isAppealable: boolean;
  appealStatus: "NONE" | "PENDING" | "UNDER_REVIEW" | "ACCEPTED" | "REJECTED";
  appealReason?: string;
  appealSubmittedAt?: string;
  appealDecisionNote?: string;
  isRead: boolean;
  createdAt: string;
}

export default function AccountPage() {
  const [currentUser, setCurrentUser] = useState<UserSession | null>(null);
  const [hasCheckedAuth, setHasCheckedAuth] = useState(false);
  const [activeSection, setActiveSection] = useState<"overview" | "following" | "achievements" | "notices" | "hub" | "settings">("overview");
  const [badgesList, setBadgesList] = useState<any[]>([]);
  const [earnedBadgeCount, setEarnedBadgeCount] = useState(0);
  const [showcasedBadgeIds, setShowcasedBadgeIds] = useState<string[]>([]);
  const [badgeFilter, setBadgeFilter] = useState<"ALL" | "EARNED" | "LOCKED" | "CREATOR" | "READER" | "SUPPORT" | "COMMUNITY">("ALL");
  const [savingShowcase, setSavingShowcase] = useState(false);
  const [bookmarkCount, setBookmarkCount] = useState(0);
  const [userStoryCount, setUserStoryCount] = useState(0);
  const [walletSummary, setWalletSummary] = useState<{
    balanceSparks: number;
    halfPassUnits: number;
    chapterPassesDisplay: string;
    nextPassExpiryAt: string | null;
    membershipTier: string;
    membershipStatus: string;
  } | null>(null);
  const [followingAuthors, setFollowingAuthors] = useState<FollowedAuthor[]>([]);
  const [followingExpanded, setFollowingExpanded] = useState(true);
  const [unfollowingId, setUnfollowingId] = useState<string | null>(null);

  // Official Policy Notices & Appeals State
  const [notifications, setNotifications] = useState<ModerationNotice[]>([]);
  const [unreadNoticesCount, setUnreadNoticesCount] = useState(0);
  const [activeNotifTab, setActiveNotifTab] = useState<"ALL" | NotificationCategory>("ALL");
  const [appealingNoticeId, setAppealingNoticeId] = useState<string | null>(null);
  const [appealText, setAppealText] = useState("");
  const [appealSubmitting, setAppealSubmitting] = useState(false);
  const [appealFeedback, setAppealFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);
  const [emailPrefs, setEmailPrefs] = useState({
    notifyNewStoryFromFollowed: true,
    notifyChapterUnlock: true,
    notifyCommentsAndReplies: true,
    notifySparksAndTips: true,
    notifyMarketingDigest: false,
  });
  const [savingEmailPrefKey, setSavingEmailPrefKey] = useState<string | null>(null);
  const [emailPrefFeedback, setEmailPrefFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const fetchFollowingAuthors = async () => {
    try {
      const res = await fetch("/api/follows", { cache: "no-store", credentials: "include" });
      const data = await res.json();
      if (data.success && Array.isArray(data.following)) {
        setFollowingAuthors(data.following);
      }
    } catch {}
  };

  const handleUnfollowAuthor = async (author: FollowedAuthor) => {
    if (unfollowingId) return;
    setUnfollowingId(author.username);
    try {
      const res = await fetch("/api/follows", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          action: "UNFOLLOW",
          authorUsername: author.username,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setFollowingAuthors((prev) =>
          prev.filter((a) => a.username.toLowerCase() !== author.username.toLowerCase())
        );
      }
    } catch {}
    finally {
      setUnfollowingId(null);
    }
  };

  const fetchUserNotifications = async (userId?: string) => {
    try {
      const res = await fetch(`/api/notifications${userId ? `?userId=${encodeURIComponent(userId)}` : ""}`);
      const data = await res.json();
      if (data.success && data.notifications) {
        setNotifications(data.notifications);
        setUnreadNoticesCount(data.unreadCount || 0);
      }
    } catch (e) {
      console.error("Failed to fetch notices:", e);
    }
  };

  const handleMarkNoticeRead = async (noticeId: string) => {
    try {
      await fetch("/api/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "MARK_READ", notificationId: noticeId }),
      });
      setNotifications((prev) =>
        prev.map((n) => (n.id === noticeId ? { ...n, isRead: true } : n))
      );
      setUnreadNoticesCount((prev) => Math.max(0, prev - 1));
    } catch {}
  };

  const handleMarkAllRead = async () => {
    try {
      await fetch("/api/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "MARK_ALL_READ", userId: currentUser?.id }),
      });
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadNoticesCount(0);
    } catch {}
  };

  const handleSubmitAppeal = async (noticeId: string) => {
    if (!appealText.trim() || appealText.trim().length < 10) {
      setAppealFeedback({
        type: "error",
        message: "Please provide a detailed appeal statement (minimum 10 characters).",
      });
      return;
    }

    setAppealSubmitting(true);
    try {
      const res = await fetch("/api/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "SUBMIT_APPEAL",
          notificationId: noticeId,
          appealReason: appealText.trim(),
        }),
      });
      const data = await res.json();
      if (data.success) {
        setNotifications((prev) =>
          prev.map((n) =>
            n.id === noticeId
              ? {
                  ...n,
                  appealStatus: "PENDING",
                  appealReason: appealText.trim(),
                  appealSubmittedAt: new Date().toISOString(),
                }
              : n
          )
        );
        setAppealFeedback({
          type: "success",
          message: data.message,
        });
        setAppealingNoticeId(null);
        setAppealText("");
      } else {
        setAppealFeedback({
          type: "error",
          message: data.message || "Failed to submit appeal.",
        });
      }
    } catch (err: any) {
      setAppealFeedback({
        type: "error",
        message: err.message || "Network error submitting appeal.",
      });
    } finally {
      setAppealSubmitting(false);
      setTimeout(() => setAppealFeedback(null), 5000);
    }
  };

  useEffect(() => {
    if (typeof window !== "undefined") {
      const sp = new URLSearchParams(window.location.search);
      const t = sp.get("notifTab")?.toUpperCase();
      if (t === "SPARKS" || t === "COMMUNITY" || t === "POLICY") {
        setActiveNotifTab(t);
        setActiveSection("notices");
      }
      const hash = window.location.hash.toLowerCase();
      if (hash === "#following") setActiveSection("following");
      else if (hash === "#achievements") setActiveSection("achievements");
      else if (hash === "#notices") setActiveSection("notices");
      else if (hash === "#hub") setActiveSection("hub");
      else if (hash === "#settings") setActiveSection("settings");
    }

    const loadUserData = (user: UserSession | null) => {
      setCurrentUser(user);
      setHasCheckedAuth(true);
      if (user) {
        setBookmarkCount(getBookmarkCount());
        syncUserBookmarksWithServer(user.id)
          .then(() => {
            setBookmarkCount(getBookmarkCount());
          })
          .catch(() => {});
        const allStories = Object.values(getAllStories());
        setUserStoryCount(filterStoriesForAuthor(allStories, user).length);
        syncStoriesWithServer().then((serverStories) => {
          if (serverStories) {
            setUserStoryCount(filterStoriesForAuthor(serverStories, user).length);
          }
        });
        fetchUserNotifications(user.id);
        fetchFollowingAuthors();
        fetch("/api/email-preferences", { cache: "no-store", credentials: "include" })
          .then((r) => r.json())
          .then((d) => {
            if (d?.success && d.preferences) {
              setEmailPrefs({
                notifyNewStoryFromFollowed: Boolean(d.preferences.notifyNewStoryFromFollowed),
                notifyChapterUnlock: Boolean(d.preferences.notifyChapterUnlock),
                notifyCommentsAndReplies: Boolean(d.preferences.notifyCommentsAndReplies),
                notifySparksAndTips: Boolean(d.preferences.notifySparksAndTips),
                notifyMarketingDigest: Boolean(d.preferences.notifyMarketingDigest),
              });
            }
          })
          .catch(() => {});
        fetch("/api/badges", { cache: "no-store" })
          .then((r) => r.json())
          .then((bData) => {
            if (bData.success && Array.isArray(bData.badges)) {
              setBadgesList(bData.badges);
              setEarnedBadgeCount(bData.earnedCount || 0);
              setShowcasedBadgeIds(bData.showcasedBadgeIds || []);
            }
          })
          .catch(() => {});
        fetch("/api/wallet", { cache: "no-store", credentials: "include" })
          .then((r) => r.json())
          .then((wData) => {
            if (wData.success && wData.wallet) {
              setWalletSummary({
                balanceSparks: wData.wallet.balanceSparks ?? 0,
                halfPassUnits: wData.wallet.halfPassUnits ?? 0,
                chapterPassesDisplay: wData.wallet.chapterPassesDisplay || "0 Passes",
                nextPassExpiryAt: wData.wallet.nextPassExpiryAt || null,
                membershipTier: wData.membership?.tier || "FREE",
                membershipStatus: wData.membership?.status || "INACTIVE",
              });
            }
          })
          .catch(() => {});
      } else {
        setNotifications([]);
        setUnreadNoticesCount(0);
        setFollowingAuthors([]);
        setWalletSummary(null);
      }
    };

    loadUserData(getCurrentUser());
    syncServerSession().then((verifiedUser) => {
      loadUserData(verifiedUser);
    });

    const handleAuthSync = () => loadUserData(getCurrentUser());
    const handleStorage = (e: StorageEvent) => {
      if (e.key === null || e.key === AUTH_STORAGE_KEY || e.key === LEGACY_AUTH_STORAGE_KEY) {
        if (!e.newValue) {
          loadUserData(null);
        } else {
          syncServerSession().then(loadUserData);
        }
      }
    };
    const handleFocus = () => {
      if (typeof document === "undefined" || !document.hidden) {
        syncServerSession().then(loadUserData);
      }
    };

    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== "undefined") {
      try {
        channel = new BroadcastChannel(AUTH_CHANNEL_NAME);
        channel.onmessage = (event) => {
          if (event.data?.type === "LOGOUT") {
            clearLocalAuthState();
            loadUserData(null);
          } else if (event.data?.type === "LOGIN") {
            syncServerSession().then(loadUserData);
          }
        };
      } catch {}
    }

    const handleBookmarksSync = () => setBookmarkCount(getBookmarkCount());

    window.addEventListener("ficforge_auth_changed", handleAuthSync);
    window.addEventListener("ficforge_bookmarks_updated", handleBookmarksSync);
    window.addEventListener("storage", handleStorage);
    window.addEventListener("focus", handleFocus);
    document.addEventListener("visibilitychange", handleFocus);
    return () => {
      window.removeEventListener("ficforge_auth_changed", handleAuthSync);
      window.removeEventListener("ficforge_bookmarks_updated", handleBookmarksSync);
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener("focus", handleFocus);
      document.removeEventListener("visibilitychange", handleFocus);
      if (channel) channel.close();
    };
  }, []);

  const filteredNotifications = useMemo(() => {
    if (activeNotifTab === "ALL") return notifications;
    return notifications.filter((n) => categorizeNotification(n) === activeNotifTab);
  }, [notifications, activeNotifTab]);

  const tabCounts = useMemo(() => {
    const counts = { ALL: notifications.length, SPARKS: 0, COMMUNITY: 0, POLICY: 0 };
    notifications.forEach((n) => {
      counts[categorizeNotification(n)] += 1;
    });
    return counts;
  }, [notifications]);

  const handleLogout = async () => {
    await logoutUserAsync();
    window.location.replace("/login");
  };

  // Auth loading state
  if (!hasCheckedAuth) {
    return (
      <div className="min-h-screen bg-[#050B16] flex items-center justify-center text-slate-500">
        <div className="flex flex-col items-center space-y-3">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-orange-500 border-t-transparent" />
          <span className="text-xs font-mono tracking-wider text-slate-400">LOADING ACCOUNT...</span>
        </div>
      </div>
    );
  }

  // Not authenticated: Auth Gate
  if (!currentUser) {
    return (
      <div className="min-h-[80vh] bg-[#050B16] text-white flex items-center justify-center px-4 py-16">
        <div className="max-w-md w-full rounded-3xl border border-white/10 bg-gradient-to-b from-slate-900 to-slate-950 p-8 sm:p-10 text-center shadow-2xl relative overflow-hidden">
          <div className="absolute top-0 right-0 w-64 h-64 bg-gradient-to-br from-[#6D5DFB]/15 to-[#F97316]/10 blur-3xl pointer-events-none" />

          <div className="h-16 w-16 rounded-2xl bg-gradient-to-tr from-[#6D5DFB]/20 to-[#F97316]/20 border border-white/15 flex items-center justify-center mx-auto mb-5 text-[#F97316] shadow-xl">
            <Lock className="h-8 w-8" />
          </div>

          <span className="text-[10px] font-mono font-bold tracking-widest uppercase text-[#F97316] bg-orange-500/10 border border-orange-500/30 px-3 py-1 rounded-full">
            AUTHENTICATION REQUIRED
          </span>

          <h1 className="text-2xl sm:text-3xl font-black text-white mt-3 tracking-tight">
            Sign In to Access Account
          </h1>

          <p className="text-xs sm:text-sm text-slate-400 mt-2 leading-relaxed">
            Please sign in with your FicForge account credentials to view your profile, Sparks balance, and personal reading library.
          </p>

          <div className="mt-8 space-y-3">
            <Link
              href="/login?redirect=/account"
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#6D5DFB] to-[#7C3AED] py-3.5 px-6 text-sm font-extrabold text-white shadow-lg shadow-indigo-600/30 hover:opacity-95 transition-all text-center"
            >
              <span>Sign In to FicForge</span>
              <ArrowRight className="h-4 w-4" />
            </Link>

            <Link
              href="/register?redirect=/account"
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-slate-800/80 hover:bg-slate-700/80 py-3.5 px-6 text-sm font-bold text-slate-200 hover:text-white transition-all text-center"
            >
              <span>Create Free Account</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  // Admin redirect notice
  if (isUserAdmin(currentUser)) {
    return (
      <div className="min-h-[80vh] bg-[#050B16] text-white flex items-center justify-center px-4 py-16 text-center">
        <div className="max-w-md w-full rounded-3xl border border-red-500/30 bg-slate-900/90 p-8 shadow-2xl">
          <ShieldCheck className="h-12 w-12 text-red-400 mx-auto mb-3" />
          <h2 className="text-xl font-black text-white">Staff Administrator Session</h2>
          <p className="text-xs text-slate-400 mt-1 mb-5">
            You are logged in with administrative privileges. Redirecting to Governance Console...
          </p>
          <Link
            href="/admin"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-red-600 text-xs font-black text-white shadow-lg shadow-red-950/50"
          >
            Open Admin Console <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    );
  }

  // Authenticated Normal User Hub
  const navItems: Array<{
    id: "overview" | "following" | "achievements" | "notices" | "hub" | "settings";
    label: string;
    icon: typeof LayoutDashboard;
    badge?: number;
    badgeTone?: "purple" | "orange" | "slate";
  }> = [
    { id: "overview", label: "Overview", icon: LayoutDashboard },
    {
      id: "following",
      label: "Following",
      icon: Users,
      badge: followingAuthors.length,
      badgeTone: "purple",
    },
    {
      id: "achievements",
      label: "Achievements",
      icon: Award,
      badge: earnedBadgeCount,
      badgeTone: "orange",
    },
    {
      id: "notices",
      label: "Notifications",
      icon: Bell,
      badge: unreadNoticesCount > 0 ? unreadNoticesCount : notifications.length > 0 ? notifications.length : undefined,
      badgeTone: unreadNoticesCount > 0 ? "orange" : "slate",
    },
    { id: "hub", label: "Creator & Library Hub", icon: Sparkles },
    { id: "settings", label: "Settings", icon: Settings },
  ];

  return (
    <div className="min-h-screen bg-[#050B16] text-white py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-[1320px] mx-auto">
        <div className="flex flex-col lg:flex-row gap-6 items-start">
          {/* Left Sidebar Menu */}
          <aside className="w-full lg:w-72 shrink-0 lg:sticky lg:top-24 space-y-4">
            {/* Compact Profile Identity Card */}
            <div className="rounded-3xl border border-white/10 bg-gradient-to-br from-slate-900 via-[#0A1020] to-slate-950 p-5 shadow-2xl">
              <div className="flex items-center gap-3.5">
                <div className="relative shrink-0">
                  <img
                    src={currentUser.avatarUrl || "/images/default-avatar.svg"}
                    alt={currentUser.name}
                    className="h-14 w-14 rounded-2xl object-cover border border-white/20 shadow-lg"
                  />
                  <span className="absolute -bottom-1.5 -right-1.5 rounded-full bg-amber-500 text-slate-950 px-1.5 py-0.5 text-[8px] font-black uppercase tracking-wider shadow">
                    {currentUser.membershipTier || "FREE"}
                  </span>
                </div>
                <div className="min-w-0 flex-1">
                  <h2 className="text-base font-black text-white truncate">{currentUser.name}</h2>
                  <p className="text-xs font-mono text-slate-400 truncate">@{currentUser.username}</p>
                  <p className="text-[11px] font-mono text-slate-500 truncate mt-0.5">{currentUser.email}</p>
                </div>
              </div>

              {showcasedBadgeIds.length > 0 && (
                <div className="mt-3 pt-3 border-t border-white/10">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-[10px] font-black uppercase tracking-wider text-amber-300">
                      Showcased Badges
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveSection("achievements")}
                      className="text-[10px] font-bold text-slate-400 hover:text-amber-300 transition-colors"
                    >
                      Edit →
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {showcasedBadgeIds.slice(0, 3).map((badgeId) => {
                      const badge = badgesList.find((b) => b.id === badgeId);
                      if (!badge) return null;
                      return (
                        <button
                          key={badge.id}
                          type="button"
                          onClick={() => setActiveSection("achievements")}
                          title={`${badge.name} — ${badge.requirement}`}
                          className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/30 bg-amber-500/10 px-2 py-1 text-[10px] font-bold text-amber-200 hover:border-amber-400/60 transition-colors"
                        >
                          {badge.assetUrl ? (
                            <img src={badge.assetUrl} alt={badge.name} className="h-4 w-4 rounded-full object-cover" />
                          ) : (
                            <span>🏅</span>
                          )}
                          <span className="truncate max-w-[110px]">{badge.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="mt-4 pt-3.5 border-t border-white/10 flex items-center justify-between gap-2">
                <Link
                  href="/wallet"
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-300 hover:text-amber-200 transition-colors"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {currentUser.sparksBalance ?? 0} Sparks →
                </Link>
                <span className="text-[11px] font-bold text-slate-400">
                  {userStoryCount} {userStoryCount === 1 ? "Story" : "Stories"}
                </span>
              </div>
            </div>

            {/* Sidebar Navigation */}
            <nav
              aria-label="Account sections"
              className="rounded-3xl border border-white/10 bg-slate-900/90 p-2.5 shadow-2xl grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-1 gap-1.5"
            >
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveSection(item.id);
                      if (typeof window !== "undefined") {
                        window.history.replaceState(null, "", item.id === "overview" ? "/account" : `/account#${item.id}`);
                      }
                    }}
                    className={`w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-2xl text-xs font-bold transition-all cursor-pointer ${
                      isActive
                        ? "bg-gradient-to-r from-[#6D5DFB]/25 to-purple-500/20 text-white border border-indigo-400/35 shadow-lg shadow-indigo-950/30"
                        : "text-slate-400 hover:text-white hover:bg-white/5 border border-transparent"
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon className={`h-4 w-4 shrink-0 ${isActive ? "text-indigo-300" : "text-slate-400"}`} />
                      <span className="truncate">{item.label}</span>
                    </span>
                    {typeof item.badge === "number" && (
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold shrink-0 ${
                          item.badgeTone === "orange"
                            ? "bg-[#F97316]/20 text-orange-300 border border-[#F97316]/40"
                            : item.badgeTone === "purple"
                            ? "bg-purple-500/20 text-purple-200 border border-purple-500/30"
                            : "bg-slate-800 text-slate-300 border border-white/10"
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>

            {/* Sidebar Quick Actions */}
            <div className="rounded-3xl border border-white/10 bg-slate-900/70 p-3 space-y-2">
              <Link
                href="/wallet"
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-2.5 text-xs font-black text-amber-300 hover:bg-amber-500/20 transition-all"
              >
                <Sparkles className="h-3.5 w-3.5" /> My Sparks Wallet
              </Link>
              <Link
                href="/edit-profile"
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3.5 py-2.5 text-xs font-bold text-slate-200 hover:text-white hover:bg-white/10 transition-all"
              >
                <Edit3 className="h-3.5 w-3.5" /> Edit Profile
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs font-bold text-red-300 hover:bg-red-500/20 transition-all cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" /> Log Out
              </button>
            </div>
          </aside>

          {/* Right Main Workspace */}
          <main className="flex-1 min-w-0 w-full space-y-6">
            {/* Global Feedback Banner */}
            {appealFeedback && (
              <div
                className={`p-4 rounded-2xl border text-xs font-bold flex items-center justify-between animate-in fade-in ${
                  appealFeedback.type === "success"
                    ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                    : "border-red-500/40 bg-red-500/15 text-red-300"
                }`}
              >
                <span>{appealFeedback.message}</span>
                <button
                  onClick={() => setAppealFeedback(null)}
                  className="text-slate-400 hover:text-white ml-2"
                >
                  ✕
                </button>
              </div>
            )}

            {/* Overview Panel */}
            {activeSection === "overview" && (
              <div className="space-y-6">
                {/* Hero Section */}
                <div className="rounded-3xl border border-white/10 bg-gradient-to-r from-slate-900 via-[#0A1020] to-slate-950 p-6 sm:p-8 shadow-2xl relative overflow-hidden">
                  <div className="flex flex-col sm:flex-row items-center sm:items-start gap-6">
                    <div className="relative">
                      <img
                        src={currentUser.avatarUrl || "/images/default-avatar.svg"}
                        alt={currentUser.name}
                        className="h-24 w-24 rounded-2xl object-cover border-2 border-white/20 shadow-xl"
                      />
                      <span className="absolute -bottom-2 -right-2 rounded-full bg-amber-500 text-slate-950 px-2 py-0.5 text-[9px] font-black uppercase tracking-wider shadow">
                        {currentUser.membershipTier || "FREE"}
                      </span>
                    </div>

                    <div className="flex-1 text-center sm:text-left space-y-1">
                      <div className="flex items-center justify-center sm:justify-start gap-2 flex-wrap">
                        <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                          {currentUser.name}
                        </h1>
                        <span className="text-xs font-mono text-slate-400 font-bold">
                          @{currentUser.username}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 font-mono">
                        {currentUser.email}
                      </p>
                      <div className="pt-2 flex items-center justify-center sm:justify-start gap-2 flex-wrap">
                        <Link
                          href="/wallet"
                          className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 hover:bg-amber-500/20 px-3 py-1 text-xs font-bold text-amber-300 transition-all"
                        >
                          <Sparkles className="h-3.5 w-3.5" />
                          {currentUser.sparksBalance ?? 0} Sparks Wallet →
                        </Link>
                        <span className="inline-flex items-center gap-1 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3 py-1 text-xs font-bold text-indigo-300">
                          <Bookmark className="h-3.5 w-3.5" />
                          {bookmarkCount} Saved Bookmarks
                        </span>
                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-bold text-emerald-300">
                          <BookOpen className="h-3.5 w-3.5" />
                          {userStoryCount} Published Stories
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveSection("following");
                            setFollowingExpanded(true);
                          }}
                          className="inline-flex items-center gap-1.5 rounded-full border border-purple-500/40 bg-purple-500/15 hover:bg-purple-500/25 px-3.5 py-1 text-xs font-bold text-purple-200 transition-all cursor-pointer"
                        >
                          <Users className="h-3.5 w-3.5 text-purple-300" />
                          <span>{followingAuthors.length} Following</span>
                        </button>
                        {notifications.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setActiveSection("notices")}
                            className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-bold transition-all cursor-pointer ${
                              unreadNoticesCount > 0
                                ? "border-rose-500/40 bg-rose-500/10 text-rose-300 animate-pulse hover:bg-rose-500/20"
                                : "border-slate-500/30 bg-slate-500/10 text-slate-300 hover:bg-slate-500/20"
                            }`}
                          >
                            <AlertTriangle className="h-3.5 w-3.5" />
                            {unreadNoticesCount > 0
                              ? `${unreadNoticesCount} Policy Notice${unreadNoticesCount > 1 ? "s" : ""}`
                              : `${notifications.length} Notices Logged`}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Reader Membership & Chapter Passes Card */}
                <div className="rounded-3xl border border-indigo-500/30 bg-gradient-to-br from-indigo-950/35 via-slate-900 to-slate-950 p-6 shadow-xl space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <Crown className="h-4 w-4 text-amber-400" />
                        <span className="text-xs font-black uppercase tracking-wider text-indigo-300">
                          Membership &amp; Chapter Passes
                        </span>
                        <span className="rounded-full border border-white/15 bg-white/10 px-2.5 py-0.5 text-[10px] font-black uppercase text-white">
                          {walletSummary
                            ? walletSummary.membershipStatus === "ACTIVE"
                              ? walletSummary.membershipTier.replace("_", " ")
                              : "FREE"
                            : currentUser.membershipPlan && currentUser.membershipPlan !== "FREE"
                              ? currentUser.membershipPlan.replace("_", " ")
                              : currentUser.membershipTier && currentUser.membershipTier !== "FREE"
                                ? currentUser.membershipTier.replace("_", " ")
                                : "FREE"}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400">
                        1 Full Pass covers up to <strong className="text-white">50 ⚡</strong> (½ Pass = <strong className="text-white">25 ⚡</strong>) on eligible Original 18+ chapters. Passes expire <strong className="text-slate-200">30 days</strong> after grant.
                      </p>
                    </div>

                    <div className="flex items-center gap-4 shrink-0">
                      <div className="rounded-2xl border border-indigo-400/30 bg-indigo-500/15 px-4 py-2.5 text-center">
                        <span className="block text-[10px] font-bold uppercase text-indigo-300">Chapter Passes</span>
                        <span className="text-lg font-black text-white">
                          {walletSummary?.chapterPassesDisplay || "0 Passes"}
                        </span>
                      </div>
                      <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-center">
                        <span className="block text-[10px] font-bold uppercase text-amber-300">Sparks</span>
                        <span className="text-lg font-black text-amber-400">
                          ⚡ {(walletSummary?.balanceSparks ?? currentUser.sparksBalance ?? 0).toLocaleString()}
                        </span>
                      </div>
                    </div>
                  </div>

                  {walletSummary?.nextPassExpiryAt && (() => {
                    const msLeft = new Date(walletSummary.nextPassExpiryAt).getTime() - Date.now();
                    const daysLeft = Math.max(0, Math.ceil(msLeft / 86400000));
                    const isExpiringSoon = daysLeft <= 5 && (walletSummary.halfPassUnits ?? 0) > 0;
                    return (
                      <div
                        className={`rounded-xl border px-3.5 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2 ${
                          isExpiringSoon
                            ? "border-amber-500/45 bg-amber-500/15 text-amber-200 font-bold"
                            : "border-white/10 bg-slate-950/60 text-slate-300"
                        }`}
                      >
                        <span className="flex items-center gap-2">
                          <Clock className={`h-3.5 w-3.5 ${isExpiringSoon ? "text-amber-400" : "text-indigo-400"}`} />
                          {isExpiringSoon
                            ? `Pre-Expiry Alert: ${walletSummary.chapterPassesDisplay} expiring in ${daysLeft} day(s) (${new Date(walletSummary.nextPassExpiryAt).toLocaleDateString()})!`
                            : `Next pass batch expires on ${new Date(walletSummary.nextPassExpiryAt).toLocaleDateString()} (${daysLeft} days remaining)`}
                        </span>
                        <div className="flex items-center gap-3">
                          <Link href="/browse" className="text-indigo-300 hover:text-white font-bold">
                            Use Passes →
                          </Link>
                          <Link href="/wallet" className="text-amber-300 hover:text-white font-bold">
                            Wallet Ledger →
                          </Link>
                        </div>
                      </div>
                    );
                  })()}
                </div>

                {/* Quick Summary Row: Following & Recent Notices */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  <div className="rounded-3xl border border-purple-500/25 bg-slate-900/90 p-6 flex flex-col justify-between gap-4 shadow-xl">
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <div className="p-2 rounded-xl bg-purple-500/15 border border-purple-500/30 text-purple-300">
                            <Users className="h-4 w-4" />
                          </div>
                          <h3 className="text-base font-black text-white">Following Authors</h3>
                        </div>
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold bg-purple-500/20 text-purple-200 border border-purple-500/30">
                          {followingAuthors.length}
                        </span>
                      </div>
                      {followingAuthors.length === 0 ? (
                        <p className="text-xs text-slate-400 leading-relaxed">
                          You are not following any authors yet. Follow creators from story pages or the Favorite Authors tab.
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {followingAuthors.slice(0, 3).map((author) => (
                            <div
                              key={author.id}
                              className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-slate-950/60 px-3 py-2"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <img
                                  src={author.avatarUrl || "/images/default-avatar.svg"}
                                  alt={author.name}
                                  className="h-8 w-8 rounded-lg object-cover border border-white/15 shrink-0"
                                />
                                <div className="min-w-0">
                                  <p className="text-xs font-bold text-white truncate">{author.name}</p>
                                  <p className="text-[10px] font-mono text-slate-400 truncate">@{author.username}</p>
                                </div>
                              </div>
                              <Link
                                href={`/author/${encodeURIComponent(author.username)}`}
                                className="text-[11px] font-bold text-indigo-300 hover:text-white shrink-0"
                              >
                                Profile →
                              </Link>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveSection("following")}
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-purple-300 hover:text-white transition-colors cursor-pointer"
                    >
                      Manage Following ({followingAuthors.length}) <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="rounded-3xl border border-white/10 bg-slate-900/90 p-6 flex flex-col justify-between gap-4 shadow-xl">
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <div className="p-2 rounded-xl bg-orange-500/15 border border-orange-500/30 text-[#F97316]">
                            <Bell className="h-4 w-4" />
                          </div>
                          <h3 className="text-base font-black text-white">Recent Notifications</h3>
                        </div>
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold bg-slate-800 text-slate-200 border border-white/10">
                          {unreadNoticesCount} Unread
                        </span>
                      </div>
                      {notifications.length === 0 ? (
                        <p className="text-xs text-slate-400 leading-relaxed">
                          Your inbox is clear. Sparks tips, new chapters, and policy notices will show up here.
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {notifications.slice(0, 3).map((n) => (
                            <div
                              key={n.id}
                              className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-slate-950/60 px-3 py-2"
                            >
                              <p className="text-xs font-semibold text-slate-200 truncate">{n.title}</p>
                              {!n.isRead && (
                                <span className="h-2 w-2 rounded-full bg-[#F97316] shrink-0" />
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveSection("notices")}
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-orange-300 hover:text-white transition-colors cursor-pointer"
                    >
                      Open Full Inbox <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Quick Hub Shortcuts */}
                <div className="rounded-3xl border border-white/10 bg-slate-900/80 p-6 space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="text-base font-black text-white">Quick Shortcuts</h3>
                    <button
                      type="button"
                      onClick={() => setActiveSection("hub")}
                      className="text-xs font-bold text-indigo-300 hover:text-white inline-flex items-center gap-1 cursor-pointer"
                    >
                      All Hub Tools <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <Link
                      href="/library"
                      className="rounded-2xl border border-white/10 bg-slate-950/70 p-4 hover:border-indigo-500/40 transition-all"
                    >
                      <Bookmark className="h-4 w-4 text-indigo-400 mb-2" />
                      <p className="text-xs font-black text-white">Library</p>
                    </Link>
                    <Link
                      href="/write"
                      className="rounded-2xl border border-white/10 bg-slate-950/70 p-4 hover:border-amber-500/40 transition-all"
                    >
                      <PenTool className="h-4 w-4 text-amber-400 mb-2" />
                      <p className="text-xs font-black text-white">Write Story</p>
                    </Link>
                    <Link
                      href="/my-stories"
                      className="rounded-2xl border border-white/10 bg-slate-950/70 p-4 hover:border-purple-500/40 transition-all"
                    >
                      <BookOpen className="h-4 w-4 text-purple-400 mb-2" />
                      <p className="text-xs font-black text-white">Creator Studio</p>
                    </Link>
                    <Link
                      href="/premium"
                      className="rounded-2xl border border-white/10 bg-slate-950/70 p-4 hover:border-amber-400/40 transition-all"
                    >
                      <Crown className="h-4 w-4 text-amber-300 mb-2" />
                      <p className="text-xs font-black text-white">VIP & Sparks</p>
                    </Link>
                  </div>
                </div>
              </div>
            )}

            {/* Achievements & Badges Section */}
            {activeSection === "achievements" && (
              <div id="achievements" className="rounded-3xl border border-amber-500/25 bg-slate-900/90 p-6 sm:p-8 space-y-6 shadow-2xl">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-4">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-amber-300">
                      <Award className="h-5 w-5" />
                    </div>
                    <div>
                      <h2 className="text-xl font-black text-white">Achievement Badges</h2>
                      <p className="text-xs text-slate-400">
                        Earned <strong className="text-amber-300">{earnedBadgeCount}</strong> of{" "}
                        <strong className="text-white">{badgesList.length || 30}</strong> milestones · Showcased:{" "}
                        <strong className="text-indigo-300">{showcasedBadgeIds.length}/3</strong>
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {(["ALL", "EARNED", "LOCKED", "CREATOR", "READER", "SUPPORT", "COMMUNITY"] as const).map((f) => (
                      <button
                        key={f}
                        type="button"
                        onClick={() => setBadgeFilter(f)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                          badgeFilter === f
                            ? "bg-amber-500 text-slate-950"
                            : "bg-slate-950 border border-white/10 text-slate-300 hover:text-white"
                        }`}
                      >
                        {f}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                  {badgesList
                    .filter((b) => {
                      if (badgeFilter === "EARNED") return b.earned;
                      if (badgeFilter === "LOCKED") return !b.earned;
                      if (["CREATOR", "READER", "SUPPORT", "COMMUNITY"].includes(badgeFilter)) {
                        return b.category === badgeFilter;
                      }
                      return true;
                    })
                    .map((b) => {
                      const style = RARITY_STYLES[b.rarity as BadgeRarity] || RARITY_STYLES.COMMON;
                      const isShowcased = showcasedBadgeIds.includes(b.id);
                      const pct = b.threshold > 0 ? Math.min(100, Math.round((b.progress / b.threshold) * 100)) : 0;

                      return (
                        <div
                          key={b.id}
                          className={`rounded-2xl border p-4 flex flex-col justify-between gap-3 transition-all ${
                            b.earned
                              ? `${style.border} bg-slate-950/80 shadow-lg`
                              : "border-white/10 bg-slate-950/40 opacity-65 grayscale"
                          }`}
                        >
                          <div className="flex items-start gap-3">
                            <div className={`h-16 w-16 rounded-2xl border ${style.border} ${style.bg} overflow-hidden shrink-0 flex items-center justify-center`}>
                              {b.assetUrl ? (
                                <img
                                  src={b.assetUrl}
                                  alt={b.name}
                                  className="h-full w-full object-cover"
                                />
                              ) : (
                                <div className="text-center">
                                  <Award className={`h-6 w-6 mx-auto ${style.text}`} />
                                </div>
                              )}
                            </div>

                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex items-center justify-between gap-1">
                                <span className={`rounded-full border px-2 py-0.5 text-[9px] font-black uppercase ${style.border} ${style.bg} ${style.text}`}>
                                  {style.label}
                                </span>
                                <span className="text-[10px] font-mono text-slate-500">Badge {b.number}/30</span>
                              </div>
                              <h3 className="text-sm font-black text-white truncate">{b.name}</h3>
                              <p className="text-[11px] text-slate-400 leading-snug">{b.requirement}</p>
                            </div>
                          </div>

                          <div className="space-y-2 pt-1">
                            {b.earned ? (
                              <div className="flex items-center justify-between gap-2 text-[11px]">
                                <span className="text-emerald-400 font-bold">
                                  ✓ Earned {b.earnedAt ? new Date(b.earnedAt).toLocaleDateString() : ""}
                                </span>
                                <button
                                  type="button"
                                  disabled={savingShowcase}
                                  onClick={async () => {
                                    const next = isShowcased
                                      ? showcasedBadgeIds.filter((id) => id !== b.id)
                                      : [...showcasedBadgeIds, b.id].slice(-3);
                                    setSavingShowcase(true);
                                    const res = await fetch("/api/badges", {
                                      method: "POST",
                                      headers: { "Content-Type": "application/json" },
                                      body: JSON.stringify({ action: "SET_SHOWCASE", badgeIds: next }),
                                    });
                                    const d = await res.json();
                                    if (d.success) setShowcasedBadgeIds(d.showcasedBadgeIds || []);
                                    setSavingShowcase(false);
                                  }}
                                  className={`px-2.5 py-1 rounded-lg text-[10px] font-black cursor-pointer ${
                                    isShowcased
                                      ? "bg-indigo-600 text-white"
                                      : "border border-white/15 bg-white/5 text-slate-300 hover:text-white"
                                  }`}
                                >
                                  {isShowcased ? "★ Showcased" : "Pin to Profile"}
                                </button>
                              </div>
                            ) : (
                              <div className="space-y-1">
                                <div className="flex justify-between text-[10px] text-slate-400 font-mono">
                                  <span>Progress</span>
                                  <span>{b.progress.toLocaleString()} / {b.threshold.toLocaleString()} ({pct}%)</span>
                                </div>
                                <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                                  <div
                                    className="h-full bg-amber-500/70 rounded-full"
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                </div>
              </div>
            )}

            {/* Following Authors Directory Section */}
            {activeSection === "following" && (
              <div id="following" className="rounded-3xl border border-purple-500/25 bg-slate-900/90 p-6 sm:p-8 space-y-5 shadow-2xl">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-2xl bg-purple-500/15 border border-purple-500/30 text-purple-300">
                <Users className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-xl font-black text-white flex items-center gap-2">
                  Following Authors
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-purple-500/20 text-purple-200 border border-purple-500/30">
                    {followingAuthors.length}
                  </span>
                </h2>
                <p className="text-xs text-slate-400">
                  Writers you follow — jump straight to their profile, read their stories, or gift Sparks.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 self-start sm:self-auto">
              <Link
                href="/browse?tab=authors"
                className="px-3 py-1.5 rounded-xl border border-amber-500/30 bg-amber-500/10 hover:bg-amber-500/20 text-xs font-bold text-amber-300 transition-all"
              >
                Browse Authors →
              </Link>
              <button
                type="button"
                onClick={() => setFollowingExpanded((prev) => !prev)}
                className="px-3 py-1.5 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 text-xs font-bold text-slate-300 transition-all cursor-pointer"
              >
                {followingExpanded ? "Hide" : "Show"}
              </button>
            </div>
          </div>

          {followingExpanded && (
            followingAuthors.length === 0 ? (
              <div className="rounded-2xl border border-white/10 bg-slate-950/50 p-8 text-center space-y-3">
                <Users className="h-8 w-8 text-slate-500 mx-auto" />
                <p className="text-sm font-bold text-slate-300">
                  You aren&apos;t following any authors yet.
                </p>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Explore creators in Browse → Favorite Authors and click Follow on writers whose stories you love.
                </p>
                <Link
                  href="/browse?tab=authors"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#F97316] to-amber-500 px-4 py-2 text-xs font-black text-slate-950 shadow-md"
                >
                  Discover Favorite Authors →
                </Link>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {followingAuthors.map((author) => (
                  <div
                    key={author.id}
                    className="rounded-2xl border border-white/10 bg-slate-950/60 p-4 flex flex-col justify-between gap-4 hover:border-purple-500/40 transition-all"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <Link
                        href={`/author/${encodeURIComponent(author.username)}`}
                        className="flex items-center gap-3 min-w-0 group"
                      >
                        <img
                          src={author.avatarUrl}
                          alt={author.name}
                          className="h-12 w-12 rounded-2xl object-cover border border-purple-500/30 shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <strong className="text-sm font-black text-white group-hover:text-amber-300 transition-colors truncate">
                              {author.name}
                            </strong>
                            {author.isVerified && (
                              <CheckCircle2 className="h-3.5 w-3.5 text-[#F97316] shrink-0" />
                            )}
                          </div>
                          <span className="text-xs font-mono text-slate-400 block truncate">
                            @{author.username} · {author.storiesCount} {author.storiesCount === 1 ? "story" : "stories"} · {author.followersCount} followers
                          </span>
                        </div>
                      </Link>

                      <button
                        type="button"
                        disabled={unfollowingId === author.username}
                        onClick={() => handleUnfollowAuthor(author)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/15 hover:border-red-500/40 hover:bg-red-500/15 hover:text-red-300 text-xs font-bold text-emerald-300 transition-all shrink-0 cursor-pointer"
                        title="Click to unfollow"
                      >
                        <UserCheck className="h-3.5 w-3.5" />
                        <span>{unfollowingId === author.username ? "..." : "Following"}</span>
                      </button>
                    </div>

                    <p className="text-xs text-slate-400 line-clamp-2 leading-relaxed">
                      {author.bio}
                    </p>

                    {(author as any).latestUpdate && (
                      <Link
                        href={
                          (author as any).latestUpdate.chapterSlug
                            ? `/story/${(author as any).latestUpdate.storySlug}/${(author as any).latestUpdate.chapterSlug}`
                            : `/story/${(author as any).latestUpdate.storySlug}`
                        }
                        className="rounded-xl border border-white/10 bg-slate-900/70 px-3 py-2 flex items-center justify-between gap-2 hover:border-amber-500/40 transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            {(author as any).latestUpdate.isRecent && (
                              <span className="rounded-full bg-emerald-500/20 border border-emerald-500/40 px-1.5 py-0.2 text-[9px] font-black uppercase text-emerald-300">
                                New
                              </span>
                            )}
                            <span className="text-[11px] font-bold text-white truncate">
                              {(author as any).latestUpdate.storyTitle}
                              {(author as any).latestUpdate.chapterNumber
                                ? ` • Ch. ${(author as any).latestUpdate.chapterNumber}`
                                : ""}
                            </span>
                          </div>
                          {(author as any).latestUpdate.updatedAt && (
                            <span className="text-[10px] text-slate-400 block">
                              Updated {new Date((author as any).latestUpdate.updatedAt).toLocaleDateString()}
                            </span>
                          )}
                        </div>
                        <ArrowRight className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                      </Link>
                    )}

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/5 text-xs">
                      <Link
                        href={`/author/${encodeURIComponent(author.username)}?gift=1`}
                        className="inline-flex items-center gap-1 font-bold text-amber-300 hover:text-amber-200"
                      >
                        <Zap className="h-3.5 w-3.5 text-amber-400 fill-amber-400" />
                        <span>Gift Sparks</span>
                      </Link>
                      <Link
                        href={`/author/${encodeURIComponent(author.username)}`}
                        className="font-bold text-indigo-300 hover:text-indigo-200"
                      >
                        View Stories →
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )
          )}
              </div>
            )}

            {/* Categorized Notification & Policy Center */}
            {activeSection === "notices" && (
              <div id="notices" className="rounded-3xl border border-white/10 bg-slate-900/90 p-6 sm:p-8 space-y-6 shadow-2xl">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-4">
            <div className="flex items-center gap-3">
              <div
                className={`p-2.5 rounded-2xl ${
                  unreadNoticesCount > 0
                    ? "bg-orange-500/15 border border-orange-500/30 text-[#F97316]"
                    : "bg-white/5 border border-white/10 text-slate-300"
                }`}
              >
                <Bell className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-xl font-black text-white flex items-center gap-2">
                  Notifications &amp; Account Activity
                  {unreadNoticesCount > 0 && (
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-rose-500/20 text-rose-300 border border-rose-500/30 animate-pulse">
                      {unreadNoticesCount} Unread
                    </span>
                  )}
                </h2>
                <p className="text-xs text-slate-400">
                  Track Sparks transactions, Community warnings, and Trust &amp; Safety policy updates in one organized inbox.
                </p>
              </div>
            </div>

            {unreadNoticesCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="px-3 py-1.5 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 text-xs font-bold text-slate-300 transition-all cursor-pointer self-start sm:self-auto"
              >
                Mark All as Read
              </button>
            )}
          </div>

          {/* Category Filter Tabs */}
          <div className="flex flex-wrap gap-2">
            {[
              { id: "ALL" as const, label: "All Activity", count: tabCounts.ALL },
              { id: "SPARKS" as const, label: "⚡ Sparks & Wallet", count: tabCounts.SPARKS },
              { id: "COMMUNITY" as const, label: "⚠️ Community & Warnings", count: tabCounts.COMMUNITY },
              { id: "POLICY" as const, label: "🛡️ Safety & Policy", count: tabCounts.POLICY },
            ].map((t) => {
              const active = activeNotifTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveNotifTab(t.id)}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-extrabold border transition-all cursor-pointer ${
                    active
                      ? t.id === "SPARKS"
                        ? "border-amber-500/50 bg-amber-500/20 text-amber-300"
                        : t.id === "COMMUNITY"
                        ? "border-purple-500/50 bg-purple-500/20 text-purple-300"
                        : t.id === "POLICY"
                        ? "border-rose-500/50 bg-rose-500/20 text-rose-300"
                        : "border-[#6D5DFB]/50 bg-[#6D5DFB]/20 text-white"
                      : "border-white/10 bg-slate-950/50 text-slate-400 hover:text-white hover:border-white/20"
                  }`}
                >
                  <span>{t.label}</span>
                  <span className="px-1.5 py-0.5 rounded-md bg-black/30 text-[10px] font-mono">
                    {t.count}
                  </span>
                </button>
              );
            })}
          </div>

          {filteredNotifications.length === 0 ? (
            <div className="py-8 text-center text-slate-400 border border-white/5 rounded-2xl bg-slate-950/40 p-6 space-y-2">
              {activeNotifTab === "SPARKS" ? (
                <Zap className="h-10 w-10 text-amber-400 mx-auto" />
              ) : (
                <ShieldCheck className="h-10 w-10 text-emerald-400 mx-auto" />
              )}
              <h4 className="text-sm font-bold text-white">
                {activeNotifTab === "SPARKS"
                  ? "No Sparks Wallet Notifications Yet"
                  : activeNotifTab === "COMMUNITY"
                  ? "Clean Community Standing"
                  : "No Policy Notices in This Category"}
              </h4>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                {activeNotifTab === "SPARKS"
                  ? "Sparks tips sent or received, PayPal purchases, and Creator Vault payouts will appear here."
                  : "No active items to display here right now."}
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredNotifications.map((notice) => {
                const category = categorizeNotification(notice);
                const isSparksNotice = category === "SPARKS";
                const isActivityNotice = notice.type === "SYSTEM" && !isSparksNotice;
                let badgeStyle = "bg-red-500/20 border-red-500/30 text-red-300";
                let integrityMessage = "Author Written Prose Integrity: Chapter prose remains 100% untouched and preserved in your account.";

                if (notice.type === "REPORT_ACTIONED") {
                  badgeStyle = "bg-emerald-500/20 border-emerald-500/40 text-emerald-300";
                  integrityMessage = "Trust & Safety: Thank you for reporting violations and helping maintain community safety standards.";
                } else if (notice.type === "REPORT_SUBMITTED") {
                  badgeStyle = "bg-amber-500/20 border-amber-500/40 text-amber-300";
                  integrityMessage = "Pending Review: Our moderation team reviews all flagged content against platform guidelines.";
                } else if (notice.type === "REPORT_DISMISSED") {
                  badgeStyle = "bg-sky-500/20 border-sky-500/40 text-sky-300";
                  integrityMessage = "Review Complete: Content was investigated and determined compliant with guidelines.";
                } else if (notice.type === "COMMENT_REMOVED") {
                  badgeStyle = "bg-rose-500/20 border-rose-500/40 text-rose-300";
                  integrityMessage = "Community Standards: Inappropriate or harassing comments are hidden to protect readers.";
                } else if (notice.type === "COMMENT_MUTED") {
                  badgeStyle = "bg-purple-500/20 border-purple-500/40 text-purple-300";
                  integrityMessage = "Community Conduct: Commenting privileges temporarily suspended for conduct violations.";
                } else if (notice.type === "COMMENT_UNMUTED") {
                  badgeStyle = "bg-emerald-500/20 border-emerald-500/40 text-emerald-300";
                  integrityMessage = "Account Status: Commenting privileges restored. Thank you for following community guidelines.";
                } else if (notice.type === "USER_WARNING") {
                  badgeStyle = "bg-amber-500/20 border-amber-500/40 text-amber-300";
                  integrityMessage = "Community Conduct Record: Official guideline warning on record. Please review community rules to maintain good standing.";
                } else if (notice.type === "SYSTEM") {
                  badgeStyle = "bg-emerald-500/20 border-emerald-500/40 text-emerald-300";
                  integrityMessage = isSparksNotice
                    ? "Wallet & Membership Ledger: Verified transaction confirmation."
                    : "";
                }

                return (
                  <div
                    key={notice.id}
                    className={`rounded-2xl border p-5 sm:p-6 transition-all ${
                      !notice.isRead
                        ? "border-rose-500/40 bg-slate-950/90 shadow-xl shadow-rose-950/10"
                        : "border-white/10 bg-slate-950/40"
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="space-y-1.5 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className={`px-2 py-0.5 rounded-md text-[10px] font-mono font-black uppercase tracking-wider border ${badgeStyle}`}>
                            {notice.actionTaken || "Policy Notice"}
                          </span>
                          {notice.policyViolated && (
                            <span className="text-[11px] font-mono font-bold text-slate-300 bg-white/5 border border-white/10 px-2 py-0.5 rounded-md">
                              {notice.policyViolated}
                            </span>
                          )}
                          <span className="text-[10px] font-mono text-slate-500">
                            {new Date(notice.createdAt).toLocaleString()}
                          </span>
                        </div>

                        <h3 className="text-base font-black text-white">
                          {notice.storySlug || isSparksNotice ? (
                            <Link
                              href={getNotificationHref(notice, "/premium#sparks-store")}
                              onClick={() => {
                                if (!notice.isRead) handleMarkNoticeRead(notice.id);
                              }}
                              className={`transition-colors inline-flex items-center gap-1.5 group ${
                                notice.storySlug ? "hover:text-amber-300" : "hover:text-emerald-300"
                              }`}
                            >
                              <span>{notice.title}</span>
                              <span
                                className={`text-xs opacity-75 group-hover:opacity-100 ${
                                  notice.storySlug ? "text-amber-400" : "text-emerald-400"
                                }`}
                              >
                                →
                              </span>
                            </Link>
                          ) : (
                            notice.title
                          )}
                        </h3>

                        {notice.storyTitle && (
                          <p className="text-xs text-slate-400">
                            {isSparksNotice ? "Story / Chapter:" : "Target Story:"}{" "}
                            {notice.storySlug ? (
                              <Link
                                href={`/story/${notice.storySlug}`}
                                className="font-bold text-amber-300 hover:text-amber-200 underline decoration-amber-500/40 underline-offset-2"
                              >
                                {notice.storyTitle}
                              </Link>
                            ) : (
                              <strong className="text-slate-200">{notice.storyTitle}</strong>
                            )}
                          </p>
                        )}

                        <div className="rounded-xl border border-white/10 bg-slate-900/80 p-3.5 text-xs text-slate-300 leading-relaxed space-y-1">
                          <strong
                            className={`text-[11px] font-mono uppercase tracking-wider block ${
                              isSparksNotice
                                ? "text-emerald-400"
                                : isActivityNotice
                                ? "text-indigo-300"
                                : "text-amber-300"
                            }`}
                          >
                            {isSparksNotice
                              ? "Wallet & Transaction Details:"
                              : isActivityNotice
                              ? "Activity Details:"
                              : "Official Moderation Finding:"}
                          </strong>
                          <p className="whitespace-pre-line">{notice.message || notice.reason}</p>
                        </div>

                        {integrityMessage && (
                          <div className="flex items-center gap-2 pt-1 text-[11px] font-mono text-emerald-400">
                            {isSparksNotice ? <Zap className="h-3.5 w-3.5 shrink-0" /> : <ShieldCheck className="h-3.5 w-3.5 shrink-0" />}
                            <span>{integrityMessage}</span>
                          </div>
                        )}
                      </div>

                    <div className="flex items-center sm:flex-col gap-2 shrink-0">
                      {!notice.isRead && (
                        <button
                          type="button"
                          onClick={() => handleMarkNoticeRead(notice.id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 text-xs font-bold text-slate-300 transition-all cursor-pointer"
                          title="Mark this notice as read"
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>Mark Read</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Appeal / Quick Links Section */}
                  <div className="mt-4 pt-4 border-t border-white/10">
                    {isSparksNotice ? (
                      <div className="flex items-center justify-between flex-wrap gap-2 text-xs">
                        <span className="text-slate-400 font-mono text-[11px]">
                          Verified in your Sparks &amp; Vault Ledger
                        </span>
                        <div className="flex items-center gap-3">
                          {notice.storySlug && (
                            <Link href={`/story/${notice.storySlug}`} className="font-bold text-indigo-300 hover:underline">
                              Open Story →
                            </Link>
                          )}
                          <Link href="/creator-earnings" className="font-bold text-emerald-400 hover:underline">
                            Creator Earnings →
                          </Link>
                          <Link href="/premium#sparks-store" className="font-bold text-amber-400 hover:underline">
                            Sparks Storefront →
                          </Link>
                        </div>
                      </div>
                    ) : notice.type === "COMMENT_REMOVED" || notice.type === "COMMENT_MUTED" || notice.type === "COMMENT_UNMUTED" ? (
                      <div className="flex items-center gap-2 text-[11px] font-mono text-slate-400 bg-white/[0.02] p-2.5 rounded-xl border border-white/5">
                        <span className="h-1.5 w-1.5 rounded-full bg-purple-400 shrink-0" />
                        <span>Community Moderation Record: Comment conduct enforcements are temporary community safety measures and not eligible for DMCA / Safe Harbor appeal.</span>
                      </div>
                    ) : notice.type?.startsWith("REPORT_") ? (
                      <div className="flex items-center gap-2 text-[11px] font-mono text-slate-400 bg-white/[0.02] p-2.5 rounded-xl border border-white/5">
                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shrink-0" />
                        <span>Trust & Safety Record: Reader report status logged to user trust & safety history.</span>
                      </div>
                    ) : notice.appealStatus === "NONE" ? (
                      notice.isAppealable ? (
                        appealingNoticeId === notice.id ? (
                          <div className="rounded-2xl border border-indigo-500/30 bg-indigo-950/20 p-4 space-y-3">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-black uppercase tracking-wider text-indigo-300">
                                Submit Formal Appeal to Trust & Safety
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  setAppealingNoticeId(null);
                                  setAppealText("");
                                }}
                                className="text-xs text-slate-400 hover:text-white"
                              >
                                Cancel
                              </button>
                            </div>
                            <p className="text-[11px] text-slate-300">
                              Please explain why this policy determination was in error, or describe the corrective changes you have made to your manuscript tags/ratings.
                            </p>
                            <textarea
                              value={appealText}
                              onChange={(e) => setAppealText(e.target.value)}
                              rows={3}
                              placeholder="State your appeal case with relevant details..."
                              className="w-full rounded-xl border border-white/15 bg-slate-900 p-3 text-xs text-white placeholder-slate-500 outline-none focus:border-indigo-500"
                            />
                            <div className="flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setAppealingNoticeId(null);
                                  setAppealText("");
                                }}
                                className="px-3 py-1.5 rounded-xl text-xs font-bold text-slate-400 hover:text-white"
                              >
                                Discard
                              </button>
                              <button
                                type="button"
                                disabled={appealSubmitting || appealText.trim().length < 10}
                                onClick={() => handleSubmitAppeal(notice.id)}
                                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-gradient-to-r from-indigo-500 to-purple-600 text-xs font-bold text-white shadow-md hover:opacity-95 disabled:opacity-40 transition-all cursor-pointer"
                              >
                                {appealSubmitting ? (
                                  <>
                                    <div className="h-3 w-3 animate-spin rounded-full border-2 border-white border-t-transparent" />
                                    <span>Submitting...</span>
                                  </>
                                ) : (
                                  <>
                                    <Send className="h-3 w-3" />
                                    <span>Submit Formal Appeal</span>
                                  </>
                                )}
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-center justify-between flex-wrap gap-2">
                            <span className="text-xs text-slate-400">
                              Believe this action was taken in error or have you made corrections?
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setAppealingNoticeId(notice.id);
                                setAppealText("");
                              }}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-indigo-500/40 bg-indigo-500/10 hover:bg-indigo-500/20 text-xs font-bold text-indigo-300 transition-all cursor-pointer"
                            >
                              <span>Submit Formal In-App Appeal</span>
                              <ArrowRight className="h-3 w-3" />
                            </button>
                          </div>
                        )
                      ) : notice.type !== "SYSTEM" ? (
                        <span className="text-[11px] font-mono text-slate-500">
                          This administrative determination is final and non-appealable.
                        </span>
                      ) : null
                    ) : notice.appealStatus === "PENDING" || notice.appealStatus === "UNDER_REVIEW" ? (
                      <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 space-y-1.5">
                        <div className="flex items-center gap-2 text-xs font-black text-amber-300">
                          <Clock className="h-4 w-4" />
                          <span>Appeal Under Administrative Review (10-14 Day Statutory Review Window)</span>
                        </div>
                        <p className="text-[11px] text-amber-200/80">
                          Your appeal has been registered in the Dispute Clearinghouse. An independent moderator will review your case.
                        </p>
                        {notice.appealReason && (
                          <div className="text-[11px] text-slate-300 bg-slate-950/60 p-2.5 rounded-lg border border-white/5 font-mono">
                            Your statement: "{notice.appealReason}"
                          </div>
                        )}
                      </div>
                    ) : notice.appealStatus === "ACCEPTED" ? (
                      <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 flex items-center gap-2.5 text-xs text-emerald-300">
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                        <div>
                          <strong className="block font-black">Appeal Accepted & Approved</strong>
                          <span className="text-[11px] text-emerald-200/80">
                            The moderation determination has been overturned. Your content has been restored.
                          </span>
                        </div>
                      </div>
                    ) : (
                      <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3.5 flex items-center gap-2.5 text-xs text-red-300">
                        <AlertTriangle className="h-4 w-4 shrink-0 text-red-400" />
                        <div>
                          <strong className="block font-black">Appeal Reviewed & Decision Upheld</strong>
                          <span className="text-[11px] text-red-200/80">
                            Trust & Safety staff has reviewed the case and determined the enforcement must stand.
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
            </div>
          )}
              </div>
            )}

            {/* Feature Hub Cards Grid */}
            {activeSection === "hub" && (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-5">
          <Link
            href="/library"
            className="rounded-2xl border border-white/10 bg-slate-900/80 p-6 hover:border-indigo-500/40 hover:bg-slate-900 transition-all group"
          >
            <div className="h-10 w-10 rounded-xl bg-indigo-500/20 border border-indigo-500/30 flex items-center justify-center text-indigo-400 mb-4 group-hover:scale-105 transition-transform">
              <Bookmark className="h-5 w-5" />
            </div>
            <h3 className="text-lg font-black text-white group-hover:text-indigo-300 transition-colors">
              Library
            </h3>
            <p className="text-xs text-slate-400 mt-1 leading-relaxed">
              Access your personal bookshelf, reading history, and offline synchronized chapters.
            </p>
            <span className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-indigo-400">
              View {bookmarkCount} Stories <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </Link>

          <Link
            href="/write"
            className="rounded-2xl border border-white/10 bg-slate-900/80 p-6 hover:border-orange-500/40 hover:bg-slate-900 transition-all group"
          >
            <div className="h-10 w-10 rounded-xl bg-orange-500/20 border border-orange-500/30 flex items-center justify-center text-[#F97316] mb-4 group-hover:scale-105 transition-transform">
              <PenTool className="h-5 w-5" />
            </div>
            <h3 className="text-lg font-black text-white group-hover:text-orange-300 transition-colors">
              Creator Studio
            </h3>
            <p className="text-xs text-slate-400 mt-1 leading-relaxed">
              Write new chapters, manage serialized stories, and import multi-chapter manuscripts.
            </p>
            <span className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-orange-400">
              Open Workshop <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </Link>

          <Link
            href="/my-stories"
            className="rounded-2xl border border-white/10 bg-slate-900/80 p-6 hover:border-purple-500/40 hover:bg-slate-900 transition-all group"
          >
            <div className="h-10 w-10 rounded-xl bg-purple-500/20 border border-purple-500/30 flex items-center justify-center text-purple-400 mb-4 group-hover:scale-105 transition-transform">
              <BookOpen className="h-5 w-5" />
            </div>
            <h3 className="text-lg font-black text-white group-hover:text-purple-300 transition-colors">
              My Stories Catalog
            </h3>
            <p className="text-xs text-slate-400 mt-1 leading-relaxed">
              Review published works, chapter word counts, reader engagement, and promotion status.
            </p>
            <span className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-purple-400">
              Manage Stories ({userStoryCount}) <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </Link>

          <Link
            href="/premium"
            className="rounded-2xl border border-white/10 bg-slate-900/80 p-6 hover:border-amber-500/40 hover:bg-slate-900 transition-all group"
          >
            <div className="h-10 w-10 rounded-xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center text-amber-400 mb-4 group-hover:scale-105 transition-transform">
              <Crown className="h-5 w-5" />
            </div>
            <h3 className="text-lg font-black text-white group-hover:text-amber-300 transition-colors">
              Membership & Sparks
            </h3>
            <p className="text-xs text-slate-400 mt-1 leading-relaxed">
              Explore Plus & Elite subscriber perks, ad-free reading, and monthly bonus Sparks.
            </p>
            <span className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-amber-400">
              Manage Tier ({currentUser.membershipTier || "FREE"}) <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </Link>

          <Link
            href="/support-creator"
            className="rounded-2xl border border-white/10 bg-slate-900/80 p-6 hover:border-rose-500/40 hover:bg-slate-900 transition-all group"
          >
            <div className="h-10 w-10 rounded-xl bg-rose-500/20 border border-rose-500/30 flex items-center justify-center text-rose-400 mb-4 group-hover:scale-105 transition-transform">
              <Heart className="h-5 w-5" />
            </div>
            <h3 className="text-lg font-black text-white group-hover:text-rose-300 transition-colors">
              Support Creators
            </h3>
            <p className="text-xs text-slate-400 mt-1 leading-relaxed">
              Gift Sparks to your favorite authors across FicForge to back their serialized writing.
            </p>
            <span className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-rose-400">
              Tip with Sparks <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </Link>

          <Link
            href="/creator-earnings"
            className="rounded-2xl border border-white/10 bg-slate-900/80 p-6 hover:border-emerald-500/40 hover:bg-slate-900 transition-all group"
          >
            <div className="h-10 w-10 rounded-xl bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center text-emerald-400 mb-4 group-hover:scale-105 transition-transform">
              <DollarSign className="h-5 w-5" />
            </div>
            <h3 className="text-lg font-black text-white group-hover:text-emerald-300 transition-colors">
              Creator Earnings
            </h3>
            <p className="text-xs text-slate-400 mt-1 leading-relaxed">
              Track creator tipping, Sparks conversion, and semi-monthly payout status.
            </p>
            <span className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-emerald-400">
              View Earnings Ledger <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </Link>

          <Link
            href="/help-center"
            className="rounded-2xl border border-white/10 bg-slate-900/80 p-6 hover:border-blue-500/40 hover:bg-slate-900 transition-all group"
          >
            <div className="h-10 w-10 rounded-xl bg-blue-500/20 border border-blue-500/30 flex items-center justify-center text-blue-400 mb-4 group-hover:scale-105 transition-transform">
              <HelpCircle className="h-5 w-5" />
            </div>
            <h3 className="text-lg font-black text-white group-hover:text-blue-300 transition-colors">
              FicForge Help Center
            </h3>
            <p className="text-xs text-slate-400 mt-1 leading-relaxed">
              Find answers regarding community guidelines, DMCA policies, and author tools.
            </p>
            <span className="mt-4 inline-flex items-center gap-1 text-xs font-bold text-blue-400">
              Get Support <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </Link>
              </div>
            )}

            {/* Account Settings & Preferences */}
            {activeSection === "settings" && (
              <div id="settings" className="rounded-3xl border border-white/10 bg-slate-900/90 p-6 sm:p-8 space-y-6 shadow-2xl">
                <div className="flex items-center gap-3 border-b border-white/10 pb-4">
                  <div className="p-2.5 rounded-2xl bg-indigo-500/15 border border-indigo-500/30 text-indigo-300">
                    <Settings className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="text-xl font-black text-white">Account Settings</h2>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Manage your profile identity, membership billing, and upcoming account preferences.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <Link
                    href="/edit-profile"
                    className="rounded-2xl border border-white/10 bg-slate-950/70 p-5 hover:border-indigo-500/40 transition-all group"
                  >
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <h3 className="text-sm font-black text-white group-hover:text-indigo-300 transition-colors">
                        Profile &amp; Public Identity
                      </h3>
                      <Edit3 className="h-4 w-4 text-indigo-400" />
                    </div>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      Update your display name, avatar, bio, and social links shown on your public author page.
                    </p>
                  </Link>

                  <Link
                    href="/premium"
                    className="rounded-2xl border border-white/10 bg-slate-950/70 p-5 hover:border-amber-500/40 transition-all group"
                  >
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <h3 className="text-sm font-black text-white group-hover:text-amber-300 transition-colors">
                        VIP Membership &amp; Sparks
                      </h3>
                      <Crown className="h-4 w-4 text-amber-400" />
                    </div>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      View your current plan ({currentUser.membershipTier || "FREE"}), buy Sparks, or manage VIP access.
                    </p>
                  </Link>

                  <Link
                    href="/moderation-appeals"
                    className="rounded-2xl border border-white/10 bg-slate-950/70 p-5 hover:border-rose-500/40 transition-all group"
                  >
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <h3 className="text-sm font-black text-white group-hover:text-rose-300 transition-colors">
                        Moderation &amp; Policy Appeals
                      </h3>
                      <ShieldCheck className="h-4 w-4 text-rose-400" />
                    </div>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      Review community guidelines, strike history, and submit formal appeals.
                    </p>
                  </Link>

                  <div className="rounded-2xl border border-white/10 bg-slate-950/70 p-5 md:col-span-2 space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-black text-white">
                          Email Notification Preferences
                        </h3>
                        <p className="text-xs text-slate-400 mt-0.5">
                          Control which emails FicForge sends to <span className="text-slate-200 font-mono">{currentUser.email}</span>. Security, password reset, and support ticket replies are always sent.
                        </p>
                      </div>
                      {emailPrefFeedback && (
                        <span
                          className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold ${
                            emailPrefFeedback.type === "success"
                              ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                              : "bg-red-500/20 text-red-300 border border-red-500/30"
                          }`}
                        >
                          {emailPrefFeedback.text}
                        </span>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {[
                        {
                          key: "notifyNewStoryFromFollowed" as const,
                          label: "New Story from Followed Authors",
                          desc: "Email when an author you follow publishes a new story.",
                        },
                        {
                          key: "notifyChapterUnlock" as const,
                          label: "Saved Story Chapter Unlocks",
                          desc: "Email when a Fast Pass chapter in your Library unlocks for free.",
                        },
                        {
                          key: "notifyCommentsAndReplies" as const,
                          label: "Comments & Replies",
                          desc: "Email when someone replies to your comment or comments on your story.",
                        },
                        {
                          key: "notifySparksAndTips" as const,
                          label: "Sparks & Creator Earnings",
                          desc: "Email alerts for tips received and creator earnings.",
                        },
                        {
                          key: "notifyMarketingDigest" as const,
                          label: "Platform Digest & Updates",
                          desc: "Occasional curated reading picks and FicForge feature updates.",
                        },
                      ].map((item) => {
                        const enabled = emailPrefs[item.key];
                        return (
                          <button
                            key={item.key}
                            type="button"
                            disabled={savingEmailPrefKey === item.key}
                            onClick={async () => {
                              const nextVal = !enabled;
                              setSavingEmailPrefKey(item.key);
                              setEmailPrefFeedback(null);
                              setEmailPrefs((prev) => ({ ...prev, [item.key]: nextVal }));
                              try {
                                const res = await fetch("/api/email-preferences", {
                                  method: "PATCH",
                                  headers: { "Content-Type": "application/json" },
                                  credentials: "include",
                                  body: JSON.stringify({ [item.key]: nextVal }),
                                });
                                const data = await res.json().catch(() => null);
                                if (!res.ok || !data?.success) {
                                  setEmailPrefs((prev) => ({ ...prev, [item.key]: enabled }));
                                  setEmailPrefFeedback({
                                    type: "error",
                                    text: data?.message || "Failed to save preference.",
                                  });
                                } else {
                                  if (data.preferences) {
                                    setEmailPrefs({
                                      notifyNewStoryFromFollowed: Boolean(data.preferences.notifyNewStoryFromFollowed),
                                      notifyChapterUnlock: Boolean(data.preferences.notifyChapterUnlock),
                                      notifyCommentsAndReplies: Boolean(data.preferences.notifyCommentsAndReplies),
                                      notifySparksAndTips: Boolean(data.preferences.notifySparksAndTips),
                                      notifyMarketingDigest: Boolean(data.preferences.notifyMarketingDigest),
                                    });
                                  }
                                  setEmailPrefFeedback({ type: "success", text: "Saved" });
                                  setTimeout(() => setEmailPrefFeedback(null), 2500);
                                }
                              } catch {
                                setEmailPrefs((prev) => ({ ...prev, [item.key]: enabled }));
                                setEmailPrefFeedback({
                                  type: "error",
                                  text: "Network error saving preference.",
                                });
                              } finally {
                                setSavingEmailPrefKey(null);
                              }
                            }}
                            className={`flex items-center justify-between gap-3 rounded-xl border p-3.5 text-left transition-all cursor-pointer ${
                              enabled
                                ? "border-emerald-500/35 bg-emerald-500/10"
                                : "border-white/10 bg-slate-900/70 opacity-75"
                            }`}
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-white">{item.label}</p>
                              <p className="text-[11px] text-slate-400 mt-0.5">{item.desc}</p>
                            </div>
                            <span
                              className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider ${
                                enabled
                                  ? "bg-emerald-500 text-slate-950"
                                  : "bg-slate-800 text-slate-400"
                              }`}
                            >
                              {enabled ? "ON" : "OFF"}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </main>
        </div>
      </div>
    </div>
  );
}
