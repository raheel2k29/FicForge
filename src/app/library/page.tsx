"use client";

import Link from "next/link";
import { useState, useEffect, useMemo } from "react";
import {
  getBookmarkedStories,
  removeStoryBookmark,
  syncUserBookmarksWithServer,
} from "@/lib/bookmarkStore";
import { syncStoriesWithServer } from "@/lib/storyStore";
import {
  getCurrentUser,
  UserSession,
  loginAsDemoUser,
} from "@/lib/authStore";
import { StoryData } from "@/data/mockStories";
import {
  Bookmark,
  BookOpen,
  Search,
  Trash2,
  ArrowRight,
  Sparkles,
  CheckCircle2,
  Lock,
  UserPlus,
  RefreshCw,
  Compass,
  Folder,
  FolderPlus,
  Pin,
  PinOff,
  Edit3,
  Check,
  X,
  Crown,
  Filter,
  CheckSquare,
  Square,
  Layers,
} from "lucide-react";

type ReadingStatusType = "READING" | "PLAN_TO_READ" | "ON_HOLD" | "COMPLETED" | "DROPPED";
type SortMode = "RECENT_UPDATES" | "TITLE" | "ACTIVITY" | "UNREAD";

interface LibraryCollectionItem {
  id: string;
  name: string;
  color: string;
  sortOrder: number;
  storyIds: string[];
  storyCount: number;
}

interface EnhancedLibraryEntry {
  bookmarkId: string;
  storyId: string;
  slug: string;
  title: string;
  synopsis: string;
  coverImageUrl: string;
  classification: string;
  rating: string;
  storyStatus: string;
  authorName: string;
  authorUsername: string;
  genres: string[];
  fandoms: string[];
  totalChapters: number;
  totalWords: number;
  readingStatus: ReadingStatusType;
  isPinned: boolean;
  collectionIds: string[];
  lastChapterNumber: number;
  lastReadAt: string | null;
  unreadCount: number;
  latestUpdateAt: string;
  bookmarkedAt: string;
}

const READING_STATUS_META: Record<
  ReadingStatusType,
  { label: string; badgeClass: string }
> = {
  READING: {
    label: "Reading",
    badgeClass: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  },
  PLAN_TO_READ: {
    label: "Plan to Read",
    badgeClass: "bg-indigo-500/15 text-indigo-300 border-indigo-500/30",
  },
  ON_HOLD: {
    label: "On Hold",
    badgeClass: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  },
  COMPLETED: {
    label: "Completed",
    badgeClass: "bg-sky-500/15 text-sky-300 border-sky-500/30",
  },
  DROPPED: {
    label: "Dropped",
    badgeClass: "bg-rose-500/15 text-rose-300 border-rose-500/30",
  },
};

export default function SavedLibraryPage() {
  const [currentUser, setCurrentUser] = useState<UserSession | null>(null);
  const [hasCheckedAuth, setHasCheckedAuth] = useState(false);
  const [savedStories, setSavedStories] = useState<StoryData[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Enhanced Library (Paid-Tier) State
  const [canEditEnhanced, setCanEditEnhanced] = useState(false);
  const [membershipTier, setMembershipTier] = useState<string>("FREE");
  const [collections, setCollections] = useState<LibraryCollectionItem[]>([]);
  const [enhancedEntries, setEnhancedEntries] = useState<EnhancedLibraryEntry[]>([]);
  const [hasEnhancedLoaded, setHasEnhancedLoaded] = useState(false);

  // Filters, Folders & Sorting
  const [selectedFolderId, setSelectedFolderId] = useState<string>("ALL"); // "ALL" | "PINNED" | collectionId
  const [activeTab, setActiveTab] = useState<"ALL" | "ORIGINAL" | "FANFICTION">("ALL");
  const [statusFilter, setStatusFilter] = useState<"ALL" | ReadingStatusType>("ALL");
  const [genreFilter, setGenreFilter] = useState<string>("ALL");
  const [fandomFilter, setFandomFilter] = useState<string>("ALL");
  const [sortMode, setSortMode] = useState<SortMode>("RECENT_UPDATES");
  const [searchQuery, setSearchQuery] = useState("");

  // Folder Management State
  const [newFolderName, setNewFolderName] = useState("");
  const [isCreatingFolder, setIsCreatingFolder] = useState(false);
  const [renamingFolderId, setRenamingFolderId] = useState<string | null>(null);
  const [renameFolderValue, setRenameFolderValue] = useState("");
  const [folderPickerStoryId, setFolderPickerStoryId] = useState<string | null>(null);

  // Bulk Selection State
  const [bulkMode, setBulkMode] = useState(false);
  const [selectedStoryIds, setSelectedStoryIds] = useState<string[]>([]);
  const [bulkStatusTarget, setBulkStatusTarget] = useState<ReadingStatusType>("READING");
  const [bulkFolderTarget, setBulkFolderTarget] = useState<string>("");

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((curr) => (curr === msg ? null : curr));
    }, 3200);
  };

  const loadBookmarks = () => {
    const list = getBookmarkedStories();
    setSavedStories(list);
  };

  const fetchEnhancedLibrary = async () => {
    try {
      const res = await fetch("/api/library/enhanced", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      if (data.success) {
        setCanEditEnhanced(Boolean(data.canEditEnhanced));
        setMembershipTier(data.membershipTier || "FREE");
        setCollections(Array.isArray(data.collections) ? data.collections : []);
        setEnhancedEntries(Array.isArray(data.entries) ? data.entries : []);
        setHasEnhancedLoaded(true);
      }
    } catch {}
  };

  useEffect(() => {
    const user = getCurrentUser();
    setCurrentUser(user);
    setHasCheckedAuth(true);

    if (user) {
      loadBookmarks();
      setIsLoading(true);
      Promise.all([syncStoriesWithServer(), syncUserBookmarksWithServer(), fetchEnhancedLibrary()])
        .then(() => {
          loadBookmarks();
        })
        .finally(() => {
          setIsLoading(false);
        });
    }

    const handleAuthChange = () => {
      const updatedUser = getCurrentUser();
      setCurrentUser(updatedUser);
      if (updatedUser) {
        loadBookmarks();
        Promise.all([
          syncStoriesWithServer(),
          syncUserBookmarksWithServer(updatedUser.id),
          fetchEnhancedLibrary(),
        ]).then(loadBookmarks);
      } else {
        setSavedStories([]);
        setEnhancedEntries([]);
        setCollections([]);
      }
    };

    window.addEventListener("ficforge_auth_changed", handleAuthChange);
    window.addEventListener("ficforge_bookmarks_updated", loadBookmarks);
    window.addEventListener("storage", handleAuthChange);
    return () => {
      window.removeEventListener("ficforge_auth_changed", handleAuthChange);
      window.removeEventListener("ficforge_bookmarks_updated", loadBookmarks);
      window.removeEventListener("storage", handleAuthChange);
    };
  }, []);

  const callEnhancedApi = async (payload: Record<string, any>, successMsg?: string) => {
    try {
      const res = await fetch("/api/library/enhanced", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        showToast(data.message || "Unable to update library.");
        return false;
      }
      await fetchEnhancedLibrary();
      if (successMsg) showToast(successMsg);
      return true;
    } catch {
      showToast("Network error updating library.");
      return false;
    }
  };

  const handleRemove = (slug: string, title: string) => {
    removeStoryBookmark(slug);
    loadBookmarks();
    setEnhancedEntries((prev) => prev.filter((e) => e.slug !== slug));
    showToast(`Removed "${title}" from your Library`);
  };

  // Merge DB enhanced entries with local free bookmarks fallback
  const mergedEntries: EnhancedLibraryEntry[] = useMemo(() => {
    if (hasEnhancedLoaded && enhancedEntries.length > 0) {
      return enhancedEntries;
    }
    return savedStories.map((s) => ({
      bookmarkId: s.slug,
      storyId: s.id || s.slug,
      slug: s.slug,
      title: s.title,
      synopsis: s.synopsis,
      coverImageUrl: s.coverImageUrl,
      classification: s.classification,
      rating: s.rating,
      storyStatus: s.status,
      authorName: s.author?.name || "FicForge Author",
      authorUsername: s.author?.username || "author",
      genres: s.genres || [],
      fandoms: s.fandom ? [s.fandom] : [],
      totalChapters: s.chapters?.length || s.stats?.chapterCount || 0,
      totalWords: s.stats?.words || 0,
      readingStatus: "READING",
      isPinned: false,
      collectionIds: [],
      lastChapterNumber: 0,
      lastReadAt: null,
      unreadCount: s.chapters?.length || s.stats?.chapterCount || 0,
      latestUpdateAt: new Date().toISOString(),
      bookmarkedAt: new Date().toISOString(),
    }));
  }, [hasEnhancedLoaded, enhancedEntries, savedStories]);

  const availableGenres = useMemo(() => {
    const set = new Set<string>();
    mergedEntries.forEach((e) => e.genres.forEach((g) => g && set.add(g)));
    return Array.from(set).sort();
  }, [mergedEntries]);

  const availableFandoms = useMemo(() => {
    const set = new Set<string>();
    mergedEntries.forEach((e) => e.fandoms.forEach((f) => f && set.add(f)));
    return Array.from(set).sort();
  }, [mergedEntries]);

  const hasPreservedDowngradeData = useMemo(() => {
    if (canEditEnhanced) return false;
    return (
      collections.length > 0 ||
      enhancedEntries.some((e) => e.isPinned || e.readingStatus !== "READING")
    );
  }, [canEditEnhanced, collections.length, enhancedEntries]);

  const filteredStories = useMemo(() => {
    const list = mergedEntries.filter((entry) => {
      if (selectedFolderId === "PINNED" && !entry.isPinned) return false;
      if (
        selectedFolderId !== "ALL" &&
        selectedFolderId !== "PINNED" &&
        !entry.collectionIds.includes(selectedFolderId)
      ) {
        return false;
      }

      if (activeTab === "ORIGINAL" && entry.classification !== "ORIGINAL") return false;
      if (activeTab === "FANFICTION" && entry.classification !== "FANFICTION") return false;

      if (statusFilter !== "ALL" && entry.readingStatus !== statusFilter) return false;
      if (genreFilter !== "ALL" && !entry.genres.includes(genreFilter)) return false;
      if (fandomFilter !== "ALL" && !entry.fandoms.includes(fandomFilter)) return false;

      const q = searchQuery.toLowerCase().trim();
      if (!q) return true;

      return (
        entry.title.toLowerCase().includes(q) ||
        entry.authorName.toLowerCase().includes(q) ||
        entry.fandoms.some((f) => f.toLowerCase().includes(q)) ||
        entry.genres.some((g) => g.toLowerCase().includes(q))
      );
    });

    return [...list].sort((a, b) => {
      if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
      if (sortMode === "TITLE") return a.title.localeCompare(b.title);
      if (sortMode === "UNREAD") return b.unreadCount - a.unreadCount;
      if (sortMode === "ACTIVITY") {
        const aTime = a.lastReadAt ? new Date(a.lastReadAt).getTime() : 0;
        const bTime = b.lastReadAt ? new Date(b.lastReadAt).getTime() : 0;
        return bTime - aTime;
      }
      return new Date(b.latestUpdateAt).getTime() - new Date(a.latestUpdateAt).getTime();
    });
  }, [
    mergedEntries,
    selectedFolderId,
    activeTab,
    statusFilter,
    genreFilter,
    fandomFilter,
    searchQuery,
    sortMode,
  ]);

  const totalChapters = useMemo(
    () => mergedEntries.reduce((acc, s) => acc + s.totalChapters, 0),
    [mergedEntries]
  );

  const totalUnread = useMemo(
    () => mergedEntries.reduce((acc, s) => acc + s.unreadCount, 0),
    [mergedEntries]
  );

  const totalWords = useMemo(
    () => mergedEntries.reduce((acc, s) => acc + s.totalWords, 0),
    [mergedEntries]
  );

  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFolderName.trim()) return;
    setIsCreatingFolder(true);
    const ok = await callEnhancedApi(
      { action: "CREATE_COLLECTION", name: newFolderName.trim() },
      `Created folder "${newFolderName.trim()}"`
    );
    if (ok) setNewFolderName("");
    setIsCreatingFolder(false);
  };

  const handleRenameFolder = async (collectionId: string) => {
    if (!renameFolderValue.trim()) {
      setRenamingFolderId(null);
      return;
    }
    const ok = await callEnhancedApi(
      { action: "RENAME_COLLECTION", collectionId, name: renameFolderValue.trim() },
      "Folder renamed"
    );
    if (ok) setRenamingFolderId(null);
  };

  const handleDeleteFolder = async (collectionId: string, name: string) => {
    if (!window.confirm(`Delete folder "${name}"? Stories inside remain bookmarked.`)) return;
    const ok = await callEnhancedApi(
      { action: "DELETE_COLLECTION", collectionId },
      `Deleted folder "${name}"`
    );
    if (ok && selectedFolderId === collectionId) {
      setSelectedFolderId("ALL");
    }
  };

  const toggleBulkSelect = (storyId: string) => {
    setSelectedStoryIds((prev) =>
      prev.includes(storyId) ? prev.filter((id) => id !== storyId) : [...prev, storyId]
    );
  };

  const toggleSelectAllFiltered = () => {
    const filteredIds = filteredStories.map((s) => s.storyId);
    const allSelected =
      filteredIds.length > 0 && filteredIds.every((id) => selectedStoryIds.includes(id));
    if (allSelected) {
      setSelectedStoryIds((prev) => prev.filter((id) => !filteredIds.includes(id)));
    } else {
      setSelectedStoryIds(Array.from(new Set([...selectedStoryIds, ...filteredIds])));
    }
  };

  if (!hasCheckedAuth) {
    return (
      <div className="min-h-[70vh] bg-[#050B16] flex items-center justify-center text-slate-500">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-orange-500 border-t-transparent" />
      </div>
    );
  }

  // Unauthenticated Reader Library Gate
  if (!currentUser) {
    return (
      <div className="min-h-[85vh] bg-[#050B16] text-white py-16 px-4 sm:px-6 lg:px-8 flex items-center justify-center">
        <div className="max-w-[1040px] w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-6 space-y-6">
            <span className="inline-flex items-center text-xs font-black tracking-widest uppercase text-[#F97316] bg-orange-500/10 border border-orange-500/30 rounded-full px-3.5 py-1.5">
              READER ACCOUNT REQUIRED
            </span>

            <h1 className="text-3xl sm:text-5xl font-black text-white tracking-tight leading-tight">
              Your Personal <br />
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#6D5DFB] via-[#A855F7] to-[#F97316]">
                Reading Library
              </span>
            </h1>

            <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-lg">
              Sign in to FicForge to access your saved library, sync reading progress across all devices, receive new chapter alerts, and bookmark your favorite serialized webnovels and fanfiction.
            </p>

            <div className="space-y-3 pt-2">
              <div className="flex items-start gap-3 rounded-2xl border border-white/10 bg-slate-900/60 p-4">
                <div className="h-9 w-9 rounded-xl bg-gradient-to-tr from-[#6D5DFB] to-[#F97316] flex items-center justify-center text-white font-black text-sm shrink-0">
                  ☁️
                </div>
                <div>
                  <strong className="text-sm font-bold text-white block">PostgreSQL Cloud Sync</strong>
                  <span className="text-xs text-slate-400">
                    Your saved manuscripts, reading bookmarks, and history are backed up to our server database.
                  </span>
                </div>
              </div>

              <div className="flex items-start gap-3 rounded-2xl border border-white/10 bg-slate-900/60 p-4">
                <div className="h-9 w-9 rounded-xl bg-gradient-to-tr from-[#6D5DFB] to-[#F97316] flex items-center justify-center text-white font-black text-sm shrink-0">
                  🔔
                </div>
                <div>
                  <strong className="text-sm font-bold text-white block">Instant Chapter Updates</strong>
                  <span className="text-xs text-slate-400">
                    Never lose your place. Get notified immediately when authors publish new chapter releases.
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 rounded-3xl border border-white/10 bg-slate-900/95 p-8 sm:p-10 shadow-2xl relative overflow-hidden backdrop-blur-xl">
            <div className="mb-6 text-center sm:text-left">
              <div className="h-12 w-12 rounded-2xl bg-indigo-500/10 border border-indigo-500/30 text-indigo-400 flex items-center justify-center mb-4">
                <Bookmark className="h-6 w-6 fill-indigo-400/20" />
              </div>
              <h2 className="text-2xl font-black text-white">Sign In to View Library</h2>
              <p className="text-xs text-slate-400 mt-1">
                Access your bookmarked stories and personal bookshelf.
              </p>
            </div>

            <div className="space-y-3">
              <Link
                href="/login?redirect=/library"
                className="w-full flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#6D5DFB] to-[#7C3AED] py-3.5 px-6 text-sm font-extrabold text-white shadow-lg shadow-indigo-600/30 hover:from-[#5B4BE0] hover:to-[#6D5DFB] transition-all text-center"
              >
                <span>Sign In to FicForge</span>
                <ArrowRight className="h-4 w-4" />
              </Link>

              <Link
                href="/register?redirect=/library"
                className="w-full flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-slate-800/80 hover:bg-slate-700/80 py-3.5 px-6 text-sm font-bold text-slate-200 hover:text-white transition-all text-center"
              >
                <UserPlus className="h-4 w-4 text-[#F97316]" />
                <span>Create Free Reader Account</span>
              </Link>
            </div>

            <div className="mt-6 pt-5 border-t border-white/10">
              <button
                type="button"
                onClick={() => {
                  loginAsDemoUser();
                  window.location.reload();
                }}
                className="w-full py-2.5 px-3 rounded-xl border border-amber-500/30 bg-amber-500/10 text-xs font-bold text-amber-300 hover:bg-amber-500/20 transition-all cursor-pointer flex items-center justify-center gap-2"
              >
                <span>⚡ 1-Click Test Sign In (Valerius Frost)</span>
              </button>
            </div>

            <div className="mt-5 text-center">
              <Link href="/browse" className="text-xs text-slate-400 hover:text-white transition-colors">
                ← Return to Public Story Catalog
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#050B16] text-white py-10 px-4 sm:px-6 lg:px-8">
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 rounded-2xl border border-indigo-500/40 bg-[#070E1E]/95 px-5 py-3 text-sm font-bold text-white shadow-2xl backdrop-blur-md flex items-center gap-3">
          <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      <div className="max-w-[1320px] mx-auto space-y-6">
        {/* Header & Stats */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 border-b border-white/10 pb-6">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-3">
              <span className="inline-flex items-center gap-1.5 text-xs font-black tracking-widest uppercase text-[#F97316] bg-orange-500/10 border border-orange-500/30 rounded-full px-3 py-1">
                <Bookmark className="h-3.5 w-3.5 fill-[#F97316]" /> PERSONAL BOOKSHELF
              </span>
              {canEditEnhanced ? (
                <span className="inline-flex items-center gap-1 text-[11px] font-black uppercase tracking-wider text-indigo-300 bg-indigo-500/15 border border-indigo-500/30 rounded-full px-3 py-1">
                  <Crown className="h-3 w-3 text-amber-400" /> Enhanced Library Active ({membershipTier})
                </span>
              ) : (
                <Link
                  href="/premium"
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-300 bg-amber-500/10 border border-amber-500/25 rounded-full px-3 py-1 hover:bg-amber-500/20"
                >
                  <Sparkles className="h-3 w-3" /> Upgrade for Custom Folders &amp; Statuses →
                </Link>
              )}
            </div>

            <h1 className="text-3xl sm:text-4xl font-black text-white tracking-tight">
              {currentUser.name}&apos;s Library
            </h1>
            <p className="text-sm text-slate-400 mt-1">
              Organize bookmarked webnovels, track reading statuses, unread chapters, and custom folders.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="rounded-2xl border border-white/10 bg-slate-900/70 px-4 py-2.5 text-center min-w-[88px]">
              <span className="block text-xl font-black text-white">{mergedEntries.length}</span>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Saved</span>
            </div>
            <div className="rounded-2xl border border-white/10 bg-slate-900/70 px-4 py-2.5 text-center min-w-[88px]">
              <span className="block text-xl font-black text-amber-400">{totalUnread}</span>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Unread Ch.</span>
            </div>
            <div className="rounded-2xl border border-white/10 bg-slate-900/70 px-4 py-2.5 text-center min-w-[88px]">
              <span className="block text-xl font-black text-indigo-400">{totalChapters}</span>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Chapters</span>
            </div>
            <div className="rounded-2xl border border-white/10 bg-slate-900/70 px-4 py-2.5 text-center min-w-[88px]">
              <span className="block text-xl font-black text-[#F97316]">
                {totalWords >= 1000 ? `${(totalWords / 1000).toFixed(1)}K` : totalWords}
              </span>
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Words</span>
            </div>
          </div>
        </div>

        {/* Downgrade Read-Only Preservation Banner */}
        {hasPreservedDowngradeData && (
          <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-3">
              <Lock className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
              <div className="text-xs text-amber-100 leading-relaxed">
                <strong className="font-black text-amber-300 block">
                  Enhanced Library in Read-Only Preservation Mode
                </strong>
                Your custom folders, pinned titles, and reading statuses are safely preserved without data loss. Renew a Paid Membership to edit folders, change statuses, or use bulk tools.
              </div>
            </div>
            <Link
              href="/premium"
              className="shrink-0 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs px-4 py-2 transition-colors"
            >
              Restore Full Access
            </Link>
          </div>
        )}

        {/* Main 2-Column Layout: Collections Sidebar + Story Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Sidebar: Custom Collections / Folders */}
          <aside className="lg:col-span-3 rounded-2xl border border-white/10 bg-slate-900/70 p-4 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-black uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                <Layers className="h-3.5 w-3.5 text-indigo-400" /> Collections &amp; Folders
              </h2>
              {!canEditEnhanced && <Lock className="h-3.5 w-3.5 text-slate-500" />}
            </div>

            <div className="space-y-1">
              <button
                type="button"
                onClick={() => setSelectedFolderId("ALL")}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  selectedFolderId === "ALL"
                    ? "bg-indigo-600 text-white"
                    : "text-slate-300 hover:bg-white/5"
                }`}
              >
                <span className="flex items-center gap-2">
                  <Bookmark className="h-3.5 w-3.5" /> All Saved Stories
                </span>
                <span className="text-[11px] opacity-80">{mergedEntries.length}</span>
              </button>

              <button
                type="button"
                onClick={() => setSelectedFolderId("PINNED")}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  selectedFolderId === "PINNED"
                    ? "bg-amber-500/20 text-amber-300 border border-amber-500/30"
                    : "text-slate-300 hover:bg-white/5"
                }`}
              >
                <span className="flex items-center gap-2">
                  <Pin className="h-3.5 w-3.5" /> Pinned Titles
                </span>
                <span className="text-[11px] opacity-80">
                  {mergedEntries.filter((e) => e.isPinned).length}
                </span>
              </button>
            </div>

            <div className="border-t border-white/10 pt-3 space-y-1.5">
              <div className="text-[10px] font-black uppercase tracking-wider text-slate-500 px-1">
                Custom Folders ({collections.length})
              </div>

              {collections.length === 0 ? (
                <p className="text-[11px] text-slate-500 px-1 py-2">
                  {canEditEnhanced
                    ? "Create folders to organize stories by mood, binge queue, or tropes."
                    : "Paid members can create unlimited custom folders."}
                </p>
              ) : (
                collections.map((col) => (
                  <div
                    key={col.id}
                    className={`group flex items-center justify-between gap-1 px-2.5 py-1.5 rounded-xl text-xs transition-all ${
                      selectedFolderId === col.id
                        ? "bg-indigo-600/25 border border-indigo-500/40 text-indigo-200"
                        : "text-slate-300 hover:bg-white/5"
                    }`}
                  >
                    {renamingFolderId === col.id ? (
                      <div className="flex items-center gap-1 flex-1">
                        <input
                          type="text"
                          value={renameFolderValue}
                          onChange={(e) => setRenameFolderValue(e.target.value)}
                          className="w-full rounded bg-slate-950 border border-indigo-500/50 px-2 py-1 text-xs text-white outline-none"
                          autoFocus
                        />
                        <button
                          type="button"
                          onClick={() => handleRenameFolder(col.id)}
                          className="p-1 text-emerald-400 hover:text-emerald-300 cursor-pointer"
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setRenamingFolderId(null)}
                          className="p-1 text-slate-400 hover:text-white cursor-pointer"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => setSelectedFolderId(col.id)}
                          className="flex items-center gap-2 flex-1 text-left font-semibold truncate cursor-pointer"
                        >
                          <Folder className="h-3.5 w-3.5 text-indigo-400 shrink-0" />
                          <span className="truncate">{col.name}</span>
                        </button>
                        <span className="text-[10px] text-slate-400 mr-1">{col.storyCount}</span>
                        {canEditEnhanced && (
                          <div className="hidden group-hover:flex items-center gap-0.5">
                            <button
                              type="button"
                              onClick={() => {
                                setRenamingFolderId(col.id);
                                setRenameFolderValue(col.name);
                              }}
                              className="p-1 text-slate-400 hover:text-white cursor-pointer"
                              title="Rename folder"
                            >
                              <Edit3 className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteFolder(col.id, col.name)}
                              className="p-1 text-slate-400 hover:text-rose-400 cursor-pointer"
                              title="Delete folder"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                ))
              )}

              {canEditEnhanced && (
                <form onSubmit={handleCreateFolder} className="pt-2 flex items-center gap-1.5">
                  <input
                    type="text"
                    placeholder="New folder name..."
                    value={newFolderName}
                    onChange={(e) => setNewFolderName(e.target.value)}
                    maxLength={48}
                    className="flex-1 rounded-xl border border-white/10 bg-slate-950 px-2.5 py-1.5 text-xs text-white placeholder-slate-500 outline-none focus:border-indigo-500"
                  />
                  <button
                    type="submit"
                    disabled={isCreatingFolder || !newFolderName.trim()}
                    className="rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 p-2 text-white cursor-pointer"
                    title="Create folder"
                  >
                    <FolderPlus className="h-3.5 w-3.5" />
                  </button>
                </form>
              )}
            </div>
          </aside>

          {/* Right Main Content */}
          <div className="lg:col-span-9 space-y-5">
            {/* Search, Filters & Sort Toolbar */}
            <div className="rounded-2xl border border-white/10 bg-slate-900/50 p-4 space-y-3">
              <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
                <div className="flex flex-wrap items-center gap-1.5 bg-slate-950 p-1 rounded-xl border border-white/10">
                  {(["ALL", "ORIGINAL", "FANFICTION"] as const).map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setActiveTab(tab)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                        activeTab === tab
                          ? "bg-[#6D5DFB] text-white"
                          : "text-slate-400 hover:text-white"
                      }`}
                    >
                      {tab === "ALL" ? "All Types" : tab === "ORIGINAL" ? "Original" : "Fanfiction"}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2 flex-1 md:max-w-sm">
                  <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Search title, author, genre, fandom..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full rounded-xl border border-white/10 bg-slate-950 pl-9 pr-3 py-2 text-xs text-white placeholder-slate-500 focus:border-[#6D5DFB] outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setIsLoading(true);
                      Promise.all([
                        syncStoriesWithServer(),
                        syncUserBookmarksWithServer(),
                        fetchEnhancedLibrary(),
                      ])
                        .then(loadBookmarks)
                        .finally(() => {
                          setIsLoading(false);
                          showToast("Library synced with database");
                        });
                    }}
                    className="p-2 rounded-xl border border-white/10 bg-slate-950 text-slate-400 hover:text-white cursor-pointer"
                    title="Sync library"
                  >
                    <RefreshCw className={`h-4 w-4 ${isLoading ? "animate-spin text-orange-400" : ""}`} />
                  </button>
                </div>
              </div>

              {/* Advanced Filters & Bulk Toggle */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-400">
                    <Filter className="h-3 w-3" /> Filters:
                  </span>
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value as any)}
                    className="rounded-lg border border-white/10 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200 outline-none"
                  >
                    <option value="ALL">All Statuses</option>
                    {Object.entries(READING_STATUS_META).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v.label}
                      </option>
                    ))}
                  </select>

                  <select
                    value={genreFilter}
                    onChange={(e) => setGenreFilter(e.target.value)}
                    className="rounded-lg border border-white/10 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200 outline-none"
                  >
                    <option value="ALL">All Genres</option>
                    {availableGenres.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>

                  {availableFandoms.length > 0 && (
                    <select
                      value={fandomFilter}
                      onChange={(e) => setFandomFilter(e.target.value)}
                      className="rounded-lg border border-white/10 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200 outline-none"
                    >
                      <option value="ALL">All Fandoms</option>
                      {availableFandoms.map((f) => (
                        <option key={f} value={f}>
                          {f}
                        </option>
                      ))}
                    </select>
                  )}

                  <select
                    value={sortMode}
                    onChange={(e) => setSortMode(e.target.value as SortMode)}
                    className="rounded-lg border border-white/10 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-200 outline-none"
                  >
                    <option value="RECENT_UPDATES">Sort: Pinned &amp; Recent Updates</option>
                    <option value="UNREAD">Sort: Most Unread Chapters</option>
                    <option value="ACTIVITY">Sort: Recent Reading Activity</option>
                    <option value="TITLE">Sort: Title (A–Z)</option>
                  </select>
                </div>

                {canEditEnhanced && mergedEntries.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setBulkMode(!bulkMode);
                      setSelectedStoryIds([]);
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold cursor-pointer ${
                      bulkMode
                        ? "border-indigo-400 bg-indigo-500/20 text-indigo-200"
                        : "border-white/10 bg-slate-950 text-slate-300 hover:text-white"
                    }`}
                  >
                    <CheckSquare className="h-3.5 w-3.5" />
                    {bulkMode ? "Exit Bulk Select" : "Bulk Organize"}
                  </button>
                )}
              </div>

              {/* Bulk Action Bar */}
              {bulkMode && canEditEnhanced && (
                <div className="rounded-xl border border-indigo-500/35 bg-indigo-950/30 p-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={toggleSelectAllFiltered}
                      className="font-bold text-indigo-300 hover:text-white cursor-pointer"
                    >
                      {filteredStories.length > 0 &&
                      filteredStories.every((s) => selectedStoryIds.includes(s.storyId))
                        ? "Deselect All"
                        : `Select All (${filteredStories.length})`}
                    </button>
                    <span className="text-slate-400">
                      <strong className="text-white">{selectedStoryIds.length}</strong> selected
                    </span>
                  </div>

                  {selectedStoryIds.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={bulkStatusTarget}
                        onChange={(e) => setBulkStatusTarget(e.target.value as ReadingStatusType)}
                        className="rounded-lg border border-white/15 bg-slate-950 px-2 py-1 text-xs text-white"
                      >
                        {Object.entries(READING_STATUS_META).map(([k, v]) => (
                          <option key={k} value={k}>
                            {v.label}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={() =>
                          callEnhancedApi(
                            {
                              action: "BULK_ACTION",
                              bulkType: "SET_STATUS",
                              storyIds: selectedStoryIds,
                              readingStatus: bulkStatusTarget,
                            },
                            `Updated status for ${selectedStoryIds.length} stories`
                          )
                        }
                        className="rounded-lg bg-indigo-600 hover:bg-indigo-500 px-3 py-1 font-bold text-white cursor-pointer"
                      >
                        Apply Status
                      </button>

                      {collections.length > 0 && (
                        <>
                          <select
                            value={bulkFolderTarget}
                            onChange={(e) => setBulkFolderTarget(e.target.value)}
                            className="rounded-lg border border-white/15 bg-slate-950 px-2 py-1 text-xs text-white"
                          >
                            <option value="">Choose folder...</option>
                            {collections.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.name}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            disabled={!bulkFolderTarget}
                            onClick={() =>
                              callEnhancedApi(
                                {
                                  action: "BULK_ACTION",
                                  bulkType: "ADD_TO_COLLECTION",
                                  storyIds: selectedStoryIds,
                                  collectionId: bulkFolderTarget,
                                },
                                `Added ${selectedStoryIds.length} stories to folder`
                              )
                            }
                            className="rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 px-3 py-1 font-bold text-white cursor-pointer"
                          >
                            Add to Folder
                          </button>
                        </>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          if (!window.confirm(`Remove ${selectedStoryIds.length} bookmarks?`)) return;
                          callEnhancedApi(
                            {
                              action: "BULK_ACTION",
                              bulkType: "REMOVE_BOOKMARKS",
                              storyIds: selectedStoryIds,
                            },
                            `Removed ${selectedStoryIds.length} stories`
                          ).then((ok) => {
                            if (ok) {
                              setSelectedStoryIds([]);
                              syncUserBookmarksWithServer().then(loadBookmarks);
                            }
                          });
                        }}
                        className="rounded-lg bg-rose-600/80 hover:bg-rose-500 px-3 py-1 font-bold text-white cursor-pointer"
                      >
                        Remove Selected
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Library Grid or Empty State */}
            {mergedEntries.length === 0 ? (
              <div className="rounded-3xl border border-white/10 bg-slate-900/40 p-12 text-center space-y-5">
                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-indigo-500/10 border border-indigo-500/30 text-indigo-400">
                  <Compass className="h-8 w-8" />
                </div>
                <div className="space-y-2 max-w-md mx-auto">
                  <h2 className="text-2xl font-black text-white">Your library is currently empty</h2>
                  <p className="text-sm text-slate-400 leading-relaxed">
                    Browse our catalog and click the &ldquo;Save Story&rdquo; button on any webnovel or fanfiction to build your personal bookshelf.
                  </p>
                </div>
                <Link
                  href="/browse"
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#6D5DFB] to-[#7C3AED] px-6 py-3 text-sm font-extrabold text-white shadow-lg shadow-indigo-600/30"
                >
                  <Sparkles className="h-4 w-4" /> Explore Stories
                </Link>
              </div>
            ) : filteredStories.length === 0 ? (
              <div className="rounded-2xl border border-white/10 bg-slate-900/30 p-12 text-center text-slate-400 text-sm">
                No saved stories match your current folder or filter selection.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                {filteredStories.map((entry) => {
                  const statusMeta = READING_STATUS_META[entry.readingStatus] || READING_STATUS_META.READING;
                  const nextChapterNum =
                    entry.lastChapterNumber > 0
                      ? entry.lastChapterNumber < entry.totalChapters
                        ? entry.lastChapterNumber + 1
                        : Math.max(1, entry.totalChapters)
                      : 1;
                  const isSelected = selectedStoryIds.includes(entry.storyId);

                  return (
                    <div
                      key={entry.storyId}
                      className={`group rounded-2xl border bg-slate-900/70 overflow-hidden flex flex-col justify-between transition-all shadow-xl ${
                        entry.isPinned
                          ? "border-amber-500/45 shadow-amber-950/20"
                          : isSelected
                          ? "border-indigo-400"
                          : "border-white/10 hover:border-indigo-500/40"
                      }`}
                    >
                      <div>
                        {/* Cover Banner */}
                        <div className="relative h-44 w-full overflow-hidden bg-slate-950">
                          {entry.coverImageUrl ? (
                            <img
                              src={entry.coverImageUrl}
                              alt={entry.title}
                              className="h-full w-full object-cover opacity-85 group-hover:scale-105 transition-transform duration-500"
                            />
                          ) : (
                            <div className="h-full w-full bg-gradient-to-br from-indigo-950 to-slate-900 flex items-center justify-center">
                              <BookOpen className="h-10 w-10 text-indigo-400/50" />
                            </div>
                          )}
                          <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/35 to-transparent" />

                          {/* Top Left: Bulk Checkbox or Classification */}
                          <div className="absolute top-3 left-3 flex items-center gap-1.5">
                            {bulkMode && canEditEnhanced && (
                              <button
                                type="button"
                                onClick={() => toggleBulkSelect(entry.storyId)}
                                className="h-7 w-7 rounded-lg bg-slate-950/85 border border-white/20 flex items-center justify-center text-white cursor-pointer"
                              >
                                {isSelected ? (
                                  <CheckSquare className="h-4 w-4 text-indigo-400" />
                                ) : (
                                  <Square className="h-4 w-4 text-slate-400" />
                                )}
                              </button>
                            )}
                            <span
                              className={`text-[10px] font-black px-2 py-0.5 rounded-full uppercase tracking-wider backdrop-blur-md border ${
                                entry.classification === "ORIGINAL"
                                  ? "bg-orange-500/20 text-orange-300 border-orange-500/30"
                                  : "bg-indigo-500/20 text-indigo-300 border-indigo-500/30"
                              }`}
                            >
                              {entry.classification}
                            </span>
                          </div>

                          {/* Top Right: Pin & Remove */}
                          <div className="absolute top-3 right-3 flex items-center gap-1.5">
                            {(canEditEnhanced || entry.isPinned) && (
                              <button
                                type="button"
                                disabled={!canEditEnhanced}
                                onClick={() =>
                                  callEnhancedApi(
                                    { action: "TOGGLE_PIN", storyId: entry.storyId },
                                    entry.isPinned ? "Unpinned story" : "Pinned to top of Library"
                                  )
                                }
                                title={entry.isPinned ? "Pinned" : "Pin to top"}
                                className={`h-7 w-7 rounded-lg backdrop-blur-md border flex items-center justify-center transition-all ${
                                  entry.isPinned
                                    ? "bg-amber-500/30 border-amber-400 text-amber-300"
                                    : "bg-slate-950/75 border-white/15 text-slate-300 hover:text-white"
                                } ${canEditEnhanced ? "cursor-pointer" : "opacity-60 cursor-not-allowed"}`}
                              >
                                {entry.isPinned ? <Pin className="h-3.5 w-3.5" /> : <PinOff className="h-3.5 w-3.5" />}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleRemove(entry.slug, entry.title)}
                              title="Remove bookmark"
                              className="h-7 w-7 rounded-lg bg-slate-950/75 hover:bg-red-500/85 border border-white/15 text-slate-300 hover:text-white backdrop-blur-md flex items-center justify-center transition-all cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>

                          {/* Bottom Overlay: Unread + Title */}
                          <div className="absolute bottom-3 left-3.5 right-3.5 space-y-1">
                            <div className="flex items-center gap-1.5">
                              {entry.unreadCount > 0 ? (
                                <span className="rounded-full bg-amber-500/90 text-slate-950 px-2 py-0.5 text-[10px] font-black">
                                  {entry.unreadCount} unread
                                </span>
                              ) : (
                                <span className="rounded-full bg-emerald-500/20 border border-emerald-500/35 text-emerald-300 px-2 py-0.5 text-[10px] font-bold">
                                  Caught up
                                </span>
                              )}
                              <span
                                className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${statusMeta.badgeClass}`}
                              >
                                {statusMeta.label}
                              </span>
                            </div>
                            <Link href={`/story/${entry.slug}`}>
                              <h3 className="text-base font-black text-white group-hover:text-[#F97316] transition-colors line-clamp-1">
                                {entry.title}
                              </h3>
                            </Link>
                          </div>
                        </div>

                        {/* Metadata & Paid Controls */}
                        <div className="p-4 space-y-3">
                          <div className="flex items-center justify-between text-xs text-slate-400">
                            <span>
                              by <strong className="text-slate-200">{entry.authorName}</strong>
                            </span>
                            <span>
                              Ch. {entry.lastChapterNumber}/{entry.totalChapters}
                            </span>
                          </div>

                          <p className="text-xs text-slate-400 line-clamp-2 leading-relaxed">
                            {entry.synopsis}
                          </p>

                          {/* Reading Status & Folder Assignment */}
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                            <select
                              disabled={!canEditEnhanced}
                              title={
                                !canEditEnhanced
                                  ? "Paid Tier feature (Supporter / Forge Plus / Forge Elite) — upgrade in /premium to customize reading status"
                                  : "Update reading status"
                              }
                              value={entry.readingStatus}
                              onChange={(e) =>
                                callEnhancedApi(
                                  {
                                    action: "SET_STORY_STATUS",
                                    storyId: entry.storyId,
                                    readingStatus: e.target.value,
                                  },
                                  "Updated reading status"
                                )
                              }
                              className="rounded-lg border border-white/10 bg-slate-950 px-2 py-1 text-[11px] font-bold text-slate-200 outline-none disabled:opacity-60"
                            >
                              {Object.entries(READING_STATUS_META).map(([k, v]) => (
                                <option key={k} value={k}>
                                  {v.label}
                                </option>
                              ))}
                            </select>

                            {collections.length > 0 && (
                              <div className="relative">
                                <button
                                  type="button"
                                  disabled={!canEditEnhanced}
                                  onClick={() =>
                                    setFolderPickerStoryId(
                                      folderPickerStoryId === entry.storyId ? null : entry.storyId
                                    )
                                  }
                                  className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-slate-950 px-2.5 py-1 text-[11px] font-bold text-indigo-300 hover:border-indigo-400 disabled:opacity-60 cursor-pointer"
                                >
                                  <Folder className="h-3 w-3" />
                                  Folders ({entry.collectionIds.length})
                                </button>

                                {folderPickerStoryId === entry.storyId && canEditEnhanced && (
                                  <div className="absolute right-0 bottom-8 z-30 w-48 rounded-xl border border-white/15 bg-[#0B1221] p-2 shadow-2xl space-y-1">
                                    <div className="text-[10px] font-black uppercase text-slate-400 px-1.5 pb-1 border-b border-white/10">
                                      Assign to Folders
                                    </div>
                                    {collections.map((col) => {
                                      const inFolder = entry.collectionIds.includes(col.id);
                                      return (
                                        <button
                                          key={col.id}
                                          type="button"
                                          onClick={() =>
                                            callEnhancedApi({
                                              action: "TOGGLE_STORY_COLLECTION",
                                              storyId: entry.storyId,
                                              collectionId: col.id,
                                            })
                                          }
                                          className="w-full flex items-center justify-between px-2 py-1.5 rounded-lg text-xs text-slate-200 hover:bg-white/10 cursor-pointer"
                                        >
                                          <span className="truncate">{col.name}</span>
                                          {inFolder && <Check className="h-3.5 w-3.5 text-emerald-400 shrink-0" />}
                                        </button>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Card Footer */}
                      <div className="px-4 py-3 border-t border-white/10 bg-slate-950/60 flex items-center justify-between gap-2">
                        <Link
                          href={`/story/${entry.slug}/chapter-${nextChapterNum}`}
                          className="text-xs font-extrabold text-[#F97316] hover:text-orange-400 flex items-center gap-1"
                        >
                          <BookOpen className="h-3.5 w-3.5" />
                          {entry.lastChapterNumber > 0
                            ? entry.lastChapterNumber < entry.totalChapters
                              ? `Continue Ch. ${nextChapterNum}`
                              : `Read Ch. ${nextChapterNum}`
                            : "Read Ch. 1"}
                        </Link>
                        <Link
                          href={`/story/${entry.slug}`}
                          className="text-xs font-bold text-slate-300 hover:text-white flex items-center gap-1"
                        >
                          Details <ArrowRight className="h-3.5 w-3.5" />
                        </Link>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
