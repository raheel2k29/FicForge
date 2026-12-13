"use client";

import Link from "next/link";
import { useState, useEffect } from "react";
import WriterAuthGate from "@/components/WriterAuthGate";
import CreatorStudioHeader from "@/components/CreatorStudioHeader";
import { CHAPTER_PRICE_PRESETS, MIN_FAST_PASS_SPARKS } from "@/lib/commerce";
import {
  Crown,
  Lock,
  ArrowRight,
  Loader2,
  Layers,
  Users,
  Download,
  Upload,
  CheckCircle2,
  TrendingDown,
  Trash2,
  Calendar,
  Zap,
} from "lucide-react";

function StudioEliteContent() {
  const [loading, setLoading] = useState(true);
  const [tier, setTier] = useState("FREE");
  const [isElite, setIsElite] = useState(false);
  const [stories, setStories] = useState<any[]>([]);
  const [selectedStorySlug, setSelectedStorySlug] = useState("");
  const [activeTab, setActiveTab] = useState<"MASS_EDIT" | "RETENTION" | "COLLAB" | "BACKUP">("MASS_EDIT");
  const [feedback, setFeedback] = useState<string | null>(null);

  // Mass Editing & Scheduling
  const [selectedChapterIds, setSelectedChapterIds] = useState<string[]>([]);
  const [massPrice, setMassPrice] = useState("50");
  const [scheduleStart, setScheduleStart] = useState("");
  const [scheduleInterval, setScheduleInterval] = useState("3");

  // Collaboration
  const [collabEmail, setCollabEmail] = useState("");
  const [collabRole, setCollabRole] = useState<"CO_AUTHOR" | "EDITOR" | "BETA_READER">("EDITOR");
  const [collabCanPublish, setCollabCanPublish] = useState(false);

  // Backup / Restore
  const [restoreJson, setRestoreJson] = useState("");

  const loadData = async () => {
    try {
      const res = await fetch("/api/creator-tools?mode=overview", { cache: "no-store" });
      const d = await res.json();
      if (d.success) {
        setTier(d.tier || "FREE");
        setIsElite(Boolean(d.isElite));
        setStories(d.stories || []);
        if (!selectedStorySlug && d.stories?.length > 0) {
          setSelectedStorySlug(d.stories[0].slug);
        }
      }
    } catch {}
    setLoading(false);
  };

  useEffect(() => {
    loadData();
  }, []);

  const selectedStory = stories.find((s) => s.slug === selectedStorySlug) || stories[0];

  const notify = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 4000);
  };

  const callEliteAction = async (payload: Record<string, any>) => {
    const res = await fetch("/api/creator-tools", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const d = await res.json();
    if (d.success) {
      notify(d.message || "Updated successfully!");
      await loadData();
    } else {
      notify(d.message || "Action failed.");
    }
  };

  const handleDownloadBackup = async () => {
    const res = await fetch("/api/creator-tools?mode=backup", { cache: "no-store" });
    const d = await res.json();
    if (!d.success) {
      notify(d.message || "Failed to export backup.");
      return;
    }
    const blob = new Blob([JSON.stringify(d, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `ficforge_catalog_backup_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify("Full manuscript archive exported!");
  };

  const handleRestoreBackup = async () => {
    try {
      const parsed = JSON.parse(restoreJson);
      if (!Array.isArray(parsed.stories)) {
        notify("Invalid backup JSON: missing stories array.");
        return;
      }
      await callEliteAction({ action: "RESTORE_BACKUP", stories: parsed.stories });
      setRestoreJson("");
    } catch {
      notify("Invalid JSON format.");
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#050B16] flex items-center justify-center text-slate-400">
        <Loader2 className="h-8 w-8 animate-spin text-amber-400" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#050B16] text-white py-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-[1240px] mx-auto space-y-6">
        <CreatorStudioHeader currentTab="dashboard" />
        <div className="border-b border-white/10 pb-4">
          <h1 className="text-2xl sm:text-3xl font-black text-white">
            Forge Elite Command Suite
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-1">
            Multi-story management, mass chapter scheduling, reader retention funnel, collaboration &amp; catalog backup.
          </p>
        </div>

        {feedback && (
          <div className="rounded-2xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-3 text-xs font-bold text-emerald-200 flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
            <span>{feedback}</span>
          </div>
        )}

        {!isElite ? (
          <div className="rounded-3xl border border-amber-500/30 bg-slate-900/80 p-10 text-center space-y-4">
            <div className="mx-auto h-14 w-14 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400">
              <Lock className="h-7 w-7" />
            </div>
            <h2 className="text-2xl font-black text-white">Forge Elite Membership Required</h2>
            <p className="text-sm text-slate-400 max-w-lg mx-auto">
              Your current plan is <strong className="text-white">{tier}</strong>. Upgrade to{" "}
              <strong className="text-amber-300">Forge Elite ($24.99/mo)</strong> to unlock Mass Chapter Editing/Scheduling, Audience Retention Analytics, Co-Author Collaboration, and Full Manuscript Backup &amp; Recovery.
            </p>
            <Link
              href="/premium"
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 px-6 py-3 text-sm font-black text-slate-950"
            >
              <Crown className="h-4 w-4" /> Upgrade to Forge Elite <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        ) : (
          <>
            {/* Navigation & Story Picker */}
            <div className="rounded-2xl border border-white/10 bg-slate-900/70 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    { id: "MASS_EDIT", label: "Mass Edit & Schedule", icon: Layers },
                    { id: "RETENTION", label: "Reader Retention", icon: TrendingDown },
                    { id: "COLLAB", label: "Collaborators", icon: Users },
                    { id: "BACKUP", label: "Backup & Recovery", icon: Download },
                  ] as const
                ).map((t) => {
                  const Icon = t.icon;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setActiveTab(t.id)}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-black cursor-pointer transition-all ${
                        activeTab === t.id
                          ? "bg-amber-500 text-slate-950"
                          : "bg-slate-950 text-slate-300 border border-white/10 hover:text-white"
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {t.label}
                    </button>
                  );
                })}
              </div>

              {stories.length > 0 && activeTab !== "BACKUP" && (
                <select
                  value={selectedStory?.slug || ""}
                  onChange={(e) => {
                    setSelectedStorySlug(e.target.value);
                    setSelectedChapterIds([]);
                  }}
                  className="rounded-xl border border-white/15 bg-slate-950 px-3 py-2 text-xs font-bold text-white outline-none"
                >
                  {stories.map((s) => (
                    <option key={s.id} value={s.slug}>
                      {s.title} ({s.chapterCount} ch.)
                    </option>
                  ))}
                </select>
              )}
            </div>

            {/* TAB 1: MASS EDIT & SCHEDULE */}
            {activeTab === "MASS_EDIT" && selectedStory && (
              <div className="rounded-2xl border border-white/10 bg-slate-900/70 p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
                  <div>
                    <h3 className="text-base font-black text-white">
                      Multi-Chapter Batch Editor — {selectedStory.title}
                    </h3>
                    <p className="text-xs text-slate-400">
                      Select chapters to update Fast Pass prices (+5 increments), publish immediately, or stagger release dates.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const allIds = (selectedStory.chapters || []).map((c: any) => c.chapterId);
                      setSelectedChapterIds(
                        selectedChapterIds.length === allIds.length ? [] : allIds
                      );
                    }}
                    className="rounded-lg border border-white/15 bg-slate-950 px-3 py-1.5 text-xs font-bold text-indigo-300 cursor-pointer"
                  >
                    {selectedChapterIds.length === (selectedStory.chapters || []).length
                      ? "Clear Selection"
                      : "Select All Chapters"}
                  </button>
                </div>

                {/* Batch Action Controls */}
                {selectedChapterIds.length > 0 && (
                  <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 flex flex-wrap items-end gap-4 text-xs">
                    <div>
                      <span className="block font-bold text-amber-300 mb-1">
                        Set Fast Pass Price (min {MIN_FAST_PASS_SPARKS}, +5)
                      </span>
                      <div className="flex items-center gap-1.5">
                        <select
                          value={massPrice}
                          onChange={(e) => setMassPrice(e.target.value)}
                          className="rounded-lg border border-white/15 bg-slate-950 px-2.5 py-1.5 font-bold text-white"
                        >
                          {CHAPTER_PRICE_PRESETS.map((p) => (
                            <option key={p} value={p}>
                              {p} Sparks
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() =>
                            callEliteAction({
                              action: "MASS_UPDATE_CHAPTERS",
                              storyId: selectedStory.id,
                              chapterIds: selectedChapterIds,
                              operation: "SET_FAST_PASS_PRICE",
                              fastPassPriceSparks: Number(massPrice),
                            })
                          }
                          className="rounded-lg bg-amber-500 hover:bg-amber-400 px-3 py-1.5 font-black text-slate-950 cursor-pointer inline-flex items-center gap-1"
                        >
                          <Zap className="h-3.5 w-3.5" /> Apply Price
                        </button>
                      </div>
                    </div>

                    <div>
                      <span className="block font-bold text-indigo-300 mb-1">
                        Stagger Schedule (Start + Interval Days)
                      </span>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="date"
                          value={scheduleStart}
                          onChange={(e) => setScheduleStart(e.target.value)}
                          className="rounded-lg border border-white/15 bg-slate-950 px-2 py-1.5 text-white"
                        />
                        <input
                          type="number"
                          min={1}
                          max={30}
                          value={scheduleInterval}
                          onChange={(e) => setScheduleInterval(e.target.value)}
                          className="w-14 rounded-lg border border-white/15 bg-slate-950 px-2 py-1.5 text-white text-center"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            callEliteAction({
                              action: "MASS_UPDATE_CHAPTERS",
                              storyId: selectedStory.id,
                              chapterIds: selectedChapterIds,
                              operation: "SCHEDULE_RELEASE",
                              startDate: scheduleStart,
                              intervalDays: Number(scheduleInterval),
                            })
                          }
                          className="rounded-lg bg-indigo-600 hover:bg-indigo-500 px-3 py-1.5 font-black text-white cursor-pointer inline-flex items-center gap-1"
                        >
                          <Calendar className="h-3.5 w-3.5" /> Schedule
                        </button>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        callEliteAction({
                          action: "MASS_UPDATE_CHAPTERS",
                          storyId: selectedStory.id,
                          chapterIds: selectedChapterIds,
                          operation: "PUBLISH_NOW",
                        })
                      }
                      className="rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3 py-1.5 font-black text-white cursor-pointer"
                    >
                      Publish Selected Free Now
                    </button>
                  </div>
                )}

                <div className="divide-y divide-white/5">
                  {(selectedStory.chapters || []).map((ch: any) => {
                    const checked = selectedChapterIds.includes(ch.chapterId);
                    return (
                      <label
                        key={ch.chapterId}
                        className="py-3 flex items-center justify-between gap-4 hover:bg-white/5 px-2 rounded-xl cursor-pointer text-xs"
                      >
                        <span className="flex items-center gap-3">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setSelectedChapterIds((prev) =>
                                checked
                                  ? prev.filter((id) => id !== ch.chapterId)
                                  : [...prev, ch.chapterId]
                              )
                            }
                            className="accent-amber-500"
                          />
                          <strong className="text-white">
                            Ch. {ch.chapterNumber}: {ch.title}
                          </strong>
                        </span>
                        <span className="text-slate-400">
                          {ch.isPublished
                            ? "Published Free"
                            : ch.isFastPass
                            ? `Fast Pass (${ch.fastPassPriceSparks} ⚡)`
                            : "Scheduled"}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            {/* TAB 2: READER RETENTION */}
            {activeTab === "RETENTION" && selectedStory && (
              <div className="rounded-2xl border border-white/10 bg-slate-900/70 p-6 space-y-4">
                <div>
                  <h3 className="text-base font-black text-white">
                    Audience &amp; Reader Retention Funnel — {selectedStory.title}
                  </h3>
                  <p className="text-xs text-slate-400">
                    Tracked Readers: <strong className="text-white">{selectedStory.trackedReaders}</strong> · Overall Completion Rate:{" "}
                    <strong className="text-emerald-400">{selectedStory.completionRate}%</strong>
                  </p>
                </div>

                <div className="space-y-3">
                  {(selectedStory.chapters || []).map((ch: any) => (
                    <div key={ch.chapterId} className="space-y-1 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-white">
                          Ch. {ch.chapterNumber}: {ch.title}
                        </span>
                        <span className="text-slate-300 font-mono">
                          {ch.reachedReaders} readers ({ch.retentionPct}%)
                        </span>
                      </div>
                      <div className="h-2.5 w-full rounded-full bg-slate-950 overflow-hidden border border-white/10">
                        <div
                          className="h-full bg-gradient-to-r from-indigo-500 to-amber-500 rounded-full transition-all"
                          style={{ width: `${ch.retentionPct}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* TAB 3: COLLABORATIVE WRITING */}
            {activeTab === "COLLAB" && selectedStory && (
              <div className="rounded-2xl border border-white/10 bg-slate-900/70 p-6 space-y-5">
                <div>
                  <h3 className="text-base font-black text-white">
                    Collaborative Writing Team — {selectedStory.title}
                  </h3>
                  <p className="text-xs text-slate-400">
                    Invite co-authors, editors, or beta readers with granular chapter permissions.
                  </p>
                </div>

                <div className="flex flex-wrap items-end gap-3 text-xs bg-slate-950/70 p-4 rounded-xl border border-white/10">
                  <div className="flex-1 min-w-[200px]">
                    <span className="block text-slate-400 font-bold mb-1">Collaborator Email</span>
                    <input
                      type="email"
                      placeholder="editor@ficforge.org"
                      value={collabEmail}
                      onChange={(e) => setCollabEmail(e.target.value)}
                      className="w-full rounded-lg border border-white/15 bg-slate-900 px-3 py-2 text-white outline-none"
                    />
                  </div>
                  <div>
                    <span className="block text-slate-400 font-bold mb-1">Role</span>
                    <select
                      value={collabRole}
                      onChange={(e) => setCollabRole(e.target.value as any)}
                      className="rounded-lg border border-white/15 bg-slate-900 px-3 py-2 text-white"
                    >
                      <option value="CO_AUTHOR">Co-Author</option>
                      <option value="EDITOR">Editor</option>
                      <option value="BETA_READER">Beta Reader</option>
                    </select>
                  </div>
                  <label className="flex items-center gap-2 py-2 px-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={collabCanPublish}
                      onChange={(e) => setCollabCanPublish(e.target.checked)}
                    />
                    <span className="text-slate-300 font-bold">Can Publish</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      callEliteAction({
                        action: "INVITE_COLLABORATOR",
                        storyId: selectedStory.id,
                        email: collabEmail,
                        role: collabRole,
                        canEditChapters: collabRole !== "BETA_READER",
                        canPublish: collabCanPublish,
                      });
                      setCollabEmail("");
                    }}
                    className="rounded-lg bg-amber-500 hover:bg-amber-400 px-4 py-2 font-black text-slate-950 cursor-pointer"
                  >
                    + Invite Member
                  </button>
                </div>

                <div className="divide-y divide-white/5 text-xs">
                  {(selectedStory.collaborators || []).length === 0 ? (
                    <div className="text-slate-400 py-4">No collaborators invited on this story yet.</div>
                  ) : (
                    selectedStory.collaborators.map((c: any) => (
                      <div key={c.id} className="py-3 flex items-center justify-between gap-4">
                        <div>
                          <strong className="text-white">{c.email}</strong>
                          <span className="ml-2 rounded-full bg-indigo-500/20 text-indigo-300 px-2 py-0.5 text-[10px] font-bold">
                            {c.role}
                          </span>
                          <span className="ml-2 text-slate-400">({c.status})</span>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            callEliteAction({ action: "REMOVE_COLLABORATOR", collaboratorId: c.id })
                          }
                          className="text-rose-400 hover:text-rose-300 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" /> Remove
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {/* TAB 4: BACKUP & RECOVERY */}
            {activeTab === "BACKUP" && (
              <div className="rounded-2xl border border-white/10 bg-slate-900/70 p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-4">
                  <div>
                    <h3 className="text-base font-black text-white">
                      Full Catalog Manuscript Backup &amp; Recovery
                    </h3>
                    <p className="text-xs text-slate-400">
                      Download a complete JSON archive of all your stories and chapters, or paste an archive to restore chapter manuscripts.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleDownloadBackup}
                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-4 py-2.5 text-xs font-black text-white cursor-pointer shrink-0"
                  >
                    <Download className="h-4 w-4" /> Export Full Archive (.json)
                  </button>
                </div>

                <div className="space-y-2 text-xs">
                  <label className="block font-bold text-slate-300">
                    Restore Chapters from JSON Archive
                  </label>
                  <textarea
                    rows={6}
                    value={restoreJson}
                    onChange={(e) => setRestoreJson(e.target.value)}
                    placeholder='Paste exported JSON archive here ({ "stories": [...] })...'
                    className="w-full rounded-xl border border-white/15 bg-slate-950 p-3 font-mono text-xs text-slate-200 outline-none"
                  />
                  <button
                    type="button"
                    disabled={!restoreJson.trim()}
                    onClick={handleRestoreBackup}
                    className="inline-flex items-center gap-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-40 px-4 py-2 font-black text-slate-950 cursor-pointer"
                  >
                    <Upload className="h-4 w-4" /> Restore Manuscript Archive
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export default function StudioElitePage() {
  return (
    <WriterAuthGate
      title="Forge Elite Command Suite"
      description="Sign in to access Forge Elite multi-story management, retention analytics, collaboration, and manuscript backups."
    >
      <StudioEliteContent />
    </WriterAuthGate>
  );
}
