"use client";

import Link from "next/link";
import { useState, useEffect, useMemo } from "react";
import { getAllStories, hasStoriesSynced, syncStoriesWithServer } from "@/lib/storyStore";
import { isStorySpotlighted, syncSpotlightsWithServer, getActiveSpotlights } from "@/lib/promotionStore";
import { isStoryBookmarked, toggleStoryBookmark, getBookmarkedSlugs } from "@/lib/bookmarkStore";
import { getCurrentUser } from "@/lib/authStore";
import AuthRequiredModal from "@/components/AuthRequiredModal";
import { StoryData } from "@/data/mockStories";
import {
  Search,
  Filter,
  Heart,
  Bookmark,
  BookOpen,
  Sparkles,
  Zap,
  Eye,
  Check,
  CheckCircle2,
  Users,
  UserPlus,
  UserCheck,
  ArrowRight,
} from "lucide-react";

interface AuthorDirectoryItem {
  id: string;
  username: string;
  name: string;
  avatarUrl: string;
  bio: string;
  isVerified: boolean;
  storiesCount: number;
  followersCount: number;
  totalViews: number;
  totalLikes: number;
  genres: string[];
  fandoms: string[];
  classifications: string[];
  recentStories: Array<{ title: string; slug: string }>;
  isFollowing: boolean;
  isSelf: boolean;
}

export default function BrowsePage() {
  const [browseTab, setBrowseTab] = useState<"stories" | "authors">("stories");
  const [activeFilter, setActiveFilter] = useState("All");
  const [authorFilter, setAuthorFilter] = useState<"All" | "Following" | "Original" | "Fanfiction">("All");
  const [searchQuery, setSearchQuery] = useState("");
  const [likedStories, setLikedStories] = useState<Record<string, boolean>>({});
  const [savedStories, setSavedStories] = useState<Record<string, boolean>>({});
  const [authorsList, setAuthorsList] = useState<AuthorDirectoryItem[]>([]);
  const [authorsLoading, setAuthorsLoading] = useState(true);
  const [togglingFollowId, setTogglingFollowId] = useState<string | null>(null);
  const [notification, setNotification] = useState<string | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalType, setAuthModalType] = useState<"bookmark" | "like" | "general">("bookmark");

  const filters = [
    "All",
    "Fanfiction",
    "Original Fiction",
    "Fantasy",
    "Sci-Fi",
    "Action",
    "Adventure",
    "Cyberpunk",
    "Romance",
  ];

  const [storiesList, setStoriesList] = useState<StoryData[]>(() =>
    hasStoriesSynced() ? Object.values(getAllStories()) : []
  );
  const [storiesLoading, setStoriesLoading] = useState(() => !hasStoriesSynced());
  const [spotlightSlugs, setSpotlightSlugs] = useState<Record<string, boolean>>({});

  const fetchAuthorsDirectory = () => {
    setAuthorsLoading(true);
    fetch("/api/authors", { cache: "no-store", credentials: "include" })
      .then((r) => r.json())
      .then((data) => {
        if (data?.success && Array.isArray(data.authors)) {
          setAuthorsList(data.authors);
        }
      })
      .catch(() => {})
      .finally(() => setAuthorsLoading(false));
  };

  useEffect(() => {
    if (typeof window !== "undefined") {
      const sp = new URLSearchParams(window.location.search);
      if (sp.get("tab") === "authors") {
        setBrowseTab("authors");
      }
    }

    try {
      localStorage.removeItem("ficforge_custom_stories_v1");
    } catch {}

    const load = () => {
      if (hasStoriesSynced()) {
        setStoriesList(Object.values(getAllStories()));
      }
      const bookmarked = getBookmarkedSlugs();
      const map: Record<string, boolean> = {};
      bookmarked.forEach((slug) => {
        map[slug] = true;
      });
      setSavedStories(map);
    };

    const refreshSpotlights = () => {
      const active = getActiveSpotlights();
      const map: Record<string, boolean> = {};
      active.forEach((c) => {
        map[c.storySlug] = true;
      });
      setSpotlightSlugs(map);
    };

    load();
    refreshSpotlights();
    fetchAuthorsDirectory();

    syncSpotlightsWithServer().then(() => {
      refreshSpotlights();
    });

    syncStoriesWithServer()
      .then((serverStories) => {
        if (serverStories) {
          setStoriesList(Object.values(serverStories));
        }
      })
      .finally(() => {
        setStoriesLoading(false);
      });

    window.addEventListener("ficforge_stories_updated", load);
    window.addEventListener("ficforge_spotlight_updated", refreshSpotlights);
    window.addEventListener("ficforge_bookmarks_updated", load);
    window.addEventListener("ficforge_auth_changed", fetchAuthorsDirectory);
    window.addEventListener("storage", load);
    return () => {
      window.removeEventListener("ficforge_stories_updated", load);
      window.removeEventListener("ficforge_spotlight_updated", refreshSpotlights);
      window.removeEventListener("ficforge_bookmarks_updated", load);
      window.removeEventListener("ficforge_auth_changed", fetchAuthorsDirectory);
      window.removeEventListener("storage", load);
    };
  }, []);

  const filteredAuthors = useMemo(() => {
    return authorsList.filter((author) => {
      let matchesFilter = true;
      if (authorFilter === "Following") {
        matchesFilter = author.isFollowing;
      } else if (authorFilter === "Original") {
        matchesFilter = author.classifications.includes("ORIGINAL");
      } else if (authorFilter === "Fanfiction") {
        matchesFilter = author.classifications.includes("FANFICTION");
      }

      const query = searchQuery.toLowerCase().trim();
      const matchesSearch =
        query === "" ||
        author.name.toLowerCase().includes(query) ||
        author.username.toLowerCase().includes(query) ||
        (author.bio || "").toLowerCase().includes(query) ||
        author.genres.some((g) => g.toLowerCase().includes(query)) ||
        author.fandoms.some((f) => f.toLowerCase().includes(query)) ||
        author.recentStories.some((s) => s.title.toLowerCase().includes(query));

      return matchesFilter && matchesSearch;
    });
  }, [authorsList, authorFilter, searchQuery]);

  const handleToggleFollow = async (author: AuthorDirectoryItem, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    const user = getCurrentUser();
    if (!user) {
      setAuthModalType("general");
      setAuthModalOpen(true);
      return;
    }

    if (author.isSelf || togglingFollowId) return;

    setTogglingFollowId(author.username);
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
        setAuthorsList((prev) =>
          prev.map((a) =>
            a.username.toLowerCase() === author.username.toLowerCase()
              ? {
                  ...a,
                  isFollowing: Boolean(data.isFollowing),
                  followersCount:
                    typeof data.followersCount === "number"
                      ? data.followersCount
                      : a.followersCount,
                }
              : a
          )
        );
        showToast(
          data.isFollowing
            ? `Following ${author.name}! Added to your Profile → Following list.`
            : `Unfollowed ${author.name}`
        );
      } else {
        showToast(data.message || "Unable to update follow status.");
      }
    } catch {
      showToast("Network error updating follow status.");
    } finally {
      setTogglingFollowId(null);
    }
  };

  const filteredStories = useMemo(() => {
    return storiesList.filter((story) => {
      if (!story || (story.status as string) === "DRAFT") return false;

      // Classification & Genre filter
      let matchesFilter = true;
      if (activeFilter === "Fanfiction") {
        matchesFilter = story.classification === "FANFICTION";
      } else if (activeFilter === "Original Fiction") {
        matchesFilter = story.classification === "ORIGINAL";
      } else if (activeFilter !== "All") {
        matchesFilter = (story.genres || []).includes(activeFilter);
      }

      // Keyword search
      const query = searchQuery.toLowerCase().trim();
      const matchesSearch =
        query === "" ||
        (story.title || "").toLowerCase().includes(query) ||
        (story.author?.name || "").toLowerCase().includes(query) ||
        (story.genres || []).some((g) => g.toLowerCase().includes(query)) ||
        (story.fandom && story.fandom.toLowerCase().includes(query)) ||
        (story.tags?.general || []).some((t) => t.toLowerCase().includes(query));

      return matchesFilter && matchesSearch;
    });
  }, [storiesList, activeFilter, searchQuery]);

  const toggleLike = (storyId: string, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const user = getCurrentUser();
    if (!user) {
      setAuthModalType("like");
      setAuthModalOpen(true);
      return;
    }
    setLikedStories((prev) => {
      const isLiked = !prev[storyId];
      showToast(isLiked ? "Added to your Liked Stories ❤️" : "Removed like");
      return { ...prev, [storyId]: isLiked };
    });
  };

  const toggleSave = (storySlug: string, title: string, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const user = getCurrentUser();
    if (!user) {
      setAuthModalType("bookmark");
      setAuthModalOpen(true);
      return;
    }
    const isSaved = toggleStoryBookmark(storySlug);
    setSavedStories((prev) => ({ ...prev, [storySlug]: isSaved }));
    showToast(
      isSaved
        ? `Saved "${title}" to your Library 📚`
        : `Removed "${title}" from your Library`
    );
  };

  const showToast = (msg: string) => {
    setNotification(msg);
    setTimeout(() => {
      setNotification((curr) => (curr === msg ? null : curr));
    }, 2800);
  };

  return (
    <div className="min-h-screen bg-[#050B16] text-white py-12 px-4 sm:px-6 lg:px-8">
      {/* Toast Notification */}
      {notification && (
        <div className="fixed bottom-6 right-6 z-50 rounded-2xl border border-[#6D5DFB]/40 bg-[#070E1E]/95 px-5 py-3 text-sm font-bold text-white shadow-2xl backdrop-blur-md flex items-center gap-2.5 animate-in fade-in slide-in-from-bottom-3 duration-200">
          <CheckCircle2 className="h-4 w-4 text-emerald-400" />
          <span>{notification}</span>
        </div>
      )}

      <div className="max-w-[1240px] mx-auto">
        
        {/* Hero Header */}
        <div className="text-center max-w-2xl mx-auto mb-8">
          <span className="inline-flex items-center text-xs font-black tracking-widest uppercase text-[#F97316] bg-orange-500/10 border border-orange-500/30 rounded-full px-3.5 py-1.5 mb-4">
            {browseTab === "stories" ? "DISCOVER STORIES" : "DISCOVER CREATORS"}
          </span>
          <h1 className="text-4xl sm:text-5xl font-black tracking-tight text-white">
            {browseTab === "stories" ? "Browse Stories" : "Browse Favorite Authors"}
          </h1>
          <p className="mt-3 text-base text-slate-300 leading-relaxed">
            {browseTab === "stories"
              ? "Discover unforgettable fanfiction, serialized original webnovels, and rising worlds from creators across the platform."
              : "Explore FicForge writers, view their complete story catalogs, follow your favorites, and gift Sparks directly."}
          </p>

          {/* Top Tab Switcher: Browse Stories | Favorite Authors */}
          <div className="mt-6 inline-flex items-center p-1.5 rounded-2xl border border-white/10 bg-slate-900/90 shadow-lg">
            <button
              type="button"
              onClick={() => setBrowseTab("stories")}
              className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold transition-all cursor-pointer ${
                browseTab === "stories"
                  ? "bg-gradient-to-r from-[#6D5DFB] to-[#7C3AED] text-white shadow-md shadow-indigo-600/30"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <BookOpen className="h-4 w-4" />
              <span>Browse Stories</span>
              <span className="px-2 py-0.5 rounded-full text-[10px] bg-black/25 text-white/90 font-mono">
                {storiesList.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setBrowseTab("authors")}
              className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-extrabold transition-all cursor-pointer ${
                browseTab === "authors"
                  ? "bg-gradient-to-r from-[#F97316] to-amber-500 text-slate-950 shadow-md shadow-orange-600/30"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <Users className="h-4 w-4" />
              <span>Favorite Authors</span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-mono ${
                  browseTab === "authors"
                    ? "bg-slate-950/20 text-slate-950"
                    : "bg-white/10 text-slate-300"
                }`}
              >
                {authorsLoading && authorsList.length === 0 ? "..." : authorsList.length}
              </span>
            </button>
          </div>
        </div>

        {/* Search & Filter Panel */}
        <div className="rounded-2xl border border-white/10 bg-slate-900/80 p-5 mb-10 shadow-xl backdrop-blur-sm">
          
          {/* Search Bar */}
          <form
            onSubmit={(e) => e.preventDefault()}
            className="flex flex-col sm:flex-row gap-3 mb-5"
          >
            <div className="relative flex-1">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-500" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  browseTab === "stories"
                    ? "Search by story title, fandom, author, or tags..."
                    : "Search authors by name, @username, bio, genre, or story title..."
                }
                className="w-full h-12 rounded-xl border border-white/10 bg-[#020617]/80 pl-11 pr-4 text-sm text-white placeholder-slate-500 outline-none focus:border-[#6D5DFB] focus:ring-1 focus:ring-[#6D5DFB] transition-all"
              />
            </div>
            <button
              type="submit"
              className="h-12 px-6 rounded-xl bg-gradient-to-r from-[#6D5DFB] to-[#7C3AED] text-sm font-extrabold text-white shadow-md shadow-indigo-600/30 hover:from-[#5B4BE0] hover:to-[#6D5DFB] transition-all"
            >
              Search
            </button>
          </form>

          {/* Filter Pills */}
          {browseTab === "stories" ? (
            <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400 mr-2 flex items-center gap-1 shrink-0">
                <Filter className="h-3.5 w-3.5" /> Filter:
              </span>
              {filters.map((filter) => {
                const isActive = activeFilter === filter;
                return (
                  <button
                    key={filter}
                    onClick={() => setActiveFilter(filter)}
                    type="button"
                    className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold transition-all ${
                      isActive
                        ? "bg-[#6D5DFB] text-white shadow-md shadow-indigo-600/30 border border-[#6D5DFB]"
                        : "bg-white/5 text-slate-300 border border-white/10 hover:text-white hover:border-white/20"
                    }`}
                  >
                    {filter}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400 mr-2 flex items-center gap-1 shrink-0">
                <Filter className="h-3.5 w-3.5" /> Creators:
              </span>
              {(["All", "Following", "Original", "Fanfiction"] as const).map((tabFilter) => {
                const isActive = authorFilter === tabFilter;
                return (
                  <button
                    key={tabFilter}
                    onClick={() => setAuthorFilter(tabFilter)}
                    type="button"
                    className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                      isActive
                        ? "bg-[#F97316] text-slate-950 shadow-md shadow-orange-600/30 border border-[#F97316]"
                        : "bg-white/5 text-slate-300 border border-white/10 hover:text-white hover:border-white/20"
                    }`}
                  >
                    {tabFilter === "Following" ? "❤️ Following Only" : tabFilter}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {browseTab === "authors" ? (
          <>
            {/* Authors Section Heading */}
            <div className="flex items-end justify-between gap-4 mb-6">
              <div>
                <span className="text-xs font-black uppercase tracking-wider text-[#F97316]">
                  CREATOR DIRECTORY
                </span>
                <h2 className="text-2xl sm:text-3xl font-black text-white mt-1">
                  {authorFilter === "Following"
                    ? "Authors You Follow"
                    : "Explore FicForge Authors"}
                </h2>
              </div>
              <Link
                href="/account#following"
                className="text-xs sm:text-sm font-bold text-slate-300 hover:text-[#F97316] transition-colors"
              >
                My Following List →
              </Link>
            </div>

            {authorsLoading && authorsList.length === 0 ? (
              <div className="rounded-2xl border border-white/10 bg-slate-900/60 p-12 text-center text-slate-400 text-sm">
                Loading creators directory...
              </div>
            ) : filteredAuthors.length === 0 ? (
              <div className="rounded-2xl border border-white/10 bg-slate-900/60 p-12 text-center">
                <p className="text-slate-400">
                  {authorFilter === "Following"
                    ? "You are not following any matching authors yet."
                    : "No authors match your search criteria."}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setAuthorFilter("All");
                    setSearchQuery("");
                  }}
                  className="mt-4 text-xs font-bold text-[#F97316] hover:underline cursor-pointer"
                >
                  Show All Authors
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {filteredAuthors.map((author) => (
                  <Link
                    key={author.username}
                    href={`/author/${encodeURIComponent(author.username)}`}
                    className="group flex flex-col rounded-2xl border border-white/10 bg-gradient-to-b from-slate-900/90 to-[#070E1E] p-6 shadow-xl hover:border-amber-500/50 hover:shadow-2xl transition-all duration-300"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3.5 min-w-0">
                        <img
                          src={author.avatarUrl}
                          alt={author.name}
                          className="h-14 w-14 rounded-2xl object-cover border-2 border-purple-500/30 group-hover:border-amber-400/60 transition-colors shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <h3 className="text-base font-black text-white group-hover:text-amber-300 transition-colors truncate">
                              {author.name}
                            </h3>
                            {author.isVerified && (
                              <CheckCircle2 className="h-4 w-4 text-[#F97316] shrink-0" />
                            )}
                          </div>
                          <span className="text-xs font-mono text-slate-400 block truncate">
                            @{author.username}
                          </span>
                        </div>
                      </div>
                    </div>

                    <p className="mt-3.5 text-xs text-slate-300 leading-relaxed line-clamp-2 min-h-[2.4rem]">
                      {author.bio || "Author publishing serialized stories on FicForge."}
                    </p>

                    <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl border border-white/10 bg-slate-950/60 p-2.5 text-center">
                      <div>
                        <span className="text-[10px] font-mono uppercase text-slate-500 block">Stories</span>
                        <strong className="text-sm font-black text-white">{author.storiesCount}</strong>
                      </div>
                      <div>
                        <span className="text-[10px] font-mono uppercase text-slate-500 block">Followers</span>
                        <strong className="text-sm font-black text-amber-300">{author.followersCount}</strong>
                      </div>
                      <div>
                        <span className="text-[10px] font-mono uppercase text-slate-500 block">Reads</span>
                        <strong className="text-sm font-black text-slate-200">{author.totalViews.toLocaleString()}</strong>
                      </div>
                    </div>

                    {author.genres.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {author.genres.slice(0, 3).map((g) => (
                          <span
                            key={g}
                            className="rounded-md border border-white/5 bg-white/5 px-2 py-0.5 text-[10px] font-bold text-slate-300"
                          >
                            {g}
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="mt-auto pt-4 mt-4 border-t border-white/5 flex items-center justify-between gap-2">
                      {!author.isSelf ? (
                        <button
                          type="button"
                          disabled={togglingFollowId === author.username}
                          onClick={(e) => handleToggleFollow(author, e)}
                          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                            author.isFollowing
                              ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25"
                              : "border-white/15 bg-white/5 text-white hover:bg-white/10"
                          }`}
                        >
                          {author.isFollowing ? (
                            <>
                              <UserCheck className="h-3.5 w-3.5" />
                              <span>Following</span>
                            </>
                          ) : (
                            <>
                              <UserPlus className="h-3.5 w-3.5" />
                              <span>Follow</span>
                            </>
                          )}
                        </button>
                      ) : (
                        <span className="text-[11px] font-mono text-slate-500 px-2">Your Profile</span>
                      )}

                      <span className="inline-flex items-center gap-1 text-xs font-extrabold text-amber-400 group-hover:translate-x-0.5 transition-transform">
                        <span>View Stories &amp; Gift</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </>
        ) : (
          <>
        {/* Section Heading */}
        <div className="flex items-end justify-between gap-4 mb-6">
          <div>
            <span className="text-xs font-black uppercase tracking-wider text-[#F97316]">
              STORY LIBRARY
            </span>
            <h2 className="text-2xl sm:text-3xl font-black text-white mt-1">
              {activeFilter === "All" ? "Featured & Trending Stories" : `${activeFilter} Stories`}
            </h2>
          </div>
          <Link
            href="/write"
            className="text-xs sm:text-sm font-bold text-slate-300 hover:text-[#F97316] transition-colors"
          >
            Become a Writer →
          </Link>
        </div>

        {/* Story Grid */}
        {storiesLoading && filteredStories.length === 0 ? (
          <div className="rounded-2xl border border-white/10 bg-slate-900/60 p-12 text-center">
            <p className="text-slate-400">Loading stories from FicForge...</p>
          </div>
        ) : filteredStories.length === 0 ? (
          <div className="rounded-2xl border border-white/10 bg-slate-900/60 p-12 text-center">
            <p className="text-slate-400">No stories match your search criteria.</p>
            <button
              onClick={() => {
                setActiveFilter("All");
                setSearchQuery("");
              }}
              className="mt-4 text-xs font-bold text-[#F97316] hover:underline"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredStories.map((story) => {
              const storyId = story.id || story.slug;
              const isLiked = likedStories[storyId];
              const isSaved = Boolean(savedStories[story.slug] || (story.id && savedStories[story.id]));
              const likeCount = (story.stats?.likes || 0) + (isLiked ? 1 : 0);
              const isSpotlighted = Boolean(spotlightSlugs[story.slug]) || isStorySpotlighted(story.slug);

              return (
                <div
                  key={storyId}
                  className={`group relative flex flex-col rounded-2xl border bg-gradient-to-b from-slate-900/90 to-[#070E1E] overflow-hidden shadow-xl hover:shadow-2xl transition-all duration-300 ${
                    isSpotlighted
                      ? "border-amber-500/40 ring-1 ring-amber-500/30 hover:border-amber-400"
                      : "border-white/10 hover:border-[#6D5DFB]/50 hover:shadow-indigo-950/40"
                  }`}
                >
                  {/* Card Cover & Header */}
                  <div className="relative h-56 w-full overflow-hidden bg-slate-950">
                    <img
                      src={story.coverImageUrl || "https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=600&q=80"}
                      alt={story.title || "Story"}
                      className="h-full w-full object-cover object-center group-hover:scale-105 transition-transform duration-500"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#070E1E] via-transparent to-black/60" />

                    {/* Top Badges */}
                    <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2 pointer-events-none">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {isSpotlighted && (
                          <span className="rounded-full bg-gradient-to-r from-amber-500 to-orange-500 px-2 py-0.5 text-[9px] font-black uppercase tracking-wider text-slate-950 shadow-md">
                            ✦ Spotlight
                          </span>
                        )}

                        {story.classification === "FANFICTION" ? (
                          <span className="rounded-full bg-emerald-500/90 backdrop-blur-md px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-slate-950 shadow-md">
                            100% Free Fanfiction
                          </span>
                        ) : (
                          <span className="rounded-full bg-gradient-to-r from-orange-500 to-amber-500 px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-slate-950 shadow-md">
                            Original Webnovel
                          </span>
                        )}
                      </div>

                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-black uppercase tracking-wider backdrop-blur-md ${
                          story.rating === "EXPLICIT"
                            ? "bg-red-500/80 text-white"
                            : story.rating === "MATURE"
                            ? "bg-amber-500/80 text-slate-950"
                            : "bg-white/20 text-white"
                        }`}
                      >
                        {story.rating || "GENERAL"}
                      </span>
                    </div>

                    {/* Fandom / Genres Pill on bottom cover */}
                    <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between text-xs text-slate-300 pointer-events-none">
                      <span className="font-extrabold text-[#F97316] drop-shadow-sm truncate max-w-[200px]">
                        {story.fandom ? `⚔️ ${story.fandom}` : story.genres?.[0] ? `✨ ${story.genres[0]}` : "✨ Story"}
                      </span>
                      <span className="text-[11px] text-slate-300 bg-black/60 backdrop-blur-md px-2 py-0.5 rounded-md shrink-0">
                        {story.chapters?.length || 0} Chapters
                      </span>
                    </div>
                  </div>

                  {/* Card Body */}
                  <div className="flex flex-col flex-1 p-5">
                    {/* Title */}
                    <Link
                      href={`/story/${story.slug}`}
                      className="group-hover:text-[#F97316] transition-colors"
                    >
                      <h3 className="text-lg font-black text-white leading-snug line-clamp-1">
                        {story.title || "Untitled Story"}
                      </h3>
                    </Link>

                    {/* Author */}
                    <Link
                      href={`/author/${encodeURIComponent(story.author?.username || "valerius_f")}`}
                      className="mt-1 flex items-center gap-2 w-fit group/author"
                    >
                      <img
                        src={story.author?.avatarUrl || "/images/default-avatar.svg"}
                        alt={story.author?.name || "Author"}
                        className="h-5 w-5 rounded-full object-cover"
                      />
                      <span className="text-xs font-semibold text-slate-300 group-hover/author:text-amber-300 transition-colors">
                        {story.author?.name || "Author"}
                      </span>
                      {story.author?.isVerified && (
                        <span className="text-blue-400 text-xs" title="Verified Creator">
                          ✓
                        </span>
                      )}
                    </Link>

                    {/* Synopsis snippet */}
                    <p className="mt-2.5 text-xs text-slate-400 leading-relaxed line-clamp-2">
                      {story.synopsis}
                    </p>

                    {/* Genre & Story Tags */}
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {(story.genres || []).slice(0, 3).map((g) => (
                        <span
                          key={g}
                          className="rounded-md border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] font-bold text-slate-200"
                        >
                          {g}
                        </span>
                      ))}
                      {(story.tags?.general || []).slice(0, 3).map((tag) => (
                        <span
                          key={tag}
                          className="rounded-md border border-indigo-500/25 bg-indigo-500/10 px-2 py-0.5 text-[10px] font-semibold text-indigo-300"
                        >
                          #{tag}
                        </span>
                      ))}
                    </div>

                    {/* Card Actions Footer: Like, Reads & Add to Library */}
                    <div className="mt-auto pt-4 border-t border-white/5 flex items-center justify-between gap-2">
                      {/* Left: Like heart toggle + Reads count */}
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={(e) => toggleLike(storyId, e)}
                          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                            isLiked
                              ? "border-rose-500/50 bg-rose-500/15 text-rose-400 shadow-sm shadow-rose-500/20"
                              : "border-white/10 bg-slate-800/60 text-slate-400 hover:text-white hover:border-white/20"
                          }`}
                          title={isLiked ? "Unlike" : "Like story"}
                        >
                          <Heart
                            className={`h-3.5 w-3.5 ${
                              isLiked ? "fill-rose-500 text-rose-500" : ""
                            }`}
                          />
                          <span>{likeCount.toLocaleString()}</span>
                        </button>

                        <span
                          className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-white/10 bg-slate-800/60 text-xs font-bold text-slate-300"
                          title="Total Reads"
                        >
                          <Eye className="h-3.5 w-3.5 text-indigo-400" />
                          <span>{(story.stats?.views || 0).toLocaleString()}</span>
                        </span>
                      </div>

                      {/* Middle: Save to Library toggle */}
                      <button
                        type="button"
                        onClick={(e) => toggleSave(story.slug, story.title, e)}
                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                          isSaved
                            ? "border-[#6D5DFB]/50 bg-[#6D5DFB]/20 text-[#A594FD]"
                            : "border-white/10 bg-slate-800/60 text-slate-400 hover:text-white hover:border-white/20"
                        }`}
                        title={isSaved ? "Saved to Library" : "Save to Library"}
                      >
                        <Bookmark
                          className={`h-3.5 w-3.5 ${
                            isSaved ? "fill-[#6D5DFB] text-[#6D5DFB]" : ""
                          }`}
                        />
                        <span>{isSaved ? "Saved" : "Save"}</span>
                      </button>

                      {/* Right: Read Button */}
                      <Link
                        href={`/story/${story.slug}`}
                        className="rounded-xl bg-gradient-to-r from-[#6D5DFB] to-[#7C3AED] px-3.5 py-1.5 text-xs font-extrabold text-white shadow-md shadow-indigo-600/30 hover:from-[#5B4BE0] hover:to-[#6D5DFB] transition-all"
                      >
                        Read →
                      </Link>
                    </div>

                  </div>
                </div>
              );
            })}
          </div>
        )}
          </>
        )}

      </div>

      {/* Authentication Required Modal */}
      <AuthRequiredModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        actionType={authModalType}
        title={
          authModalType === "bookmark"
            ? "Sign In to Save Story"
            : authModalType === "general"
            ? "Sign In to Follow Authors"
            : "Sign In to Like Story"
        }
        description={
          authModalType === "bookmark"
            ? "You must have a FicForge account to save stories to your personal library, track your reading progress, and receive chapter updates."
            : authModalType === "general"
            ? "Sign in to follow your favorite authors and track them inside your Profile → Following list."
            : "Sign in to add this story to your favorites and support the author."
        }
        redirectUrl={browseTab === "authors" ? "/browse?tab=authors" : "/browse"}
      />
    </div>
  );
}
