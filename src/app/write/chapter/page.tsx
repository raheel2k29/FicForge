"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, useEffect, Suspense, useMemo } from "react";
import { getAllStories, saveChapter, deleteChapter, syncStoriesWithServer, filterStoriesForAuthor } from "@/lib/storyStore";
import { getCurrentUser } from "@/lib/authStore";
import { StoryData, ChapterData } from "@/data/mockStories";
import {
  MIN_FAST_PASS_SPARKS,
  CHAPTER_PRICE_STEP_SPARKS,
  CHAPTER_PRICE_PRESETS,
  isValidChapterPrice,
} from "@/lib/commerce";
import { isStoryPaidEligible, StoryMonetizationMode } from "@/lib/storyPaidHelper";
import WriterAuthGate from "@/components/WriterAuthGate";
import CreatorStudioHeader from "@/components/CreatorStudioHeader";
import { useStudioI18n } from "@/lib/studioI18n";
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Sparkles,
  Lock,
  Eye,
  FileText,
  Save,
  Send,
  HelpCircle,
  Trash2,
  Plus,
  History,
  RotateCcw,
  Edit3,
} from "lucide-react";

function ChapterEditorContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const storySlugParam = searchParams.get("storySlug") || searchParams.get("storyId");
  const { dir, t } = useStudioI18n();

  const [stories, setStories] = useState<StoryData[]>([]);
  const [selectedStorySlug, setSelectedStorySlug] = useState<string>("");
  const [editingChapter, setEditingChapter] = useState<{ slug: string; number: number } | null>(null);
  const [isPlusOrElite, setIsPlusOrElite] = useState(false);
  const [activeRevisionChapterSlug, setActiveRevisionChapterSlug] = useState<string | null>(null);
  const [revisionsList, setRevisionsList] = useState<any[]>([]);
  const [revisionLoading, setRevisionLoading] = useState(false);
  const [revisionMsg, setRevisionMsg] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/creator-tools?mode=overview", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (d.success) setIsPlusOrElite(Boolean(d.isPlusOrElite));
      })
      .catch(() => {});
  }, []);

  const loadChapterRevisions = async (chSlug: string) => {
    if (!selectedStorySlug) return;
    setActiveRevisionChapterSlug(chSlug);
    setRevisionLoading(true);
    setRevisionMsg(null);
    try {
      const res = await fetch(
        `/api/creator-tools?mode=revisions&storySlug=${encodeURIComponent(
          selectedStorySlug
        )}&chapterSlug=${encodeURIComponent(chSlug)}`,
        { cache: "no-store" }
      );
      const d = await res.json();
      if (d.success) setRevisionsList(d.revisions || []);
    } catch {}
    setRevisionLoading(false);
  };

  const handleSaveSnapshot = async (ch: ChapterData) => {
    setRevisionMsg(null);
    const res = await fetch("/api/creator-tools", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "SAVE_REVISION",
        storySlug: selectedStorySlug,
        chapterSlug: ch.slug,
        title: ch.title,
        content: Array.isArray(ch.content) ? ch.content.join("\n\n") : ch.content,
        wordCount: ch.wordCount,
        summaryNote: "Manual creator snapshot",
      }),
    });
    const d = await res.json();
    if (d.success) {
      setRevisionMsg("Saved revision snapshot!");
      loadChapterRevisions(ch.slug);
    } else {
      setRevisionMsg(d.message || "Failed to save snapshot.");
    }
  };

  const handleRestoreRevision = async (revisionId: string, chSlug: string) => {
    if (!window.confirm("Restore this revision? Current chapter version will be auto-saved first.")) return;
    const res = await fetch("/api/creator-tools", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "RESTORE_REVISION", revisionId }),
    });
    const d = await res.json();
    if (d.success) {
      setRevisionMsg(d.message || "Revision restored!");
      loadChapterRevisions(chSlug);
      syncStoriesWithServer().then((serverStories) => {
        if (serverStories) setStories(filterStoriesForAuthor(serverStories, getCurrentUser()));
      });
    } else {
      setRevisionMsg(d.message || "Failed to restore revision.");
    }
  };

  // Chapter Form States
  const [chapterTitle, setChapterTitle] = useState("");
  const [chapterBody, setChapterBody] = useState("");
  const [topNote, setTopNote] = useState("");
  const [bottomNote, setBottomNote] = useState("");
  const [accessMode, setAccessMode] = useState<StoryMonetizationMode>("FREE");
  const [scheduleDate, setScheduleDate] = useState<string>(() => {
    const d = new Date(Date.now() + 7 * 86400000);
    return d.toISOString().split("T")[0];
  });
  const [fastPassPrice, setFastPassPrice] = useState<string>("50");
  const [chapterError, setChapterError] = useState<string | null>(null);
  const [lastSaved, setLastSaved] = useState<string>("Unsaved draft");
  const [isPublishing, setIsPublishing] = useState(false);

  useEffect(() => {
    const u = getCurrentUser();
    const all = getAllStories();
    const list = filterStoriesForAuthor(all, u);
    setStories(list);

    if (storySlugParam && list.some((s) => s.slug === storySlugParam)) {
      setSelectedStorySlug(storySlugParam);
    } else if (list.length > 0) {
      setSelectedStorySlug((prev) => (list.some((s) => s.slug === prev) ? prev : list[0].slug));
    }

    syncStoriesWithServer().then((serverStories) => {
      if (serverStories) {
        const uNow = getCurrentUser();
        const updatedList = filterStoriesForAuthor(serverStories, uNow);
        setStories(updatedList);
        setSelectedStorySlug((prev) => {
          if (storySlugParam && updatedList.some((s) => s.slug === storySlugParam)) return storySlugParam;
          if (prev && updatedList.some((s) => s.slug === prev)) return prev;
          return updatedList.length > 0 ? updatedList[0].slug : "";
        });
      }
    });

    const handleStoriesUpdated = () => {
      const uNow = getCurrentUser();
      const freshAll = getAllStories();
      setStories(filterStoriesForAuthor(freshAll, uNow));
    };

    window.addEventListener("ficforge_stories_updated", handleStoriesUpdated);
    return () => window.removeEventListener("ficforge_stories_updated", handleStoriesUpdated);
  }, [storySlugParam]);

  const handleDeleteExistingChapter = (chapterSlug: string, chapterTitle: string) => {
    if (!selectedStory) return;
    if (window.confirm(`Delete chapter "${chapterTitle}"? This cannot be undone.`)) {
      deleteChapter(selectedStory.slug, chapterSlug);
      const uNow = getCurrentUser();
      const all = getAllStories();
      setStories(filterStoriesForAuthor(all, uNow));
    }
  };

  const selectedStory = useMemo(() => {
    return stories.find((s) => s.slug === selectedStorySlug);
  }, [stories, selectedStorySlug]);

  const isPaidEligible = useMemo(() => {
    return isStoryPaidEligible(selectedStory?.classification, selectedStory?.rating);
  }, [selectedStory?.classification, selectedStory?.rating]);

  useEffect(() => {
    if (!selectedStory) return;
    if (isStoryPaidEligible(selectedStory.classification, selectedStory.rating)) {
      setAccessMode((selectedStory.monetizationMode || "FREE") as StoryMonetizationMode);
      if (selectedStory.chapterPriceSparks && selectedStory.chapterPriceSparks >= MIN_FAST_PASS_SPARKS) {
        setFastPassPrice(String(selectedStory.chapterPriceSparks));
      }
    } else {
      setAccessMode("FREE");
    }
  }, [selectedStory?.slug, selectedStory?.classification, selectedStory?.rating]);

  const nextChapterNumber = useMemo(() => {
    if (!selectedStory) return 1;
    return selectedStory.chapters.length + 1;
  }, [selectedStory]);

  const effectiveChapterNumber = editingChapter ? editingChapter.number : nextChapterNumber;
  const isFirstChapter = effectiveChapterNumber === 1;

  const handleEditExistingChapter = (ch: ChapterData) => {
    setEditingChapter({ slug: ch.slug, number: ch.number });
    setChapterTitle(ch.title || "");
    setChapterBody(Array.isArray(ch.content) ? ch.content.join("\n\n") : String(ch.content || ""));
    setTopNote(ch.topAuthorNote || "");
    setBottomNote(ch.bottomAuthorNote || "");
    if (ch.fastPassPriceSparks && ch.fastPassPriceSparks >= MIN_FAST_PASS_SPARKS) {
      setFastPassPrice(String(ch.fastPassPriceSparks));
    }
    if (ch.number > 1 && isPaidEligible) {
      setAccessMode(ch.isFastPass ? (ch.fastPassPermanent ? "COMPLETE_PAID" : "SCHEDULED") : "FREE");
    } else {
      setAccessMode("FREE");
    }
    const existingScheduleRaw = ch.scheduledPublishAt || ch.fastPassUnlockAt;
    if (existingScheduleRaw) {
      const parsedDate = new Date(existingScheduleRaw);
      if (!isNaN(parsedDate.getTime())) {
        setScheduleDate(parsedDate.toISOString().split("T")[0]);
      }
    }
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handleCancelEdit = () => {
    setEditingChapter(null);
    setChapterTitle("");
    setChapterBody("");
    setTopNote("");
    setBottomNote("");
    setScheduleDate(new Date(Date.now() + 7 * 86400000).toISOString().split("T")[0]);
  };

  // Live Word Counter
  const wordCount = useMemo(() => {
    return chapterBody.split(/\s+/).filter(Boolean).length;
  }, [chapterBody]);

  // Estimated Reading Time (~250 words per minute)
  const readingTimeMin = useMemo(() => {
    return Math.max(1, Math.ceil(wordCount / 250));
  }, [wordCount]);

  // Simulated Autosave every 5 seconds
  useEffect(() => {
    if (!chapterBody.trim() && !chapterTitle.trim()) return;

    const timer = setTimeout(() => {
      const now = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      setLastSaved(`Autosaved at ${now}`);
    }, 2000);

    return () => clearTimeout(timer);
  }, [chapterTitle, chapterBody, topNote, bottomNote]);

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isPublishing) return;
    if (!chapterTitle.trim() || !chapterBody.trim() || !selectedStorySlug) return;

    const activeMode: StoryMonetizationMode =
      !isFirstChapter && isPaidEligible ? accessMode : "FREE";
    const parsedPrice = Number(fastPassPrice);

    if (
      activeMode !== "FREE" &&
      (!fastPassPrice.trim() || !isValidChapterPrice(parsedPrice))
    ) {
      setChapterError(
        `Unlock fee must be at least ${MIN_FAST_PASS_SPARKS} Sparks in increments of ${CHAPTER_PRICE_STEP_SPARKS} (e.g. 25, 30, 35, 50).`
      );
      return;
    }

    setChapterError(null);
    setIsPublishing(true);

    const paragraphs = chapterBody
      .split("\n\n")
      .map((p) => p.trim())
      .filter(Boolean);

    let schedDateObj: Date | null = null;
    if (activeMode === "SCHEDULED") {
      const parsed = scheduleDate ? new Date(`${scheduleDate}T23:59:59Z`) : null;
      schedDateObj =
        parsed && !isNaN(parsed.getTime()) && parsed > new Date()
          ? parsed
          : new Date(Date.now() + 7 * 86400000);
    }

    const newChapter: ChapterData = {
      number: effectiveChapterNumber,
      slug: editingChapter ? editingChapter.slug : `chapter-${nextChapterNumber}`,
      title: chapterTitle.trim(),
      wordCount,
      isPublished: activeMode === "SCHEDULED" ? false : true,
      isScheduled: activeMode === "SCHEDULED",
      scheduledPublishAt: schedDateObj ? schedDateObj.toISOString() : undefined,
      publishedAt:
        activeMode === "SCHEDULED" && schedDateObj
          ? `Scheduled for ${schedDateObj.toLocaleDateString("en-US", {
              month: "short",
              day: "numeric",
              year: "numeric",
              timeZone: "UTC",
            })}`
          : new Date().toLocaleDateString("en-US", {
              month: "short",
              day: "numeric",
              year: "numeric",
            }),
      topAuthorNote: topNote.trim() || undefined,
      bottomAuthorNote: bottomNote.trim() || undefined,
      isFastPass: activeMode !== "FREE",
      fastPassPermanent: activeMode === "COMPLETE_PAID",
      fastPassPriceSparks: activeMode !== "FREE" ? Math.floor(parsedPrice) : undefined,
      fastPassUnlockAt:
        activeMode === "SCHEDULED" && schedDateObj ? schedDateObj.toISOString() : undefined,
      content: paragraphs.length > 0 ? paragraphs : [chapterBody],
    };

    try {
      await saveChapter(selectedStorySlug, newChapter);
      router.replace(`/story/${selectedStorySlug}/${newChapter.slug}`);
    } catch {
      setChapterError("Failed to publish chapter. Please try again.");
      setIsPublishing(false);
    }
  };

  return (
    <div dir={dir} className="min-h-screen bg-[#050B16] text-white">
      <CreatorStudioHeader />
      <div className="max-w-[1040px] mx-auto py-10 px-4 sm:px-6 lg:px-8 space-y-6">
        
        {/* Top Bar */}
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <div>
            <Link
              href="/my-stories"
              className="inline-flex items-center gap-2 text-xs font-bold text-slate-400 hover:text-white transition-colors"
            >
              <ArrowLeft className="h-4 w-4" /> {t("navStories")}
            </Link>
            <h1 className="text-xl sm:text-2xl font-black text-white mt-1">{t("chapterEditorTitle")}</h1>
            <p className="text-xs text-slate-400">{t("chapterEditorSubtitle")}</p>
          </div>

          <div className="flex items-center gap-4 text-xs">
            <span className="text-slate-400 flex items-center gap-1.5 font-mono">
              <Clock className="h-3.5 w-3.5 text-indigo-400" />
              {lastSaved}
            </span>
            <span className="text-amber-400 font-mono font-bold">
              {wordCount.toLocaleString()} words ({readingTimeMin} min read)
            </span>
          </div>
        </div>

        {/* Editor Form */}
        {stories.length === 0 ? (
          <div className="rounded-2xl border border-white/10 bg-slate-900/80 p-12 text-center space-y-4 shadow-xl">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#6D5DFB]/15 border border-[#6D5DFB]/30 text-2xl">
              📖
            </div>
            <h3 className="text-xl font-bold text-white">No Stories Found</h3>
            <p className="text-xs text-slate-400 max-w-sm mx-auto leading-relaxed">
              You need to create a story before you can write a chapter. Launch your first manuscript to begin writing!
            </p>
            <Link
              href="/write/new"
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#6D5DFB] to-[#7C3AED] px-5 py-2.5 text-xs font-bold text-white shadow-lg shadow-indigo-600/30"
            >
              <Plus className="h-4 w-4" /> Start New Story
            </Link>
          </div>
        ) : (
          <form onSubmit={handlePublish} className="space-y-6">
          <fieldset disabled={isPublishing} className="space-y-6 disabled:opacity-75 transition-opacity">
          
          {/* Target Story & Chapter Header */}
          <div className="rounded-2xl border border-white/10 bg-slate-900/80 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xl">
            <div>
              <label className="block text-xs font-black uppercase tracking-wider text-slate-300">
                Publishing To:
              </label>
              <select
                value={selectedStorySlug}
                onChange={(e) => setSelectedStorySlug(e.target.value)}
                className="mt-1 h-10 rounded-xl border border-white/15 bg-[#020617] px-3 text-sm font-bold text-white outline-none focus:border-[#6D5DFB]"
              >
                {stories.map((s) => (
                  <option key={s.slug} value={s.slug}>
                    {s.title} ({s.classification === "FANFICTION" ? "Fanfiction" : "Original"})
                  </option>
                ))}
              </select>
            </div>

            <div className="text-right">
              <span className="text-xs text-slate-400 font-bold uppercase tracking-wider block">
                Chapter Index
              </span>
              <div className="flex items-center gap-2 justify-end">
                <span className="text-lg font-black text-[#F97316]">
                  {editingChapter ? `Editing Ch. #${effectiveChapterNumber}` : `Chapter #${effectiveChapterNumber}`}
                </span>
                {editingChapter && (
                  <button
                    type="button"
                    onClick={handleCancelEdit}
                    className="rounded-lg border border-amber-500/35 bg-amber-500/15 px-2.5 py-1 text-[11px] font-bold text-amber-300 hover:text-white cursor-pointer"
                  >
                    Cancel Edit
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Chapter Title Input */}
          <div className="rounded-2xl border border-white/10 bg-slate-900/80 p-5 shadow-xl">
            <label className="block text-xs font-black uppercase tracking-wider text-slate-300 mb-2">
              Chapter Title <span className="text-[#F97316]">*</span>
            </label>
            <input
              type="text"
              required
              value={chapterTitle}
              onChange={(e) => setChapterTitle(e.target.value)}
              placeholder="e.g. The Whispering Forest, Shadow of the Spire..."
              className="w-full h-12 rounded-xl border border-white/10 bg-[#020617] px-4 text-base font-bold text-white placeholder-slate-500 outline-none focus:border-[#6D5DFB]"
            />
          </div>

          {/* Top Author Note (Optional) */}
          <div className="rounded-2xl border border-white/10 bg-slate-900/80 p-5 shadow-xl">
            <label className="block text-xs font-black uppercase tracking-wider text-slate-300 mb-1">
              Top Author Note (Shown to readers before chapter text)
            </label>
            <p className="text-xs text-slate-400 mb-2">
              Share updates, schedules, or content context with your readers.
            </p>
            <textarea
              rows={2}
              value={topNote}
              onChange={(e) => setTopNote(e.target.value)}
              placeholder="e.g. Welcome back everyone! Hope you enjoy this week's chapter..."
              className="w-full rounded-xl border border-white/10 bg-[#020617] p-3 text-xs text-white placeholder-slate-500 outline-none focus:border-[#6D5DFB]"
            />
          </div>

          {/* Main Chapter Content Editor */}
          <div className="rounded-2xl border border-white/10 bg-slate-900/80 p-5 shadow-xl">
            <div className="flex items-center justify-between mb-3">
              <label className="block text-xs font-black uppercase tracking-wider text-slate-300">
                Chapter Text <span className="text-[#F97316]">*</span>
              </label>
              <span className="text-xs text-slate-400">
                Tip: Use double enter (blank line) between paragraphs.
              </span>
            </div>
            <textarea
              rows={16}
              required
              value={chapterBody}
              onChange={(e) => setChapterBody(e.target.value)}
              placeholder="Begin writing your chapter here...&#10;&#10;As the torches flickered against the ancient stone wall, silence fell over the chamber..."
              className="w-full rounded-xl border border-white/10 bg-[#020617] p-5 text-sm font-serif leading-relaxed text-slate-200 placeholder-slate-600 outline-none focus:border-[#6D5DFB]"
            />
          </div>

          {/* Bottom Author Note (Optional) */}
          <div className="rounded-2xl border border-white/10 bg-slate-900/80 p-5 shadow-xl">
            <label className="block text-xs font-black uppercase tracking-wider text-slate-300 mb-1">
              Bottom Author Note (Shown after chapter text)
            </label>
            <p className="text-xs text-slate-400 mb-2">
              Ask readers questions, invite comments, or thank supporters.
            </p>
            <textarea
              rows={2}
              value={bottomNote}
              onChange={(e) => setBottomNote(e.target.value)}
              placeholder="e.g. What did you think of the cliffhanger? Leave a comment below!"
              className="w-full rounded-xl border border-white/10 bg-[#020617] p-3 text-xs text-white placeholder-slate-500 outline-none focus:border-[#6D5DFB]"
            />
          </div>

          {/* Paid Access / Fast Pass Controls (Original + 18+ Explicit, Chapter 2+) */}
          {isFirstChapter ? (
            <div className="rounded-2xl border border-emerald-500/30 bg-emerald-950/20 p-4 text-xs text-slate-200 flex items-center gap-3">
              <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0" />
              <span>
                <strong className="text-emerald-300">Chapter 1 is ALWAYS Free &amp; Unlocked:</strong> Readers can always read Chapter 1 free (even on Scheduled or Complete Paid stories) before unlocking Chapter 2+.
              </span>
            </div>
          ) : isPaidEligible ? (
            <div className="rounded-2xl border border-orange-500/30 bg-orange-950/20 p-5 shadow-xl space-y-4">
              <div>
                <h4 className="text-sm font-black text-white flex items-center gap-2">
                  <span>⚡ Chapter Access Mode (Original + 18+ Explicit)</span>
                </h4>
                <p className="text-xs text-slate-400 mt-0.5">
                  Choose whether this chapter is Free, unlocks free after your Schedule (Fast Pass), or stays Complete Paid.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <button
                  type="button"
                  onClick={() => setAccessMode("FREE")}
                  className={`text-left rounded-xl border p-3.5 transition-all cursor-pointer ${
                    accessMode === "FREE"
                      ? "border-emerald-500 bg-emerald-500/15"
                      : "border-white/10 bg-[#020617]/70 hover:border-white/20"
                  }`}
                >
                  <strong className="block text-white">Free Chapter</strong>
                  <span className="block text-[11px] text-slate-400 mt-1">
                    Immediately readable for everyone.
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setAccessMode("SCHEDULED")}
                  className={`text-left rounded-xl border p-3.5 transition-all cursor-pointer ${
                    accessMode === "SCHEDULED"
                      ? "border-amber-400 bg-amber-500/15"
                      : "border-white/10 bg-[#020617]/70 hover:border-white/20"
                  }`}
                >
                  <strong className="block text-white">⏰ Scheduled (Fast Pass)</strong>
                  <span className="block text-[11px] text-slate-400 mt-1">
                    Unlocks free on scheduled date, or early with Sparks.
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setAccessMode("COMPLETE_PAID")}
                  className={`text-left rounded-xl border p-3.5 transition-all cursor-pointer ${
                    accessMode === "COMPLETE_PAID"
                      ? "border-orange-500 bg-orange-500/15"
                      : "border-white/10 bg-[#020617]/70 hover:border-white/20"
                  }`}
                >
                  <strong className="block text-white">🔒 Complete Paid</strong>
                  <span className="block text-[11px] text-slate-400 mt-1">
                    Locked until unlocked by reader with Sparks.
                  </span>
                </button>
              </div>

              {accessMode !== "FREE" && (
                <div className="pt-3 border-t border-white/10 flex flex-wrap items-end gap-6 text-xs">
                  <div>
                    <span className="block text-slate-400 font-bold mb-1">
                      Unlock Fee (min {MIN_FAST_PASS_SPARKS} Sparks, +{CHAPTER_PRICE_STEP_SPARKS} increments)
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="inline-flex items-center rounded-lg border border-white/15 bg-[#020617] overflow-hidden">
                        <button
                          type="button"
                          onClick={() => {
                            const cur = Number(fastPassPrice) || MIN_FAST_PASS_SPARKS;
                            const next = Math.max(
                              MIN_FAST_PASS_SPARKS,
                              Math.floor((cur - CHAPTER_PRICE_STEP_SPARKS) / CHAPTER_PRICE_STEP_SPARKS) *
                                CHAPTER_PRICE_STEP_SPARKS
                            );
                            setFastPassPrice(String(next));
                            if (chapterError) setChapterError(null);
                          }}
                          className="h-9 px-2.5 text-slate-300 hover:text-white hover:bg-white/10 font-black cursor-pointer"
                          title={`Decrease by ${CHAPTER_PRICE_STEP_SPARKS}`}
                        >
                          -{CHAPTER_PRICE_STEP_SPARKS}
                        </button>
                        <input
                          type="number"
                          min={MIN_FAST_PASS_SPARKS}
                          max={500}
                          step={CHAPTER_PRICE_STEP_SPARKS}
                          value={fastPassPrice}
                          onChange={(e) => {
                            setFastPassPrice(e.target.value);
                            if (chapterError) setChapterError(null);
                          }}
                          className={`w-16 h-9 bg-transparent text-center font-black outline-none ${
                            !fastPassPrice.trim() || !isValidChapterPrice(Number(fastPassPrice))
                              ? "text-red-300"
                              : "text-amber-300"
                          }`}
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const cur = Number(fastPassPrice) || MIN_FAST_PASS_SPARKS;
                            const next = Math.min(
                              500,
                              Math.max(
                                MIN_FAST_PASS_SPARKS,
                                Math.ceil((cur + 1) / CHAPTER_PRICE_STEP_SPARKS) * CHAPTER_PRICE_STEP_SPARKS
                              )
                            );
                            setFastPassPrice(String(next));
                            if (chapterError) setChapterError(null);
                          }}
                          className="h-9 px-2.5 text-slate-300 hover:text-white hover:bg-white/10 font-black cursor-pointer"
                          title={`Increase by ${CHAPTER_PRICE_STEP_SPARKS}`}
                        >
                          +{CHAPTER_PRICE_STEP_SPARKS}
                        </button>
                      </div>
                      {CHAPTER_PRICE_PRESETS.map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => {
                            setFastPassPrice(String(preset));
                            if (chapterError) setChapterError(null);
                          }}
                          className={`h-9 px-2.5 rounded-lg border font-bold cursor-pointer ${
                            Number(fastPassPrice) === preset
                              ? "border-amber-400 bg-amber-500/20 text-amber-300"
                              : "border-white/10 bg-white/5 text-slate-300 hover:text-white"
                          }`}
                        >
                          {preset} ⚡
                        </button>
                      ))}
                    </div>
                    {(!fastPassPrice.trim() || !isValidChapterPrice(Number(fastPassPrice))) && (
                      <span className="block text-[11px] font-bold text-red-400 mt-1">
                        Unlock fee must be at least {MIN_FAST_PASS_SPARKS} Sparks in increments of{" "}
                        {CHAPTER_PRICE_STEP_SPARKS} (e.g. 25, 30, 35, 50).
                      </span>
                    )}
                  </div>

                  {accessMode === "SCHEDULED" && (
                    <div>
                      <span className="block text-slate-400 font-bold mb-1">
                        Free Auto-Unlock Date
                      </span>
                      <input
                        type="date"
                        value={scheduleDate}
                        min={new Date(Date.now() + 86400000).toISOString().split("T")[0]}
                        onChange={(e) => setScheduleDate(e.target.value)}
                        className="h-9 rounded-lg border border-white/15 bg-[#020617] px-3 text-white font-bold outline-none"
                      />
                    </div>
                  )}
                </div>
              )}

              {chapterError && (
                <div className="rounded-xl border border-red-500/40 bg-red-500/15 p-3 text-xs font-bold text-red-300">
                  ⚠️ {chapterError}
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-2xl border border-emerald-500/20 bg-emerald-950/15 p-4 text-xs text-slate-300 flex items-center gap-3">
              <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0" />
              <span>
                <strong>Free-to-Read Chapters:</strong> Paid / Fast Pass chapters are exclusively available for <strong>Original + Explicit (18+)</strong> stories. Readers can still voluntarily tip Sparks!
              </span>
            </div>
          )}

          {/* Action Bar */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-4 border-t border-white/10">
            <Link
              href="/my-stories"
              className="text-xs font-bold text-slate-400 hover:text-white"
            >
              Cancel and Discard
            </Link>

            <div className="flex items-center gap-3 w-full sm:w-auto">
              <button
                type="submit"
                disabled={isPublishing}
                className="flex-1 sm:flex-none h-12 px-8 rounded-xl bg-gradient-to-r from-[#6D5DFB] via-[#7C3AED] to-[#F97316] text-sm font-black text-white shadow-xl shadow-indigo-600/30 hover:opacity-95 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
              >
                <Send className="h-4 w-4" />
                {isPublishing
                  ? editingChapter
                    ? "Saving Changes..."
                    : "Publishing & Redirecting..."
                  : editingChapter
                    ? `Save Changes to Chapter ${effectiveChapterNumber}`
                    : `Publish Chapter ${effectiveChapterNumber} Now`}
              </button>
            </div>
          </div>

          </fieldset>
        </form>
        )}

        {/* Existing Chapters Management */}
        {selectedStory && selectedStory.chapters && selectedStory.chapters.length > 0 && (
          <div className="rounded-2xl border border-white/10 bg-slate-900/80 p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div>
                <h3 className="text-base font-black text-white">
                  Published Chapters in &ldquo;{selectedStory.title}&rdquo; ({selectedStory.chapters.length})
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Review or permanently delete existing chapters from this story.
                </p>
              </div>
              <Link
                href={`/story/${selectedStory.slug}`}
                className="text-xs font-bold text-indigo-400 hover:text-indigo-300 transition-colors"
              >
                View Story Page →
              </Link>
            </div>

            <div className="divide-y divide-white/5">
              {selectedStory.chapters.map((ch) => (
                <div key={ch.slug}>
                <div
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-800/30 px-2 rounded-xl transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-800 border border-white/10 text-xs font-black text-slate-300">
                      {ch.number}
                    </span>
                    <div className="truncate">
                      <span className="text-sm font-bold text-white truncate block">{ch.title}</span>
                      <span className="text-xs text-slate-400">
                        {ch.wordCount.toLocaleString()} words · Published {ch.publishedAt}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleEditExistingChapter(ch)}
                      className="text-xs font-bold text-amber-300 hover:text-white bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 px-3 py-1.5 rounded-lg transition-all flex items-center gap-1 cursor-pointer"
                      title={`Edit chapter "${ch.title}"`}
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      <span>Edit</span>
                    </button>
                    {isPlusOrElite ? (
                      <button
                        type="button"
                        onClick={() =>
                          activeRevisionChapterSlug === ch.slug
                            ? setActiveRevisionChapterSlug(null)
                            : loadChapterRevisions(ch.slug)
                        }
                        className="text-xs font-bold text-indigo-300 hover:text-white bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-500/30 px-3 py-1.5 rounded-lg transition-all flex items-center gap-1 cursor-pointer"
                      >
                        <History className="h-3.5 w-3.5" />
                        <span>Revisions</span>
                      </button>
                    ) : (
                      <Link
                        href="/premium"
                        className="text-[11px] font-bold text-amber-300/80 hover:text-amber-300 bg-amber-500/10 border border-amber-500/20 px-2.5 py-1.5 rounded-lg flex items-center gap-1"
                        title="Forge Plus / Elite feature"
                      >
                        <Lock className="h-3 w-3" /> Revisions
                      </Link>
                    )}
                    <Link
                      href={`/story/${selectedStory.slug}/${ch.slug}`}
                      className="text-xs font-bold text-slate-300 hover:text-white bg-white/5 hover:bg-white/10 border border-white/10 px-3 py-1.5 rounded-lg transition-all"
                    >
                      Read
                    </Link>
                    <button
                      type="button"
                      onClick={() => handleDeleteExistingChapter(ch.slug, ch.title)}
                      className="text-xs font-bold text-red-400 hover:text-red-300 bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 px-3 py-1.5 rounded-lg transition-all flex items-center gap-1 cursor-pointer"
                      title={`Delete chapter "${ch.title}"`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>
                {activeRevisionChapterSlug === ch.slug && isPlusOrElite && (
                  <div className="mx-2 mb-3 rounded-xl border border-indigo-500/30 bg-slate-950/90 p-4 space-y-3 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <strong className="text-indigo-300 flex items-center gap-1.5">
                        <History className="h-3.5 w-3.5" /> Draft Revision History — Ch. {ch.number}
                      </strong>
                      <button
                        type="button"
                        onClick={() => handleSaveSnapshot(ch)}
                        className="rounded-lg bg-indigo-600 hover:bg-indigo-500 px-3 py-1.5 font-bold text-white cursor-pointer"
                      >
                        + Save Snapshot
                      </button>
                    </div>
                    {revisionMsg && (
                      <div className="text-emerald-300 font-bold">{revisionMsg}</div>
                    )}
                    {revisionLoading ? (
                      <div className="text-slate-400">Loading snapshots...</div>
                    ) : revisionsList.length === 0 ? (
                      <div className="text-slate-400">
                        No snapshots yet. Click &ldquo;+ Save Snapshot&rdquo; to archive this draft version.
                      </div>
                    ) : (
                      <div className="space-y-2 max-h-56 overflow-y-auto">
                        {revisionsList.map((rev) => (
                          <div
                            key={rev.id}
                            className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-slate-900/70 px-3 py-2"
                          >
                            <div>
                              <span className="font-black text-white">v{rev.versionNumber}</span>{" "}
                              <span className="text-slate-300">— {rev.title}</span>
                              <span className="block text-[11px] text-slate-400">
                                {rev.wordCount} words · {rev.summaryNote || "Snapshot"} ·{" "}
                                {new Date(rev.createdAt).toLocaleString()}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleRestoreRevision(rev.id, ch.slug)}
                              className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/35 bg-emerald-500/15 hover:bg-emerald-500/25 px-2.5 py-1 font-bold text-emerald-300 cursor-pointer shrink-0"
                            >
                              <RotateCcw className="h-3 w-3" /> Restore
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
                </div>
              ))}
            </div>
          </div>
        )}

      </div>
    </div>
  );
}

export default function ChapterEditorPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#050B16] flex items-center justify-center text-slate-400">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-orange-500 border-t-transparent" />
        </div>
      }
    >
      <WriterAuthGate
        title="Chapter Editor Access"
        description="Sign in to your creator account to write new chapters, edit autosaved drafts, or set Fast Pass early access."
      >
        <ChapterEditorContent />
      </WriterAuthGate>
    </Suspense>
  );
}
