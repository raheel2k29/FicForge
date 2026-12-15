"use client";

import Link from "next/link";
import { useState, useEffect } from "react";
import { getCurrentUser, UserSession } from "@/lib/authStore";
import {
  LifeBuoy,
  Send,
  MessageSquare,
  CheckCircle2,
  AlertCircle,
  Clock,
  HelpCircle,
  Shield,
  Sparkles,
  DollarSign,
  FileText,
  Scale,
  Loader2,
} from "lucide-react";

interface TicketMessage {
  id: string;
  senderName: string;
  senderRole: string;
  isStaff: boolean;
  body: string;
  createdAt: string;
}

interface SupportTicketItem {
  id: string;
  ticketNumber: string;
  requesterName: string;
  requesterEmail: string;
  category: string;
  priority: string;
  subject: string;
  status: "OPEN" | "IN_PROGRESS" | "RESOLVED" | "CLOSED";
  assignedStaffName?: string | null;
  messages: TicketMessage[];
  createdAt: string;
  updatedAt: string;
}

const CATEGORIES = [
  { value: "GENERAL", label: "General Support" },
  { value: "ACCOUNT", label: "Account & Login" },
  { value: "BILLING_SPARKS", label: "Sparks & Billing" },
  { value: "CREATOR_PAYOUTS", label: "Creator Payouts & Vault" },
  { value: "BUG_REPORT", label: "Bug Report / Technical Issue" },
  { value: "CONTENT_SAFETY", label: "Content Safety / Report" },
];

export default function SupportPage() {
  const [currentUser, setCurrentUser] = useState<UserSession | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [category, setCategory] = useState("GENERAL");
  const [priority, setPriority] = useState("NORMAL");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);

  const [tickets, setTickets] = useState<SupportTicketItem[]>([]);
  const [loadingTickets, setLoadingTickets] = useState(false);
  const [activeTicketId, setActiveTicketId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState("");
  const [replying, setReplying] = useState(false);

  const fetchMyTickets = async () => {
    setLoadingTickets(true);
    try {
      const res = await fetch("/api/support-tickets?scope=user", { cache: "no-store" });
      const data = await res.json();
      if (data.success && Array.isArray(data.tickets)) {
        setTickets(data.tickets);
        if (!activeTicketId && data.tickets.length > 0) {
          setActiveTicketId(data.tickets[0].id);
        }
      }
    } catch {}
    setLoadingTickets(false);
  };

  useEffect(() => {
    const u = getCurrentUser();
    setCurrentUser(u);
    if (u) {
      setName(u.name || u.username || "");
      setEmail(u.email || "");
      fetchMyTickets();
    }
  }, []);

  const handleSubmitTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/support-tickets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "CREATE_TICKET",
          name,
          email,
          category,
          priority,
          subject,
          message,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setFeedback({ type: "success", message: data.message });
        setSubject("");
        setMessage("");
        if (data.ticket) {
          setTickets((prev) => [data.ticket, ...prev]);
          setActiveTicketId(data.ticket.id);
        }
      } else {
        setFeedback({ type: "error", message: data.message || "Failed to submit ticket." });
      }
    } catch {
      setFeedback({ type: "error", message: "Network error submitting support ticket." });
    } finally {
      setSubmitting(false);
    }
  };

  const handleReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTicketId || !replyText.trim()) return;
    setReplying(true);
    try {
      const res = await fetch("/api/support-tickets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "REPLY_TICKET",
          ticketId: activeTicketId,
          message: replyText.trim(),
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setReplyText("");
        await fetchMyTickets();
      } else {
        setFeedback({ type: "error", message: data.message || "Failed to send reply." });
      }
    } catch {
      setFeedback({ type: "error", message: "Network error sending reply." });
    } finally {
      setReplying(false);
    }
  };

  const activeTicket = tickets.find((t) => t.id === activeTicketId) || tickets[0];

  const statusBadge = (status: string) => {
    switch (status) {
      case "OPEN":
        return "bg-amber-500/20 text-amber-300 border-amber-500/35";
      case "IN_PROGRESS":
        return "bg-indigo-500/20 text-indigo-300 border-indigo-500/35";
      case "RESOLVED":
        return "bg-emerald-500/20 text-emerald-300 border-emerald-500/35";
      default:
        return "bg-slate-700/40 text-slate-300 border-white/15";
    }
  };

  return (
    <div className="min-h-screen bg-[#050B16] text-white py-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-[1200px] mx-auto space-y-10">
        {/* Hero */}
        <div className="space-y-3 border-b border-white/10 pb-6">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-orange-500/30 bg-orange-500/10 px-3.5 py-1 text-xs font-black uppercase tracking-wider text-[#F97316]">
            <LifeBuoy className="h-3.5 w-3.5" /> FicForge Support &amp; Helpdesk
          </span>
          <h1 className="text-3xl sm:text-5xl font-black tracking-tight text-white">
            Contact Support
          </h1>
          <p className="text-sm sm:text-base text-slate-300 max-w-2xl">
            Submit a support ticket directly to our Admin &amp; Moderation team for account help, Sparks/billing, creator payouts, bug reports, or safety queries.
          </p>
        </div>

        {feedback && (
          <div
            className={`rounded-2xl border p-4 text-xs font-bold flex items-center gap-3 ${
              feedback.type === "success"
                ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-200"
                : "border-rose-500/40 bg-rose-500/15 text-rose-200"
            }`}
          >
            {feedback.type === "success" ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 text-rose-400 shrink-0" />
            )}
            <span>{feedback.message}</span>
          </div>
        )}

        {/* Main 2-Column Support Ticket Desk */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Submit New Ticket */}
          <form
            onSubmit={handleSubmitTicket}
            className="lg:col-span-5 rounded-3xl border border-white/10 bg-slate-900/80 p-6 space-y-4 shadow-xl"
          >
            <h2 className="text-lg font-black text-white flex items-center gap-2">
              <Send className="h-4 w-4 text-[#F97316]" /> Open a Support Ticket
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-bold text-slate-400 mb-1">Your Name</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Display name or username"
                  className="w-full rounded-xl border border-white/15 bg-slate-950 px-3 py-2 text-white outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-400 mb-1">Email Address</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-xl border border-white/15 bg-slate-950 px-3 py-2 text-white outline-none focus:border-indigo-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-bold text-slate-400 mb-1">Category</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-slate-950 px-3 py-2 text-white outline-none"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-400 mb-1">Priority</label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value)}
                  className="w-full rounded-xl border border-white/15 bg-slate-950 px-3 py-2 text-white outline-none"
                >
                  <option value="LOW">Low</option>
                  <option value="NORMAL">Normal</option>
                  <option value="HIGH">High</option>
                  <option value="URGENT">Urgent (Billing / Safety)</option>
                </select>
              </div>
            </div>

            <div className="text-xs">
              <label className="block font-bold text-slate-400 mb-1">Subject</label>
              <input
                type="text"
                required
                maxLength={140}
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Brief summary of your query..."
                className="w-full rounded-xl border border-white/15 bg-slate-950 px-3 py-2 text-white outline-none focus:border-indigo-500"
              />
            </div>

            <div className="text-xs">
              <label className="block font-bold text-slate-400 mb-1">Message Details</label>
              <textarea
                required
                rows={5}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Describe your issue, story slug, transaction ID, or question..."
                className="w-full rounded-xl border border-white/15 bg-slate-950 p-3 text-white outline-none focus:border-indigo-500"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-gradient-to-r from-[#6D5DFB] to-[#F97316] py-3 text-xs font-black text-white shadow-lg hover:opacity-95 disabled:opacity-50 cursor-pointer flex items-center justify-center gap-2"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> Submitting Ticket...
                </>
              ) : (
                <>
                  <Send className="h-4 w-4" /> Submit Support Ticket
                </>
              )}
            </button>
          </form>

          {/* Right: My Support Tickets & Conversation Thread */}
          <div className="lg:col-span-7 rounded-3xl border border-white/10 bg-slate-900/80 p-6 space-y-5 shadow-xl">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h2 className="text-lg font-black text-white flex items-center gap-2">
                <MessageSquare className="h-4 w-4 text-indigo-400" /> My Support Tickets
              </h2>
              {currentUser && (
                <span className="text-xs text-slate-400 font-mono">
                  {tickets.length} ticket(s)
                </span>
              )}
            </div>

            {!currentUser ? (
              <div className="rounded-2xl border border-white/10 bg-slate-950/60 p-6 text-center space-y-3">
                <p className="text-xs text-slate-300">
                  Sign in to view your live ticket history and chat directly with FicForge Admins &amp; Moderators.
                </p>
                <Link
                  href="/login?redirect=/support"
                  className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 px-4 py-2 text-xs font-black text-white"
                >
                  Sign In to Track Tickets
                </Link>
              </div>
            ) : loadingTickets ? (
              <div className="py-10 flex items-center justify-center text-slate-400 text-xs gap-2">
                <Loader2 className="h-4 w-4 animate-spin" /> Loading your tickets...
              </div>
            ) : tickets.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400">
                You haven&apos;t submitted any support tickets yet. Use the form on the left if you need help!
              </div>
            ) : (
              <div className="space-y-4">
                {/* Ticket Tabs */}
                <div className="flex flex-wrap gap-2">
                  {tickets.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setActiveTicketId(t.id)}
                      className={`rounded-xl border px-3 py-2 text-left text-xs transition-all cursor-pointer ${
                        activeTicket?.id === t.id
                          ? "border-indigo-400 bg-indigo-500/15 text-white"
                          : "border-white/10 bg-slate-950/60 text-slate-300 hover:border-white/25"
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-black text-[11px] text-[#F97316]">
                          #{t.ticketNumber}
                        </span>
                        <span className={`rounded-full border px-2 py-0.5 text-[9px] font-black ${statusBadge(t.status)}`}>
                          {t.status}
                        </span>
                      </div>
                      <span className="block font-bold truncate max-w-[200px] mt-0.5">{t.subject}</span>
                    </button>
                  ))}
                </div>

                {/* Active Conversation */}
                {activeTicket && (
                  <div className="rounded-2xl border border-white/10 bg-slate-950/70 p-4 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3 text-xs">
                      <div>
                        <strong className="text-sm text-white block">{activeTicket.subject}</strong>
                        <span className="text-[11px] text-slate-400">
                          {activeTicket.category} · Priority: {activeTicket.priority}
                          {activeTicket.assignedStaffName ? ` · Staff: @${activeTicket.assignedStaffName}` : ""}
                        </span>
                      </div>
                      <span className={`rounded-full border px-2.5 py-0.5 text-[10px] font-black ${statusBadge(activeTicket.status)}`}>
                        {activeTicket.status}
                      </span>
                    </div>

                    <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
                      {activeTicket.messages.map((m) => (
                        <div
                          key={m.id}
                          className={`rounded-xl border p-3 text-xs space-y-1 ${
                            m.isStaff
                              ? "border-indigo-500/35 bg-indigo-950/30"
                              : "border-white/10 bg-slate-900/80"
                          }`}
                        >
                          <div className="flex items-center justify-between text-[10px]">
                            <span className="font-black text-white">
                              {m.senderName}{" "}
                              {m.isStaff && (
                                <span className="ml-1 rounded bg-indigo-500/30 px-1.5 py-0.5 text-indigo-200">
                                  STAFF ({m.senderRole})
                                </span>
                              )}
                            </span>
                            <span className="text-slate-400">
                              {new Date(m.createdAt).toLocaleString()}
                            </span>
                          </div>
                          <p className="text-slate-200 whitespace-pre-wrap leading-relaxed">{m.body}</p>
                        </div>
                      ))}
                    </div>

                    {activeTicket.status !== "CLOSED" && (
                      <form onSubmit={handleReply} className="flex gap-2 pt-2 border-t border-white/10">
                        <input
                          type="text"
                          value={replyText}
                          onChange={(e) => setReplyText(e.target.value)}
                          placeholder="Write a follow-up reply..."
                          className="flex-1 rounded-xl border border-white/15 bg-slate-900 px-3 py-2 text-xs text-white outline-none focus:border-indigo-500"
                        />
                        <button
                          type="submit"
                          disabled={replying || !replyText.trim()}
                          className="rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 px-4 py-2 text-xs font-black text-white cursor-pointer"
                        >
                          {replying ? "Sending..." : "Reply"}
                        </button>
                      </form>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Helpful Resources Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pt-4 border-t border-white/10">
          {[
            { href: "/help-center", title: "Help Center", desc: "Accounts, reading, publishing & general guidance.", icon: HelpCircle },
            { href: "/sparks-faq", title: "Sparks & Passes FAQ", desc: "How Sparks, Half Passes & memberships work.", icon: Sparkles },
            { href: "/creator-payout-faq", title: "Creator Payout FAQ", desc: "82/18 split, 7-day buffer & PayPal payouts.", icon: DollarSign },
            { href: "/content-policy", title: "Content Policy", desc: "Allowed works, ratings & fanfiction rules.", icon: Shield },
            { href: "/dmca-policy", title: "DMCA & Copyright", desc: "Takedown notices & counter-notice process.", icon: FileText },
            { href: "/moderation-appeals", title: "Moderation & Appeals", desc: "Warnings, suspensions & staff appeals.", icon: Scale },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className="rounded-2xl border border-white/10 bg-slate-900/60 hover:border-orange-500/40 p-5 space-y-2 transition-all"
              >
                <div className="flex items-center gap-2 text-white font-black text-sm">
                  <Icon className="h-4 w-4 text-[#F97316]" /> {item.title}
                </div>
                <p className="text-xs text-slate-400">{item.desc}</p>
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}
