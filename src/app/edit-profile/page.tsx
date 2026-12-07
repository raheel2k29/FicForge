"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import WriterAuthGate from "@/components/WriterAuthGate";
import { syncServerSession } from "@/lib/authStore";
import {
  ArrowLeft,
  CheckCircle2,
  Crown,
  ExternalLink,
  Globe,
  Image as ImageIcon,
  Loader2,
  Save,
  Sparkles,
  Trash2,
  Upload,
  User,
  AlertCircle,
} from "lucide-react";

type ProfileFormState = {
  displayName: string;
  username: string;
  email: string;
  role: string;
  bio: string;
  avatarUrl: string;
  bannerUrl: string;
  twitter: string;
  discord: string;
  patreonUrl: string;
  kofiUrl: string;
  website: string;
  membershipPlan: string;
  membershipTier: string;
  canChangeUsername: boolean;
  nextUsernameChangeAt: string | null;
  daysRemaining: number;
};

const EMPTY_PROFILE: ProfileFormState = {
  displayName: "",
  username: "",
  email: "",
  role: "READER",
  bio: "",
  avatarUrl: "",
  bannerUrl: "",
  twitter: "",
  discord: "",
  patreonUrl: "",
  kofiUrl: "",
  website: "",
  membershipPlan: "FREE",
  membershipTier: "FREE",
  canChangeUsername: true,
  nextUsernameChangeAt: null,
  daysRemaining: 0,
};

async function compressImageFile(
  file: File,
  maxWidth: number,
  maxHeight: number,
  quality = 0.84
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read selected image file."));
    reader.onload = () => {
      const img = new window.Image();
      img.onerror = () => reject(new Error("Selected file is not a valid image."));
      img.onload = () => {
        const scale = Math.min(1, maxWidth / img.width, maxHeight / img.height);
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Canvas not available."));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL("image/jpeg", quality);
        resolve(dataUrl);
      };
      img.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
  });
}

export default function EditProfilePage() {
  const [form, setForm] = useState<ProfileFormState>(EMPTY_PROFILE);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingField, setUploadingField] = useState<"avatar" | "banner" | null>(null);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);

  useEffect(() => {
    let active = true;
    async function loadProfile() {
      try {
        const res = await fetch("/api/profile", {
          cache: "no-store",
          credentials: "include",
        });
        const data = await res.json();
        if (!active) return;
        if (res.ok && data?.profile) {
          setForm({
            displayName: data.profile.displayName || "",
            username: data.profile.username || "",
            email: data.profile.email || "",
            role: data.profile.role || "READER",
            bio: data.profile.bio || "",
            avatarUrl: data.profile.avatarUrl || "",
            bannerUrl: data.profile.bannerUrl || "",
            twitter: data.profile.twitter || "",
            discord: data.profile.discord || "",
            patreonUrl: data.profile.patreonUrl || "",
            kofiUrl: data.profile.kofiUrl || "",
            website: data.profile.website || "",
            membershipPlan: data.profile.membershipPlan || "FREE",
            membershipTier: data.profile.membershipTier || "FREE",
            canChangeUsername: data.profile.canChangeUsername ?? true,
            nextUsernameChangeAt: data.profile.nextUsernameChangeAt ?? null,
            daysRemaining: data.profile.daysRemaining ?? 0,
          });
        } else {
          setFeedback({
            type: "error",
            message: data?.error || "Could not load your profile details.",
          });
        }
      } catch {
        if (active) {
          setFeedback({
            type: "error",
            message: "Network error while loading your profile.",
          });
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    loadProfile();
    return () => {
      active = false;
    };
  }, []);

  const handleImageUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    field: "avatar" | "banner"
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setFeedback(null);
    setUploadingField(field);
    try {
      const dataUrl =
        field === "avatar"
          ? await compressImageFile(file, 360, 360, 0.85)
          : await compressImageFile(file, 1200, 360, 0.82);
      setForm((prev) => ({
        ...prev,
        [field === "avatar" ? "avatarUrl" : "bannerUrl"]: dataUrl,
      }));
    } catch (err: any) {
      setFeedback({
        type: "error",
        message: err?.message || "Failed to process image.",
      });
    } finally {
      setUploadingField(null);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (!form.displayName.trim() || form.displayName.trim().length < 2) {
      setFeedback({
        type: "error",
        message: "Display Name must be at least 2 characters.",
      });
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          displayName: form.displayName,
          username: form.username,
          bio: form.bio,
          avatarUrl: form.avatarUrl,
          bannerUrl: form.bannerUrl,
          twitter: form.twitter,
          discord: form.discord,
          patreonUrl: form.patreonUrl,
          kofiUrl: form.kofiUrl,
          website: form.website,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({
          type: "error",
          message: data?.error || "Could not save profile changes.",
        });
        return;
      }

      if (data?.profile) {
        setForm((prev) => ({
          ...prev,
          displayName: data.profile.displayName || prev.displayName,
          username: data.profile.username || prev.username,
          bio: data.profile.bio || "",
          avatarUrl: data.profile.avatarUrl || "",
          bannerUrl: data.profile.bannerUrl || "",
          twitter: data.profile.twitter || "",
          discord: data.profile.discord || "",
          patreonUrl: data.profile.patreonUrl || "",
          kofiUrl: data.profile.kofiUrl || "",
          website: data.profile.website || "",
          canChangeUsername: data.profile.canChangeUsername ?? prev.canChangeUsername,
          nextUsernameChangeAt: data.profile.nextUsernameChangeAt ?? prev.nextUsernameChangeAt,
          daysRemaining: data.profile.daysRemaining ?? prev.daysRemaining,
        }));
      }

      await syncServerSession();
      setFeedback({
        type: "success",
        message: "Profile updated and saved to your FicForge account.",
      });
    } catch {
      setFeedback({
        type: "error",
        message: "Network error while saving profile changes.",
      });
    } finally {
      setSaving(false);
    }
  };

  const plan = (form.membershipPlan || "FREE").toUpperCase();
  const membershipBadges = [
    {
      id: "READER",
      tierLabel: "Reader Tier",
      title: "Reader Badge",
      desc: "Unlocked with Reader membership.",
      icon: "📖",
      active: plan === "READER" || plan === "SUPPORTER" || plan === "FORGE_PLUS" || plan === "FORGE_ELITE" || plan === "VIP",
      accent: "from-blue-950 via-blue-600 to-slate-950",
    },
    {
      id: "SUPPORTER",
      tierLabel: "Supporter Tier",
      title: "Supporter Badge",
      desc: "Unlocked with Supporter membership.",
      icon: "💛",
      active: plan === "SUPPORTER" || plan === "FORGE_PLUS" || plan === "FORGE_ELITE" || plan === "VIP",
      accent: "from-emerald-950 via-emerald-500 to-slate-950",
    },
    {
      id: "FORGE_PLUS",
      tierLabel: "Forge Plus Tier",
      title: "Forge Plus Badge",
      desc: "Unlocked with Forge Plus membership.",
      icon: "∞",
      active: plan === "FORGE_PLUS" || plan === "FORGE_ELITE" || plan === "VIP",
      accent: "from-purple-950 via-purple-600 to-slate-950",
    },
    {
      id: "FORGE_ELITE",
      tierLabel: "Forge Elite Tier",
      title: "Forge Elite Badge",
      desc: "Unlocked with Forge Elite membership.",
      icon: "👑",
      active: plan === "FORGE_ELITE" || plan === "VIP",
      accent: "from-amber-950 via-orange-500 to-slate-950",
    },
  ];

  const previewInitial = (form.displayName || form.username || "F").trim().charAt(0).toUpperCase();

  return (
    <WriterAuthGate
      title="Sign In to Edit Profile"
      description="You must be signed in with your FicForge account to customize your profile, bio, avatar, and displayed badges."
    >
      <div className="min-h-screen bg-[#050B16] text-white py-8 px-4 sm:px-6 lg:px-8">
        <div className="max-w-[1280px] mx-auto">
          <div className="flex flex-col lg:flex-row gap-6 items-start">
            {/* Left Sidebar */}
            <aside className="w-full lg:w-72 shrink-0 lg:sticky lg:top-24 space-y-4">
              <div className="rounded-3xl border border-white/10 bg-slate-900/90 p-5 shadow-2xl space-y-5">
                <div className="flex items-center gap-3">
                  <div className="h-11 w-11 rounded-2xl bg-gradient-to-br from-[#6D5DFB] to-[#F97316] flex items-center justify-center font-black text-lg shadow-lg">
                    F
                  </div>
                  <div>
                    <p className="text-base font-black text-white leading-tight">FicForge</p>
                    <p className="text-xs text-slate-400">Edit Profile</p>
                  </div>
                </div>

                <nav className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-1 gap-1.5">
                  <Link
                    href="/account"
                    className="px-3.5 py-2.5 rounded-2xl text-xs font-bold text-slate-300 hover:text-white hover:bg-white/5 border border-transparent transition-all"
                  >
                    Account Hub
                  </Link>
                  <Link
                    href="/edit-profile"
                    className="px-3.5 py-2.5 rounded-2xl text-xs font-bold text-white bg-gradient-to-r from-[#6D5DFB]/25 to-purple-500/20 border border-indigo-400/35 transition-all"
                  >
                    Edit Profile
                  </Link>
                  <Link
                    href="/my-stories"
                    className="px-3.5 py-2.5 rounded-2xl text-xs font-bold text-slate-300 hover:text-white hover:bg-white/5 border border-transparent transition-all"
                  >
                    My Stories
                  </Link>
                  <Link
                    href="/library"
                    className="px-3.5 py-2.5 rounded-2xl text-xs font-bold text-slate-300 hover:text-white hover:bg-white/5 border border-transparent transition-all"
                  >
                    Saved Library
                  </Link>
                  <Link
                    href="/support-creator"
                    className="px-3.5 py-2.5 rounded-2xl text-xs font-bold text-slate-300 hover:text-white hover:bg-white/5 border border-transparent transition-all"
                  >
                    Support Creator
                  </Link>
                  <Link
                    href="/premium"
                    className="px-3.5 py-2.5 rounded-2xl text-xs font-bold text-slate-300 hover:text-white hover:bg-white/5 border border-transparent transition-all"
                  >
                    Membership
                  </Link>
                </nav>

                {form.username && (
                  <Link
                    href={`/author/${encodeURIComponent(form.username)}`}
                    className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-indigo-500/30 bg-indigo-500/10 px-3.5 py-2.5 text-xs font-bold text-indigo-200 hover:bg-indigo-500/20 transition-all"
                  >
                    <span>View Public Profile</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </Link>
                )}

                <div className="rounded-2xl border border-orange-500/25 bg-orange-500/10 p-3.5">
                  <p className="text-xs font-black text-orange-300 mb-1">Profile Identity</p>
                  <p className="text-[11px] text-slate-300 leading-relaxed">
                    Changes here sync directly to your FicForge account, author profile, and navigation bar.
                  </p>
                </div>
              </div>
            </aside>

            {/* Right Main Content */}
            <main className="flex-1 min-w-0 w-full space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-orange-500/30 bg-orange-500/10 px-3 py-1 text-[11px] font-black uppercase tracking-wider text-orange-400 mb-2">
                    Profile Settings
                  </span>
                  <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-white">
                    Edit your FicForge profile.
                  </h1>
                  <p className="text-sm text-slate-400 mt-1">
                    Customize your public identity, bio, avatar, banner, and creator links.
                  </p>
                </div>
                <Link
                  href="/account"
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#6D5DFB] to-[#7C3AED] px-4 py-2.5 text-xs font-black text-white shadow-lg shadow-indigo-950/50 hover:opacity-95 transition-all shrink-0"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Back to Account
                </Link>
              </div>

              {feedback && (
                <div
                  className={`p-4 rounded-2xl border text-xs font-bold flex items-center justify-between gap-3 ${
                    feedback.type === "success"
                      ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-200"
                      : "border-rose-500/40 bg-rose-500/15 text-rose-200"
                  }`}
                >
                  <div className="flex items-center gap-2">
                    {feedback.type === "success" ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                    ) : (
                      <AlertCircle className="h-4 w-4 text-rose-400 shrink-0" />
                    )}
                    <span>{feedback.message}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setFeedback(null)}
                    className="text-slate-400 hover:text-white cursor-pointer"
                  >
                    ✕
                  </button>
                </div>
              )}

              {loading ? (
                <div className="rounded-3xl border border-white/10 bg-slate-900/80 p-12 flex flex-col items-center justify-center gap-3 text-slate-400">
                  <Loader2 className="h-8 w-8 animate-spin text-indigo-400" />
                  <p className="text-sm font-bold">Loading your profile from FicForge...</p>
                </div>
              ) : (
                <form onSubmit={handleSave} className="space-y-6">
                  {/* Live Profile Preview */}
                  <section className="rounded-3xl border border-white/10 bg-slate-900/90 overflow-hidden shadow-2xl">
                    <div
                      className="h-40 sm:h-48 relative border-b border-white/10 bg-cover bg-center"
                      style={
                        form.bannerUrl
                          ? { backgroundImage: `url(${form.bannerUrl})` }
                          : {
                              background:
                                "radial-gradient(circle at 16% 20%, rgba(249, 115, 22, 0.45), transparent 28%), radial-gradient(circle at 84% 18%, rgba(109, 93, 251, 0.55), transparent 34%), linear-gradient(135deg, #111827, #020617)",
                            }
                      }
                    >
                      <div className="absolute inset-0 bg-gradient-to-t from-slate-950/70 via-transparent to-transparent" />
                      <span className="absolute right-4 bottom-3 rounded-full bg-slate-950/75 border border-white/15 px-3 py-1 text-[11px] font-bold text-slate-200">
                        Live Profile Preview
                      </span>
                    </div>

                    <div className="p-6 sm:p-7">
                      <div className="-mt-16 mb-4 relative inline-block">
                        <div className="h-24 w-24 rounded-full p-1 bg-gradient-to-br from-[#6D5DFB] to-[#F97316] shadow-2xl">
                          {form.avatarUrl ? (
                            <img
                              src={form.avatarUrl}
                              alt={form.displayName || "Profile avatar"}
                              className="h-full w-full rounded-full object-cover border-4 border-[#050B16]"
                            />
                          ) : (
                            <div className="h-full w-full rounded-full bg-slate-900 border-4 border-[#050B16] flex items-center justify-center text-3xl font-black text-white">
                              {previewInitial}
                            </div>
                          )}
                        </div>
                      </div>

                      <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                        {form.displayName || "Your Display Name"}
                      </h2>
                      <p className="text-sm font-mono font-bold text-slate-400 mt-0.5">
                        @{form.username || "username"}
                      </p>

                      <div className="flex flex-wrap gap-2 mt-3 mb-4">
                        <span className="rounded-full bg-indigo-500/20 border border-indigo-500/40 px-3 py-1 text-[11px] font-black text-indigo-200 uppercase">
                          {form.role}
                        </span>
                        <span className="rounded-full bg-orange-500/15 border border-orange-500/35 px-3 py-1 text-[11px] font-black text-orange-300 uppercase">
                          {form.membershipPlan === "FREE" ? "Free Member" : form.membershipPlan.replace("_", " ")}
                        </span>
                      </div>

                      <p className="text-sm text-slate-300 leading-relaxed max-w-3xl whitespace-pre-line">
                        {form.bio || "Add a short bio below so readers and authors know more about you."}
                      </p>
                    </div>
                  </section>

                  {/* Form Grid: Basic Info & Profile Visuals */}
                  <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                    {/* Basic Info */}
                    <section className="rounded-3xl border border-white/10 bg-slate-900/90 p-6 space-y-4 shadow-xl">
                      <div>
                        <span className="inline-flex rounded-full bg-orange-500/10 border border-orange-500/30 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-orange-400 mb-2">
                          Basic Info
                        </span>
                        <h3 className="text-xl font-black text-white">Profile details</h3>
                        <p className="text-xs text-slate-400 mt-1">
                          Update your public display name, handle, and bio.
                        </p>
                      </div>

                      <div className="space-y-4">
                        <div>
                          <label className="block text-xs font-bold text-slate-300 mb-1.5">
                            Display Name
                          </label>
                          <div className="relative">
                            <User className="h-4 w-4 text-slate-500 absolute left-3.5 top-3.5" />
                            <input
                              type="text"
                              value={form.displayName}
                              onChange={(e) => setForm({ ...form, displayName: e.target.value })}
                              maxLength={60}
                              placeholder="Your public display name"
                              className="w-full rounded-xl border border-white/10 bg-slate-950/70 pl-10 pr-4 py-3 text-sm text-white placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
                            />
                          </div>
                        </div>

                        <div>
                          <div className="flex items-center justify-between gap-2 mb-1.5">
                            <label className="text-xs font-bold text-slate-300">
                              Username / Handle
                            </label>
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                                form.canChangeUsername
                                  ? "bg-amber-500/10 text-amber-300 border-amber-500/30"
                                  : "bg-rose-500/10 text-rose-300 border-rose-500/30"
                              }`}
                            >
                              {form.canChangeUsername
                                ? "1 change / 30 days"
                                : `Locked (${form.daysRemaining}d left)`}
                            </span>
                          </div>
                          <input
                            type="text"
                            value={form.username}
                            disabled={!form.canChangeUsername}
                            onChange={(e) =>
                              setForm({
                                ...form,
                                username: e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, ""),
                              })
                            }
                            maxLength={30}
                            placeholder="username"
                            className="w-full rounded-xl border border-white/10 bg-slate-950/70 px-4 py-3 text-sm font-mono text-white placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none disabled:opacity-60 disabled:cursor-not-allowed"
                          />
                          {form.canChangeUsername ? (
                            <p className="text-[11px] text-slate-500 mt-1">
                              3-30 chars (a-z, 0-9, _, -). Can only be changed once every 30 days; old /author/@handle links will update.
                            </p>
                          ) : (
                            <p className="text-[11px] text-rose-300/90 mt-1">
                              Username was recently changed. Next change available on{" "}
                              {form.nextUsernameChangeAt
                                ? new Date(form.nextUsernameChangeAt).toLocaleDateString()
                                : "next month"}{" "}
                              ({form.daysRemaining} day{form.daysRemaining === 1 ? "" : "s"} remaining).
                            </p>
                          )}
                        </div>

                        <div>
                          <div className="flex items-center justify-between mb-1.5">
                            <label className="text-xs font-bold text-slate-300">Bio</label>
                            <span className="text-[11px] font-mono text-slate-500">
                              {form.bio.length}/1000
                            </span>
                          </div>
                          <textarea
                            value={form.bio}
                            onChange={(e) => setForm({ ...form, bio: e.target.value })}
                            maxLength={1000}
                            rows={5}
                            placeholder="Tell readers and creators a little about yourself..."
                            className="w-full rounded-xl border border-white/10 bg-slate-950/70 px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none resize-y"
                          />
                        </div>
                      </div>
                    </section>

                    {/* Avatar & Banner */}
                    <section className="rounded-3xl border border-white/10 bg-slate-900/90 p-6 space-y-5 shadow-xl">
                      <div>
                        <span className="inline-flex rounded-full bg-orange-500/10 border border-orange-500/30 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-orange-400 mb-2">
                          Avatar &amp; Banner
                        </span>
                        <h3 className="text-xl font-black text-white">Profile visuals</h3>
                        <p className="text-xs text-slate-400 mt-1">
                          Upload an image from your device or paste an image URL.
                        </p>
                      </div>

                      {/* Avatar controls */}
                      <div className="rounded-2xl border border-dashed border-white/20 bg-slate-950/50 p-4 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-black text-white flex items-center gap-1.5">
                            <ImageIcon className="h-4 w-4 text-indigo-400" />
                            Avatar Image
                          </span>
                          <div className="flex items-center gap-2">
                            <label className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-500/20 border border-indigo-500/40 px-3 py-1.5 text-[11px] font-bold text-indigo-200 hover:bg-indigo-500/30 cursor-pointer">
                              {uploadingField === "avatar" ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Upload className="h-3.5 w-3.5" />
                              )}
                              <span>Upload</span>
                              <input
                                type="file"
                                accept="image/*"
                                onChange={(e) => handleImageUpload(e, "avatar")}
                                className="hidden"
                              />
                            </label>
                            {form.avatarUrl && (
                              <button
                                type="button"
                                onClick={() => setForm({ ...form, avatarUrl: "" })}
                                className="inline-flex items-center gap-1 rounded-lg bg-rose-500/15 border border-rose-500/30 px-2.5 py-1.5 text-[11px] font-bold text-rose-300 hover:bg-rose-500/25 cursor-pointer"
                              >
                                <Trash2 className="h-3 w-3" />
                                Clear
                              </button>
                            )}
                          </div>
                        </div>
                        <input
                          type="text"
                          value={form.avatarUrl.startsWith("data:") ? "" : form.avatarUrl}
                          onChange={(e) => setForm({ ...form, avatarUrl: e.target.value })}
                          placeholder={
                            form.avatarUrl.startsWith("data:")
                              ? "Uploaded image ready (or paste a new https:// URL)"
                              : "Or paste avatar image URL (https://...)"
                          }
                          className="w-full rounded-xl border border-white/10 bg-slate-900/80 px-3.5 py-2.5 text-xs text-white placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
                        />
                      </div>

                      {/* Banner controls */}
                      <div className="rounded-2xl border border-dashed border-white/20 bg-slate-950/50 p-4 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-black text-white flex items-center gap-1.5">
                            <Sparkles className="h-4 w-4 text-orange-400" />
                            Profile Banner
                          </span>
                          <div className="flex items-center gap-2">
                            <label className="inline-flex items-center gap-1.5 rounded-lg bg-orange-500/20 border border-orange-500/40 px-3 py-1.5 text-[11px] font-bold text-orange-200 hover:bg-orange-500/30 cursor-pointer">
                              {uploadingField === "banner" ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Upload className="h-3.5 w-3.5" />
                              )}
                              <span>Upload</span>
                              <input
                                type="file"
                                accept="image/*"
                                onChange={(e) => handleImageUpload(e, "banner")}
                                className="hidden"
                              />
                            </label>
                            {form.bannerUrl && (
                              <button
                                type="button"
                                onClick={() => setForm({ ...form, bannerUrl: "" })}
                                className="inline-flex items-center gap-1 rounded-lg bg-rose-500/15 border border-rose-500/30 px-2.5 py-1.5 text-[11px] font-bold text-rose-300 hover:bg-rose-500/25 cursor-pointer"
                              >
                                <Trash2 className="h-3 w-3" />
                                Clear
                              </button>
                            )}
                          </div>
                        </div>
                        <input
                          type="text"
                          value={form.bannerUrl.startsWith("data:") ? "" : form.bannerUrl}
                          onChange={(e) => setForm({ ...form, bannerUrl: e.target.value })}
                          placeholder={
                            form.bannerUrl.startsWith("data:")
                              ? "Uploaded banner ready (or paste a new https:// URL)"
                              : "Or paste banner image URL (https://...)"
                          }
                          className="w-full rounded-xl border border-white/10 bg-slate-900/80 px-3.5 py-2.5 text-xs text-white placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
                        />
                      </div>
                    </section>
                  </div>

                  {/* Social & Creator Links */}
                  <section className="rounded-3xl border border-white/10 bg-slate-900/90 p-6 space-y-4 shadow-xl">
                    <div className="flex items-center gap-2.5">
                      <Globe className="h-5 w-5 text-indigo-400" />
                      <div>
                        <h3 className="text-lg font-black text-white">Social &amp; Creator Links</h3>
                        <p className="text-xs text-slate-400">
                          Optional links shown on your public author profile.
                        </p>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-xs font-bold text-slate-300 mb-1.5">
                          Website
                        </label>
                        <input
                          type="text"
                          value={form.website}
                          onChange={(e) => setForm({ ...form, website: e.target.value })}
                          placeholder="https://yoursite.com"
                          className="w-full rounded-xl border border-white/10 bg-slate-950/70 px-3.5 py-2.5 text-xs text-white placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-300 mb-1.5">
                          X / Twitter
                        </label>
                        <input
                          type="text"
                          value={form.twitter}
                          onChange={(e) => setForm({ ...form, twitter: e.target.value })}
                          placeholder="@handle or URL"
                          className="w-full rounded-xl border border-white/10 bg-slate-950/70 px-3.5 py-2.5 text-xs text-white placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-300 mb-1.5">
                          Discord
                        </label>
                        <input
                          type="text"
                          value={form.discord}
                          onChange={(e) => setForm({ ...form, discord: e.target.value })}
                          placeholder="username or invite URL"
                          className="w-full rounded-xl border border-white/10 bg-slate-950/70 px-3.5 py-2.5 text-xs text-white placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-300 mb-1.5">
                          Patreon URL
                        </label>
                        <input
                          type="text"
                          value={form.patreonUrl}
                          onChange={(e) => setForm({ ...form, patreonUrl: e.target.value })}
                          placeholder="https://patreon.com/..."
                          className="w-full rounded-xl border border-white/10 bg-slate-950/70 px-3.5 py-2.5 text-xs text-white placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-300 mb-1.5">
                          Ko-fi URL
                        </label>
                        <input
                          type="text"
                          value={form.kofiUrl}
                          onChange={(e) => setForm({ ...form, kofiUrl: e.target.value })}
                          placeholder="https://ko-fi.com/..."
                          className="w-full rounded-xl border border-white/10 bg-slate-950/70 px-3.5 py-2.5 text-xs text-white placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
                        />
                      </div>
                    </div>
                  </section>

                  {/* Membership Badges */}
                  <section className="rounded-3xl border border-white/10 bg-slate-900/90 p-6 space-y-4 shadow-xl">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <span className="inline-flex items-center gap-1 rounded-full bg-orange-500/10 border border-orange-500/30 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-orange-300 mb-1.5">
                          <Crown className="h-3 w-3" /> Membership Badges
                        </span>
                        <h3 className="text-xl font-black text-white">Your unlocked tier badges</h3>
                      </div>
                      <Link
                        href="/premium"
                        className="text-xs font-bold text-indigo-300 hover:text-white"
                      >
                        Manage Membership →
                      </Link>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                      {membershipBadges.map((badge) => (
                        <article
                          key={badge.id}
                          className={`relative rounded-2xl border p-5 text-center transition-all ${
                            badge.active
                              ? "border-indigo-400/40 bg-slate-950/80 shadow-lg"
                              : "border-white/10 bg-slate-950/40 opacity-55"
                          }`}
                        >
                          <span
                            className={`absolute top-3 right-3 rounded-full px-2 py-0.5 text-[9px] font-black uppercase ${
                              badge.active
                                ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/35"
                                : "bg-slate-800 text-slate-400 border border-white/10"
                            }`}
                          >
                            {badge.active ? "Active" : "Locked"}
                          </span>
                          <div
                            className={`mx-auto mb-3 h-16 w-24 rounded-full bg-gradient-to-br ${badge.accent} border border-white/20 flex items-center justify-center text-2xl shadow-lg ${
                              badge.active ? "" : "grayscale"
                            }`}
                          >
                            {badge.icon}
                          </div>
                          <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                            {badge.tierLabel}
                          </p>
                          <h4 className="text-sm font-black text-white mt-1">{badge.title}</h4>
                          <p className="text-[11px] text-slate-400 mt-1">{badge.desc}</p>
                        </article>
                      ))}
                    </div>
                  </section>

                  {/* Save Bar */}
                  <div className="rounded-3xl border border-white/10 bg-slate-900/90 p-5 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-2xl">
                    <p className="text-xs text-slate-400">
                      Save your changes to update your public FicForge profile and account session.
                    </p>
                    <button
                      type="submit"
                      disabled={saving}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#6D5DFB] to-[#7C3AED] px-6 py-3 text-sm font-black text-white shadow-lg shadow-indigo-950/50 hover:opacity-95 disabled:opacity-60 transition-all cursor-pointer"
                    >
                      {saving ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          <span>Saving...</span>
                        </>
                      ) : (
                        <>
                          <Save className="h-4 w-4" />
                          <span>Save Profile Changes</span>
                        </>
                      )}
                    </button>
                  </div>
                </form>
              )}
            </main>
          </div>
        </div>
      </div>
    </WriterAuthGate>
  );
}
