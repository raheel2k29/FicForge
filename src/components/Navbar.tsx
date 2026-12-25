"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useEffect, useRef, useMemo } from "react";
import {
  getCurrentUser,
  logoutUserAsync,
  clearLocalAuthState,
  saveLocalAuthState,
  AUTH_CHANNEL_NAME,
  AUTH_STORAGE_KEY,
  LEGACY_AUTH_STORAGE_KEY,
  UserSession,
  isUserAdmin,
} from "@/lib/authStore";
import { getBookmarkCount, syncUserBookmarksWithServer } from "@/lib/bookmarkStore";
import {
  categorizeNotification,
  getNotificationHref,
  NotificationCategory,
  AppNotification,
} from "@/lib/notificationCategories";
import {
  Menu,
  X,
  Sparkles,
  User,
  LogOut,
  PenTool,
  Bookmark,
  ShieldCheck,
  Bell,
  Zap,
  AlertTriangle,
  Check,
  ArrowRight,
} from "lucide-react";

export default function Navbar() {
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [currentUser, setCurrentUser] = useState<UserSession | null>(null);
  const [bookmarkCount, setBookmarkCount] = useState(0);
  const [unreadNoticeCount, setUnreadNoticeCount] = useState(0);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [notifOpen, setNotifOpen] = useState(false);
  const [activeNotifTab, setActiveNotifTab] = useState<NotificationCategory>("SPARKS");

  const bellWrapperRef = useRef<HTMLDivElement>(null);
  const hoverCloseTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const fetchNotificationsForUser = (userId: string) => {
    fetch(`/api/notifications?userId=${encodeURIComponent(userId)}`, {
      cache: "no-store",
      credentials: "include",
    })
      .then((res) => res.json())
      .then((data) => {
        if (data.success) {
          const list: AppNotification[] = Array.isArray(data.notifications) ? data.notifications : [];
          setNotifications(list);
          const actualUnread = list.filter((n) => !n.isRead).length;
          setUnreadNoticeCount(
            list.length === 0 ? 0 : typeof data.unreadCount === "number" ? data.unreadCount : actualUnread
          );
          if (list.length > 0) {
            const byTab: Record<NotificationCategory, AppNotification[]> = {
              SPARKS: [],
              COMMUNITY: [],
              POLICY: [],
            };
            list.forEach((n) => {
              byTab[categorizeNotification(n)].push(n);
            });
            setActiveNotifTab((curr) => {
              if (byTab[curr].some((n) => !n.isRead) || byTab[curr].length > 0) return curr;
              const unreadTab = (["SPARKS", "COMMUNITY", "POLICY"] as NotificationCategory[]).find((t) =>
                byTab[t].some((n) => !n.isRead)
              );
              if (unreadTab) return unreadTab;
              const nonEmptyTab = (["SPARKS", "COMMUNITY", "POLICY"] as NotificationCategory[]).find(
                (t) => byTab[t].length > 0
              );
              return nonEmptyTab || curr;
            });
          }
        }
      })
      .catch(() => {});
  };

  useEffect(() => {
    const applyLoggedOutUi = () => {
      setCurrentUser(null);
      setNotifications([]);
      setUnreadNoticeCount(0);
      setNotifOpen(false);
    };

    const verifyWithServer = () => {
      const localUser = getCurrentUser();
      setCurrentUser(localUser);
      setBookmarkCount(getBookmarkCount());

      if (localUser) {
        fetchNotificationsForUser(localUser.id);
        syncUserBookmarksWithServer().catch(() => {});
      } else {
        setNotifications([]);
        setUnreadNoticeCount(0);
      }

      // Server HTTP-only JWT cookie is the single source of truth.
      // Never auto-call /api/auth/login from localStorage; clear client state if server is unauthenticated.
      fetch("/api/auth/session", { cache: "no-store", credentials: "include" })
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (!data) return;
          if (data.authenticated && data.user) {
            if (
              !localUser ||
              data.user.role !== localUser.role ||
              data.user.id !== localUser.id ||
              data.user.sparksBalance !== localUser.sparksBalance ||
              data.user.membershipTier !== localUser.membershipTier
            ) {
              saveLocalAuthState(data.user);
              setCurrentUser(data.user);
              fetchNotificationsForUser(data.user.id);
              syncUserBookmarksWithServer(data.user.id).catch(() => {});
            } else if (getBookmarkCount() === 0) {
              syncUserBookmarksWithServer(data.user.id).catch(() => {});
            }
          } else {
            if (localUser) {
              clearLocalAuthState();
            }
            applyLoggedOutUi();
          }
        })
        .catch(() => {});
    };

    const syncLocalOnly = () => {
      const user = getCurrentUser();
      setCurrentUser(user);
      setBookmarkCount(getBookmarkCount());
      if (user) {
        fetchNotificationsForUser(user.id);
      } else {
        applyLoggedOutUi();
      }
    };

    const handleStorage = (e: StorageEvent) => {
      if (
        e.key === null ||
        e.key === AUTH_STORAGE_KEY ||
        e.key === LEGACY_AUTH_STORAGE_KEY
      ) {
        if (!e.newValue) {
          applyLoggedOutUi();
        } else {
          verifyWithServer();
        }
      } else {
        syncLocalOnly();
      }
    };

    const handleVisibilityOrFocus = () => {
      if (typeof document === "undefined" || !document.hidden) {
        verifyWithServer();
      }
    };

    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== "undefined") {
      try {
        channel = new BroadcastChannel(AUTH_CHANNEL_NAME);
        channel.onmessage = (event) => {
          if (event.data?.type === "LOGOUT") {
            clearLocalAuthState();
            applyLoggedOutUi();
          } else if (event.data?.type === "LOGIN") {
            verifyWithServer();
          }
        };
      } catch {}
    }

    verifyWithServer();
    window.addEventListener("ficforge_auth_changed", syncLocalOnly);
    window.addEventListener("ficforge_bookmarks_updated", syncLocalOnly);
    window.addEventListener("storage", handleStorage);
    window.addEventListener("focus", handleVisibilityOrFocus);
    document.addEventListener("visibilitychange", handleVisibilityOrFocus);

    return () => {
      window.removeEventListener("ficforge_auth_changed", syncLocalOnly);
      window.removeEventListener("ficforge_bookmarks_updated", syncLocalOnly);
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener("focus", handleVisibilityOrFocus);
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
      if (channel) channel.close();
    };
  }, []);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (bellWrapperRef.current && !bellWrapperRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setNotifOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEsc);
      if (hoverCloseTimer.current) clearTimeout(hoverCloseTimer.current);
    };
  }, []);

  const categorizedNotifications = useMemo(() => {
    const grouped: Record<NotificationCategory, AppNotification[]> = {
      SPARKS: [],
      COMMUNITY: [],
      POLICY: [],
    };
    notifications.forEach((n) => {
      grouped[categorizeNotification(n)].push(n);
    });
    return grouped;
  }, [notifications]);

  const unreadByTab = useMemo(() => {
    return {
      SPARKS: categorizedNotifications.SPARKS.filter((n) => !n.isRead).length,
      COMMUNITY: categorizedNotifications.COMMUNITY.filter((n) => !n.isRead).length,
      POLICY: categorizedNotifications.POLICY.filter((n) => !n.isRead).length,
    };
  }, [categorizedNotifications]);

  const handleMarkSingleRead = async (id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
    setUnreadNoticeCount((prev) => Math.max(0, prev - 1));
    try {
      await fetch("/api/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "MARK_READ", notificationId: id }),
      });
    } catch {}
  };

  const handleMarkAllNotificationsRead = async () => {
    if (!currentUser) return;
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    setUnreadNoticeCount(0);
    try {
      await fetch("/api/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "MARK_ALL_READ", userId: currentUser.id }),
      });
    } catch {}
  };

  const handleBellMouseEnter = () => {
    if (hoverCloseTimer.current) {
      clearTimeout(hoverCloseTimer.current);
      hoverCloseTimer.current = null;
    }
    setNotifOpen(true);
  };

  const handleBellMouseLeave = () => {
    if (hoverCloseTimer.current) clearTimeout(hoverCloseTimer.current);
    hoverCloseTimer.current = setTimeout(() => {
      setNotifOpen(false);
    }, 220);
  };

  const handleLogout = async () => {
    setNotifOpen(false);
    setCurrentUser(null);
    setNotifications([]);
    setUnreadNoticeCount(0);
    await logoutUserAsync();
  };

  // Suppress public reader navbar on administrative console routes
  if (pathname?.startsWith("/admin")) {
    return null;
  }

  return (
    <header className="sticky top-0 z-50 w-full border-b border-white/10 bg-[#050B16]/90 backdrop-blur-md">
      <div className="mx-auto flex h-[74px] max-w-[1220px] items-center justify-between px-3 sm:px-4">
        
        {/* Logo */}
        <Link href="/" className="flex items-center group shrink-0 py-0.5">
          <img
            src="/ficforge-logo.png"
            alt="FicForge — Read · Write · Forge"
            className="h-14 sm:h-16 w-auto object-contain group-hover:scale-[1.03] transition-transform"
          />
        </Link>

        {/* Desktop Navigation Links */}
        <nav className="hidden md:flex items-center gap-8 text-[15px] font-semibold text-slate-300">
          <Link href="/" className="text-white hover:text-white transition-colors">
            Home
          </Link>
          <Link href="/browse" className="hover:text-white transition-colors">
            Browse
          </Link>
          <Link href="/write" className="hover:text-white transition-colors">
            Write
          </Link>
          <Link href="/community" className="hover:text-white transition-colors">
            Community
          </Link>
          <Link href="/premium" className="hover:text-[#F97316] transition-colors">
            Premium
          </Link>
        </nav>

        {/* Right Action: Auth Session & Library Shortcut */}
        <div className="hidden md:flex items-center gap-3">
          {/* Quick Library Button */}
          <Link
            href="/library"
            className="relative flex items-center justify-center p-2 rounded-xl border border-white/10 bg-slate-900/80 hover:border-white/30 text-slate-300 hover:text-white transition-all"
            title={currentUser ? `Library (${bookmarkCount} saved)` : "Library (Sign in to access)"}
          >
            <Bookmark className={`h-4 w-4 ${currentUser && bookmarkCount > 0 ? "fill-[#6D5DFB] text-[#6D5DFB]" : ""}`} />
            {currentUser && bookmarkCount > 0 && (
              <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-[#6D5DFB] text-[9px] font-black text-white ring-2 ring-[#050B16]">
                {bookmarkCount}
              </span>
            )}
          </Link>

          {/* Categorized Notifications Bell Popover */}
          {currentUser && (
            <div
              ref={bellWrapperRef}
              onMouseEnter={handleBellMouseEnter}
              onMouseLeave={handleBellMouseLeave}
              className="relative"
            >
              <button
                type="button"
                onClick={() => setNotifOpen((prev) => !prev)}
                className={`relative flex items-center justify-center p-2 rounded-xl border transition-all cursor-pointer ${
                  notifOpen
                    ? "border-[#F97316]/60 bg-slate-800 text-white"
                    : "border-white/10 bg-slate-900/80 hover:border-white/30 text-slate-300 hover:text-white"
                }`}
                aria-label="Notifications"
                title="Notifications Center (Sparks, Community & Safety)"
              >
                <Bell className={`h-4 w-4 ${unreadNoticeCount > 0 ? "text-rose-400" : ""}`} />
                {unreadNoticeCount > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] px-1 items-center justify-center rounded-full bg-rose-600 text-[9px] font-black text-white ring-2 ring-[#050B16]">
                    {unreadNoticeCount > 99 ? "99+" : unreadNoticeCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 top-full mt-2.5 w-[400px] max-w-[92vw] rounded-2xl border border-white/15 bg-[#0A1020]/98 backdrop-blur-xl shadow-2xl shadow-black/80 overflow-hidden z-50 animate-in fade-in slide-in-from-top-2 duration-150">
                  {/* Popover Header */}
                  <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between bg-slate-950/70">
                    <div className="flex items-center gap-2">
                      <Bell className="h-4 w-4 text-[#F97316]" />
                      <strong className="text-sm font-black text-white">Notifications</strong>
                      {unreadNoticeCount > 0 && (
                        <span className="px-2 py-0.5 rounded-full bg-rose-500/20 border border-rose-500/40 text-[10px] font-mono font-bold text-rose-300">
                          {unreadNoticeCount} new
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      {unreadNoticeCount > 0 && (
                        <button
                          type="button"
                          onClick={handleMarkAllNotificationsRead}
                          className="text-[11px] font-bold text-slate-400 hover:text-emerald-300 transition-colors cursor-pointer"
                        >
                          Mark all read
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setNotifOpen(false)}
                        className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-white/5 cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* 3 Category Tabs */}
                  <div className="grid grid-cols-3 gap-1 p-1.5 bg-slate-950/90 border-b border-white/10">
                    <button
                      type="button"
                      onClick={() => setActiveNotifTab("SPARKS")}
                      className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl text-[11px] font-extrabold transition-all cursor-pointer ${
                        activeNotifTab === "SPARKS"
                          ? "bg-amber-500/20 border border-amber-500/40 text-amber-300 shadow-sm"
                          : "text-slate-400 hover:text-white hover:bg-white/5 border border-transparent"
                      }`}
                    >
                      <Zap className="h-3.5 w-3.5 shrink-0" />
                      <span>Sparks</span>
                      {unreadByTab.SPARKS > 0 && (
                        <span className="px-1.5 py-0.2 rounded-full bg-amber-500 text-slate-950 text-[9px] font-black">
                          {unreadByTab.SPARKS}
                        </span>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveNotifTab("COMMUNITY")}
                      className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl text-[11px] font-extrabold transition-all cursor-pointer ${
                        activeNotifTab === "COMMUNITY"
                          ? "bg-purple-500/20 border border-purple-500/40 text-purple-300 shadow-sm"
                          : "text-slate-400 hover:text-white hover:bg-white/5 border border-transparent"
                      }`}
                    >
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                      <span>Community</span>
                      {unreadByTab.COMMUNITY > 0 && (
                        <span className="px-1.5 py-0.2 rounded-full bg-purple-500 text-white text-[9px] font-black">
                          {unreadByTab.COMMUNITY}
                        </span>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => setActiveNotifTab("POLICY")}
                      className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl text-[11px] font-extrabold transition-all cursor-pointer ${
                        activeNotifTab === "POLICY"
                          ? "bg-rose-500/20 border border-rose-500/40 text-rose-300 shadow-sm"
                          : "text-slate-400 hover:text-white hover:bg-white/5 border border-transparent"
                      }`}
                    >
                      <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                      <span>Safety</span>
                      {unreadByTab.POLICY > 0 && (
                        <span className="px-1.5 py-0.2 rounded-full bg-rose-500 text-white text-[9px] font-black">
                          {unreadByTab.POLICY}
                        </span>
                      )}
                    </button>
                  </div>

                  {/* Notification List Body */}
                  <div className="max-h-[340px] overflow-y-auto divide-y divide-white/5">
                    {categorizedNotifications[activeNotifTab].length === 0 ? (
                      <div className="py-10 px-4 text-center space-y-1.5">
                        <div className="mx-auto h-9 w-9 rounded-full bg-white/5 border border-white/10 flex items-center justify-center text-slate-400">
                          {activeNotifTab === "SPARKS" ? (
                            <Zap className="h-4 w-4 text-amber-400" />
                          ) : activeNotifTab === "COMMUNITY" ? (
                            <AlertTriangle className="h-4 w-4 text-purple-400" />
                          ) : (
                            <ShieldCheck className="h-4 w-4 text-emerald-400" />
                          )}
                        </div>
                        <p className="text-xs font-bold text-slate-300">
                          {activeNotifTab === "SPARKS"
                            ? "No Sparks activity yet"
                            : activeNotifTab === "COMMUNITY"
                            ? "No community warnings or mutes"
                            : "No policy or safety notices"}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {activeNotifTab === "SPARKS"
                            ? "Tips earned, Sparks purchases, and payouts appear here."
                            : activeNotifTab === "COMMUNITY"
                            ? "Your community conduct standing is clean."
                            : "Story rating updates and DMCA notices appear here."}
                        </p>
                      </div>
                    ) : (
                      categorizedNotifications[activeNotifTab].slice(0, 15).map((item) => {
                        const isEarn =
                          item.title?.toLowerCase().includes("received") ||
                          item.title?.toLowerCase().includes("added") ||
                          item.title?.toLowerCase().includes("welcome");
                        const targetHref = getNotificationHref(item);
                        return (
                          <div
                            key={item.id}
                            className={`px-4 py-3 flex items-start gap-3 transition-colors hover:bg-white/[0.06] group ${
                              !item.isRead ? "bg-white/[0.03]" : ""
                            }`}
                          >
                            <Link
                              href={targetHref}
                              onClick={() => {
                                if (!item.isRead) handleMarkSingleRead(item.id);
                                setNotifOpen(false);
                              }}
                              className="flex items-start gap-3 flex-1 min-w-0 cursor-pointer"
                            >
                              <div
                                className={`mt-0.5 h-8 w-8 rounded-xl border flex items-center justify-center shrink-0 ${
                                  activeNotifTab === "SPARKS"
                                    ? isEarn
                                      ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-400"
                                      : "bg-amber-500/15 border-amber-500/30 text-amber-400"
                                    : activeNotifTab === "COMMUNITY"
                                    ? "bg-purple-500/15 border-purple-500/30 text-purple-400"
                                    : "bg-rose-500/15 border-rose-500/30 text-rose-400"
                                }`}
                              >
                                {activeNotifTab === "SPARKS" ? (
                                  <Zap className="h-4 w-4" />
                                ) : activeNotifTab === "COMMUNITY" ? (
                                  <AlertTriangle className="h-4 w-4" />
                                ) : (
                                  <ShieldCheck className="h-4 w-4" />
                                )}
                              </div>

                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <strong className="text-xs font-extrabold text-white group-hover:text-amber-300 transition-colors truncate">
                                    {item.title}
                                  </strong>
                                  <ArrowRight className="h-3 w-3 text-slate-500 group-hover:text-amber-300 group-hover:translate-x-0.5 transition-all shrink-0" />
                                </div>
                                <p className="text-[11px] text-slate-400 line-clamp-2 mt-0.5 leading-relaxed">
                                  {item.message}
                                </p>
                                {item.storyTitle && (
                                  <span className="block text-[10px] font-semibold text-amber-300/90 mt-1 truncate">
                                    Story: {item.storyTitle}
                                  </span>
                                )}
                                <div className="flex items-center gap-2 mt-1 text-[10px] font-mono text-slate-500">
                                  {item.actionTaken && (
                                    <span className="text-slate-300 font-bold">{item.actionTaken}</span>
                                  )}
                                  <span>· {new Date(item.createdAt).toLocaleDateString()}</span>
                                </div>
                              </div>
                            </Link>

                            {!item.isRead && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleMarkSingleRead(item.id);
                                }}
                                title="Mark as read"
                                className="p-1.5 rounded-md text-slate-400 hover:text-emerald-300 hover:bg-white/10 shrink-0 cursor-pointer"
                              >
                                <Check className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>

                  {/* Popover Footer */}
                  <div className="px-4 py-2.5 border-t border-white/10 bg-slate-950/90 flex items-center justify-between text-[11px]">
                    {activeNotifTab === "SPARKS" ? (
                      <Link
                        href="/creator-earnings"
                        onClick={() => setNotifOpen(false)}
                        className="font-bold text-emerald-400 hover:text-emerald-300 transition-colors"
                      >
                        Creator Earnings Vault →
                      </Link>
                    ) : (
                      <span className="text-slate-500 font-mono">Trust &amp; Safety Ledger</span>
                    )}
                    <Link
                      href={`/account?notifTab=${activeNotifTab}#notices`}
                      onClick={() => setNotifOpen(false)}
                      className="inline-flex items-center gap-1 font-extrabold text-[#F97316] hover:underline"
                    >
                      <span>View All in Account</span>
                      <ArrowRight className="h-3 w-3" />
                    </Link>
                  </div>
                </div>
              )}
            </div>
          )}

          {currentUser ? (
            <div className="flex items-center gap-3">
              {/* Sparks pill */}
              <Link
                href="/wallet"
                title="Open My Sparks Wallet & Transaction Ledger"
                className="flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 hover:bg-amber-500/20 px-3 py-1 text-xs font-bold text-amber-300 transition-all"
              >
                <span>⚡</span>
                <span>{currentUser.sparksBalance} Sparks</span>
              </Link>

              {/* Creator Studio Shortcut (Visible for all regular creators and moderators) */}
              {currentUser.role !== "SUPER_ADMIN" && (
                <Link
                  href="/write"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#6D5DFB]/40 bg-gradient-to-r from-indigo-500/15 via-purple-500/15 to-orange-500/15 hover:from-indigo-500/25 hover:to-orange-500/25 px-3.5 py-1.5 text-xs font-black text-white transition-all shadow-sm shadow-indigo-600/10"
                  title="Open Creator Studio & Manuscripts"
                >
                  <PenTool className="h-3.5 w-3.5 text-[#F97316]" />
                  Creator Studio
                </Link>
              )}

              {/* Staff / Moderator Desk Shortcut */}
              {isUserAdmin(currentUser) && (
                <Link
                  href="/admin"
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-1.5 text-xs font-black transition-all shadow-md ${
                    currentUser.role === "MODERATOR"
                      ? "border-indigo-500/40 bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-300 shadow-indigo-950/40"
                      : "border-red-500/40 bg-red-500/15 hover:bg-red-500/25 text-red-300 shadow-red-950/40"
                  }`}
                  title={currentUser.role === "MODERATOR" ? "Open Moderator Desk (/admin)" : "Access Administrative Control Console"}
                >
                  <ShieldCheck className={`h-3.5 w-3.5 ${currentUser.role === "MODERATOR" ? "text-indigo-400" : "text-red-400"}`} />
                  {currentUser.role === "MODERATOR" ? "Moderator Desk" : "Admin Console"}
                </Link>
              )}

              {/* Avatar & Profile */}
              <Link
                href={currentUser.role === "SUPER_ADMIN" ? "/admin" : "/account"}
                className="flex items-center gap-2 rounded-xl border border-white/10 bg-slate-900/80 px-2.5 py-1 hover:border-white/30 transition-all"
                title={currentUser.role === "SUPER_ADMIN" ? "Admin Console (/admin)" : "My Account (/account)"}
              >
                <img
                  src={
                    currentUser.avatarUrl &&
                    !currentUser.avatarUrl.includes("photo-1534528741775-53994a69daeb") &&
                    !currentUser.avatarUrl.includes("photo-1507003211169-0a1dd7228f2d")
                      ? currentUser.avatarUrl
                      : "/images/default-avatar.svg"
                  }
                  alt={currentUser.name}
                  className="h-6 w-6 rounded-full object-cover"
                />
                <div className="flex flex-col text-left">
                  <span className="text-xs font-bold text-white leading-tight">{currentUser.name}</span>
                  <span className={`text-[9px] font-black uppercase tracking-wider leading-tight ${
                    currentUser.role === "MODERATOR"
                      ? "text-indigo-400 font-bold"
                      : currentUser.role === "SUPER_ADMIN"
                      ? "text-red-400 font-bold"
                      : "text-amber-400"
                  }`}>
                    {currentUser.role === "MODERATOR"
                      ? "MODERATOR"
                      : currentUser.role === "SUPER_ADMIN"
                      ? "STAFF ADMIN"
                      : (currentUser.membershipTier || "Member")}
                  </span>
                </div>
              </Link>

              {/* Logout Button */}
              <button
                type="button"
                onClick={handleLogout}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/5 transition-colors"
                title="Log Out"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-3">
              <Link
                href="/register"
                className="text-xs font-bold text-slate-300 hover:text-white transition-colors"
              >
                Register
              </Link>
              <Link
                href="/login"
                className="rounded-lg bg-[#6D5DFB] hover:bg-[#5B4BE0] px-5 py-2 text-xs font-bold text-white shadow-md shadow-indigo-600/30 transition-all active:scale-95"
              >
                Log In
              </Link>
            </div>
          )}
        </div>

        {/* Mobile Hamburger Toggle */}
        <div className="flex md:hidden">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white focus:outline-none"
            aria-label="Toggle navigation menu"
          >
            {mobileMenuOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="border-b border-white/10 bg-[#070E1E] px-4 pt-3 pb-6 md:hidden">
          <div className="flex flex-col space-y-3">
            <Link
              href="/"
              onClick={() => setMobileMenuOpen(false)}
              className="px-3 py-2 text-sm font-semibold text-white hover:bg-slate-800 rounded-lg"
            >
              Home
            </Link>
            <Link
              href="/browse"
              onClick={() => setMobileMenuOpen(false)}
              className="px-3 py-2 text-sm font-semibold text-slate-300 hover:bg-slate-800 hover:text-white rounded-lg"
            >
              Browse
            </Link>
            <Link
              href="/library"
              onClick={() => setMobileMenuOpen(false)}
              className="px-3 py-2 text-sm font-semibold text-slate-300 hover:bg-slate-800 hover:text-white rounded-lg flex items-center justify-between"
            >
              <span className="flex items-center gap-2">
                <Bookmark className="h-4 w-4 text-[#6D5DFB]" />
                Library
              </span>
              {currentUser && bookmarkCount > 0 && (
                <span className="rounded-full bg-[#6D5DFB] px-2 py-0.5 text-[10px] font-black text-white">
                  {bookmarkCount}
                </span>
              )}
            </Link>
            <Link
              href="/write"
              onClick={() => setMobileMenuOpen(false)}
              className="px-3 py-2 text-sm font-semibold text-slate-300 hover:bg-slate-800 hover:text-white rounded-lg"
            >
              Write
            </Link>
            <Link
              href="/community"
              onClick={() => setMobileMenuOpen(false)}
              className="px-3 py-2 text-sm font-semibold text-slate-300 hover:bg-slate-800 hover:text-white rounded-lg"
            >
              Community
            </Link>
            <Link
              href="/premium"
              onClick={() => setMobileMenuOpen(false)}
              className="px-3 py-2 text-sm font-semibold text-[#F97316] hover:bg-slate-800 rounded-lg"
            >
              Premium
            </Link>

            <div className="pt-3 border-t border-white/10">
              {currentUser ? (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs text-slate-300">
                    <span>{currentUser.name}</span>
                    <Link
                      href="/wallet"
                      onClick={() => setMobileMenuOpen(false)}
                      className="text-amber-400 hover:text-amber-300 font-bold"
                    >
                      ⚡ {currentUser.sparksBalance} Sparks →
                    </Link>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      handleLogout();
                      setMobileMenuOpen(false);
                    }}
                    className="w-full text-left py-2 text-xs font-bold text-red-400"
                  >
                    Log Out
                  </button>
                </div>
              ) : (
                <div className="flex gap-2">
                  <Link
                    href="/login"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex-1 text-center py-2 rounded-lg bg-[#6D5DFB] text-xs font-bold text-white"
                  >
                    Log In
                  </Link>
                  <Link
                    href="/register"
                    onClick={() => setMobileMenuOpen(false)}
                    className="flex-1 text-center py-2 rounded-lg border border-white/20 text-xs font-bold text-slate-300"
                  >
                    Register
                  </Link>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
