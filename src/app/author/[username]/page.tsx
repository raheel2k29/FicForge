"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState, useEffect, useMemo, Suspense } from "react";
import { getCurrentUser, syncServerSession, UserSession } from "@/lib/authStore";
import { isStoryBookmarked, toggleStoryBookmark } from "@/lib/bookmarkStore";
import AuthRequiredModal from "@/components/AuthRequiredModal";
import {
  ArrowLeft,
  BookOpen,
  Bookmark,
  CheckCircle2,
  Eye,
  Heart,
  Sparkles,
  UserCheck,
  UserPlus,
  Users,
  X,
  Zap,
  Globe,
  Award,
} from "lucide-react";

interface AuthorDetail {
  id: string;
  username: string;
  name: string;
  avatarUrl: string;
  bannerUrl?: string | null;
  bio: string;
  isVerified: boolean;
  website?: string | null;
  twitter?: string | null;
  discord?: string | null;
  joinedAt: string;
  followersCount: number;
  storiesCount: number;
  totalViews: number;
  totalLikes: number;
  totalChapters: number;
  isFollowing: boolean;
  isSelf: boolean;
}

interface AuthorStoryItem {
  id: string;
  slug: string;
  title: string;
  synopsis: string;
  coverImageUrl: string;
  classification: "FANFICTION" | "ORIGINAL";
  rating: string;
  status: string;
  fandom?: string;
  genres: string[];
  stats: {
    chapterCount: number;
    words: number;
    views: number;
    likes: number;
    bookmarks: number;
  };
  updatedAt: string;
}

function AuthorProfileContent() {
  const params = useParams();
  const rawUsername = params?.username as string;
  const username = decodeURIComponent(rawUsername || "");

  const [author, setAuthor] = useState<AuthorDetail | null>(null);
  const [stories, setStories] = useState<AuthorStoryItem[]>([]);
  const [earnedBadges, setEarnedBadges] = useState<any[]>([]);
  const [showcasedBadgeIds, setShowcasedBadgeIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFoundError, setNotFoundError] = useState(false);

  const [currentUser, setCurrentUser] = useState<UserSession | null>(null);
  const [classificationFilter, setClassificationFilter] = useState<"ALL" | "ORIGINAL" | "FANFICTION">("ALL");
  const [savedMap, setSavedMap] = useState<Record<string, boolean>>({});
  const [followSubmitting, setFollowSubmitting] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Gift Sparks Modal
  const [giftModalOpen, setGiftModalOpen] = useState(false);
  const [giftAmount, setGiftAmount] = useState(50);
  const [customGift, setCustomGift] = useState("");
  const [walletBalance, setWalletBalance] = useState<number | null>(null);
  const [giftSubmitting, setGiftSubmitting] = useState(false);
  const [giftSuccess, setGiftSuccess] = useState(false);
  const [giftError, setGiftError] = useState<string | null>(null);

  // Auth Gate Modal
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalType, setAuthModalType] = useState<"bookmark" | "tip" | "general">("general");

  const loadAuthorData = () => {
    if (!username) return;
    setLoading(true);
    fetch(`/api/authors?username=${encodeURIComponent(username)}`, {
      cache: "no-store",
      credentials: "include",
    })
      .then((res) => res.json())
      .then((data) => {
        if (data?.success && data.author) {
          setAuthor(data.author);
          setStories(Array.isArray(data.stories) ? data.stories : []);
          fetch(`/api/badges?username=${encodeURIComponent(username)}`, { cache: "no-store" })
            .then((r) => r.json())
            .then((bData) => {
              if (bData.success) {
                setEarnedBadges(bData.earnedBadges || []);
                setShowcasedBadgeIds(bData.showcasedBadgeIds || []);
              }
            })
            .catch(() => {});
          const nextSaved: Record<string, boolean> = {};
          (data.stories || []).forEach((s: AuthorStoryItem) => {
            nextSaved[s.slug] = isStoryBookmarked(s.slug);
          });
          setSavedMap(nextSaved);
          setNotFoundError(false);
        } else {
          setNotFoundError(true);
        }
      })
      .catch(() => setNotFoundError(true))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    setCurrentUser(getCurrentUser());
    loadAuthorData();

    if (typeof window !== "undefined") {
      const sp = new URLSearchParams(window.location.search);
      if (sp.get("gift") === "1") {
        setTimeout(() => setGiftModalOpen(true), 300);
      }
    }

    const onAuth = () => {
      setCurrentUser(getCurrentUser());
      loadAuthorData();
    };
    window.addEventListener("ficforge_auth_changed", onAuth);
    return () => window.removeEventListener("ficforge_auth_changed", onAuth);
  }, [username]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 3000);
  };

  const handleToggleFollow = async () => {
    const user = getCurrentUser();
    if (!user) {
      setAuthModalType("general");
      setAuthModalOpen(true);
      return;
    }
    if (!author || author.isSelf || followSubmitting) return;

    setFollowSubmitting(true);
    try {
      const res = await fetch("/api/follows", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          action: "TOGGLE",
          authorUsername: author.username,
        }),
      });
      const data = await res.json();
      if (res.status === 401) {
        setAuthModalType("general");
        setAuthModalOpen(true);
        return;
      }
      if (data.success) {
        setAuthor((prev) =>
          prev
            ? {
                ...prev,
                isFollowing: Boolean(data.isFollowing),
                followersCount:
                  typeof data.followersCount === "number"
                    ? data.followersCount
                    : prev.followersCount,
              }
            : prev
        );
        showToast(
          data.isFollowing
            ? `Following ${author.name}! Saved to your Profile → Following.`
            : `Unfollowed ${author.name}`
        );
      } else {
        showToast(data.message || "Unable to update follow status.");
      }
    } catch {
      showToast("Network error updating follow status.");
    } finally {
      setFollowSubmitting(false);
    }
  };

  const handleOpenGiftModal = async () => {
    const user = getCurrentUser();
    if (!user) {
      setAuthModalType("tip");
      setAuthModalOpen(true);
      return;
    }
    setGiftError(null);
    setGiftSuccess(false);
    setWalletBalance(user.sparksBalance ?? 0);
    setGiftModalOpen(true);

    try {
      const res = await fetch("/api/wallet", { cache: "no-store", credentials: "include" });
      const data = await res.json();
      if (data.success && data.wallet) {
        setWalletBalance(data.wallet.balanceSparks);
      }
    } catch {}
  };

  const effectiveGiftSparks = customGift ? parseInt(customGift, 10) || 0 : giftAmount;

  const handleSendGift = async () => {
    if (!author || giftSubmitting) return;
    if (effectiveGiftSparks < 10) {
      setGiftError("Minimum Sparks gift is 10 Sparks.");
      return;
    }

    setGiftSubmitting(true);
    setGiftError(null);
    try {
      const res = await fetch("/api/wallet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          action: "TIP_CREATOR",
          creatorUsername: author.username,
          amount: effectiveGiftSparks,
        }),
      });
      const data = await res.json();
      if (data.success) {
        if (typeof data.sparksBalance === "number") {
          setWalletBalance(data.sparksBalance);
        }
        setGiftSuccess(true);
        await syncServerSession();
        setTimeout(() => {
          setGiftSuccess(false);
          setGiftModalOpen(false);
          setCustomGift("");
        }, 2000);
      } else {
        setGiftError(data.message || "Unable to send Sparks gift.");
      }
    } catch (err: any) {
      setGiftError(err?.message || "Network error sending Sparks.");
    } finally {
      setGiftSubmitting(false);
    }
  };

  const handleBookmark = (slug: string, title: string, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!getCurrentUser()) {
      setAuthModalType("bookmark");
      setAuthModalOpen(true);
      return;
    }
    const next = toggleStoryBookmark(slug);
    setSavedMap((prev) => ({ ...prev, [slug]: next }));
    showToast(next ? `Saved "${title}" to Library` : `Removed "${title}" from Library`);
  };

  const filteredStories = useMemo(() => {
    if (classificationFilter === "ALL") return stories;
    return stories.filter((s) => s.classification === classificationFilter);
  }, [stories, classificationFilter]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#050B16] text-white flex flex-col items-center justify-center p-6">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-[#F97316] border-t-transparent mb-4" />
        <p className="text-xs font-mono uppercase tracking-wider text-slate-400">
          Loading Author Profile...
        </p>
      </div>
    );
  }

  if (notFoundError || !author) {
    return (
      <div className="min-h-screen bg-[#050B16] text-white flex flex-col items-center justify-center p-6 text-center">
        <Users className="h-12 w-12 text-slate-600 mb-4" />
        <h1 className="text-2xl font-black text-white">Author Not Found</h1>
        <p className="text-sm text-slate-400 mt-2 max-w-md">
          We couldn&apos;t find a creator with handle @{username}. Explore all writers in our Creator Directory.
        </p>
        <Link
          href="/browse?tab=authors"
          className="mt-6 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#6D5DFB] to-[#7C3AED] px-5 py-2.5 text-sm font-black text-white"
        >
          Browse Favorite Authors →
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#050B16] text-white py-10 px-4 sm:px-6 lg:px-8">
      {toastMsg && (
        <div className="fixed bottom-6 right-6 z-50 rounded-2xl border border-emerald-500/40 bg-[#070E1E]/95 px-5 py-3 text-sm font-bold text-white shadow-2xl backdrop-blur-md flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      <div className="max-w-[1180px] mx-auto space-y-8">
        {/* Back Breadcrumb */}
        <div className="flex items-center justify-between gap-4">
          <Link
            href="/browse?tab=authors"
            className="inline-flex items-center gap-2 text-xs font-bold text-slate-400 hover:text-white transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Browse Authors</span>
          </Link>
          {currentUser && (
            <Link
              href="/account#following"
              className="text-xs font-bold text-amber-300 hover:text-amber-200 transition-colors"
            >
              My Following List →
            </Link>
          )}
        </div>

        {/* Author Hero Banner */}
        <div className="rounded-3xl border border-white/10 bg-gradient-to-b from-slate-900 to-slate-950 p-6 sm:p-10 shadow-2xl relative overflow-hidden">
          <div className="absolute -top-24 -right-24 w-80 h-80 bg-gradient-to-br from-[#6D5DFB]/20 to-[#F97316]/15 blur-3xl pointer-events-none" />

          <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="flex flex-col sm:flex-row items-center sm:items-start gap-6 text-center sm:text-left">
              <img
                src={author.avatarUrl}
                alt={author.name}
                className="h-24 w-24 sm:h-28 sm:w-28 rounded-3xl object-cover border-2 border-purple-500/40 shadow-2xl shrink-0"
              />

              <div className="space-y-2 max-w-2xl">
                <div className="flex items-center justify-center sm:justify-start gap-2 flex-wrap">
                  <h1 className="text-2xl sm:text-4xl font-black text-white tracking-tight">
                    {author.name}
                  </h1>
                  {author.isVerified && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-orange-500/15 border border-orange-500/30 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-orange-300">
                      <CheckCircle2 className="h-3 w-3" /> Verified Creator
                    </span>
                  )}
                </div>

                <p className="text-xs font-mono text-slate-400">
                  @{author.username} · Joined {new Date(author.joinedAt).toLocaleDateString()}
                </p>

                <p className="text-sm text-slate-300 leading-relaxed pt-1">
                  {author.bio}
                </p>

                {author.website && (
                  <a
                    href={author.website.startsWith("http") ? author.website : `https://${author.website}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-300 hover:text-indigo-200 pt-1"
                  >
                    <Globe className="h-3.5 w-3.5" />
                    <span>{author.website}</span>
                  </a>
                )}

                {earnedBadges.length > 0 && (
                  <div className="pt-2 flex flex-wrap items-center justify-center sm:justify-start gap-2">
                    {(showcasedBadgeIds.length > 0
                      ? earnedBadges.filter((b) => showcasedBadgeIds.includes(b.id))
                      : earnedBadges.slice(0, 3)
                    ).map((b) => (
                      <div
                        key={b.id}
                        title={`${b.name} — ${b.requirement}`}
                        className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/35 bg-amber-500/10 px-2.5 py-1 text-[11px] font-bold text-amber-200"
                      >
                        {b.assetUrl ? (
                          <img src={b.assetUrl} alt={b.name} className="h-4 w-4 rounded-full object-cover" />
                        ) : (
                          <Award className="h-3.5 w-3.5 text-amber-300" />
                        )}
                        <span>{b.name}</span>
                      </div>
                    ))}
                    {earnedBadges.length > 3 && (
                      <span className="text-[11px] text-slate-400 font-mono">
                        +{earnedBadges.length} Badges Earned
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Action Buttons: Follow & Gift Sparks */}
            <div className="flex flex-col sm:flex-row lg:flex-col gap-3 shrink-0 w-full sm:w-auto lg:w-56">
              {author.isSelf ? (
                <Link
                  href="/edit-profile"
                  className="w-full flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 py-3 px-5 text-sm font-black text-white transition-all"
                >
                  Edit Your Profile
                </Link>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={followSubmitting}
                    onClick={handleToggleFollow}
                    className={`w-full flex items-center justify-center gap-2 rounded-xl py-3 px-5 text-sm font-black transition-all cursor-pointer ${
                      author.isFollowing
                        ? "border border-emerald-500/50 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25 shadow-lg shadow-emerald-950/20"
                        : "bg-gradient-to-r from-[#6D5DFB] to-[#7C3AED] text-white shadow-lg shadow-indigo-600/30 hover:opacity-95"
                    }`}
                  >
                    {author.isFollowing ? (
                      <>
                        <UserCheck className="h-4 w-4" />
                        <span>{followSubmitting ? "Updating..." : "Following Author"}</span>
                      </>
                    ) : (
                      <>
                        <UserPlus className="h-4 w-4" />
                        <span>{followSubmitting ? "Following..." : "Follow Author"}</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleOpenGiftModal}
                    className="w-full flex items-center justify-center gap-2 rounded-xl border border-amber-500/50 bg-gradient-to-r from-amber-500/20 to-orange-500/20 hover:from-amber-500/30 hover:to-orange-500/30 py-3 px-5 text-sm font-black text-amber-300 shadow-lg shadow-amber-950/20 transition-all cursor-pointer"
                  >
                    <Zap className="h-4 w-4 text-amber-400 fill-amber-400" />
                    <span>Gift Sparks</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Author Metrics Strip */}
          <div className="relative z-10 mt-8 pt-6 border-t border-white/10 grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div className="rounded-2xl border border-white/10 bg-slate-950/60 p-4 text-center">
              <span className="text-[11px] font-mono uppercase tracking-wider text-slate-400 block">
                Published Stories
              </span>
              <strong className="text-2xl font-black text-white mt-1 block">
                {author.storiesCount}
              </strong>
            </div>
            <div className="rounded-2xl border border-white/10 bg-slate-950/60 p-4 text-center">
              <span className="text-[11px] font-mono uppercase tracking-wider text-slate-400 block">
                Followers
              </span>
              <strong className="text-2xl font-black text-amber-300 mt-1 block">
                {author.followersCount.toLocaleString()}
              </strong>
            </div>
            <div className="rounded-2xl border border-white/10 bg-slate-950/60 p-4 text-center">
              <span className="text-[11px] font-mono uppercase tracking-wider text-slate-400 block">
                Total Reads
              </span>
              <strong className="text-2xl font-black text-indigo-300 mt-1 block">
                {author.totalViews.toLocaleString()}
              </strong>
            </div>
            <div className="rounded-2xl border border-white/10 bg-slate-950/60 p-4 text-center">
              <span className="text-[11px] font-mono uppercase tracking-wider text-slate-400 block">
                Total Likes
              </span>
              <strong className="text-2xl font-black text-rose-300 mt-1 block">
                {author.totalLikes.toLocaleString()}
              </strong>
            </div>
          </div>
        </div>

        {/* Author's Stories Catalog */}
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <span className="text-xs font-black uppercase tracking-wider text-[#F97316]">
                AUTHOR CATALOG
              </span>
              <h2 className="text-2xl font-black text-white mt-1">
                Stories by {author.name}
              </h2>
            </div>

            {stories.length > 0 && (
              <div className="flex items-center gap-2">
                {(["ALL", "ORIGINAL", "FANFICTION"] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setClassificationFilter(f)}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-bold border transition-all cursor-pointer ${
                      classificationFilter === f
                        ? "bg-[#6D5DFB] border-[#6D5DFB] text-white"
                        : "bg-white/5 border-white/10 text-slate-300 hover:text-white"
                    }`}
                  >
                    {f === "ALL" ? `All (${stories.length})` : f === "ORIGINAL" ? "Original" : "Fanfiction"}
                  </button>
                ))}
              </div>
            )}
          </div>

          {filteredStories.length === 0 ? (
            <div className="rounded-2xl border border-white/10 bg-slate-900/60 p-12 text-center space-y-2">
              <BookOpen className="h-8 w-8 text-slate-600 mx-auto" />
              <p className="text-sm font-bold text-slate-300">No stories found in this category yet.</p>
              <p className="text-xs text-slate-500">
                Follow {author.name} to keep track of their upcoming releases.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredStories.map((story) => {
                const isSaved = Boolean(savedMap[story.slug]);
                return (
                  <div
                    key={story.slug}
                    className="group flex flex-col rounded-2xl border border-white/10 bg-gradient-to-b from-slate-900/90 to-[#070E1E] overflow-hidden shadow-xl hover:border-[#6D5DFB]/50 transition-all"
                  >
                    <div className="relative h-48 w-full overflow-hidden bg-slate-950">
                      <img
                        src={
                          story.coverImageUrl ||
                          "https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=600&q=80"
                        }
                        alt={story.title}
                        className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-500"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#070E1E] via-transparent to-black/60" />

                      <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
                        <span
                          className={`rounded-full px-2.5 py-1 text-[10px] font-black uppercase tracking-wider ${
                            story.classification === "FANFICTION"
                              ? "bg-emerald-500/90 text-slate-950"
                              : "bg-gradient-to-r from-orange-500 to-amber-500 text-slate-950"
                          }`}
                        >
                          {story.classification === "FANFICTION" ? "Free Fanfiction" : "Original Webnovel"}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-black uppercase ${
                            story.rating === "EXPLICIT"
                              ? "bg-red-500/80 text-white"
                              : story.rating === "MATURE"
                              ? "bg-amber-500/80 text-slate-950"
                              : "bg-white/20 text-white"
                          }`}
                        >
                          {story.rating}
                        </span>
                      </div>

                      <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between text-xs text-slate-300">
                        <span className="font-bold text-[#F97316] truncate">
                          {story.fandom ? `⚔️ ${story.fandom}` : story.genres?.[0] || "Story"}
                        </span>
                        <span className="bg-black/60 px-2 py-0.5 rounded text-[11px]">
                          {story.stats.chapterCount} Chapters
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-col flex-1 p-5">
                      <Link href={`/story/${story.slug}`} className="group-hover:text-[#F97316] transition-colors">
                        <h3 className="text-lg font-black text-white line-clamp-1">
                          {story.title}
                        </h3>
                      </Link>

                      <p className="mt-2 text-xs text-slate-400 leading-relaxed line-clamp-2">
                        {story.synopsis}
                      </p>

                      <div className="mt-3 flex items-center gap-4 text-[11px] text-slate-400 font-mono">
                        <span className="inline-flex items-center gap-1">
                          <Eye className="h-3.5 w-3.5 text-slate-500" />
                          {story.stats.views.toLocaleString()}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Heart className="h-3.5 w-3.5 text-rose-400" />
                          {story.stats.likes.toLocaleString()}
                        </span>
                      </div>

                      <div className="mt-auto pt-4 mt-4 border-t border-white/5 flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={(e) => handleBookmark(story.slug, story.title, e)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                            isSaved
                              ? "border-[#6D5DFB]/50 bg-[#6D5DFB]/20 text-[#A594FD]"
                              : "border-white/10 bg-slate-800/60 text-slate-400 hover:text-white"
                          }`}
                        >
                          <Bookmark className={`h-3.5 w-3.5 ${isSaved ? "fill-[#6D5DFB]" : ""}`} />
                          <span>{isSaved ? "Saved" : "Save"}</span>
                        </button>

                        <Link
                          href={`/story/${story.slug}`}
                          className="rounded-xl bg-gradient-to-r from-[#6D5DFB] to-[#7C3AED] px-4 py-1.5 text-xs font-extrabold text-white shadow-md shadow-indigo-600/30 hover:opacity-95 transition-all"
                        >
                          Read Story →
                        </Link>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Gift Sparks Modal */}
      {giftModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
          <div className="max-w-md w-full rounded-3xl border border-amber-500/30 bg-slate-900 p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="h-10 w-10 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center">
                  <Zap className="h-5 w-5 text-amber-400 fill-amber-400" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-white">Gift Sparks to {author.name}</h3>
                  <p className="text-xs text-slate-400">Support @{author.username}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setGiftModalOpen(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {giftSuccess ? (
              <div className="p-4 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-center space-y-2">
                <Sparkles className="h-8 w-8 text-emerald-400 mx-auto" />
                <p className="text-sm font-bold text-white">Sparks Gifted!</p>
                <p className="text-xs text-slate-300">
                  You gifted {effectiveGiftSparks} Sparks to {author.name}. Thank you for supporting this creator!
                </p>
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between text-xs bg-slate-950/60 border border-white/10 rounded-xl px-3.5 py-2">
                  <span className="text-slate-400">Your Available Balance:</span>
                  <span className="font-mono font-black text-amber-300">
                    ⚡ {(walletBalance ?? currentUser?.sparksBalance ?? 0).toLocaleString()} Sparks
                  </span>
                </div>

                <p className="text-xs text-slate-300 leading-relaxed">
                  Choose an amount to gift. 82% allocates directly to {author.name}&apos;s Creator Vault.
                </p>

                <div className="grid grid-cols-5 gap-2">
                  {[10, 25, 50, 100, 250].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => {
                        setGiftAmount(amt);
                        setCustomGift("");
                        setGiftError(null);
                      }}
                      className={`py-2.5 rounded-xl font-extrabold text-xs border transition-all cursor-pointer ${
                        giftAmount === amt && !customGift
                          ? "border-[#F97316] bg-orange-500/20 text-[#F97316]"
                          : "border-white/10 bg-slate-800/80 text-slate-300 hover:border-white/30"
                      }`}
                    >
                      ⚡ {amt}
                    </button>
                  ))}
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-400 mb-1">
                    Or custom amount (min 10 Sparks)
                  </label>
                  <input
                    type="number"
                    min={10}
                    value={customGift}
                    onChange={(e) => {
                      setCustomGift(e.target.value);
                      setGiftError(null);
                    }}
                    placeholder="Enter custom Sparks amount..."
                    className="w-full h-10 rounded-xl border border-white/10 bg-slate-950 px-3 text-sm text-white outline-none focus:border-[#F97316]"
                  />
                </div>

                {(() => {
                  const available = walletBalance ?? currentUser?.sparksBalance ?? 0;
                  const isInsufficient = effectiveGiftSparks > available;
                  const displayError =
                    giftError ||
                    (isInsufficient
                      ? `Insufficient Sparks balance (${available.toLocaleString()} ⚡ available).`
                      : null);
                  return (
                    <>
                      {displayError && (
                        <div className="rounded-xl border border-red-500/40 bg-red-500/15 p-3 text-xs font-bold text-red-300 flex items-center justify-between gap-2">
                          <span>{displayError}</span>
                          <Link href="/premium#sparks-store" className="underline text-amber-300 shrink-0">
                            Buy Sparks →
                          </Link>
                        </div>
                      )}

                      <button
                        type="button"
                        disabled={giftSubmitting || effectiveGiftSparks < 10 || isInsufficient}
                        onClick={handleSendGift}
                        className="w-full rounded-xl bg-gradient-to-r from-[#F97316] to-[#FB923C] py-3 text-sm font-black text-slate-950 shadow-lg hover:brightness-110 transition-all disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                      >
                        {giftSubmitting
                          ? "Sending Gift..."
                          : `Confirm Gift (${effectiveGiftSparks.toLocaleString()} Sparks)`}
                      </button>
                    </>
                  );
                })()}
              </>
            )}
          </div>
        </div>
      )}

      {/* Auth Gate */}
      <AuthRequiredModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        actionType={authModalType}
        title={
          authModalType === "tip"
            ? "Sign In to Gift Sparks"
            : authModalType === "bookmark"
            ? "Sign In to Save Story"
            : "Sign In to Follow Author"
        }
        description={
          authModalType === "tip"
            ? `Sign in to send Sparks gifts directly to ${author.name}.`
            : authModalType === "bookmark"
            ? "Sign in to save stories to your Library."
            : `Sign in to follow ${author.name} and add them to your Profile → Following list.`
        }
        redirectUrl={`/author/${encodeURIComponent(author.username)}`}
      />
    </div>
  );
}

export default function AuthorProfilePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#050B16] text-white flex flex-col items-center justify-center p-6">
          <div className="h-10 w-10 animate-spin rounded-full border-2 border-[#F97316] border-t-transparent mb-4" />
          <p className="text-xs font-mono uppercase tracking-wider text-slate-400">
            Loading Author Profile...
          </p>
        </div>
      }
    >
      <AuthorProfileContent />
    </Suspense>
  );
}
