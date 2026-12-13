"use client";

import Link from "next/link";
import { useState, useEffect } from "react";
import WriterAuthGate from "@/components/WriterAuthGate";
import CreatorStudioHeader from "@/components/CreatorStudioHeader";
import {
  TrendingUp,
  Download,
  Printer,
  Crown,
  Lock,
  Eye,
  Bookmark,
  Heart,
  Zap,
  ArrowRight,
  Loader2,
  BarChart3,
} from "lucide-react";

function AnalyticsProContent() {
  const [loading, setLoading] = useState(true);
  const [tier, setTier] = useState("FREE");
  const [isPlusOrElite, setIsPlusOrElite] = useState(false);
  const [stories, setStories] = useState<any[]>([]);
  const [selectedStorySlug, setSelectedStorySlug] = useState<string>("");

  useEffect(() => {
    fetch("/api/creator-tools?mode=overview", { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        if (d.success) {
          setTier(d.tier || "FREE");
          setIsPlusOrElite(Boolean(d.isPlusOrElite));
          setStories(d.stories || []);
          if (d.stories?.length > 0) setSelectedStorySlug(d.stories[0].slug);
        }
      })
      .finally(() => setLoading(false));
  }, []);

  const selectedStory = stories.find((s) => s.slug === selectedStorySlug) || stories[0];

  const handleExportCsv = () => {
    if (!selectedStory) return;
    const rows = [
      ["Chapter #", "Title", "Words", "Status", "Fast Pass (Sparks)", "Unlocks", "Comments", "Revisions"],
      ...(selectedStory.chapters || []).map((ch: any) => [
        ch.chapterNumber,
        `"${String(ch.title || "").replace(/"/g, '""')}"`,
        ch.wordCount,
        ch.isPublished ? "Published" : ch.isFastPass ? "Fast Pass" : "Scheduled",
        ch.fastPassPriceSparks || 0,
        ch.unlockCount || 0,
        ch.commentCount || 0,
        ch.revisionCount || 0,
      ]),
    ];
    const csvContent = rows.map((r) => r.join(",")).join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${selectedStory.slug}_performance_report.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#050B16] flex items-center justify-center text-slate-400">
        <Loader2 className="h-8 w-8 animate-spin text-indigo-400" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#050B16] text-white py-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-[1240px] mx-auto space-y-6">
        <CreatorStudioHeader currentTab="dashboard" />
        <div className="border-b border-white/10 pb-4">
          <h1 className="text-2xl sm:text-3xl font-black text-white">
            Advanced Story Analytics &amp; Reports
          </h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-1">
            Forge Plus &amp; Forge Elite performance telemetry, chapter monetization insights, and CSV/PDF exports.
          </p>
        </div>

        {!isPlusOrElite ? (
          <div className="rounded-3xl border border-amber-500/30 bg-slate-900/80 p-10 text-center space-y-4">
            <div className="mx-auto h-14 w-14 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400">
              <Lock className="h-7 w-7" />
            </div>
            <h2 className="text-2xl font-black text-white">Forge Plus or Forge Elite Required</h2>
            <p className="text-sm text-slate-400 max-w-lg mx-auto">
              Your current plan is <strong className="text-white">{tier}</strong>. Upgrade to Forge Plus ($16.99/mo) or Forge Elite ($24.99/mo) to unlock Advanced Story Performance Analytics and Downloadable CSV/PDF Reports.
            </p>
            <Link
              href="/premium"
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#6D5DFB] to-[#7C3AED] px-6 py-3 text-sm font-black text-white"
            >
              <Crown className="h-4 w-4 text-amber-300" /> Upgrade Plan <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        ) : stories.length === 0 ? (
          <div className="rounded-3xl border border-white/10 bg-slate-900/50 p-10 text-center text-slate-400 text-sm">
            Publish a story in Creator Studio to view performance analytics and downloadable reports.
          </div>
        ) : (
          <>
            {/* Story Selector & Export Actions */}
            <div className="rounded-2xl border border-white/10 bg-slate-900/70 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <BarChart3 className="h-5 w-5 text-indigo-400" />
                <select
                  value={selectedStory?.slug || ""}
                  onChange={(e) => setSelectedStorySlug(e.target.value)}
                  className="rounded-xl border border-white/15 bg-slate-950 px-3 py-2 text-sm font-bold text-white outline-none"
                >
                  {stories.map((s) => (
                    <option key={s.id} value={s.slug}>
                      {s.title} ({s.chapterCount} ch.)
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-2 print:hidden">
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/35 bg-emerald-500/15 hover:bg-emerald-500/25 px-4 py-2 text-xs font-black text-emerald-300 cursor-pointer"
                >
                  <Download className="h-3.5 w-3.5" /> Export CSV Report
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-500/35 bg-indigo-500/15 hover:bg-indigo-500/25 px-4 py-2 text-xs font-black text-indigo-200 cursor-pointer"
                >
                  <Printer className="h-3.5 w-3.5" /> Print / Save PDF
                </button>
              </div>
            </div>

            {/* KPI Cards */}
            {selectedStory && (
              <>
                <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
                  <div className="rounded-2xl border border-white/10 bg-slate-900/70 p-4">
                    <div className="text-[11px] font-bold text-slate-400 flex items-center gap-1.5">
                      <Eye className="h-3.5 w-3.5 text-sky-400" /> Total Views
                    </div>
                    <div className="text-2xl font-black text-white mt-1">
                      {selectedStory.views.toLocaleString()}
                    </div>
                  </div>
                  <div className="rounded-2xl border border-white/10 bg-slate-900/70 p-4">
                    <div className="text-[11px] font-bold text-slate-400 flex items-center gap-1.5">
                      <Bookmark className="h-3.5 w-3.5 text-indigo-400" /> Bookmarks
                    </div>
                    <div className="text-2xl font-black text-white mt-1">
                      {selectedStory.bookmarks.toLocaleString()}
                    </div>
                  </div>
                  <div className="rounded-2xl border border-white/10 bg-slate-900/70 p-4">
                    <div className="text-[11px] font-bold text-slate-400 flex items-center gap-1.5">
                      <Heart className="h-3.5 w-3.5 text-rose-400" /> Likes
                    </div>
                    <div className="text-2xl font-black text-white mt-1">
                      {selectedStory.likes.toLocaleString()}
                    </div>
                  </div>
                  <div className="rounded-2xl border border-white/10 bg-slate-900/70 p-4">
                    <div className="text-[11px] font-bold text-slate-400 flex items-center gap-1.5">
                      <Zap className="h-3.5 w-3.5 text-amber-400" /> Fast Pass Unlocks
                    </div>
                    <div className="text-2xl font-black text-amber-300 mt-1">
                      {selectedStory.totalUnlocks}
                    </div>
                  </div>
                  <div className="rounded-2xl border border-emerald-500/30 bg-slate-900/70 p-4">
                    <div className="text-[11px] font-bold text-emerald-300 flex items-center gap-1.5">
                      <TrendingUp className="h-3.5 w-3.5" /> Creator Revenue (82%)
                    </div>
                    <div className="text-2xl font-black text-emerald-400 mt-1">
                      ${Number(selectedStory.totalUnlockUsd || 0).toFixed(3)}
                    </div>
                  </div>
                </div>

                {/* Chapter-by-Chapter Table */}
                <div className="rounded-2xl border border-white/10 bg-slate-900/70 overflow-hidden">
                  <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
                    <h3 className="text-sm font-black text-white">
                      Chapter Performance Breakdown — {selectedStory.title}
                    </h3>
                    <span className="text-xs text-slate-400">
                      Completion Rate: <strong className="text-white">{selectedStory.completionRate}%</strong>
                    </span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-950/60 text-slate-400 uppercase text-[10px]">
                        <tr>
                          <th className="py-3 px-4">Ch #</th>
                          <th className="py-3 px-4">Title</th>
                          <th className="py-3 px-4">Words</th>
                          <th className="py-3 px-4">Status</th>
                          <th className="py-3 px-4">Fast Pass</th>
                          <th className="py-3 px-4">Unlocks</th>
                          <th className="py-3 px-4">Comments</th>
                          <th className="py-3 px-4">Revisions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-white/5">
                        {(selectedStory.chapters || []).map((ch: any) => (
                          <tr key={ch.chapterId} className="hover:bg-white/5">
                            <td className="py-3 px-4 font-black text-slate-300">{ch.chapterNumber}</td>
                            <td className="py-3 px-4 font-bold text-white">{ch.title}</td>
                            <td className="py-3 px-4 text-slate-300">{ch.wordCount.toLocaleString()}</td>
                            <td className="py-3 px-4">
                              {ch.isPublished ? (
                                <span className="rounded-full bg-emerald-500/15 text-emerald-300 px-2 py-0.5 text-[10px] font-bold">
                                  Published
                                </span>
                              ) : ch.isFastPass ? (
                                <span className="rounded-full bg-amber-500/15 text-amber-300 px-2 py-0.5 text-[10px] font-bold">
                                  Fast Pass
                                </span>
                              ) : (
                                <span className="rounded-full bg-indigo-500/15 text-indigo-300 px-2 py-0.5 text-[10px] font-bold">
                                  Scheduled
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-4 text-amber-300 font-bold">
                              {ch.isFastPass ? `${ch.fastPassPriceSparks} ⚡` : "Free"}
                            </td>
                            <td className="py-3 px-4 font-bold text-white">{ch.unlockCount}</td>
                            <td className="py-3 px-4 text-slate-300">{ch.commentCount}</td>
                            <td className="py-3 px-4 text-indigo-300">{ch.revisionCount}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export default function AnalyticsProPage() {
  return (
    <WriterAuthGate
      title="Creator Analytics Pro"
      description="Sign in to view Forge Plus & Forge Elite story performance analytics and export reports."
    >
      <AnalyticsProContent />
    </WriterAuthGate>
  );
}
