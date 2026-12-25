"use client";

import Link from "next/link";
import { useParams, useRouter, notFound } from "next/navigation";
import { useState, useEffect, Suspense } from "react";
import { getStoryBySlug, deleteStory, deleteChapter, syncStoriesWithServer, saveStory } from "@/lib/storyStore";
import {
  isStoryBookmarked,
  toggleStoryBookmarkAuth,
  setStoryBookmarkCacheState,
  syncUserBookmarksWithServer,
} from "@/lib/bookmarkStore";
import { getCurrentUser, syncServerSession, UserSession, canManageStory, isUserAdmin } from "@/lib/authStore";
import { isStoryPaidEligible } from "@/lib/storyPaidHelper";
import AuthRequiredModal from "@/components/AuthRequiredModal";
import { StoryData } from "@/data/mockStories";
import {
  BookOpen,
  Heart,
  Bookmark,
  Share2,
  Zap,
  Clock,
  Eye,
  CheckCircle2,
  Lock,
  ArrowUpDown,
  Sparkles,
  ShieldCheck,
  AlertTriangle,
  Trash2,
  Pencil,
  X,
  Flag,
} from "lucide-react";
import ReportStoryModal from "@/components/ReportStoryModal";

function StoryDetailsContent() {
  const params = useParams();
  const slug = params?.slug as string;
  const [story, setStory] = useState<StoryData | undefined>(undefined);
  const [isBookmarked, setIsBookmarked] = useState(false);
  const [bookmarkToast, setBookmarkToast] = useState<string | null>(null);
  const [likesCount, setLikesCount] = useState(0);
  const [hasLiked, setHasLiked] = useState(false);
  const [sortAscending, setSortAscending] = useState(true);
  const [copiedLink, setCopiedLink] = useState(false);
  const [tipModalOpen, setTipModalOpen] = useState(false);
  const [tipAmount, setTipAmount] = useState(50);
  const [customTip, setCustomTip] = useState("");
  const [tipSuccess, setTipSuccess] = useState(false);
  const [tipSubmitting, setTipSubmitting] = useState(false);
  const [tipError, setTipError] = useState<string | null>(null);
  const [tipWalletBalance, setTipWalletBalance] = useState<number | null>(null);
  const router = useRouter();
  const [isAgeVerified, setIsAgeVerified] = useState(true);
  const [currentUser, setCurrentUser] = useState<UserSession | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalType, setAuthModalType] = useState<"bookmark" | "like" | "tip">("bookmark");

  // Story Edit Modal State
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [editTitle, setEditTitle] = useState("");
  const [editSynopsis, setEditSynopsis] = useState("");
  const [editCoverImageUrl, setEditCoverImageUrl] = useState("");
  const [editRating, setEditRating] = useState<"GENERAL" | "TEEN" | "MATURE" | "EXPLICIT">("TEEN");
  const [editClassification, setEditClassification] = useState<"ORIGINAL" | "FANFICTION">("FANFICTION");
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [reportModalOpen, setReportModalOpen] = useState(false);

  useEffect(() => {
    const updateAuth = () => {
      setCurrentUser(getCurrentUser());
    };
    updateAuth();
    window.addEventListener("ficforge_auth_changed", updateAuth);
    window.addEventListener("storage", updateAuth);
    return () => {
      window.removeEventListener("ficforge_auth_changed", updateAuth);
      window.removeEventListener("storage", updateAuth);
    };
  }, []);

  const isAuthor = canManageStory(
    currentUser,
    story?.author?.username,
    story?.author?.name
  );

  const handleDeleteStory = () => {
    if (!story) return;
    if (!isAuthor) {
      alert("Unauthorized: You must be signed in as the author or an administrator to delete this story.");
      return;
    }
    if (window.confirm(`Permanently delete "${story.title}" and all its chapters? This cannot be undone.`)) {
      deleteStory(story.slug);
      router.push("/my-stories");
    }
  };

  const handleSaveStoryDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!story || !editTitle.trim() || isSavingEdit) return;

    setIsSavingEdit(true);
    const updatedStory: StoryData = {
      ...story,
      title: editTitle.trim(),
      synopsis: editSynopsis.trim(),
      coverImageUrl: editCoverImageUrl.trim() || story.coverImageUrl,
      rating: editRating,
      classification: editClassification,
      updatedAt: "Just now",
    };

    try {
      await saveStory(updatedStory);
      setStory(updatedStory);
      setEditModalOpen(false);
    } catch (err) {
      console.error("Failed to update story:", err);
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleDeleteChapter = (chapterSlug: string, chapterTitle: string) => {
    if (!story) return;
    if (!isAuthor) {
      alert("Unauthorized: You must be signed in as the author or an administrator to delete this chapter.");
      return;
    }
    if (window.confirm(`Permanently delete "${chapterTitle}"? This cannot be undone.`)) {
      deleteChapter(story.slug, chapterSlug);
      setStory((prev) => {
        if (!prev) return prev;
        const remaining = prev.chapters.filter((c) => c.slug !== chapterSlug);
        return {
          ...prev,
          chapters: remaining.map((c, i) => ({ ...c, number: i + 1 })),
          stats: {
            ...prev.stats,
            chapterCount: remaining.length,
            words: remaining.reduce((a, b) => a + (b.wordCount || 0), 0),
          },
        };
      });
    }
  };

  useEffect(() => {
    const applyFound = (found: StoryData | undefined) => {
      if (!found) return;
      setStory(found);
      setIsBookmarked(isStoryBookmarked(slug));
      setLikesCount(found.stats.likes);
      if (found.rating === "EXPLICIT") {
        const verified = localStorage.getItem("ficforge_age_verified") === "true";
        setIsAgeVerified(verified);
      }
    };

    if (slug) {
      const found = getStoryBySlug(slug);
      applyFound(found);

      // Reconcile with PostgreSQL server
      syncStoriesWithServer().then((serverStories) => {
        if (serverStories && serverStories[slug]) {
          applyFound(serverStories[slug]);
        }
      });

      // Direct authoritative fetch to guarantee zero cache lag
      fetch(`/api/stories?slug=${encodeURIComponent(slug)}`, {
        cache: "no-store",
        credentials: "include",
      })
        .then((r) => r.json())
        .then((d) => {
          if (d?.story) {
            applyFound(d.story);
          }
        })
        .catch(console.warn);

      syncUserBookmarksWithServer().catch(() => {});

      fetch(`/api/stories/engage?slug=${encodeURIComponent(slug)}`, {
        cache: "no-store",
        credentials: "include",
      })
        .then((r) => r.json())
        .then((eng) => {
          if (eng?.success) {
            setHasLiked(Boolean(eng.liked));
            if (typeof eng.bookmarked === "boolean") {
              setIsBookmarked(eng.bookmarked);
              setStoryBookmarkCacheState(slug, eng.bookmarked);
            }
            if (typeof eng.likeCount === "number") setLikesCount(eng.likeCount);
            setStory((prev) =>
              prev
                ? {
                    ...prev,
                    stats: {
                      ...prev.stats,
                      views: typeof eng.viewCount === "number" ? eng.viewCount : prev.stats.views,
                      likes: typeof eng.likeCount === "number" ? eng.likeCount : prev.stats.likes,
                      bookmarks: typeof eng.bookmarkCount === "number" ? eng.bookmarkCount : prev.stats.bookmarks,
                    },
                  }
                : prev
            );
          }
        })
        .catch(() => {});
    }

    const handleBookmarksChange = () => {
      if (slug) setIsBookmarked(isStoryBookmarked(slug));
    };

    const handleStoriesChange = () => {
      if (slug) {
        const found = getStoryBySlug(slug);
        if (found) applyFound(found);
      }
    };

    window.addEventListener("ficforge_bookmarks_updated", handleBookmarksChange);
    window.addEventListener("ficforge_stories_updated", handleStoriesChange);
    return () => {
      window.removeEventListener("ficforge_bookmarks_updated", handleBookmarksChange);
      window.removeEventListener("ficforge_stories_updated", handleStoriesChange);
    };
  }, [slug]);

  const handleBookmarkToggle = async () => {
    if (!story) return;
    if (!currentUser) {
      setAuthModalType("bookmark");
      setAuthModalOpen(true);
      return;
    }
    const prevBookmarked = isBookmarked;
    const optimisticNext = !prevBookmarked;
    setIsBookmarked(optimisticNext);
    setStory((prev) =>
      prev
        ? {
            ...prev,
            stats: {
              ...prev.stats,
              bookmarks: Math.max(0, (prev.stats.bookmarks || 0) + (optimisticNext ? 1 : -1)),
            },
          }
        : prev
    );

    const res = await toggleStoryBookmarkAuth(story.slug);
    setIsBookmarked(res.isBookmarked);
    if (typeof res.bookmarkCount === "number") {
      setStory((prev) =>
        prev
          ? {
              ...prev,
              stats: {
                ...prev.stats,
                bookmarks: res.bookmarkCount!,
              },
            }
          : prev
      );
    }
    setBookmarkToast(
      res.isBookmarked ? `Saved "${story.title}" to your Library 📚` : `Removed "${story.title}" from Library`
    );
    setTimeout(() => setBookmarkToast(null), 3500);
  };

  const handleAgeConfirm = () => {
    localStorage.setItem("ficforge_age_verified", "true");
    setIsAgeVerified(true);
  };

  if (story && story.rating === "EXPLICIT" && !isAgeVerified) {
    return (
      <div className="min-h-screen bg-[#050B16] text-white flex flex-col items-center justify-center px-4 py-16 text-center">
        <div className="max-w-lg w-full rounded-2xl border border-red-500/30 bg-slate-900/95 p-8 sm:p-10 shadow-2xl backdrop-blur-xl">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-red-500/10 border border-red-500/30 text-3xl mb-5 text-red-500">
            ⚠️
          </div>
          <span className="inline-flex items-center text-xs font-black tracking-widest uppercase text-red-400 bg-red-500/10 border border-red-500/30 rounded-full px-3 py-1 mb-3">
            MATURE CONTENT ADVISORY (18+)
          </span>
          <h1 className="text-2xl sm:text-3xl font-black text-white">
            Age Verification Required
          </h1>
          <p className="mt-3 text-sm text-slate-300 leading-relaxed">
            This work is rated <strong className="text-red-400">EXPLICIT</strong> and contains adult themes intended exclusively for mature audiences. Please confirm you are 18 or older to proceed.
          </p>
          <div className="mt-6 flex flex-col sm:flex-row gap-3">
            <button
              onClick={handleAgeConfirm}
              className="flex-1 rounded-xl bg-gradient-to-r from-red-600 to-orange-600 py-3 text-sm font-extrabold text-white shadow-lg shadow-red-600/30 hover:from-red-500 hover:to-orange-500 transition-all cursor-pointer"
            >
              I am 18 or Older — Enter
            </button>
            <Link
              href="/browse"
              className="flex-1 rounded-xl border border-white/20 bg-slate-800/80 py-3 text-sm font-bold text-slate-300 hover:text-white transition-all text-center flex items-center justify-center"
            >
              Back to Safety
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!story) {
    return (
      <div className="min-h-screen bg-[#050B16] text-white flex flex-col items-center justify-center px-4 py-20 text-center">
        <div className="text-5xl mb-4">📖</div>
        <h1 className="text-3xl font-black">Story Not Found</h1>
        <p className="mt-2 text-slate-400 max-w-md">
          The story you are looking for might have been unpublished, moved, or is still in draft mode.
        </p>
        <Link
          href="/browse"
          className="mt-6 rounded-xl bg-gradient-to-r from-[#6D5DFB] to-[#7C3AED] px-6 py-3 text-sm font-extrabold text-white shadow-lg shadow-indigo-600/30"
        >
          Return to Browse
        </Link>
      </div>
    );
  }

  const handleLikeToggle = async () => {
    if (!currentUser) {
      setAuthModalType("like");
      setAuthModalOpen(true);
      return;
    }
    if (!story) return;

    const prevLiked = hasLiked;
    const prevCount = likesCount;
    setHasLiked(!prevLiked);
    setLikesCount(prevLiked ? Math.max(0, prevCount - 1) : prevCount + 1);

    try {
      const res = await fetch("/api/stories/engage", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "TOGGLE_LIKE", slug: story.slug }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setHasLiked(Boolean(data.liked));
        if (typeof data.likeCount === "number") {
          setLikesCount(data.likeCount);
        }
      } else {
        setHasLiked(prevLiked);
        setLikesCount(prevCount);
      }
    } catch {
      setHasLiked(prevLiked);
      setLikesCount(prevCount);
    }
  };

  const handleCopyShare = () => {
    if (typeof window !== "undefined") {
      navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    }
  };

  const handleOpenTipModal = async () => {
    if (!currentUser) {
      setAuthModalType("tip");
      setAuthModalOpen(true);
      return;
    }
    setTipError(null);
    setTipSuccess(false);
    setTipWalletBalance(currentUser.sparksBalance ?? 0);
    setTipModalOpen(true);

    try {
      const wRes = await fetch("/api/wallet", { cache: "no-store" });
      const wData = await wRes.json();
      if (wData.success && wData.wallet) {
        setTipWalletBalance(wData.wallet.balanceSparks);
      }
    } catch {}
  };

  const effectiveTipAmount = customTip.trim()
    ? Math.max(0, Math.floor(Number(customTip) || 0))
    : tipAmount;

  const handleSendTip = async () => {
    if (!story || tipSubmitting) return;
    if (effectiveTipAmount < 10) {
      setTipError("Minimum tip amount is 10 Sparks.");
      return;
    }
    setTipSubmitting(true);
    setTipError(null);

    try {
      const res = await fetch("/api/wallet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "TIP_CREATOR",
          creatorUsername: story.author.username,
          amount: effectiveTipAmount,
          storyId: story.id,
          storySlug: story.slug,
          storyTitle: story.title,
        }),
      });
      const data = await res.json();
      if (data.success) {
        if (typeof data.sparksBalance === "number") {
          setTipWalletBalance(data.sparksBalance);
        }
        setTipSuccess(true);
        await syncServerSession();
        setTimeout(() => {
          setTipSuccess(false);
          setTipModalOpen(false);
        }, 2200);
      } else {
        setTipError(data.message || "Failed to send Sparks tip.");
      }
    } catch (err: any) {
      setTipError(err?.message || "Network error sending Sparks.");
    } finally {
      setTipSubmitting(false);
    }
  };

  const sortedChapters = [...story.chapters].sort((a, b) =>
    sortAscending ? a.number - b.number : b.number - a.number
  );

  return (
    <div className="min-h-screen bg-[#050B16] text-white py-12 px-4 sm:px-6 lg:px-8">
      {/* Toast Notification */}
      {bookmarkToast && (
        <div className="fixed bottom-6 right-6 z-50 rounded-2xl border border-indigo-500/40 bg-[#070E1E]/95 px-5 py-3 text-sm font-bold text-white shadow-2xl backdrop-blur-md flex items-center gap-3 animate-in fade-in slide-in-from-bottom-3 duration-200">
          <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
          <span>{bookmarkToast}</span>
          <Link href="/library" className="text-xs text-[#A594FD] hover:underline font-extrabold shrink-0 ml-1">
            View Library →
          </Link>
        </div>
      )}

      <div className="max-w-[1180px] mx-auto">
        
        {/* Breadcrumb Navigation */}
        <nav className="flex items-center gap-2 text-xs font-semibold text-slate-400 mb-8">
          <Link href="/" className="hover:text-white transition-colors">Home</Link>
          <span>/</span>
          <Link href="/browse" className="hover:text-white transition-colors">Browse</Link>
          <span>/</span>
          {story.fandom && (
            <>
              <span className="text-[#F97316]">{story.fandom}</span>
              <span>/</span>
            </>
          )}
          <span className="text-slate-200 truncate max-w-xs">{story.title}</span>
        </nav>

        {/* Hero Story Banner & Metadata Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 mb-14">
          
          {/* Left Column: 3D Book Cover & Fast Action Buttons */}
          <div className="lg:col-span-4 flex flex-col items-center lg:items-start">
            <div className="relative group w-64 sm:w-72 aspect-[2/3] rounded-2xl overflow-hidden shadow-2xl shadow-indigo-950/50 border border-white/15 transition-all duration-300 group-hover:scale-[1.02] group-hover:border-white/30">
              <img
                src={story.coverImageUrl}
                alt={story.title}
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#050B16] via-transparent to-transparent opacity-60" />
              
              {/* Floating Rating Pill */}
              <div className="absolute top-3 left-3">
                <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-black uppercase tracking-wider shadow-md backdrop-blur-md ${
                  story.rating === "EXPLICIT"
                    ? "bg-red-500/80 text-white border border-red-400"
                    : story.rating === "MATURE"
                    ? "bg-amber-500/80 text-white border border-amber-400"
                    : "bg-emerald-500/80 text-white border border-emerald-400"
                }`}>
                  {story.rating}
                </span>
              </div>

              {/* Status Badge */}
              <div className="absolute top-3 right-3">
                <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-black uppercase tracking-wider bg-slate-900/80 text-slate-200 border border-white/20 backdrop-blur-md">
                  {story.status}
                </span>
              </div>
            </div>

            {/* Main Action Buttons */}
            <div className="w-full max-w-xs mt-6 space-y-3">
              {story.chapters.length > 0 ? (
                <Link
                  href={`/story/${story.slug}/${story.chapters[0].slug}`}
                  className="w-full flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#6D5DFB] to-[#7C3AED] py-3.5 px-6 text-base font-extrabold text-white shadow-xl shadow-indigo-600/30 hover:from-[#5B4BE0] hover:to-[#6D5DFB] transition-all active:scale-[0.98]"
                >
                  <BookOpen className="h-5 w-5" /> Start Reading (Ch. 1)
                </Link>
              ) : isAuthor ? (
                <Link
                  href={`/write/bulk-import?storySlug=${story.slug}`}
                  className="w-full flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#6D5DFB] to-[#7C3AED] py-3.5 px-6 text-base font-extrabold text-white shadow-xl shadow-indigo-600/30 hover:from-[#5B4BE0] hover:to-[#6D5DFB] transition-all active:scale-[0.98]"
                >
                  <BookOpen className="h-5 w-5" /> + Add Chapters in Studio
                </Link>
              ) : (
                <button
                  type="button"
                  disabled
                  className="w-full flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-slate-800/50 py-3.5 px-6 text-sm font-bold text-slate-400 cursor-not-allowed"
                >
                  <BookOpen className="h-4 w-4" /> Chapters Coming Soon
                </button>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={handleBookmarkToggle}
                  className={`flex items-center justify-center gap-1.5 rounded-xl border py-2.5 px-3 text-xs font-bold transition-all cursor-pointer ${
                    isBookmarked
                      ? "border-[#6D5DFB]/60 bg-[#6D5DFB]/20 text-[#A594FD] shadow-sm shadow-indigo-600/20"
                      : "border-white/10 bg-slate-900/80 text-slate-300 hover:text-white hover:border-white/20"
                  }`}
                >
                  <Bookmark className={`h-4 w-4 ${isBookmarked ? "fill-[#6D5DFB] text-[#6D5DFB]" : ""}`} />
                  {isBookmarked ? "In Library" : "Add to Library"}
                </button>

                <button
                  type="button"
                  onClick={handleLikeToggle}
                  className={`flex items-center justify-center gap-1.5 rounded-xl border py-2.5 px-3 text-xs font-bold transition-all ${
                    hasLiked
                      ? "border-rose-500/60 bg-rose-500/20 text-rose-300"
                      : "border-white/10 bg-slate-900/80 text-slate-300 hover:text-white hover:border-white/20"
                  }`}
                >
                  <Heart className={`h-4 w-4 ${hasLiked ? "fill-rose-500 text-rose-500" : ""}`} />
                  {likesCount.toLocaleString()} Likes
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={handleOpenTipModal}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/10 py-2.5 px-3 text-xs font-bold text-amber-300 hover:bg-amber-500/20 transition-all cursor-pointer"
                >
                  <Zap className="h-4 w-4 text-amber-400 fill-amber-400" />
                  Tip Sparks
                </button>

                <button
                  type="button"
                  onClick={handleCopyShare}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-slate-900/80 py-2.5 px-3 text-xs font-bold text-slate-300 hover:text-white hover:border-white/20 transition-all"
                >
                  <Share2 className="h-4 w-4" />
                  {copiedLink ? "Link Copied!" : "Share Story"}
                </button>
              </div>

              {/* Report Story / DMCA Copyright Claim Button */}
              <button
                type="button"
                onClick={() => setReportModalOpen(true)}
                className="w-full flex items-center justify-center gap-1.5 py-2 text-xs font-bold text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 rounded-xl border border-transparent hover:border-rose-500/20 transition-all cursor-pointer"
                title="Report content violation or claim copyright infringement"
              >
                <Flag className="h-3.5 w-3.5 text-rose-400" />
                <span>Report Story / Copyright Claim</span>
              </button>

              {/* Author Actions: Add Chapter & Delete Story (STRICT RBAC: ONLY visible to story author or administrator) */}
              {isAuthor && (
                <div className="pt-3 border-t border-amber-500/30 bg-amber-500/5 -mx-1 px-3 py-2.5 rounded-xl border border-amber-500/20 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-black tracking-widest uppercase text-amber-400 flex items-center gap-1">
                      <span>⚙️</span> Author Controls
                    </span>
                    <span className="text-[10px] font-semibold text-slate-400">
                      @{currentUser?.username}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {!(
                      !isUserAdmin(currentUser) &&
                      isStoryPaidEligible(story.classification, story.rating) &&
                      (story.monetizationMode === "SCHEDULED" ||
                        story.monetizationMode === "COMPLETE_PAID" ||
                        story.chapters.some((c) => c.isFastPass))
                    ) ? (
                      <button
                        type="button"
                        onClick={() => {
                          setEditTitle(story.title);
                          setEditSynopsis(story.synopsis || "");
                          setEditCoverImageUrl(story.coverImageUrl || "");
                          setEditRating(story.rating || "TEEN");
                          setEditClassification(story.classification || "FANFICTION");
                          setEditModalOpen(true);
                        }}
                        className="flex-1 min-w-[90px] text-center py-2 px-2.5 text-xs font-bold text-amber-300 hover:text-amber-200 bg-amber-500/10 hover:bg-amber-500/20 rounded-xl transition-all border border-amber-500/30 flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Pencil className="h-3 w-3" /> Edit Details
                      </button>
                    ) : (
                      <span
                        title="Paid stories are locked against editing. You can still add chapters or delete this story."
                        className="flex-1 min-w-[110px] text-center py-2 px-2.5 text-[11px] font-bold text-slate-400 bg-slate-900/80 rounded-xl border border-white/10 flex items-center justify-center gap-1"
                      >
                        🔒 Paid (Delete Only)
                      </span>
                    )}
                    <Link
                      href={`/write/chapter?storySlug=${story.slug}`}
                      className="flex-1 min-w-[90px] text-center py-2 px-2.5 text-xs font-bold text-slate-200 hover:text-white bg-slate-800/90 hover:bg-slate-700/90 rounded-xl transition-all border border-white/10 flex items-center justify-center gap-1"
                    >
                      + Chapter
                    </Link>
                    <Link
                      href={`/write/bulk-import?storySlug=${story.slug}`}
                      className="flex-1 min-w-[90px] text-center py-2 px-2.5 text-xs font-bold text-slate-200 hover:text-white bg-slate-800/90 hover:bg-slate-700/90 rounded-xl transition-all border border-white/10 flex items-center justify-center gap-1"
                    >
                      Importer
                    </Link>
                    <button
                      type="button"
                      onClick={handleDeleteStory}
                      className="py-2 px-2.5 text-xs font-bold text-red-400 hover:text-red-300 bg-red-500/10 hover:bg-red-500/20 border border-red-500/30 rounded-xl transition-all flex items-center justify-center gap-1 cursor-pointer"
                      title="Delete this story"
                    >
                      <Trash2 className="h-3 w-3" /> Delete
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Title, Author, Stats, Synopsis & Tags */}
          <div className="lg:col-span-8 flex flex-col justify-start">
            
            {/* Classification & Fandom Badges */}
            <div className="flex flex-wrap items-center gap-2.5 mb-3">
              {story.classification === "FANFICTION" ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-orange-500/40 bg-orange-500/15 px-3 py-1 text-xs font-black uppercase tracking-wider text-[#F97316]">
                  <ShieldCheck className="h-3.5 w-3.5" /> 100% Free Fanfiction
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-purple-500/40 bg-purple-500/15 px-3 py-1 text-xs font-black uppercase tracking-wider text-[#A78BFA]">
                  <Sparkles className="h-3.5 w-3.5" /> Original Serialized Fiction
                </span>
              )}

              {story.fandom && (
                <span className="inline-flex items-center rounded-full border border-blue-500/30 bg-blue-500/10 px-3 py-1 text-xs font-bold text-sky-300">
                  {story.fandom}
                </span>
              )}

              {story.genres.map((genre) => (
                <span
                  key={genre}
                  className="inline-flex items-center rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-xs font-medium text-slate-300"
                >
                  {genre}
                </span>
              ))}
            </div>

            {/* Title */}
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-black text-white tracking-tight leading-tight mb-4">
              {story.title}
            </h1>

            {/* Author Byline */}
            <Link
              href={`/author/${encodeURIComponent(story.author.username)}`}
              className="group flex items-center gap-3 mb-6 p-3 rounded-xl bg-slate-900/60 border border-white/10 hover:border-amber-500/40 hover:bg-slate-900 transition-all w-fit"
              title={`View ${story.author.name}'s author profile & stories`}
            >
              <img
                src={story.author.avatarUrl}
                alt={story.author.name}
                className="h-10 w-10 rounded-full object-cover border border-purple-500/40"
              />
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="text-sm font-extrabold text-white group-hover:text-amber-300 transition-colors">
                    {story.author.name}
                  </span>
                  {story.author.isVerified && (
                    <CheckCircle2 className="h-3.5 w-3.5 text-[#F97316] fill-orange-500/20" />
                  )}
                </div>
                <span className="text-xs text-slate-400">@{story.author.username} · View Author Profile →</span>
              </div>
            </Link>

            {/* Story Metrics Bar */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 p-4 rounded-xl border border-white/10 bg-slate-900/40 backdrop-blur-sm mb-6 text-center">
              <div>
                <div className="text-xs uppercase tracking-wider font-extrabold text-slate-500">Chapters</div>
                <div className="text-base font-black text-white mt-0.5">{story.stats.chapterCount}</div>
              </div>
              <div>
                <div className="text-xs uppercase tracking-wider font-extrabold text-slate-500">Words</div>
                <div className="text-base font-black text-white mt-0.5">{story.stats.words.toLocaleString()}</div>
              </div>
              <div>
                <div className="text-xs uppercase tracking-wider font-extrabold text-slate-500">Reads</div>
                <div className="text-base font-black text-white mt-0.5">{story.stats.views.toLocaleString()}</div>
              </div>
              <div>
                <div className="text-xs uppercase tracking-wider font-extrabold text-slate-500">Bookmarks</div>
                <div className="text-base font-black text-white mt-0.5">{story.stats.bookmarks.toLocaleString()}</div>
              </div>
              <div className="col-span-2 sm:col-span-1">
                <div className="text-xs uppercase tracking-wider font-extrabold text-slate-500">Updated</div>
                <div className="text-base font-black text-[#F97316] mt-0.5">{story.updatedAt}</div>
              </div>
            </div>

            {/* Synopsis */}
            <div className="mb-6">
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-400 mb-2">Synopsis</h3>
              <p className="text-sm sm:text-base leading-relaxed text-slate-200 bg-slate-900/20 p-4 rounded-xl border border-white/5">
                {story.synopsis}
              </p>
            </div>

            {/* Story Tags Pill Breakdown */}
            <div className="space-y-3">
              {story.tags.pairings.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold text-slate-400">Pairings:</span>
                  {story.tags.pairings.map((p) => (
                    <span key={p} className="rounded-md border border-pink-500/30 bg-pink-500/10 px-2 py-0.5 text-xs font-bold text-pink-300">
                      {p}
                    </span>
                  ))}
                </div>
              )}

              {story.tags.characters.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold text-slate-400">Characters:</span>
                  {story.tags.characters.map((c) => (
                    <span key={c} className="rounded-md border border-purple-500/30 bg-purple-500/10 px-2 py-0.5 text-xs font-medium text-purple-200">
                      {c}
                    </span>
                  ))}
                </div>
              )}

              {story.tags.general.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs font-bold text-slate-400 mr-1">Tags:</span>
                  {story.tags.general.map((g) => (
                    <span key={g} className="rounded-md border border-white/10 bg-slate-800/60 px-2 py-0.5 text-xs text-slate-300">
                      #{g}
                    </span>
                  ))}
                </div>
              )}
            </div>

          </div>
        </div>

        {/* Table of Contents / Chapter Index Section */}
        <section className="mb-16">
          <div className="flex items-center justify-between border-b border-white/10 pb-4 mb-6">
            <div>
              <span className="text-xs font-black uppercase tracking-wider text-[#F97316]">Table of Contents</span>
              <h2 className="text-2xl font-black text-white mt-1">All Chapters ({story.chapters.length})</h2>
            </div>

            <button
              type="button"
              onClick={() => setSortAscending(!sortAscending)}
              className="flex items-center gap-1.5 text-xs font-bold text-slate-300 hover:text-white border border-white/10 bg-slate-900/60 px-3 py-1.5 rounded-lg transition-all"
            >
              <ArrowUpDown className="h-3.5 w-3.5" />
              {sortAscending ? "First to Last (1 → N)" : "Latest First (N → 1)"}
            </button>
          </div>

          {sortedChapters.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/15 bg-slate-900/30 p-10 text-center space-y-3">
              <BookOpen className="h-10 w-10 text-slate-500 mx-auto" />
              <h3 className="text-base font-bold text-white">No chapters published yet</h3>
              <p className="text-xs text-slate-400 max-w-sm mx-auto">
                This story is freshly forged and doesn&apos;t have any chapters published yet.
              </p>
              {isAuthor && (
                <div className="pt-2 flex items-center justify-center gap-3">
                  <Link
                    href={`/write/bulk-import?storySlug=${story.slug}`}
                    className="rounded-xl bg-[#6D5DFB] hover:bg-[#5B4BE0] px-4 py-2 text-xs font-bold text-white shadow-md transition-all inline-flex items-center gap-1.5"
                  >
                    Batch Import Chapters
                  </Link>
                  <Link
                    href={`/write/chapter?storySlug=${story.slug}`}
                    className="rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 px-4 py-2 text-xs font-bold text-slate-200 transition-all inline-flex items-center gap-1.5"
                  >
                    + Write Chapter 1
                  </Link>
                </div>
              )}
            </div>
          ) : (
            <div className="divide-y divide-white/5 rounded-2xl border border-white/10 bg-slate-900/50 overflow-hidden shadow-xl">
              {sortedChapters.map((ch) => (
                <div
                  key={ch.number}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 sm:px-6 hover:bg-slate-800/40 transition-colors"
                >
                  <div className="flex items-start sm:items-center gap-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-800 border border-white/10 text-xs font-black text-slate-300">
                      {ch.number}
                    </span>
                    <div>
                      <Link
                        href={`/story/${story.slug}/${ch.slug}`}
                        className="text-sm sm:text-base font-bold text-white hover:text-[#F97316] transition-colors"
                      >
                        {ch.title}
                      </Link>
                      <div className="flex items-center gap-3 text-xs text-slate-400 mt-0.5">
                        <span>{ch.wordCount.toLocaleString()} words</span>
                        <span>•</span>
                        <span>
                          {ch.isScheduled ? (
                            <strong className="text-amber-400">{ch.publishedAt}</strong>
                          ) : (
                            `Published ${ch.publishedAt}`
                          )}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 self-end sm:self-auto">
                    {ch.isFastPass ? (
                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/15 px-3 py-1 text-xs font-black text-amber-300">
                          {ch.fastPassPermanent ? (
                            <>
                              <Lock className="h-3 w-3 text-amber-400" /> Paid · {ch.fastPassPriceSparks || 50} Sparks
                            </>
                          ) : (
                            <>
                              <Zap className="h-3 w-3 fill-amber-400 text-amber-400" /> Fast Pass · {ch.fastPassPriceSparks || 50} Sparks
                            </>
                          )}
                        </span>
                        <span className="hidden md:inline text-[11px] text-slate-400">
                          {ch.fastPassPermanent ? "Locked until paid" : ch.fastPassUnlockAt}
                        </span>
                      </div>
                    ) : ch.isScheduled ? (
                      <span className="text-xs font-bold text-amber-300 bg-amber-500/15 border border-amber-500/40 rounded-full px-2.5 py-0.5 flex items-center gap-1">
                        <Lock className="h-3 w-3" /> Scheduled
                      </span>
                    ) : (
                      <span className="text-xs font-bold text-emerald-400 bg-emerald-500/10 border border-emerald-500/30 rounded-full px-2.5 py-0.5">
                        Free Chapter
                      </span>
                    )}

                    {ch.isScheduled && !ch.isFastPass && !isAuthor ? (
                      <button
                        type="button"
                        disabled
                        className="rounded-lg bg-white/5 border border-white/10 px-3 py-1.5 text-xs font-bold text-slate-500 cursor-not-allowed flex items-center gap-1.5 opacity-60"
                        title="This chapter is scheduled and not yet released to the public."
                      >
                        <Lock className="h-3 w-3" /> Locked
                      </button>
                    ) : (
                      <Link
                        href={`/story/${story.slug}/${ch.slug}`}
                        className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-all flex items-center gap-1 ${
                          ch.isFastPass && !isAuthor
                            ? "bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 font-black hover:opacity-95 shadow-sm"
                            : ch.isScheduled && isAuthor
                            ? "bg-amber-500/20 border border-amber-500/40 text-amber-300 hover:bg-amber-500/30"
                            : "bg-white/5 border border-white/10 text-slate-200 hover:bg-[#6D5DFB] hover:border-[#6D5DFB] hover:text-white"
                        }`}
                      >
                        {isAuthor && (ch.isScheduled || ch.isFastPass) ? (
                          <>
                            <Eye className="h-3 w-3" /> Author Preview
                          </>
                        ) : ch.isFastPass ? (
                          <>
                            <Zap className="h-3 w-3 fill-slate-950" /> Unlock ({ch.fastPassPriceSparks || 50} ⚡)
                          </>
                        ) : (
                          "Read"
                        )}
                      </Link>
                    )}

                    {/* Author Only: Delete Chapter Button */}
                    {isAuthor && (
                      <button
                        type="button"
                        onClick={() => handleDeleteChapter(ch.slug, ch.title)}
                        className="rounded-lg bg-red-500/10 border border-red-500/20 px-2.5 py-1.5 text-xs font-bold text-red-400 hover:bg-red-500/20 hover:border-red-500/40 hover:text-red-300 transition-all cursor-pointer flex items-center gap-1"
                        title={`Delete chapter "${ch.title}"`}
                      >
                        <Trash2 className="h-3 w-3" />
                        <span className="hidden sm:inline">Delete</span>
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

      </div>

      {/* Sparks Tipping Modal */}
      {tipModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border border-white/15 bg-slate-900 p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-4 border-b border-white/10">
              <div className="flex items-center gap-2">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/20 text-amber-400">
                  <Zap className="h-5 w-5 fill-amber-400" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-white">Tip Sparks to Author</h3>
                  <p className="text-xs text-slate-400">Support @{story.author.username}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setTipModalOpen(false)}
                className="text-slate-400 hover:text-white text-lg font-bold"
              >
                ✕
              </button>
            </div>

            {tipSuccess ? (
              <div className="py-8 text-center">
                <div className="text-4xl mb-2">🎉</div>
                <h4 className="text-lg font-black text-white">Sparks Sent!</h4>
                <p className="text-xs text-slate-300 mt-1">
                  You tipped {tipAmount} Sparks to {story.author.name}. Thank you for supporting this creator!
                </p>
              </div>
            ) : (
              <div className="mt-5 space-y-4">
                <div className="flex items-center justify-between text-xs rounded-xl bg-slate-950/60 border border-white/10 px-3.5 py-2.5">
                  <span className="text-slate-400">Your Wallet Balance</span>
                  <strong className="text-amber-400 font-mono">
                    ⚡ {(tipWalletBalance ?? currentUser?.sparksBalance ?? 0).toLocaleString()} Sparks
                  </strong>
                </div>

                <p className="text-xs text-slate-300">
                  Select a Sparks tip amount. 82% of value allocates directly to the creator&apos;s Vault.
                </p>

                <div className="grid grid-cols-5 gap-2">
                  {[10, 25, 50, 100, 250].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => {
                        setTipAmount(amt);
                        setCustomTip("");
                        setTipError(null);
                      }}
                      className={`rounded-xl border py-2.5 text-center text-xs font-black transition-all cursor-pointer ${
                        tipAmount === amt && !customTip.trim()
                          ? "border-amber-400 bg-amber-500/20 text-amber-300 shadow-md shadow-amber-500/10"
                          : "border-white/10 bg-slate-800/80 text-slate-300 hover:text-white"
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
                    value={customTip}
                    onChange={(e) => {
                      setCustomTip(e.target.value);
                      setTipError(null);
                    }}
                    placeholder="Enter custom Sparks amount..."
                    className="w-full h-10 rounded-xl border border-white/10 bg-slate-950 px-3 text-sm text-white outline-none focus:border-amber-400"
                  />
                </div>

                {(() => {
                  const available = tipWalletBalance ?? currentUser?.sparksBalance ?? 0;
                  const isInsufficient = effectiveTipAmount > available;
                  const displayError =
                    tipError ||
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

                      <div className="pt-2 space-y-2.5">
                        <button
                          type="button"
                          disabled={tipSubmitting || effectiveTipAmount < 10 || isInsufficient}
                          onClick={handleSendTip}
                          className="w-full rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 py-3 text-sm font-extrabold text-slate-950 shadow-lg shadow-amber-500/20 hover:from-amber-400 hover:to-orange-400 transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          {tipSubmitting
                            ? "Sending Sparks..."
                            : `Confirm Tip (${effectiveTipAmount.toLocaleString()} Sparks)`}
                        </button>
                        <Link
                          href="/support-creator"
                          className="block text-center text-[11px] font-bold text-slate-400 hover:text-[#F97316] transition-colors"
                        >
                          Or browse all creators on Support Creators →
                        </Link>
                      </div>
                    </>
                  );
                })()}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Edit Story Details Modal */}
      {editModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg rounded-2xl border border-white/10 bg-slate-900 p-6 shadow-2xl relative space-y-4">
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <div>
                <span className="text-[10px] font-black tracking-widest uppercase text-amber-400">Author Tools</span>
                <h3 className="text-lg font-black text-white">Edit Story Details</h3>
              </div>
              <button
                type="button"
                onClick={() => setEditModalOpen(false)}
                className="text-slate-400 hover:text-white p-1 rounded-lg"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveStoryDetails} className="space-y-4">
              <div>
                <label className="block text-xs font-black uppercase tracking-wider text-slate-300 mb-1">
                  Story Title
                </label>
                <input
                  type="text"
                  required
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full h-11 rounded-xl border border-white/15 bg-slate-950 px-3 text-sm font-bold text-white outline-none focus:border-amber-400"
                />
              </div>

              <div>
                <label className="block text-xs font-black uppercase tracking-wider text-slate-300 mb-1">
                  Synopsis / Blurb
                </label>
                <textarea
                  rows={3}
                  value={editSynopsis}
                  onChange={(e) => setEditSynopsis(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-slate-950 p-3 text-xs text-white outline-none focus:border-amber-400 leading-relaxed"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-black uppercase tracking-wider text-slate-300 mb-1">
                    Audience Rating
                  </label>
                  <select
                    value={editRating}
                    onChange={(e) => setEditRating(e.target.value as any)}
                    style={{ colorScheme: "dark" }}
                    className="w-full h-10 rounded-xl border border-white/15 bg-slate-950 px-3 text-xs font-bold text-white outline-none focus:border-amber-400"
                  >
                    <option value="GENERAL">General (All Ages)</option>
                    <option value="TEEN">Teen (13+)</option>
                    <option value="MATURE">Mature (16+)</option>
                    <option value="EXPLICIT">Explicit (18+)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-black uppercase tracking-wider text-slate-300 mb-1">
                    Classification
                  </label>
                  <select
                    value={editClassification}
                    onChange={(e) => setEditClassification(e.target.value as any)}
                    style={{ colorScheme: "dark" }}
                    className="w-full h-10 rounded-xl border border-white/15 bg-slate-950 px-3 text-xs font-bold text-white outline-none focus:border-amber-400"
                  >
                    <option value="FANFICTION">100% Free Fanfiction</option>
                    <option value="ORIGINAL">Original Webnovel</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-black uppercase tracking-wider text-slate-300 mb-1">
                  Cover Image URL
                </label>
                <input
                  type="url"
                  value={editCoverImageUrl}
                  onChange={(e) => setEditCoverImageUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full h-10 rounded-xl border border-white/15 bg-slate-950 px-3 text-xs text-white outline-none focus:border-amber-400"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setEditModalOpen(false)}
                  className="px-4 py-2 text-xs font-bold text-slate-400 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingEdit || !editTitle.trim()}
                  className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 text-xs font-black text-slate-950 hover:opacity-90 disabled:opacity-50 transition-all cursor-pointer flex items-center gap-1.5"
                >
                  {isSavingEdit ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Authentication Required Modal (Prevents unauthenticated guests from bookmarking/tipping) */}
      <AuthRequiredModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        actionType={authModalType}
        title={
          authModalType === "bookmark"
            ? "Sign In to Save Story"
            : authModalType === "like"
            ? "Sign In to Like Story"
            : "Sign In to Tip Sparks"
        }
        description={
          authModalType === "bookmark"
            ? "You must have a FicForge account to save stories to your personal library, track your reading progress, and receive chapter updates."
            : authModalType === "like"
            ? "Sign in to add this story to your favorites and support the author."
            : "Sign in to tip Sparks to this author and support their writing."
        }
        redirectUrl={`/story/${story.slug}`}
      />

      {/* Content Integrity & DMCA Copyright Report Modal */}
      {story && (
        <ReportStoryModal
          isOpen={reportModalOpen}
          onClose={() => setReportModalOpen(false)}
          storySlug={story.slug}
          storyTitle={story.title}
        />
      )}

    </div>
  );
}


export default function StoryDetailsPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#050B16] flex items-center justify-center text-slate-400">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-orange-500 border-t-transparent" />
        </div>
      }
    >
      <StoryDetailsContent />
    </Suspense>
  );
}
