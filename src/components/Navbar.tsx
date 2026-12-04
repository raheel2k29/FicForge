"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useEffect } from "react";
import { getCurrentUser, logoutUser, UserSession, isUserAdmin } from "@/lib/authStore";
import { getBookmarkCount } from "@/lib/bookmarkStore";
import { Menu, X, Sparkles, User, LogOut, PenTool, Bookmark, ShieldCheck, Bell } from "lucide-react";

export default function Navbar() {
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [currentUser, setCurrentUser] = useState<UserSession | null>(null);
  const [bookmarkCount, setBookmarkCount] = useState(0);
  const [unreadNoticeCount, setUnreadNoticeCount] = useState(0);

  useEffect(() => {
    const check = () => {
      const user = getCurrentUser();
      setCurrentUser(user);
      setBookmarkCount(getBookmarkCount());

      if (user) {
        fetch(`/api/notifications?userId=${encodeURIComponent(user.id)}`)
          .then((res) => res.json())
          .then((data) => {
            if (data.success) {
              setUnreadNoticeCount(data.unreadCount || 0);
            }
          })
          .catch(() => {});
      }

      // Always proactively verify server HTTP-only session cookie and re-sync live role & Sparks from DB
      fetch("/api/auth/session", { cache: "no-store" })
        .then((res) => res.json())
        .then((data) => {
          if (data.authenticated && data.user) {
            if (
              !user ||
              data.user.role !== user.role ||
              data.user.id !== user.id ||
              data.user.sparksBalance !== user.sparksBalance ||
              data.user.membershipTier !== user.membershipTier
            ) {
              localStorage.setItem("ficforge_auth_session_v1", JSON.stringify(data.user));
              localStorage.setItem("ficforge_user_session_v1", JSON.stringify(data.user));
              setCurrentUser(data.user);
            }
          } else if (!data.authenticated && user) {
            fetch("/api/auth/login", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                email: user.email,
                username: user.username,
                role: user.role,
                isDemo: user.username === "valerius_f",
              }),
            })
              .then((r) => r.json())
              .then((d) => {
                if (
                  d.user &&
                  (!user ||
                    d.user.role !== user.role ||
                    d.user.sparksBalance !== user.sparksBalance ||
                    d.user.membershipTier !== user.membershipTier)
                ) {
                  localStorage.setItem("ficforge_auth_session_v1", JSON.stringify(d.user));
                  localStorage.setItem("ficforge_user_session_v1", JSON.stringify(d.user));
                  setCurrentUser(d.user);
                }
              })
              .catch(() => {});
          }
        })
        .catch(() => {});
    };
    check();
    window.addEventListener("ficforge_auth_changed", check);
    window.addEventListener("ficforge_bookmarks_updated", check);
    window.addEventListener("storage", check);
    return () => {
      window.removeEventListener("ficforge_auth_changed", check);
      window.removeEventListener("ficforge_bookmarks_updated", check);
      window.removeEventListener("storage", check);
    };
  }, []);

  const handleLogout = () => {
    logoutUser();
  };

  // Suppress public reader navbar on administrative console routes
  if (pathname?.startsWith("/admin")) {
    return null;
  }

  return (
    <header className="sticky top-0 z-50 w-full border-b border-white/10 bg-[#050B16]/90 backdrop-blur-md">
      <div className="mx-auto flex h-20 max-w-[1180px] items-center justify-between px-4 sm:px-6">
        
        {/* Logo */}
        <Link href="/" className="flex items-center gap-3 group">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-tr from-[#6D5DFB] via-[#9333EA] to-[#F97316] text-2xl shadow-lg shadow-purple-900/30 group-hover:scale-105 transition-transform">
            🔥
          </div>
          <span className="text-2xl font-black tracking-tight text-white">
            Fic<span className="text-[#F97316]">Forge</span>
          </span>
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
            title={currentUser ? `Saved Library (${bookmarkCount} saved)` : "Saved Library (Sign in to access)"}
          >
            <Bookmark className={`h-4 w-4 ${currentUser && bookmarkCount > 0 ? "fill-[#6D5DFB] text-[#6D5DFB]" : ""}`} />
            {currentUser && bookmarkCount > 0 && (
              <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-[#6D5DFB] text-[9px] font-black text-white ring-2 ring-[#050B16]">
                {bookmarkCount}
              </span>
            )}
          </Link>

          {/* Official Trust & Safety Policy Notices Shortcut */}
          {currentUser && (
            <Link
              href="/account#notices"
              className="relative flex items-center justify-center p-2 rounded-xl border border-white/10 bg-slate-900/80 hover:border-white/30 text-slate-300 hover:text-white transition-all"
              title={unreadNoticeCount > 0 ? `${unreadNoticeCount} Unread Policy Notice(s)` : "Official Policy Notices & Appeals"}
            >
              <Bell className={`h-4 w-4 ${unreadNoticeCount > 0 ? "text-rose-400" : ""}`} />
              {unreadNoticeCount > 0 && (
                <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-rose-600 text-[9px] font-black text-white ring-2 ring-[#050B16] animate-pulse">
                  {unreadNoticeCount}
                </span>
              )}
            </Link>
          )}

          {currentUser ? (
            <div className="flex items-center gap-3">
              {/* Sparks pill */}
              <Link
                href="/premium#sparks-store"
                title="View Sparks Wallet & Buy Sparks"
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
                  src={currentUser.avatarUrl}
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
                Saved Library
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
                    <span className="text-amber-400 font-bold">⚡ {currentUser.sparksBalance} Sparks</span>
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
