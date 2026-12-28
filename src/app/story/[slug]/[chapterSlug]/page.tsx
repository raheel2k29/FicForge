"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState, useEffect, Suspense } from "react";
import { getStoryBySlug, deleteChapter, syncStoriesWithServer } from "@/lib/storyStore";
import { isStoryBookmarked, toggleStoryBookmark } from "@/lib/bookmarkStore";
import { getCurrentUser, syncServerSession, UserSession, canManageChapter } from "@/lib/authStore";
import { StoryData, ChapterData } from "@/data/mockStories";
import AuthRequiredModal from "@/components/AuthRequiredModal";
import GifPickerModal from "@/components/GifPickerModal";
import {
  Settings,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  CornerDownRight,
  Bookmark,
  Share2,
  Heart,
  MessageSquare,
  Lock,
  Zap,
  Sparkles,
  ArrowLeft,
  Check,
  Eye,
  Trash2,
  Flag,
  ShieldAlert,
  AlertCircle,
  VolumeX,
  X,
  Image as ImageIcon,
  Loader2,
} from "lucide-react";
import ReportStoryModal from "@/components/ReportStoryModal";

function ChapterReaderContent() {
  const router = useRouter();
  const params = useParams();
  const slug = params?.slug as string;
  const chapterSlug = params?.chapterSlug as string;

  const [story, setStory] = useState<StoryData | undefined>(undefined);
  const [chapter, setChapter] = useState<ChapterData | undefined>(undefined);
  const [currentUser, setCurrentUser] = useState<UserSession | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalType, setAuthModalType] = useState<"bookmark" | "like" | "tip" | "fastpass" | "comment">("bookmark");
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

  const isAuthor = canManageChapter(
    currentUser,
    story?.author?.username,
    story?.author?.name
  );

  const handleDeleteThisChapter = () => {
    if (!story || !chapter) return;
    if (!isAuthor) {
      alert("Unauthorized: You must be signed in as the author or an administrator to delete this chapter.");
      return;
    }
    if (window.confirm(`Permanently delete Chapter ${chapter.number}: "${chapter.title}"? This cannot be undone.`)) {
      deleteChapter(story.slug, chapter.slug);
      router.push(`/story/${story.slug}`);
    }
  };

  const [loadingChapter, setLoadingChapter] = useState(true);

  useEffect(() => {
    const applyFound = (foundStory: StoryData | undefined): boolean => {
      if (!foundStory) return false;
      setStory(foundStory);
      setIsBookmarked(isStoryBookmarked(slug));
      if (chapterSlug) {
        const foundCh = foundStory.chapters.find((ch) => ch.slug === chapterSlug);
        setChapter(foundCh);
        return Boolean(foundCh);
      }
      return false;
    };

    if (slug) {
      const foundImmediately = applyFound(getStoryBySlug(slug));
      if (foundImmediately) setLoadingChapter(false);
      syncStoriesWithServer()
        .then((serverStories) => {
          if (serverStories && serverStories[slug]) {
            applyFound(serverStories[slug]);
          }
        })
        .finally(() => {
          setLoadingChapter(false);
        });
    } else {
      setLoadingChapter(false);
    }

    const handleBookmarksChange = () => {
      if (slug) setIsBookmarked(isStoryBookmarked(slug));
    };

    window.addEventListener("ficforge_bookmarks_updated", handleBookmarksChange);
    return () => window.removeEventListener("ficforge_bookmarks_updated", handleBookmarksChange);
  }, [slug, chapterSlug]);

  // Reader Preferences States (persisted in localStorage)
  const [fontSize, setFontSize] = useState<number>(18);
  const [fontFamily, setFontFamily] = useState<"serif" | "sans" | "mono">("serif");
  const [lineHeight, setLineHeight] = useState<number>(1.85);
  const [theme, setTheme] = useState<"dark" | "sepia" | "light">("dark");
  const [readerWidth, setReaderWidth] = useState<"narrow" | "normal" | "wide">("normal");
  const [prefsLoaded, setPrefsLoaded] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem("ficforge_reader_prefs_v1");
      if (raw) {
        const p = JSON.parse(raw);
        if (p.theme === "dark" || p.theme === "sepia" || p.theme === "light") setTheme(p.theme);
        if (typeof p.fontSize === "number" && p.fontSize >= 14 && p.fontSize <= 28) setFontSize(p.fontSize);
        if (p.fontFamily === "serif" || p.fontFamily === "sans" || p.fontFamily === "mono") setFontFamily(p.fontFamily);
        if (typeof p.lineHeight === "number" && p.lineHeight >= 1.4 && p.lineHeight <= 2.4) setLineHeight(p.lineHeight);
        if (p.readerWidth === "narrow" || p.readerWidth === "normal" || p.readerWidth === "wide") setReaderWidth(p.readerWidth);
      }
    } catch {}
    setPrefsLoaded(true);
  }, []);

  useEffect(() => {
    if (!prefsLoaded) return;
    try {
      localStorage.setItem(
        "ficforge_reader_prefs_v1",
        JSON.stringify({ theme, fontSize, fontFamily, lineHeight, readerWidth })
      );
    } catch {}
  }, [prefsLoaded, theme, fontSize, fontFamily, lineHeight, readerWidth]);

  // Engagement States
  const [isBookmarked, setIsBookmarked] = useState(false);
  const [reactions, setReactions] = useState<{ [key: string]: number }>({
    "🔥": 0,
    "❤️": 0,
    "😭": 0,
    "🤯": 0,
    "👏": 0,
  });
  const [userReaction, setUserReaction] = useState<string | null>(null);

  // Fast Pass & Chapter Pass Unlock State (Synced with PostgreSQL SparksWallet)
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [checkingUnlock, setCheckingUnlock] = useState(false);
  const [userSparks, setUserSparks] = useState(0);
  const [userHalfPasses, setUserHalfPasses] = useState(0);
  const [unlockPaymentMode, setUnlockPaymentMode] = useState<"ALL_SPARKS" | "HALF_PASS" | "FULL_PASS">("ALL_SPARKS");
  const [fastPassError, setFastPassError] = useState<string | null>(null);
  const [unlockingFastPass, setUnlockingFastPass] = useState(false);

  useEffect(() => {
    if (!currentUser) {
      setUserSparks(0);
      setUserHalfPasses(0);
      setIsUnlocked(false);
      setCheckingUnlock(false);
      return;
    }
    setUserSparks(currentUser.sparksBalance ?? 0);

    const unlockKey = slug && chapter?.slug ? `${slug}/${chapter.slug}` : "";
    let cachedUnlocked = false;
    if (typeof window !== "undefined" && unlockKey) {
      try {
        const raw = sessionStorage.getItem(`ficforge_unlocked_keys_${currentUser.id}`);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed) && parsed.includes(unlockKey)) {
            setIsUnlocked(true);
            cachedUnlocked = true;
          }
        }
      } catch {}
    }

    if (chapter?.isFastPass && !cachedUnlocked) {
      setCheckingUnlock(true);
    }

    fetch("/api/wallet", { cache: "no-store" })
      .then((r) => r.json())
      .then((data) => {
        if (data.success && data.wallet) {
          setUserSparks(data.wallet.balanceSparks);
          const units = Number(data.wallet.halfPassUnits ?? 0);
          setUserHalfPasses(units);
          if (units >= 2) {
            setUnlockPaymentMode("FULL_PASS");
          } else if (units === 1) {
            setUnlockPaymentMode("HALF_PASS");
          } else {
            setUnlockPaymentMode("ALL_SPARKS");
          }
          if (Array.isArray(data.unlockedChapterKeys)) {
            if (typeof window !== "undefined") {
              try {
                sessionStorage.setItem(
                  `ficforge_unlocked_keys_${currentUser.id}`,
                  JSON.stringify(data.unlockedChapterKeys)
                );
              } catch {}
            }
            const matchedByKey = Boolean(unlockKey && data.unlockedChapterKeys.includes(unlockKey));
            setIsUnlocked(matchedByKey);
          }
        }
      })
      .catch(() => {})
      .finally(() => {
        setCheckingUnlock(false);
      });
  }, [currentUser?.id, slug, chapter?.slug, chapter?.isFastPass]);

  // Record reading progress for Enhanced Library unread chapter counts
  useEffect(() => {
    if (!currentUser || !slug || !chapter?.slug || !chapter?.number) return;
    const locked = Boolean(chapter.isFastPass && !isAuthor && !isUnlocked);
    if (locked || checkingUnlock) return;
    fetch("/api/library/enhanced", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "RECORD_PROGRESS",
        storySlug: slug,
        chapterSlug: chapter.slug,
        chapterNumber: chapter.number,
      }),
    }).catch(() => {});
  }, [currentUser?.id, slug, chapter?.slug, chapter?.number, chapter?.isFastPass, isAuthor, isUnlocked, checkingUnlock]);

  // Comments State
  const [commentText, setCommentText] = useState("");
  const [selectedCommentGif, setSelectedCommentGif] = useState<string | null>(null);
  const [isSpoiler, setIsSpoiler] = useState(false);
  const [isSubmittingComment, setIsSubmittingComment] = useState(false);
  const [commentFeedback, setCommentFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);
  const [userMuteStatus, setUserMuteStatus] = useState<{
    isMuted: boolean;
    isIndefinite?: boolean;
    mutedUntil: string;
    reason: string;
  } | null>(null);
  const [reportCommentModal, setReportCommentModal] = useState<{
    isOpen: boolean;
    commentId: string;
    commentAuthor: string;
    reason: string;
    isSubmitting: boolean;
  }>({
    isOpen: false,
    commentId: "",
    commentAuthor: "",
    reason: "Harassment, Bullying or Abusive Language",
    isSubmitting: false,
  });

  // Reply and Reaction State
  const [replyingToCommentId, setReplyingToCommentId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState("");
  const [selectedReplyGif, setSelectedReplyGif] = useState<string | null>(null);
  const [isReplySpoiler, setIsReplySpoiler] = useState(false);
  const [isSubmittingReply, setIsSubmittingReply] = useState(false);
  const [expandedReplies, setExpandedReplies] = useState<Record<string, boolean>>({});

  // GIF Picker Modal State
  const [gifPickerModal, setGifPickerModal] = useState<{
    isOpen: boolean;
    target: "comment" | "reply";
  }>({
    isOpen: false,
    target: "comment",
  });

  const [commentsList, setCommentsList] = useState<any[]>([]);

  // Record chapter read only when chapter is actually unlocked/readable, scoped per user session
  useEffect(() => {
    if (!slug || !chapterSlug || !chapter || checkingUnlock) return;
    const isStoryAuthor = Boolean(
      currentUser?.username &&
        story?.author?.username &&
        currentUser.username.toLowerCase() === story.author.username.toLowerCase()
    );
    if (chapter.isFastPass && !isStoryAuthor && !isUnlocked) return;

    if (typeof window !== "undefined") {
      const readKey = `ficforge_read_recorded_${slug}_${chapterSlug}_${currentUser?.id || "guest"}`;
      if (!sessionStorage.getItem(readKey)) {
        sessionStorage.setItem(readKey, "1");
        fetch("/api/stories/engage", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "RECORD_READ", slug }),
        })
          .then((r) => (r.ok ? r.json() : null))
          .then((d) => {
            if (d?.success) {
              syncStoriesWithServer().catch(() => {});
            }
          })
          .catch(() => {});
      }
    }
  }, [slug, chapterSlug, chapter?.slug, chapter?.isFastPass, isUnlocked, checkingUnlock, currentUser?.id, currentUser?.username, story?.author?.username]);

  // Fetch comments from database & restore unsaved draft
  useEffect(() => {
    if (!slug || !chapterSlug) return;

    if (typeof window !== "undefined") {
      const savedDraft = sessionStorage.getItem(`ficforge_comment_draft_${slug}_${chapterSlug}`);
      if (savedDraft) {
        setCommentText(savedDraft);
      }
    }

    const userParam = currentUser?.id ? `&currentUserId=${encodeURIComponent(currentUser.id)}` : "";
    fetch(`/api/comments?storySlug=${slug}&chapterSlug=${chapterSlug}${userParam}`)
      .then((r) => r.json())
      .then((data) => {
        if (data.currentUserMuteStatus) {
          setUserMuteStatus(data.currentUserMuteStatus);
        }
        if (data.success && Array.isArray(data.comments)) {
          setCommentsList(
            data.comments.map((c: any) => ({
              id: c.id,
              userId: c.userId,
              parentId: c.parentId || null,
              username: c.user?.username,
              user: c.user?.displayName || `@${c.user?.username || "reader"}`,
              avatar: c.user?.avatarUrl || "/images/default-avatar.svg",
              content: c.content,
              gifUrl: c.gifUrl || null,
              createdAt: new Date(c.createdAt).toLocaleDateString(),
              isSpoiler: c.isSpoiler,
              isRemoved: c.isRemoved,
              removalReason: c.removalReason,
              isFlagged: c.isFlagged,
              likesCount: typeof c.likesCount === "number" ? c.likesCount : 0,
              isLiked: Boolean(c.isLiked),
              showcasedBadges: Array.isArray(c.user?.showcasedBadges) ? c.user.showcasedBadges : [],
              replies: Array.isArray(c.replies)
                ? c.replies.map((r: any) => ({
                    id: r.id,
                    userId: r.userId,
                    parentId: r.parentId,
                    username: r.user?.username,
                    user: r.user?.displayName || `@${r.user?.username || "reader"}`,
                    avatar: r.user?.avatarUrl || "/images/default-avatar.svg",
                    content: r.content,
                    gifUrl: r.gifUrl || null,
                    createdAt: new Date(r.createdAt).toLocaleDateString(),
                    isSpoiler: r.isSpoiler,
                    isRemoved: r.isRemoved,
                    removalReason: r.removalReason,
                    isFlagged: r.isFlagged,
                    likesCount: typeof r.likesCount === "number" ? r.likesCount : 0,
                    isLiked: Boolean(r.isLiked),
                    showcasedBadges: Array.isArray(r.user?.showcasedBadges) ? r.user.showcasedBadges : [],
                  }))
                : [],
            }))
          );
        }
      })
      .catch((err) => console.error("Error fetching comments:", err));
  }, [slug, chapterSlug]);

  if (loadingChapter && (!story || !chapter)) {
    return (
      <div className="min-h-screen bg-[#050B16] text-white flex flex-col items-center justify-center p-6 text-center">
        <Loader2 className="h-8 w-8 animate-spin text-indigo-400 mb-3" />
        <p className="text-sm font-bold text-slate-400">Loading chapter...</p>
      </div>
    );
  }

  if (!story || !chapter) {
    return (
      <div className="min-h-screen bg-[#050B16] text-white flex flex-col items-center justify-center p-6 text-center">
        <h1 className="text-3xl font-black mb-3">Chapter Not Found</h1>
        <p className="text-slate-400 mb-6">This chapter does not exist or has not been published yet.</p>
        <Link
          href={`/story/${slug}`}
          className="rounded-xl bg-gradient-to-r from-[#6D5DFB] to-[#7C3AED] px-6 py-3 text-sm font-black text-white"
        >
          Return to Story
        </Link>
      </div>
    );
  }

  // Scheduled Chapter Lock Gate: ONLY blocks readers when chapter is scheduled AND NOT unlockable via Fast Pass
  if (chapter.isScheduled && !isAuthor && !chapter.isFastPass && !isUnlocked) {
    return (
      <div className="min-h-screen bg-[#050B16] text-white flex flex-col items-center justify-center p-6 text-center">
        <div className="max-w-md w-full rounded-3xl border border-amber-500/30 bg-slate-900/95 p-8 shadow-2xl backdrop-blur-xl">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-400 mb-5">
            <Lock className="h-8 w-8" />
          </div>
          <span className="inline-flex items-center text-xs font-black tracking-widest uppercase text-amber-400 bg-amber-500/10 border border-amber-500/30 rounded-full px-3 py-1 mb-3">
            SCHEDULED RELEASE
          </span>
          <h1 className="text-2xl font-black text-white">
            Chapter {chapter.number}: {chapter.title}
          </h1>
          <p className="mt-3 text-sm text-slate-300 leading-relaxed">
            This chapter is locked and has not been publicly released yet. It is scheduled to automatically unlock on <strong className="text-amber-400">{chapter.publishedAt}</strong>.
          </p>

          <div className="mt-6 flex flex-col sm:flex-row gap-3">
            <Link
              href={`/story/${slug}`}
              className="flex-1 rounded-xl bg-gradient-to-r from-[#6D5DFB] to-[#7C3AED] py-3 text-xs font-black text-white shadow-lg shadow-indigo-600/30 hover:opacity-95 transition-all text-center flex items-center justify-center"
            >
              Return to Story
            </Link>
            {story.chapters.length > 0 && (
              <Link
                href={`/story/${slug}/${story.chapters[0].slug}`}
                className="flex-1 rounded-xl border border-white/20 bg-slate-800/80 py-3 text-xs font-bold text-slate-200 hover:text-white transition-all text-center flex items-center justify-center"
              >
                Read Chapter 1
              </Link>
            )}
          </div>
        </div>
      </div>
    );
  }

  const currentIdx = story.chapters.findIndex((c) => c.slug === chapterSlug);
  const prevChapter = currentIdx > 0 ? story.chapters[currentIdx - 1] : null;
  const nextChapter = currentIdx < story.chapters.length - 1 ? story.chapters[currentIdx + 1] : null;

  const handleReactionClick = (emoji: string) => {
    if (userReaction === emoji) {
      setReactions((prev) => ({ ...prev, [emoji]: prev[emoji] - 1 }));
      setUserReaction(null);
    } else {
      setReactions((prev) => ({
        ...prev,
        [emoji]: prev[emoji] + 1,
        ...(userReaction ? { [userReaction]: prev[userReaction] - 1 } : {}),
      }));
      setUserReaction(emoji);
    }
  };

  const handleUnlockFastPass = async (modeOverride?: "ALL_SPARKS" | "HALF_PASS" | "FULL_PASS") => {
    if (!chapter || unlockingFastPass) return;
    setUnlockingFastPass(true);
    setFastPassError(null);
    try {
      const res = await fetch("/api/wallet", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "UNLOCK_FAST_PASS",
          storySlug: slug,
          chapterSlug,
          paymentMode: modeOverride ?? unlockPaymentMode,
        }),
      });
      const data = await res.json();
      if (data.success && data.unlocked) {
        if (typeof data.sparksBalance === "number") {
          setUserSparks(data.sparksBalance);
        }
        if (typeof data.halfPassUnits === "number") {
          setUserHalfPasses(data.halfPassUnits);
        }
        if (Array.isArray(data.chapterContent) && data.chapterContent.length > 0) {
          setChapter((prev) =>
            prev
              ? {
                  ...prev,
                  isFastPass: false,
                  isScheduled: false,
                  content: data.chapterContent,
                }
              : prev
          );
        }
        setIsUnlocked(true);
        if (typeof window !== "undefined" && currentUser?.id && slug && chapterSlug) {
          try {
            const unlockKey = `${slug}/${chapterSlug}`;
            const raw = sessionStorage.getItem(`ficforge_unlocked_keys_${currentUser.id}`);
            const arr: string[] = raw ? JSON.parse(raw) : [];
            if (!arr.includes(unlockKey)) {
              sessionStorage.setItem(
                `ficforge_unlocked_keys_${currentUser.id}`,
                JSON.stringify([...arr, unlockKey])
              );
            }
          } catch {}
        }
        await syncServerSession();
      } else {
        setFastPassError(data.message || "Unable to unlock Fast Pass chapter.");
      }
    } catch (err: any) {
      setFastPassError(err?.message || "Network error unlocking chapter.");
    } finally {
      setUnlockingFastPass(false);
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      if (typeof window !== "undefined" && slug && chapterSlug && commentText.trim()) {
        sessionStorage.setItem(`ficforge_comment_draft_${slug}_${chapterSlug}`, commentText.trim());
      }
      setAuthModalType("comment");
      setAuthModalOpen(true);
      return;
    }
    if ((!commentText.trim() && !selectedCommentGif) || isSubmittingComment) return;

    setIsSubmittingComment(true);
    try {
      const res = await fetch("/api/comments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chapterSlug,
          storySlug: slug,
          content: commentText.trim(),
          gifUrl: selectedCommentGif || null,
          isSpoiler,
          userId: currentUser.id,
        }),
      });
      const data = await res.json();
      if (data.success && data.comment) {
        setCommentsList((prev) => [
          {
            id: data.comment.id,
            userId: data.comment.userId || currentUser.id,
            parentId: null,
            username: currentUser.username,
            user: currentUser.name || `@${currentUser.username}`,
            avatar: currentUser.avatarUrl || "/images/default-avatar.svg",
            content: commentText.trim(),
            gifUrl: data.comment.gifUrl || selectedCommentGif || null,
            createdAt: "Just now",
            isSpoiler,
            isRemoved: false,
            isFlagged: false,
            likesCount: 0,
            isLiked: false,
            replies: [],
          },
          ...prev,
        ]);
        setCommentText("");
        setSelectedCommentGif(null);
        if (typeof window !== "undefined" && slug && chapterSlug) {
          sessionStorage.removeItem(`ficforge_comment_draft_${slug}_${chapterSlug}`);
        }
        setIsSpoiler(false);
        setCommentFeedback({ type: "success", message: "Comment published!" });
      } else {
        if (data.isMuted) {
          setUserMuteStatus({
            isMuted: true,
            isIndefinite: Boolean(data.isIndefinite),
            mutedUntil: data.mutedUntil,
            reason: data.reason,
          });
        }
        setCommentFeedback({ type: "error", message: data.message || "Unable to post comment." });
      }
    } catch {
      // Local fallback
      setCommentsList((prev) => [
        {
          id: "c-" + Date.now(),
          userId: currentUser.id,
          parentId: null,
          username: currentUser.username,
          user: currentUser.name || `@${currentUser.username}`,
          avatar: currentUser.avatarUrl || "/images/default-avatar.svg",
          content: commentText.trim(),
          gifUrl: selectedCommentGif || null,
          createdAt: "Just now",
          isSpoiler,
          isRemoved: false,
          isFlagged: false,
          likesCount: 0,
          isLiked: false,
          replies: [],
        },
        ...prev,
      ]);
      setCommentText("");
      setSelectedCommentGif(null);
      if (typeof window !== "undefined" && slug && chapterSlug) {
        sessionStorage.removeItem(`ficforge_comment_draft_${slug}_${chapterSlug}`);
      }
      setIsSpoiler(false);
    } finally {
      setIsSubmittingComment(false);
      setTimeout(() => setCommentFeedback(null), 3500);
    }
  };

  // Like / Heart Reaction Toggle Handler
  const handleToggleLike = async (commentId: string, parentCommentId?: string) => {
    if (!currentUser) {
      setAuthModalType("comment");
      setAuthModalOpen(true);
      return;
    }

    // Optimistic UI update
    setCommentsList((prev) =>
      prev.map((c) => {
        if (c.id === commentId) {
          const nextLiked = !c.isLiked;
          const nextCount = nextLiked ? c.likesCount + 1 : Math.max(0, c.likesCount - 1);
          return { ...c, isLiked: nextLiked, likesCount: nextCount };
        }
        if (c.replies && c.replies.some((r: any) => r.id === commentId)) {
          return {
            ...c,
            replies: c.replies.map((r: any) => {
              if (r.id === commentId) {
                const nextLiked = !r.isLiked;
                const nextCount = nextLiked ? r.likesCount + 1 : Math.max(0, r.likesCount - 1);
                return { ...r, isLiked: nextLiked, likesCount: nextCount };
              }
              return r;
            }),
          };
        }
        return c;
      })
    );

    try {
      const res = await fetch("/api/comments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "TOGGLE_LIKE",
          commentId,
          userId: currentUser.id,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setCommentsList((prev) =>
          prev.map((c) => {
            if (c.id === commentId) {
              return { ...c, isLiked: data.liked, likesCount: data.likesCount };
            }
            if (c.replies && c.replies.some((r: any) => r.id === commentId)) {
              return {
                ...c,
                replies: c.replies.map((r: any) =>
                  r.id === commentId ? { ...r, isLiked: data.liked, likesCount: data.likesCount } : r
                ),
              };
            }
            return c;
          })
        );
      } else {
        setCommentFeedback({ type: "error", message: data.message || "Failed to update reaction." });
      }
    } catch (err) {
      console.error("Like toggle error:", err);
    }
  };

  // Threaded Reply Handlers
  const toggleRepliesExpansion = (commentId: string) => {
    setExpandedReplies((prev) => ({
      ...prev,
      [commentId]: !prev[commentId],
    }));
  };

  const handleOpenReplyBox = (commentId: string, replyToUsername?: string) => {
    if (!currentUser) {
      setAuthModalType("comment");
      setAuthModalOpen(true);
      return;
    }
    const isMuted = Boolean(
      userMuteStatus?.isMuted ||
      currentUser?.commentMutedIndefinite ||
      (currentUser?.commentMutedUntil && new Date(currentUser.commentMutedUntil) > new Date())
    );
    if (isMuted) {
      setCommentFeedback({ type: "error", message: "Commenting privileges are restricted on your account." });
      return;
    }

    setReplyingToCommentId(commentId);
    if (replyToUsername && !replyText.startsWith(`@${replyToUsername}`)) {
      setReplyText(`@${replyToUsername} `);
    }
    setExpandedReplies((prev) => ({ ...prev, [commentId]: true }));
  };

  const handleSubmitReply = async (parentCommentId: string) => {
    if (!currentUser) {
      setAuthModalType("comment");
      setAuthModalOpen(true);
      return;
    }
    if ((!replyText.trim() && !selectedReplyGif) || isSubmittingReply) return;

    setIsSubmittingReply(true);
    try {
      const res = await fetch("/api/comments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chapterSlug,
          storySlug: slug,
          content: replyText.trim(),
          gifUrl: selectedReplyGif || null,
          isSpoiler: isReplySpoiler,
          userId: currentUser.id,
          parentId: parentCommentId,
        }),
      });
      const data = await res.json();
      if (data.success && data.comment) {
        const newReplyItem = {
          id: data.comment.id,
          userId: data.comment.userId || currentUser.id,
          parentId: parentCommentId,
          username: currentUser.username,
          user: currentUser.name || `@${currentUser.username}`,
          avatar: currentUser.avatarUrl || "/images/default-avatar.svg",
          content: replyText.trim(),
          gifUrl: data.comment.gifUrl || selectedReplyGif || null,
          createdAt: "Just now",
          isSpoiler: isReplySpoiler,
          isRemoved: false,
          isFlagged: false,
          likesCount: 0,
          isLiked: false,
        };

        setCommentsList((prev) =>
          prev.map((c) => {
            if (c.id === parentCommentId) {
              const existingReplies = Array.isArray(c.replies) ? c.replies : [];
              return {
                ...c,
                replies: [...existingReplies, newReplyItem],
              };
            }
            return c;
          })
        );
        setReplyText("");
        setSelectedReplyGif(null);
        setIsReplySpoiler(false);
        setReplyingToCommentId(null);
        setExpandedReplies((prev) => ({ ...prev, [parentCommentId]: true }));
        setCommentFeedback({ type: "success", message: "Reply published!" });
      } else {
        if (data.isMuted) {
          setUserMuteStatus({
            isMuted: true,
            isIndefinite: Boolean(data.isIndefinite),
            mutedUntil: data.mutedUntil,
            reason: data.reason,
          });
        }
        setCommentFeedback({ type: "error", message: data.message || "Unable to post reply." });
      }
    } catch (err: any) {
      console.error("Reply error:", err);
      setCommentFeedback({ type: "error", message: "Failed to submit reply." });
    } finally {
      setIsSubmittingReply(false);
      setTimeout(() => setCommentFeedback(null), 3500);
    }
  };

  const handleReportCommentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportCommentModal.commentId) return;

    // Guard: Prevent self-report on client side (check root comments and nested replies)
    let targetComment = commentsList.find((c) => c.id === reportCommentModal.commentId);
    if (!targetComment) {
      for (const c of commentsList) {
        const found = c.replies?.find((r: any) => r.id === reportCommentModal.commentId);
        if (found) {
          targetComment = found;
          break;
        }
      }
    }

    if (targetComment) {
      const isTargetOwnComment = Boolean(
        currentUser && (
          (targetComment.userId && currentUser.id && targetComment.userId === currentUser.id) ||
          (targetComment.username && currentUser.username && targetComment.username.toLowerCase() === currentUser.username.toLowerCase()) ||
          (currentUser.username && (targetComment.user === `@${currentUser.username}` || targetComment.user?.toLowerCase() === currentUser.username.toLowerCase())) ||
          (currentUser.name && targetComment.user === currentUser.name)
        )
      );
      if (isTargetOwnComment) {
        setCommentFeedback({ type: "error", message: "You cannot report your own comment." });
        setReportCommentModal({
          isOpen: false,
          commentId: "",
          commentAuthor: "",
          reason: "Harassment, Bullying or Abusive Language",
          isSubmitting: false,
        });
        setTimeout(() => setCommentFeedback(null), 3500);
        return;
      }
    }

    setReportCommentModal((prev) => ({ ...prev, isSubmitting: true }));
    try {
      const res = await fetch("/api/comments", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "FLAG",
          commentId: reportCommentModal.commentId,
          reason: reportCommentModal.reason,
          reporterUserId: currentUser?.id,
          reporterName: currentUser?.name || currentUser?.username,
        }),
      });
      const data = await res.json();
      if (data.success) {
        setCommentsList((prev) =>
          prev.map((c) => {
            if (c.id === reportCommentModal.commentId) return { ...c, isFlagged: true };
            if (c.replies && c.replies.some((r: any) => r.id === reportCommentModal.commentId)) {
              return {
                ...c,
                replies: c.replies.map((r: any) =>
                  r.id === reportCommentModal.commentId ? { ...r, isFlagged: true } : r
                ),
              };
            }
            return c;
          })
        );
        setCommentFeedback({ type: "success", message: "Comment flagged for moderation review." });
      } else {
        setCommentFeedback({ type: "error", message: data.message || "Failed to flag comment." });
      }
    } catch (err) {
      console.error("Flag error:", err);
      setCommentFeedback({ type: "error", message: "Failed to submit comment report." });
    } finally {
      setReportCommentModal({
        isOpen: false,
        commentId: "",
        commentAuthor: "",
        reason: "Harassment, Bullying or Abusive Language",
        isSubmitting: false,
      });
      setTimeout(() => setCommentFeedback(null), 3500);
    }
  };

  const handleStaffQuickRemove = async (commentId: string, parentCommentId?: string) => {
    if (!window.confirm("Remove this comment from public chapter discussion?")) return;
    try {
      const res = await fetch("/api/comments", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "REMOVE",
          commentId,
          reason: "Violates FicForge Community Standards",
          moderatorName: currentUser?.name || "Staff Moderator",
          moderatorEmail: currentUser?.email || "admin@ficforge.org",
          moderatorId: currentUser?.id || "STAFF",
        }),
      });
      const data = await res.json();
      if (data.success) {
        setCommentsList((prev) =>
          prev.map((c) => {
            if (c.id === commentId) {
              return {
                ...c,
                isRemoved: true,
                removalReason: "Violates FicForge Community Standards",
                content: "[This comment was removed by moderation staff for violating community guidelines]",
              };
            }
            if (c.replies && c.replies.some((r: any) => r.id === commentId)) {
              return {
                ...c,
                replies: c.replies.map((r: any) =>
                  r.id === commentId
                    ? {
                        ...r,
                        isRemoved: true,
                        removalReason: "Violates FicForge Community Standards",
                        content: "[This reply was removed by moderation staff for violating community guidelines]",
                      }
                    : r
                ),
              };
            }
            return c;
          })
        );
        setCommentFeedback({ type: "success", message: "Comment removed by moderation override." });
      }
    } catch (err) {
      console.error("Quick remove error:", err);
    } finally {
      setTimeout(() => setCommentFeedback(null), 3500);
    }
  };

  // Theme styling constants
  const themeStyles = {
    dark: "bg-[#050B16] text-[#CBD5E1]",
    sepia: "bg-[#FBF0D9] text-[#3D2E1E]",
    light: "bg-[#FFFFFF] text-[#1E293B]",
  };

  const cardStyles = {
    dark: "bg-slate-900/60 border-white/10 text-slate-300",
    sepia: "bg-[#F4E4C1] border-[#E2CE9F] text-[#4F3E29]",
    light: "bg-slate-50 border-slate-200 text-slate-700",
  };

  const widthStyles = {
    narrow: "max-w-2xl",
    normal: "max-w-3xl",
    wide: "max-w-4xl",
  };

  const fontFamilies = {
    serif: "font-serif",
    sans: "font-sans",
    mono: "font-mono",
  };

  const isLocked = Boolean(chapter.isFastPass && !isAuthor && !isUnlocked);

  return (
    <div className={`min-h-screen transition-colors duration-200 ${themeStyles[theme]}`}>
      
      {/* Sticky Reader Navigation Header */}
      <header className={`sticky top-0 z-40 border-b backdrop-blur-md px-4 py-3 transition-colors ${
        theme === "dark"
          ? "border-white/10 bg-[#050B16]/90 text-white"
          : theme === "sepia"
          ? "border-[#E2CE9F] bg-[#FBF0D9]/90 text-[#3D2E1E]"
          : "border-slate-200 bg-white/90 text-slate-900"
      }`}>
        <div className="mx-auto flex max-w-5xl items-center justify-between">
          
          {/* Back to Story */}
          <Link
            href={`/story/${story.slug}`}
            className="flex items-center gap-1.5 text-xs font-bold hover:text-[#F97316] transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            <span className="hidden sm:inline truncate max-w-xs">{story.title}</span>
          </Link>

          {/* Chapter Title in Header */}
          <div className="text-center">
            <span className="text-xs font-black uppercase tracking-wider block opacity-75">
              Chapter {chapter.number}
            </span>
            <span className="text-sm font-bold truncate max-w-xs block">
              {chapter.title}
            </span>
          </div>

          {/* Reader Preferences Button */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (!currentUser) {
                  setAuthModalType("bookmark");
                  setAuthModalOpen(true);
                  return;
                }
                if (slug) {
                  const next = toggleStoryBookmark(slug);
                  setIsBookmarked(next);
                }
              }}
              className={`p-2 rounded-lg transition-colors cursor-pointer ${
                isBookmarked ? "text-[#F97316]" : "opacity-75 hover:opacity-100"
              }`}
              title={isBookmarked ? "Story Saved in Library" : "Bookmark Story to Library (Requires Login)"}
            >
              <Bookmark className={`h-4 w-4 ${isBookmarked ? "fill-[#F97316]" : ""}`} />
            </button>

            <button
              type="button"
              onClick={() => setSettingsOpen(!settingsOpen)}
              className="flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition-all border-current/20 hover:border-current/40"
              title="Reader Settings"
            >
              <Settings className="h-3.5 w-3.5" />
              <span>Aa</span>
            </button>

            {/* Author Only: Delete Chapter button */}
            {isAuthor && (
              <button
                type="button"
                onClick={handleDeleteThisChapter}
                className="p-2 rounded-lg text-red-400 hover:text-red-300 hover:bg-red-500/10 transition-colors"
                title="Delete this chapter (Author Only)"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>

        {/* Reader Preferences Drawer Modal */}
        {settingsOpen && (
          <div className={`mt-3 pt-4 pb-2 border-t text-xs space-y-4 max-w-5xl mx-auto ${
            theme === "dark" ? "border-white/10" : theme === "sepia" ? "border-[#E2CE9F]" : "border-slate-200"
          }`}>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
              
              {/* Theme Selector */}
              <div>
                <span className="font-bold uppercase tracking-wider block mb-1.5 opacity-70">Theme</span>
                <div className="flex rounded-lg border border-current/20 p-1 gap-1">
                  <button
                    type="button"
                    onClick={() => setTheme("dark")}
                    className={`flex-1 py-1.5 rounded text-center font-bold ${
                      theme === "dark" ? "bg-[#6D5DFB] text-white" : "opacity-75"
                    }`}
                  >
                    Dark
                  </button>
                  <button
                    type="button"
                    onClick={() => setTheme("sepia")}
                    className={`flex-1 py-1.5 rounded text-center font-bold ${
                      theme === "sepia" ? "bg-[#433422] text-[#FBF0D9]" : "opacity-75"
                    }`}
                  >
                    Sepia
                  </button>
                  <button
                    type="button"
                    onClick={() => setTheme("light")}
                    className={`flex-1 py-1.5 rounded text-center font-bold ${
                      theme === "light" ? "bg-slate-900 text-white" : "opacity-75"
                    }`}
                  >
                    Light
                  </button>
                </div>
              </div>

              {/* Font Family */}
              <div>
                <span className="font-bold uppercase tracking-wider block mb-1.5 opacity-70">Font</span>
                <div className="flex rounded-lg border border-current/20 p-1 gap-1">
                  <button
                    type="button"
                    onClick={() => setFontFamily("serif")}
                    className={`flex-1 py-1.5 rounded text-center font-serif font-bold ${
                      fontFamily === "serif" ? "bg-[#6D5DFB] text-white" : "opacity-75"
                    }`}
                  >
                    Serif
                  </button>
                  <button
                    type="button"
                    onClick={() => setFontFamily("sans")}
                    className={`flex-1 py-1.5 rounded text-center font-sans font-bold ${
                      fontFamily === "sans" ? "bg-[#6D5DFB] text-white" : "opacity-75"
                    }`}
                  >
                    Sans
                  </button>
                  <button
                    type="button"
                    onClick={() => setFontFamily("mono")}
                    className={`flex-1 py-1.5 rounded text-center font-mono font-bold ${
                      fontFamily === "mono" ? "bg-[#6D5DFB] text-white" : "opacity-75"
                    }`}
                  >
                    Mono
                  </button>
                </div>
              </div>

              {/* Font Size Slider */}
              <div>
                <span className="font-bold uppercase tracking-wider block mb-1.5 opacity-70">
                  Size: {fontSize}px
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setFontSize((prev) => Math.max(14, prev - 1))}
                    className="h-8 w-8 rounded border border-current/20 font-bold"
                  >
                    A-
                  </button>
                  <input
                    type="range"
                    min="14"
                    max="26"
                    value={fontSize}
                    onChange={(e) => setFontSize(Number(e.target.value))}
                    className="w-full accent-[#6D5DFB]"
                  />
                  <button
                    type="button"
                    onClick={() => setFontSize((prev) => Math.min(26, prev + 1))}
                    className="h-8 w-8 rounded border border-current/20 font-bold"
                  >
                    A+
                  </button>
                </div>
              </div>

              {/* Reading Width */}
              <div>
                <span className="font-bold uppercase tracking-wider block mb-1.5 opacity-70">Margin Width</span>
                <div className="flex rounded-lg border border-current/20 p-1 gap-1">
                  <button
                    type="button"
                    onClick={() => setReaderWidth("narrow")}
                    className={`flex-1 py-1.5 rounded text-center font-bold ${
                      readerWidth === "narrow" ? "bg-[#6D5DFB] text-white" : "opacity-75"
                    }`}
                  >
                    Narrow
                  </button>
                  <button
                    type="button"
                    onClick={() => setReaderWidth("normal")}
                    className={`flex-1 py-1.5 rounded text-center font-bold ${
                      readerWidth === "normal" ? "bg-[#6D5DFB] text-white" : "opacity-75"
                    }`}
                  >
                    Normal
                  </button>
                  <button
                    type="button"
                    onClick={() => setReaderWidth("wide")}
                    className={`flex-1 py-1.5 rounded text-center font-bold ${
                      readerWidth === "wide" ? "bg-[#6D5DFB] text-white" : "opacity-75"
                    }`}
                  >
                    Wide
                  </button>
                </div>
              </div>

            </div>
          </div>
        )}
      </header>

      {/* Main Chapter Sanctuary Body (Distraction Free, ZERO in-text ads) */}
      <main className={`mx-auto px-4 sm:px-6 py-12 ${widthStyles[readerWidth]}`}>
        
        {/* Author Scheduled Preview Alert */}
        {chapter.isScheduled && isAuthor && (
          <div className="mb-8 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-200 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-500/20 text-amber-400 font-bold shrink-0">
                🔒
              </span>
              <div>
                <strong className="block text-amber-300 font-bold">Author Preview Mode</strong>
                <span>
                  This chapter is scheduled to publish publicly on <strong>{chapter.publishedAt}</strong>. Readers currently see a locked countdown screen.
                </span>
              </div>
            </div>
            <span className="shrink-0 text-[10px] font-black uppercase tracking-wider text-amber-400 border border-amber-500/30 px-2.5 py-1 rounded-full bg-amber-500/10">
              Scheduled Draft
            </span>
          </div>
        )}

        {/* Chapter Title Heading */}
        <div className="mb-10 text-center">
          <span className="text-xs font-black uppercase tracking-widest text-[#F97316]">
            Chapter {chapter.number}
          </span>
          <h1 className="mt-2 text-3xl sm:text-4xl font-black tracking-tight">
            {chapter.title}
          </h1>
          <div className="mt-3 flex items-center justify-center gap-3 text-xs opacity-70">
            <span>{chapter.wordCount.toLocaleString()} words</span>
            <span>•</span>
            <span>By {story.author.name}</span>
          </div>
        </div>

        {/* Top Author Note */}
        {chapter.topAuthorNote && (
          <div className={`mb-10 rounded-2xl border p-5 ${cardStyles[theme]}`}>
            <div className="flex items-center gap-2 mb-2 text-xs font-bold text-[#F97316]">
              <Sparkles className="h-4 w-4" />
              <span>Author's Note</span>
            </div>
            <p className="text-sm leading-relaxed italic">{chapter.topAuthorNote}</p>
          </div>
        )}

        {/* Fast Pass Paywall Barrier (If chapter is locked) */}
        {isLocked && checkingUnlock ? (
          <div className={`rounded-2xl border p-12 text-center my-10 ${cardStyles[theme]}`}>
            <Loader2 className="h-7 w-7 animate-spin text-indigo-400 mx-auto mb-3" />
            <p className="text-sm font-bold opacity-80">Checking chapter access...</p>
          </div>
        ) : isLocked ? (
          <div className={`rounded-2xl border p-8 sm:p-12 text-center my-10 ${cardStyles[theme]}`}>
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-500/20 text-amber-400 mb-4">
              <Lock className="h-7 w-7" />
            </div>

            <h2 className="text-2xl font-black mb-2">
              {chapter.fastPassPermanent ? "Paid Chapter" : "Fast Pass Early Access"}
            </h2>
            <p className="text-sm max-w-md mx-auto mb-4 opacity-80">
              {chapter.fastPassPermanent
                ? "This chapter is locked by the author and requires Sparks to unlock."
                : "This chapter is an advance release for readers who want to read ahead of the schedule."}
            </p>

            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 text-xs font-bold text-amber-400 mb-6">
              {chapter.fastPassPermanent
                ? "🔒 Locked until unlocked with Sparks"
                : `⏰ ${chapter.fastPassUnlockAt || (chapter.isScheduled ? `Free release: ${chapter.publishedAt}` : "Auto-unlocks on schedule")}`}
            </div>

            {(() => {
              const priceSparks = Number(chapter.fastPassPriceSparks || 0);
              const halfPassCoverage = Math.min(priceSparks, 25);
              const fullPassCoverage = Math.min(priceSparks, 50);
              const halfPassSparksNeeded = Math.max(0, priceSparks - 25);
              const fullPassSparksNeeded = Math.max(0, priceSparks - 50);

              const formatPassLabel = (units: number) => {
                if (units <= 0) return "0 Passes";
                if (units === 1) return "½ Pass";
                if (units === 2) return "1 Pass";
                if (units === 3) return "1½ Passes";
                return units % 2 === 0 ? `${units / 2} Passes` : `${Math.floor(units / 2)}½ Passes`;
              };

              const canUseAllSparks = userSparks >= priceSparks;
              const canUseHalfPass = userHalfPasses >= 1 && userSparks >= halfPassSparksNeeded;
              const canUseFullPass = userHalfPasses >= 2 && userSparks >= fullPassSparksNeeded;

              const effectiveMode =
                unlockPaymentMode === "FULL_PASS" && userHalfPasses < 2
                  ? userHalfPasses >= 1
                    ? "HALF_PASS"
                    : "ALL_SPARKS"
                  : unlockPaymentMode === "HALF_PASS" && userHalfPasses < 1
                  ? "ALL_SPARKS"
                  : unlockPaymentMode;

              const activeSparksCost =
                effectiveMode === "FULL_PASS"
                  ? fullPassSparksNeeded
                  : effectiveMode === "HALF_PASS"
                  ? halfPassSparksNeeded
                  : priceSparks;
              const activePassUnitsCost =
                effectiveMode === "FULL_PASS" ? 2 : effectiveMode === "HALF_PASS" ? 1 : 0;
              const activeCoverage =
                effectiveMode === "FULL_PASS"
                  ? fullPassCoverage
                  : effectiveMode === "HALF_PASS"
                  ? halfPassCoverage
                  : 0;
              const creatorReceivesUsd = ((priceSparks * 0.82) / 100).toFixed(3);
              const canConfirm =
                !currentUser ||
                (effectiveMode === "FULL_PASS"
                  ? canUseFullPass
                  : effectiveMode === "HALF_PASS"
                  ? canUseHalfPass
                  : canUseAllSparks);

              return (
                <div className="max-w-md mx-auto rounded-3xl border border-white/10 bg-[#0B1221] text-white p-6 text-left shadow-2xl space-y-5">
                  <div className="flex items-center justify-between border-b border-white/10 pb-3.5">
                    <div className="flex items-center gap-2">
                      <Lock className="h-4 w-4 text-indigo-400" />
                      <h3 className="text-base font-black tracking-tight text-white">
                        Unlock Early Access
                      </h3>
                    </div>
                    <span className="rounded-full border border-amber-500/30 bg-amber-500/15 px-3 py-1 text-xs font-black text-amber-300">
                      {priceSparks} Sparks
                    </span>
                  </div>

                  {/* Available Balances */}
                  <div className="rounded-2xl border border-white/10 bg-slate-900/80 p-3.5 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400 font-semibold">Available Chapter Pass</span>
                      <span className="font-black text-indigo-300">{formatPassLabel(userHalfPasses)}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-slate-400 font-semibold">Sparks balance</span>
                      <span className="font-black text-amber-400">{userSparks.toLocaleString()} Sparks</span>
                    </div>
                  </div>

                  {/* 3 Payment Mode Radio Options */}
                  <div className="space-y-2">
                    <label
                      className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs font-bold transition-all ${
                        effectiveMode === "ALL_SPARKS"
                          ? "border-indigo-400 bg-indigo-500/15 text-white"
                          : "border-white/10 bg-slate-900/50 text-slate-300 hover:border-white/25"
                      } ${!currentUser || canUseAllSparks ? "cursor-pointer" : "opacity-45 cursor-not-allowed"}`}
                    >
                      <span className="flex items-center gap-2.5">
                        <input
                          type="radio"
                          name="unlockPaymentMode"
                          checked={effectiveMode === "ALL_SPARKS"}
                          disabled={Boolean(currentUser && !canUseAllSparks)}
                          onChange={() => setUnlockPaymentMode("ALL_SPARKS")}
                          className="accent-indigo-500"
                        />
                        <span>Pay {priceSparks} Sparks</span>
                      </span>
                      {currentUser && !canUseAllSparks && (
                        <span className="text-[10px] text-rose-300">Need {priceSparks - userSparks} more</span>
                      )}
                    </label>

                    <label
                      className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs font-bold transition-all ${
                        effectiveMode === "HALF_PASS"
                          ? "border-indigo-400 bg-indigo-500/15 text-white"
                          : "border-white/10 bg-slate-900/50 text-slate-300 hover:border-white/25"
                      } ${!currentUser || canUseHalfPass ? "cursor-pointer" : "opacity-45 cursor-not-allowed"}`}
                    >
                      <span className="flex items-center gap-2.5">
                        <input
                          type="radio"
                          name="unlockPaymentMode"
                          checked={effectiveMode === "HALF_PASS"}
                          disabled={Boolean(currentUser && !canUseHalfPass)}
                          onChange={() => setUnlockPaymentMode("HALF_PASS")}
                          className="accent-indigo-500"
                        />
                        <span>
                          Use ½ Pass{halfPassSparksNeeded > 0 ? ` + ${halfPassSparksNeeded} Sparks` : ""}
                        </span>
                      </span>
                      <span className="text-[10px] text-indigo-300">Covers {halfPassCoverage} ⚡</span>
                    </label>

                    <label
                      className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs font-bold transition-all ${
                        effectiveMode === "FULL_PASS"
                          ? "border-indigo-400 bg-indigo-500/15 text-white"
                          : "border-white/10 bg-slate-900/50 text-slate-300 hover:border-white/25"
                      } ${!currentUser || canUseFullPass ? "cursor-pointer" : "opacity-45 cursor-not-allowed"}`}
                    >
                      <span className="flex items-center gap-2.5">
                        <input
                          type="radio"
                          name="unlockPaymentMode"
                          checked={effectiveMode === "FULL_PASS"}
                          disabled={Boolean(currentUser && !canUseFullPass)}
                          onChange={() => setUnlockPaymentMode("FULL_PASS")}
                          className="accent-indigo-500"
                        />
                        <span>
                          Use 1 Pass{fullPassSparksNeeded > 0 ? ` + ${fullPassSparksNeeded} Sparks` : ""}
                        </span>
                      </span>
                      <span className="text-[10px] text-indigo-300">Covers {fullPassCoverage} ⚡</span>
                    </label>
                  </div>

                  {/* Live Breakdown Grid */}
                  <div className="grid grid-cols-2 gap-3 border-t border-white/10 pt-3.5 text-xs">
                    <div>
                      <div className="text-[11px] text-slate-400">Sparks remaining</div>
                      <div className="text-sm font-black text-amber-400 mt-0.5">
                        {Math.max(0, userSparks - activeSparksCost).toLocaleString()}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-400">Chapter Pass remaining</div>
                      <div className="text-sm font-black text-indigo-300 mt-0.5">
                        {formatPassLabel(Math.max(0, userHalfPasses - activePassUnitsCost))}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-400">Creator receives</div>
                      <div className="text-sm font-black text-emerald-400 mt-0.5">
                        ${creatorReceivesUsd}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-400">Membership-funded coverage</div>
                      <div className="text-sm font-black text-white mt-0.5">
                        {activeCoverage} Sparks
                      </div>
                    </div>
                  </div>

                  {/* Scheduled Release Notice */}
                  <div className="text-[11px] text-slate-400 border-t border-white/10 pt-3">
                    {chapter.fastPassPermanent
                      ? "🔒 Permanent Paid Chapter — unlocks permanently for your account."
                      : `Scheduled free release: ${
                          chapter.fastPassUnlockAt ||
                          (chapter.isScheduled ? chapter.publishedAt : "Auto-unlocks on schedule")
                        }`}
                  </div>

                  <button
                    type="button"
                    disabled={unlockingFastPass || (Boolean(currentUser) && !canConfirm)}
                    onClick={() => {
                      if (!currentUser) {
                        setAuthModalType("fastpass");
                        setAuthModalOpen(true);
                        return;
                      }
                      if (effectiveMode !== unlockPaymentMode) {
                        setUnlockPaymentMode(effectiveMode);
                      }
                      handleUnlockFastPass(effectiveMode);
                    }}
                    className="w-full flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#6366F1] to-[#7C3AED] hover:from-[#5558E6] hover:to-[#6D28D9] disabled:opacity-50 py-3.5 px-6 text-sm font-black text-white shadow-lg shadow-indigo-500/25 transition-all cursor-pointer"
                  >
                    {unlockingFastPass ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Unlocking Chapter...
                      </>
                    ) : (
                      <>
                        <Zap className="h-4 w-4 fill-white" />
                        Confirm Chapter Unlock
                      </>
                    )}
                  </button>

                  {Boolean(currentUser) && !canConfirm && (
                    <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3.5 space-y-2.5 text-center">
                      <p className="text-xs font-bold text-amber-200">
                        You need {Math.max(1, activeSparksCost - userSparks).toLocaleString()} more Sparks to unlock this chapter.
                      </p>
                      <div className="flex flex-wrap items-center justify-center gap-2.5">
                        <Link
                          href="/premium#sparks-store"
                          className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 px-4 py-2 text-xs font-black text-slate-950 shadow-md hover:opacity-95 transition-all"
                        >
                          <Zap className="h-3.5 w-3.5" /> Buy Sparks
                        </Link>
                        <Link
                          href="/premium"
                          className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-400/40 bg-indigo-500/15 px-4 py-2 text-xs font-bold text-indigo-200 hover:bg-indigo-500/25 transition-all"
                        >
                          Get Chapter Passes
                        </Link>
                      </div>
                    </div>
                  )}

                  {fastPassError && (
                    <div className="text-xs text-red-400 font-bold bg-red-500/10 border border-red-500/30 rounded-lg p-2.5">
                      {fastPassError}{" "}
                      <Link href="/premium#sparks-store" className="underline text-amber-300 ml-1">
                        Buy Sparks →
                      </Link>
                    </div>
                  )}
                </div>
              );
            })()}
          </div>
        ) : (
          /* Chapter Reading Content */
          <article
            className={`${fontFamilies[fontFamily]} space-y-6 transition-all`}
            style={{ fontSize: `${fontSize}px`, lineHeight: lineHeight }}
          >
            {chapter.content
              .flatMap((paragraph) => paragraph.split(/\n\n+/))
              .filter(Boolean)
              .map((paragraph, idx) => (
                <p key={idx} className="leading-relaxed">
                  {paragraph}
                </p>
              ))}
          </article>
        )}

        {/* Bottom Author Note */}
        {chapter.bottomAuthorNote && !isLocked && (
          <div className={`mt-14 rounded-2xl border p-5 ${cardStyles[theme]}`}>
            <div className="flex items-center gap-2 mb-2 text-xs font-bold text-[#6D5DFB]">
              <Sparkles className="h-4 w-4" />
              <span>End of Chapter Note</span>
            </div>
            <p className="text-sm leading-relaxed italic">{chapter.bottomAuthorNote}</p>
          </div>
        )}

        {/* Chapter Bottom Navigation */}
        <div className={`flex items-center justify-between gap-4 py-8 border-t border-b my-12 ${
          theme === "dark" ? "border-white/10" : theme === "sepia" ? "border-[#E2CE9F]" : "border-slate-200"
        }`}>
          {prevChapter ? (
            <Link
              href={`/story/${story.slug}/${prevChapter.slug}`}
              className="flex items-center gap-2 rounded-xl border border-current/20 px-4 py-2.5 text-xs font-bold hover:border-current/40 transition-all"
            >
              <ChevronLeft className="h-4 w-4" />
              <span>Previous Chapter</span>
            </Link>
          ) : (
            <div className="opacity-30 text-xs font-bold px-4 py-2.5 flex items-center gap-2">
              <ChevronLeft className="h-4 w-4" /> First Chapter
            </div>
          )}

          <Link
            href={`/story/${story.slug}`}
            className="text-xs font-black uppercase tracking-wider text-[#F97316] hover:underline"
          >
            All Chapters ({story.chapters.length})
          </Link>

          {nextChapter ? (
            <Link
              href={`/story/${story.slug}/${nextChapter.slug}`}
              className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#6D5DFB] to-[#7C3AED] px-4 py-2.5 text-xs font-black text-white shadow-md hover:from-[#5B4BE0] hover:to-[#6D5DFB] transition-all"
            >
              <span>Next Chapter</span>
              <ChevronRight className="h-4 w-4" />
            </Link>
          ) : (
            <div className="opacity-30 text-xs font-bold px-4 py-2.5 flex items-center gap-2">
              Latest Chapter <ChevronRight className="h-4 w-4" />
            </div>
          )}
        </div>

        {/* Subtle Chapter Report Link */}
        <div className="flex justify-center -mt-6 mb-12">
          <button
            type="button"
            onClick={() => setReportModalOpen(true)}
            className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-rose-400 transition-colors cursor-pointer"
          >
            <Flag className="h-3.5 w-3.5 text-rose-400" />
            <span>Report this chapter / Copyright notice</span>
          </button>
        </div>

        {/* Chapter Comments Section */}
        <section id="comments" className="mt-14 scroll-mt-24">
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-2">
              <MessageSquare className="h-5 w-5 text-[#6D5DFB]" />
              <h3 className="text-xl font-black">
                Chapter Discussion ({commentsList.reduce((acc, c) => acc + 1 + (Array.isArray(c.replies) ? c.replies.length : 0), 0)})
              </h3>
            </div>
            {commentFeedback && (
              <span
                className={`text-xs px-3 py-1 rounded-full font-bold animate-in fade-in ${
                  commentFeedback.type === "success"
                    ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                    : "bg-rose-500/20 text-rose-300 border border-rose-500/30"
                }`}
              >
                {commentFeedback.message}
              </span>
            )}
          </div>

          {/* Comment Restriction Banner for Muted User */}
          {(() => {
            const isIndefinitelyMuted = Boolean(
              userMuteStatus?.isIndefinite ||
              currentUser?.commentMutedIndefinite
            );
            const isUserMuted = Boolean(
              isIndefinitelyMuted ||
              (userMuteStatus && userMuteStatus.isMuted) ||
              (currentUser?.commentMutedUntil && new Date(currentUser.commentMutedUntil) > new Date())
            );
            const activeMuteExpiry = userMuteStatus?.mutedUntil || currentUser?.commentMutedUntil;
            const activeMuteReason = userMuteStatus?.reason || currentUser?.commentMuteReason || "Community Conduct Standards";

            if (!isUserMuted) return null;

            return (
              <div className="rounded-2xl border border-rose-500/30 bg-rose-950/25 p-5 mb-6 space-y-2.5 shadow-xl animate-in fade-in">
                <div className="flex items-center gap-2 text-rose-400 font-bold text-sm">
                  <VolumeX className="h-5 w-5 shrink-0" />
                  <span>
                    {isIndefinitelyMuted
                      ? "Commenting Privileges Indefinitely Restricted (Super Admin Review)"
                      : "Commenting Privileges Temporarily Suspended"}
                  </span>
                </div>
                <p className="text-xs text-rose-200/90 leading-relaxed">
                  {isIndefinitelyMuted ? (
                    <>
                      Your account has been placed under an{" "}
                      <strong className="text-white font-mono">Indefinite Commenting Restriction</strong> following
                      executive Super Admin review due to severe or persistent violations of community conduct guidelines.
                    </>
                  ) : (
                    <>
                      Your account is currently restricted from posting chapter comments until{" "}
                      <strong className="text-white font-mono">
                        {activeMuteExpiry ? new Date(activeMuteExpiry).toLocaleString() : "further notice"}
                      </strong>{" "}
                      due to an enforced community guidelines violation.
                    </>
                  )}
                </p>
                {activeMuteReason && (
                  <div className="text-[11px] font-mono text-rose-300 bg-black/40 p-2.5 rounded-xl border border-rose-500/20">
                    Policy Reason: {activeMuteReason}
                  </div>
                )}
                <p className="text-[11px] text-slate-400">
                  You can still browse stories, read chapters, and access your reading library without restriction.
                </p>
              </div>
            );
          })()}

          {/* Comment Form */}
          {(() => {
            const isIndefinitelyMuted = Boolean(
              userMuteStatus?.isIndefinite ||
              currentUser?.commentMutedIndefinite
            );
            const isUserMuted = Boolean(
              isIndefinitelyMuted ||
              (userMuteStatus && userMuteStatus.isMuted) ||
              (currentUser?.commentMutedUntil && new Date(currentUser.commentMutedUntil) > new Date())
            );

            return (
              <form onSubmit={handleAddComment} className={`rounded-2xl border p-4 mb-8 ${cardStyles[theme]} ${isUserMuted ? "opacity-60" : ""}`}>
                <textarea
                  rows={3}
                  value={isUserMuted ? "" : commentText}
                  disabled={isUserMuted}
                  onChange={(e) => {
                    if (isUserMuted) return;
                    setCommentText(e.target.value);
                    if (typeof window !== "undefined" && slug && chapterSlug) {
                      sessionStorage.setItem(`ficforge_comment_draft_${slug}_${chapterSlug}`, e.target.value);
                    }
                  }}
                  placeholder={
                    isIndefinitelyMuted
                      ? "Commenting privileges indefinitely restricted following Super Admin review."
                      : isUserMuted
                      ? "Commenting privileges temporarily suspended on this account."
                      : "Leave a comment on this chapter... (keep it constructive and respectful)"
                  }
                  className="w-full bg-transparent border-none text-sm outline-none resize-none placeholder-current/40 disabled:cursor-not-allowed"
                />

                {/* Selected GIF Preview */}
                {selectedCommentGif && (
                  <div className="relative inline-block mt-2 mb-1 rounded-xl overflow-hidden border border-purple-500/50 bg-black/50 shadow-md">
                    <img
                      src={selectedCommentGif}
                      alt="Selected reaction GIF"
                      className="h-28 max-w-xs object-cover rounded-lg"
                    />
                    <button
                      type="button"
                      onClick={() => setSelectedCommentGif(null)}
                      className="absolute top-1 right-1 p-1 bg-black/80 hover:bg-rose-600 text-white rounded-full transition-colors cursor-pointer"
                      title="Remove GIF"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                    <div className="absolute bottom-1 left-1.5 px-1.5 py-0.5 rounded bg-purple-600/90 text-[9px] font-black uppercase text-white tracking-wider">
                      GIF
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between pt-3 border-t border-current/10 mt-2">
                  <div className="flex items-center gap-3">
                    <label className={`flex items-center gap-2 text-xs font-semibold ${isUserMuted ? "opacity-50 cursor-not-allowed" : "cursor-pointer"}`}>
                      <input
                        type="checkbox"
                        disabled={isUserMuted}
                        checked={isSpoiler}
                        onChange={(e) => setIsSpoiler(e.target.checked)}
                        className="rounded accent-[#F97316]"
                      />
                      <span>Contains spoilers</span>
                    </label>

                    <button
                      type="button"
                      disabled={isUserMuted}
                      onClick={() => {
                        if (!currentUser) {
                          setAuthModalType("comment");
                          setAuthModalOpen(true);
                          return;
                        }
                        setGifPickerModal({ isOpen: true, target: "comment" });
                      }}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold border transition-all cursor-pointer ${
                        selectedCommentGif
                          ? "border-purple-500 bg-purple-500/20 text-purple-300"
                          : "border-current/20 hover:border-purple-400 hover:text-purple-300 text-current/70"
                      } ${isUserMuted ? "opacity-40 cursor-not-allowed" : ""}`}
                      title="Attach Reaction GIF"
                    >
                      <ImageIcon className="w-3.5 h-3.5" />
                      <span>GIF</span>
                    </button>
                  </div>

                  <button
                    type="submit"
                    disabled={isUserMuted || isSubmittingComment || (!commentText.trim() && !selectedCommentGif)}
                    className="rounded-lg bg-[#6D5DFB] hover:bg-[#5B4BE0] disabled:opacity-40 px-4 py-2 text-xs font-black text-white shadow-md transition-all cursor-pointer disabled:cursor-not-allowed"
                  >
                    {isUserMuted ? "Commenting Muted" : isSubmittingComment ? "Posting..." : "Post Comment"}
                  </button>
                </div>
              </form>
            );
          })()}

          {/* Comments List */}
          <div className="space-y-4">
            {commentsList.map((c) => {
              const isOwnComment = Boolean(
                currentUser && (
                  (c.userId && currentUser.id && c.userId === currentUser.id) ||
                  (c.username && currentUser.username && c.username.toLowerCase() === currentUser.username.toLowerCase()) ||
                  (currentUser.username && (c.user === `@${currentUser.username}` || c.user?.toLowerCase() === currentUser.username.toLowerCase())) ||
                  (currentUser.name && c.user === currentUser.name)
                )
              );

              return (
                <div key={c.id}>
                  {c.isRemoved ? (
                    <div className="rounded-xl border border-rose-500/25 bg-rose-950/20 p-4 space-y-1">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2 text-rose-400 text-xs font-bold">
                          <ShieldAlert className="h-4 w-4 shrink-0" />
                          <span>[Comment Removed by Moderator]</span>
                        </div>
                        <span className="text-[11px] opacity-60 text-slate-400">{c.createdAt}</span>
                      </div>
                      <p className="text-xs text-rose-300/80 italic">
                        This comment was removed by FicForge moderation staff for violating community guidelines.
                      </p>
                      {c.removalReason && (
                        <span className="block text-[11px] font-mono text-rose-400 font-medium">
                          Policy Reason: {c.removalReason}
                        </span>
                      )}
                    </div>
                  ) : (
                    <div className={`rounded-xl border p-4 ${cardStyles[theme]}`}>
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-2.5 flex-wrap">
                          <img src={c.avatar} alt={c.user} className="h-7 w-7 rounded-full object-cover" />
                          <span className="text-xs font-bold">{c.user}</span>
                          {Array.isArray(c.showcasedBadges) && c.showcasedBadges.length > 0 && (
                            <span className="inline-flex items-center gap-1" title="Showcased Achievement Badges">
                              {c.showcasedBadges.slice(0, 3).map((b: any) => (
                                <span
                                  key={b.id}
                                  title={`${b.name} (${b.rarity}) — ${b.requirement}`}
                                  className="inline-flex items-center gap-1 rounded-full border border-amber-400/35 bg-amber-500/10 px-1.5 py-0.5 text-[9px] font-bold text-amber-200"
                                >
                                  {b.assetUrl ? (
                                    <img src={b.assetUrl} alt={b.name} className="h-3.5 w-3.5 rounded-full object-cover" />
                                  ) : (
                                    <span>🏅</span>
                                  )}
                                  <span className="hidden sm:inline max-w-[90px] truncate">{b.name}</span>
                                </span>
                              ))}
                            </span>
                          )}
                          {c.isSpoiler && (
                            <span className="rounded bg-red-500/20 text-red-400 border border-red-500/40 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider">
                              Spoiler
                            </span>
                          )}
                          {c.isFlagged && (
                            <span className="rounded bg-amber-500/20 text-amber-400 border border-amber-500/40 px-2 py-0.5 text-[10px] font-mono font-bold">
                              Under Review
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="text-[11px] opacity-60">{c.createdAt}</span>
                          
                          {/* Report Comment Button (Disabled / Hidden for Own Comments) */}
                          {isOwnComment ? (
                            <span
                              className="text-[10px] font-semibold text-slate-400 bg-white/5 border border-white/10 px-2 py-0.5 rounded-full"
                              title="Your comment"
                            >
                              You
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                if (!currentUser) {
                                  setAuthModalType("comment");
                                  setAuthModalOpen(true);
                                  return;
                                }
                                setReportCommentModal({
                                  isOpen: true,
                                  commentId: c.id,
                                  commentAuthor: c.user,
                                  reason: "Harassment, Bullying or Abusive Language",
                                  isSubmitting: false,
                                });
                              }}
                              className="text-slate-400 hover:text-rose-400 transition-colors p-1 cursor-pointer"
                              title="Report this comment to moderation team"
                            >
                              <Flag className="h-3.5 w-3.5" />
                            </button>
                          )}

                          {/* Staff Moderator Quick Removal */}
                          {(currentUser?.role === "MODERATOR" || currentUser?.role === "SUPER_ADMIN") && (
                            <button
                              type="button"
                              onClick={() => handleStaffQuickRemove(c.id)}
                              className="text-[10px] font-bold text-rose-400 hover:text-rose-200 bg-rose-500/15 border border-rose-500/30 rounded px-2 py-0.5 transition-colors cursor-pointer"
                              title="Moderator Quick Remove"
                            >
                              Mod Remove
                            </button>
                          )}
                        </div>
                      </div>
                      {c.content && <p className="text-xs sm:text-sm leading-relaxed whitespace-pre-wrap">{c.content}</p>}

                      {/* Reaction GIF Attachment */}
                      {c.gifUrl && (
                        <div className="mt-2.5 max-w-xs sm:max-w-sm rounded-xl overflow-hidden border border-white/10 shadow-md bg-black/40">
                          <img
                            src={c.gifUrl}
                            alt="Reaction GIF"
                            className="w-full max-h-56 object-contain rounded-xl"
                            loading="lazy"
                          />
                        </div>
                      )}

                      {/* Comment Action Toolbar: Like, Reply, Toggle Threaded Replies */}
                      <div className="flex items-center gap-2 sm:gap-3 mt-3 pt-2.5 border-t border-current/10 text-xs">
                        {/* Like Reaction Button */}
                        <button
                          type="button"
                          onClick={() => handleToggleLike(c.id)}
                          className={`inline-flex items-center gap-1.5 py-1 px-2.5 rounded-lg transition-all cursor-pointer ${
                            c.isLiked
                              ? "text-rose-500 bg-rose-500/10 font-bold"
                              : "text-slate-400 hover:text-rose-400 hover:bg-white/5"
                          }`}
                          title={c.isLiked ? "Unlike comment" : "Like comment"}
                        >
                          <Heart className={`h-3.5 w-3.5 transition-transform ${c.isLiked ? "fill-rose-500 text-rose-500 scale-110" : ""}`} />
                          <span>{c.likesCount > 0 ? c.likesCount : "Like"}</span>
                        </button>

                        {/* Reply Button */}
                        <button
                          type="button"
                          onClick={() => handleOpenReplyBox(c.id, c.username || c.user)}
                          className="inline-flex items-center gap-1.5 py-1 px-2.5 rounded-lg text-slate-400 hover:text-purple-400 hover:bg-white/5 transition-all cursor-pointer font-medium"
                        >
                          <MessageSquare className="h-3.5 w-3.5" />
                          <span>Reply</span>
                        </button>

                        {/* Toggle Threaded Replies Button */}
                        {c.replies && c.replies.length > 0 && (
                          <button
                            type="button"
                            onClick={() => toggleRepliesExpansion(c.id)}
                            className="inline-flex items-center gap-1 py-1 px-2.5 rounded-lg text-purple-400 hover:text-purple-300 hover:bg-purple-500/10 transition-all cursor-pointer font-bold ml-auto text-xs"
                          >
                            <CornerDownRight className="h-3.5 w-3.5" />
                            <span>
                              {expandedReplies[c.id]
                                ? `Hide ${c.replies.length === 1 ? "1 Reply" : `${c.replies.length} Replies`}`
                                : `View ${c.replies.length === 1 ? "1 Reply" : `${c.replies.length} Replies`}`}
                            </span>
                            {expandedReplies[c.id] ? (
                              <ChevronUp className="h-3.5 w-3.5" />
                            ) : (
                              <ChevronDown className="h-3.5 w-3.5" />
                            )}
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Inline Reply Box for Parent Comment */}
                  {replyingToCommentId === c.id && (
                    <div className="mt-2.5 ml-3 sm:ml-6 pl-3 sm:pl-4 border-l-2 border-purple-500/40 animate-in fade-in duration-150">
                      <div className={`p-3.5 rounded-2xl border ${cardStyles[theme]} shadow-lg space-y-2.5 bg-purple-950/15`}>
                        <div className="flex items-center justify-between text-xs text-purple-300 font-semibold">
                          <span className="flex items-center gap-1.5">
                            <CornerDownRight className="h-3.5 w-3.5" />
                            Replying to <strong className="text-white">@{c.username || c.user}</strong>
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setReplyingToCommentId(null);
                              setReplyText("");
                            }}
                            className="text-slate-400 hover:text-white p-1 rounded cursor-pointer"
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <textarea
                          rows={2}
                          value={replyText}
                          onChange={(e) => setReplyText(e.target.value)}
                          placeholder={`Write a reply to @${c.username || c.user}...`}
                          className="w-full bg-slate-950/80 rounded-xl p-2.5 text-xs text-white border border-white/10 outline-none focus:border-purple-500 resize-none font-sans"
                          autoFocus
                        />

                        {/* Selected Reply GIF Preview */}
                        {selectedReplyGif && (
                          <div className="relative inline-block mt-1 mb-1 rounded-xl overflow-hidden border border-purple-500/50 bg-black/50 shadow-md">
                            <img
                              src={selectedReplyGif}
                              alt="Selected reply GIF"
                              className="h-24 max-w-xs object-cover rounded-lg"
                            />
                            <button
                              type="button"
                              onClick={() => setSelectedReplyGif(null)}
                              className="absolute top-1 right-1 p-0.5 bg-black/80 hover:bg-rose-600 text-white rounded-full transition-colors cursor-pointer"
                              title="Remove GIF"
                            >
                              <X className="w-3 h-3" />
                            </button>
                            <div className="absolute bottom-1 left-1.5 px-1 py-0.2 rounded bg-purple-600/90 text-[8px] font-black uppercase text-white tracking-wider">
                              GIF
                            </div>
                          </div>
                        )}

                        <div className="flex items-center justify-between pt-1">
                          <div className="flex items-center gap-2.5">
                            <label className="flex items-center gap-1.5 text-[11px] text-slate-400 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={isReplySpoiler}
                                onChange={(e) => setIsReplySpoiler(e.target.checked)}
                                className="rounded accent-[#F97316]"
                              />
                              <span>Spoiler</span>
                            </label>

                            <button
                              type="button"
                              onClick={() => setGifPickerModal({ isOpen: true, target: "reply" })}
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${
                                selectedReplyGif
                                  ? "border-purple-500 bg-purple-500/20 text-purple-300"
                                  : "border-white/10 hover:border-purple-400 hover:text-purple-300 text-slate-400"
                              }`}
                              title="Attach Reaction GIF"
                            >
                              <ImageIcon className="w-3 h-3" />
                              <span>GIF</span>
                            </button>
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setReplyingToCommentId(null);
                                setReplyText("");
                                setSelectedReplyGif(null);
                              }}
                              className="px-3 py-1.5 text-xs text-slate-400 hover:text-white rounded-lg cursor-pointer"
                            >
                              Cancel
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSubmitReply(c.id)}
                              disabled={isSubmittingReply || (!replyText.trim() && !selectedReplyGif)}
                              className="px-4 py-1.5 bg-[#6D5DFB] hover:bg-[#5B4BE0] disabled:opacity-40 text-xs font-bold text-white rounded-lg shadow-md transition-all cursor-pointer flex items-center gap-1.5"
                            >
                              {isSubmittingReply ? (
                                <>
                                  <div className="h-3 w-3 animate-spin rounded-full border-2 border-white border-t-transparent" />
                                  <span>Posting...</span>
                                </>
                              ) : (
                                <span>Post Reply</span>
                              )}
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Threaded Nested Replies List */}
                  {expandedReplies[c.id] && c.replies && c.replies.length > 0 && (
                    <div className="mt-2.5 ml-3 sm:ml-6 pl-3 sm:pl-4 border-l-2 border-purple-500/25 space-y-2.5">
                      {c.replies.map((reply: any) => {
                        const isOwnReply = Boolean(
                          currentUser && (
                            (reply.userId && currentUser.id && reply.userId === currentUser.id) ||
                            (reply.username && currentUser.username && reply.username.toLowerCase() === currentUser.username.toLowerCase()) ||
                            (currentUser.username && (reply.user === `@${currentUser.username}` || reply.user?.toLowerCase() === currentUser.username.toLowerCase())) ||
                            (currentUser.name && reply.user === currentUser.name)
                          )
                        );

                        return (
                          <div key={reply.id}>
                            {reply.isRemoved ? (
                              <div className="rounded-xl border border-rose-500/25 bg-rose-950/20 p-3 space-y-1">
                                <div className="flex items-center justify-between text-xs text-rose-400 font-bold">
                                  <span className="flex items-center gap-1.5">
                                    <ShieldAlert className="h-3.5 w-3.5" />
                                    [Reply Removed by Moderator]
                                  </span>
                                  <span className="text-[10px] text-slate-400">{reply.createdAt}</span>
                                </div>
                                <p className="text-[11px] text-rose-300/80 italic">
                                  This reply was removed by moderation staff for violating community guidelines.
                                </p>
                              </div>
                            ) : (
                              <div className={`rounded-xl border p-3.5 ${cardStyles[theme]} bg-black/25`}>
                                <div className="flex items-center justify-between mb-1.5">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <img src={reply.avatar} alt={reply.user} className="h-6 w-6 rounded-full object-cover" />
                                    <span className="text-xs font-bold text-slate-200">{reply.user}</span>
                                    {Array.isArray(reply.showcasedBadges) && reply.showcasedBadges.length > 0 && (
                                      <span className="inline-flex items-center gap-1" title="Showcased Achievement Badges">
                                        {reply.showcasedBadges.slice(0, 3).map((b: any) => (
                                          <span
                                            key={b.id}
                                            title={`${b.name} (${b.rarity}) — ${b.requirement}`}
                                            className="inline-flex items-center gap-1 rounded-full border border-amber-400/35 bg-amber-500/10 px-1.5 py-0.5 text-[9px] font-bold text-amber-200"
                                          >
                                            {b.assetUrl ? (
                                              <img src={b.assetUrl} alt={b.name} className="h-3 w-3 rounded-full object-cover" />
                                            ) : (
                                              <span>🏅</span>
                                            )}
                                            <span className="hidden sm:inline max-w-[80px] truncate">{b.name}</span>
                                          </span>
                                        ))}
                                      </span>
                                    )}
                                    {reply.isSpoiler && (
                                      <span className="rounded bg-red-500/20 text-red-400 border border-red-500/40 px-1.5 py-0.2 text-[9px] font-black uppercase tracking-wider">
                                        Spoiler
                                      </span>
                                    )}
                                    {reply.isFlagged && (
                                      <span className="rounded bg-amber-500/20 text-amber-400 border border-amber-500/40 px-1.5 py-0.2 text-[9px] font-mono font-bold">
                                        Under Review
                                      </span>
                                    )}
                                  </div>

                                  <div className="flex items-center gap-2">
                                    <span className="text-[10px] opacity-60">{reply.createdAt}</span>

                                    {isOwnReply ? (
                                      <span className="text-[9px] font-semibold text-slate-400 bg-white/5 border border-white/10 px-1.5 py-0.2 rounded-full">
                                        You
                                      </span>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          if (!currentUser) {
                                            setAuthModalType("comment");
                                            setAuthModalOpen(true);
                                            return;
                                          }
                                          setReportCommentModal({
                                            isOpen: true,
                                            commentId: reply.id,
                                            commentAuthor: reply.user,
                                            reason: "Harassment, Bullying or Abusive Language",
                                            isSubmitting: false,
                                          });
                                        }}
                                        className="text-slate-400 hover:text-rose-400 transition-colors p-0.5 cursor-pointer"
                                        title="Report this reply"
                                      >
                                        <Flag className="h-3 w-3" />
                                      </button>
                                    )}

                                    {(currentUser?.role === "MODERATOR" || currentUser?.role === "SUPER_ADMIN") && (
                                      <button
                                        type="button"
                                        onClick={() => handleStaffQuickRemove(reply.id, c.id)}
                                        className="text-[9px] font-bold text-rose-400 hover:text-rose-200 bg-rose-500/15 border border-rose-500/30 rounded px-1.5 py-0.2 transition-colors cursor-pointer"
                                        title="Moderator Quick Remove"
                                      >
                                        Mod Remove
                                      </button>
                                    )}
                                  </div>
                                </div>

                                {reply.content && (
                                  <p className="text-xs sm:text-sm leading-relaxed whitespace-pre-wrap text-slate-300">
                                    {reply.content}
                                  </p>
                                )}

                                {/* Reply Reaction GIF Attachment */}
                                {reply.gifUrl && (
                                  <div className="mt-2 max-w-[260px] sm:max-w-xs rounded-xl overflow-hidden border border-white/10 shadow-md bg-black/40">
                                    <img
                                      src={reply.gifUrl}
                                      alt="Reaction GIF"
                                      className="w-full max-h-48 object-contain rounded-xl"
                                      loading="lazy"
                                    />
                                  </div>
                                )}

                                {/* Reply Toolbar */}
                                <div className="flex items-center gap-3 mt-2 pt-1.5 border-t border-current/10 text-xs">
                                  {/* Like Button on Reply */}
                                  <button
                                    type="button"
                                    onClick={() => handleToggleLike(reply.id, c.id)}
                                    className={`inline-flex items-center gap-1.5 py-0.5 px-2 rounded-lg transition-all cursor-pointer ${
                                      reply.isLiked
                                        ? "text-rose-500 bg-rose-500/10 font-bold"
                                        : "text-slate-400 hover:text-rose-400 hover:bg-white/5"
                                    }`}
                                    title={reply.isLiked ? "Unlike reply" : "Like reply"}
                                  >
                                    <Heart className={`h-3 w-3 transition-transform ${reply.isLiked ? "fill-rose-500 text-rose-500 scale-110" : ""}`} />
                                    <span className="text-[11px]">{reply.likesCount > 0 ? reply.likesCount : "Like"}</span>
                                  </button>

                                  {/* Reply to reply */}
                                  <button
                                    type="button"
                                    onClick={() => handleOpenReplyBox(c.id, reply.username || reply.user)}
                                    className="inline-flex items-center gap-1 py-0.5 px-2 rounded-lg text-slate-400 hover:text-purple-400 hover:bg-white/5 transition-all cursor-pointer text-[11px] font-medium"
                                  >
                                    <CornerDownRight className="h-3 w-3" />
                                    <span>Reply</span>
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}

            {commentsList.length === 0 && (
              <div className="text-center py-8 text-xs text-slate-400 border border-white/5 rounded-2xl p-6">
                No comments on this chapter yet. Be the first to share your thoughts!
              </div>
            )}
          </div>
        </section>

      </main>

      {/* Account Required Auth Modal */}
      <AuthRequiredModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        actionType={authModalType}
        redirectUrl={`/story/${slug}/${chapterSlug}#comments`}
        title={
          authModalType === "bookmark"
            ? "Sign In to Save to Library"
            : authModalType === "fastpass"
            ? "Sign In to Unlock Fast Pass"
            : authModalType === "comment"
            ? "Sign In to Join the Discussion"
            : "Sign In Required"
        }
        description={
          authModalType === "bookmark"
            ? "You must have a FicForge account to bookmark serialized stories and access your reading library across devices."
            : authModalType === "fastpass"
            ? "Sign in or create an account to use Sparks to read early-access Fast Pass chapters."
            : authModalType === "comment"
            ? "Sign in to share your thoughts, leave constructive feedback, and discuss chapters with other readers."
            : "Sign in to FicForge to unlock full reader and creator features."
        }
      />

      {/* Content Integrity & DMCA Copyright Report Modal */}
      {story && (
        <ReportStoryModal
          isOpen={reportModalOpen}
          onClose={() => setReportModalOpen(false)}
          storySlug={story.slug}
          storyTitle={story.title}
          chapterSlug={chapter?.slug}
          chapterTitle={chapter?.title}
        />
      )}

      {/* Reader Comment Violation Report Modal */}
      {reportCommentModal.isOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="w-full max-w-md rounded-3xl border border-white/15 bg-slate-950 p-6 sm:p-8 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2 text-rose-400">
                <Flag className="h-5 w-5" />
                <h3 className="text-base font-black text-white">Report Inappropriate Comment</h3>
              </div>
              <button
                type="button"
                onClick={() => setReportCommentModal((prev) => ({ ...prev, isOpen: false }))}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              Report comment by <strong className="text-white">{reportCommentModal.commentAuthor}</strong> to FicForge moderation staff for investigation.
            </p>

            <form onSubmit={handleReportCommentSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-black uppercase tracking-wider text-slate-300 mb-1.5">
                  Select Violation Category
                </label>
                <select
                  value={reportCommentModal.reason}
                  onChange={(e) => setReportCommentModal((prev) => ({ ...prev, reason: e.target.value }))}
                  style={{ colorScheme: "dark" }}
                  className="w-full h-11 rounded-xl border border-white/15 bg-slate-900 px-3 text-xs font-bold text-white outline-none focus:border-rose-500"
                >
                  <option value="Harassment, Bullying or Abusive Language" className="bg-[#0A1020] text-slate-200">
                    Harassment, Bullying or Abusive Language
                  </option>
                  <option value="Hate Speech, Slurs or Targeted Toxicity" className="bg-[#0A1020] text-slate-200">
                    Hate Speech, Slurs or Targeted Toxicity
                  </option>
                  <option value="Unmarked Major Story Spoilers" className="bg-[#0A1020] text-slate-200">
                    Unmarked Major Story Spoilers
                  </option>
                  <option value="Spam, Phishing, Scams or Unauthorized Advertising" className="bg-[#0A1020] text-slate-200">
                    Spam, Phishing, Scams or Unauthorized Advertising
                  </option>
                  <option value="Explicit, Inappropriate or Unsafe Content" className="bg-[#0A1020] text-slate-200">
                    Explicit, Inappropriate or Unsafe Content
                  </option>
                  <option value="Doxxing, Threats or Impersonation" className="bg-[#0A1020] text-slate-200">
                    Doxxing, Threats or Impersonation
                  </option>
                </select>
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setReportCommentModal((prev) => ({ ...prev, isOpen: false }))}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-400 hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={reportCommentModal.isSubmitting}
                  className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-rose-600 to-red-600 text-xs font-black text-white hover:opacity-95 disabled:opacity-40 transition-all cursor-pointer shadow-lg shadow-rose-950/50"
                >
                  {reportCommentModal.isSubmitting ? "Submitting Report..." : "Submit Report"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reaction GIF Picker Modal */}
      <GifPickerModal
        isOpen={gifPickerModal.isOpen}
        onClose={() => setGifPickerModal((prev) => ({ ...prev, isOpen: false }))}
        onSelectGif={(url) => {
          if (gifPickerModal.target === "reply") {
            setSelectedReplyGif(url);
          } else {
            setSelectedCommentGif(url);
          }
        }}
      />
    </div>
  );
}


export default function ChapterReaderPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#050B16] flex items-center justify-center text-slate-400">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-orange-500 border-t-transparent" />
        </div>
      }
    >
      <ChapterReaderContent />
    </Suspense>
  );
}
