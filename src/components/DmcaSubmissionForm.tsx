"use client";

import { useState } from "react";
import { CheckCircle2, FileText, Send, ShieldAlert } from "lucide-react";

export default function DmcaSubmissionForm() {
  const [noticeType, setNoticeType] = useState<"DMCA_TAKEDOWN" | "DMCA_COUNTER_NOTICE">("DMCA_TAKEDOWN");
  const [claimantName, setClaimantName] = useState("");
  const [claimantEmail, setClaimantEmail] = useState("");
  const [allegedInfringingUrls, setAllegedInfringingUrls] = useState("");
  const [originalWorkUrl, setOriginalWorkUrl] = useState("");
  const [description, setDescription] = useState("");
  const [digitalSignature, setDigitalSignature] = useState("");
  const [goodFaithAccepted, setGoodFaithAccepted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedTicketId, setSubmittedTicketId] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!goodFaithAccepted) {
      setError("Please confirm the good-faith statement under penalty of perjury.");
      return;
    }
    if (!claimantName.trim() || !claimantEmail.trim() || !allegedInfringingUrls.trim() || !description.trim() || !digitalSignature.trim()) {
      setError("All required fields including URLs and electronic signature must be completed.");
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reason: noticeType,
          claimantName: claimantName.trim(),
          claimantEmail: claimantEmail.trim(),
          allegedInfringingUrls: allegedInfringingUrls.trim(),
          originalWorkUrl: originalWorkUrl.trim() || undefined,
          description: description.trim(),
          digitalSignature: digitalSignature.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setError(data.message || "Failed to submit DMCA notice.");
      } else {
        setSubmittedTicketId(data.ticketId || "LOGGED");
        setClaimantName("");
        setClaimantEmail("");
        setAllegedInfringingUrls("");
        setOriginalWorkUrl("");
        setDescription("");
        setDigitalSignature("");
        setGoodFaithAccepted(false);
      }
    } catch {
      setError("Network error submitting DMCA notice. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      id="dmca-form"
      className="rounded-2xl border border-orange-500/30 bg-slate-900/90 p-6 sm:p-8 space-y-6 shadow-2xl"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-4">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-orange-400">
            <FileText className="h-3.5 w-3.5" /> Direct DMCA Portal
          </span>
          <h2 className="text-xl font-black text-white mt-1">
            Submit a DMCA Takedown or Counter Notice
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Submissions are logged directly in our DMCA Clearinghouse and dispatched to{" "}
            <span className="text-orange-300 font-semibold">moderation@ficforge.org</span>.
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-white/10 bg-slate-950 p-1 shrink-0">
          <button
            type="button"
            onClick={() => setNoticeType("DMCA_TAKEDOWN")}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              noticeType === "DMCA_TAKEDOWN"
                ? "bg-orange-500 text-slate-950"
                : "text-slate-400 hover:text-white"
            }`}
          >
            Takedown Notice
          </button>
          <button
            type="button"
            onClick={() => setNoticeType("DMCA_COUNTER_NOTICE")}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              noticeType === "DMCA_COUNTER_NOTICE"
                ? "bg-indigo-500 text-white"
                : "text-slate-400 hover:text-white"
            }`}
          >
            Counter Notice
          </button>
        </div>
      </div>

      {submittedTicketId ? (
        <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-6 text-center space-y-3">
          <CheckCircle2 className="h-8 w-8 text-emerald-400 mx-auto" />
          <h3 className="text-lg font-black text-white">DMCA Notice Submitted</h3>
          <p className="text-xs text-slate-300">
            Your notice has been logged under Reference{" "}
            <span className="font-mono font-bold text-emerald-300">
              #{submittedTicketId.slice(-6).toUpperCase()}
            </span>{" "}
            and routed to <strong className="text-white">moderation@ficforge.org</strong> for review.
          </p>
          <button
            type="button"
            onClick={() => setSubmittedTicketId(null)}
            className="mt-2 inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 cursor-pointer"
          >
            Submit Another Notice
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs font-bold text-rose-300 flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-1.5">
                Full Legal Name *
              </label>
              <input
                type="text"
                required
                value={claimantName}
                onChange={(e) => setClaimantName(e.target.value)}
                placeholder="Your full legal name"
                className="w-full rounded-xl border border-white/10 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-orange-500 outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-1.5">
                Contact Email Address *
              </label>
              <input
                type="email"
                required
                value={claimantEmail}
                onChange={(e) => setClaimantEmail(e.target.value)}
                placeholder="you@domain.com"
                className="w-full rounded-xl border border-white/10 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-orange-500 outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-1.5">
                {noticeType === "DMCA_TAKEDOWN"
                  ? "FicForge Infringing URL(s) *"
                  : "Removed / Disabled FicForge URL(s) *"}
              </label>
              <input
                type="text"
                required
                value={allegedInfringingUrls}
                onChange={(e) => setAllegedInfringingUrls(e.target.value)}
                placeholder="https://ficforge.org/story/..."
                className="w-full rounded-xl border border-white/10 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-orange-500 outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-1.5">
                {noticeType === "DMCA_TAKEDOWN"
                  ? "Original Copyrighted Work URL (Optional)"
                  : "FicForge Username (Optional)"}
              </label>
              <input
                type="text"
                value={originalWorkUrl}
                onChange={(e) => setOriginalWorkUrl(e.target.value)}
                placeholder={noticeType === "DMCA_TAKEDOWN" ? "https://..." : "@username"}
                className="w-full rounded-xl border border-white/10 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-orange-500 outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-1.5">
              {noticeType === "DMCA_TAKEDOWN"
                ? "Copyrighted Work Description & Infringement Details *"
                : "Reason for Mistake / Misidentification & Contact Details *"}
            </label>
            <textarea
              required
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Include mailing address, telephone number, and clear identification of the material..."
              className="w-full rounded-xl border border-white/10 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-orange-500 outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-300 uppercase tracking-wider mb-1.5">
              Electronic Signature (Type Full Legal Name) *
            </label>
            <input
              type="text"
              required
              value={digitalSignature}
              onChange={(e) => setDigitalSignature(e.target.value)}
              placeholder="/s/ Full Legal Name"
              className="w-full rounded-xl border border-white/10 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-orange-500 outline-none font-mono"
            />
          </div>

          <label className="flex items-start gap-2.5 text-xs text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={goodFaithAccepted}
              onChange={(e) => setGoodFaithAccepted(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-white/20 bg-slate-950 text-orange-500"
            />
            <span>
              {noticeType === "DMCA_TAKEDOWN"
                ? "Under penalty of perjury, I have a good faith belief that the use is unauthorized, the information is accurate, and I am authorized to act on behalf of the copyright owner."
                : "Under penalty of perjury, I have a good faith belief that the material was removed or disabled due to mistake or misidentification, and I consent to Federal District Court jurisdiction as described above."}
            </span>
          </label>

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#F97316] to-[#EA580C] px-6 py-3 text-sm font-black text-white shadow-lg hover:opacity-95 transition-all cursor-pointer disabled:opacity-60"
          >
            <Send className="h-4 w-4" />
            <span>{submitting ? "Submitting Notice..." : "Submit DMCA Notice"}</span>
          </button>
        </form>
      )}
    </section>
  );
}
