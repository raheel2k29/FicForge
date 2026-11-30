"use client";

import React, { useState, useEffect } from "react";
import { Search, X, Link as LinkIcon, Sparkles, AlertCircle } from "lucide-react";
import { GIF_CATEGORIES, ReactionGif } from "@/data/gifLibrary";

interface GifPickerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectGif: (url: string) => void;
}

export default function GifPickerModal({ isOpen, onClose, onSelectGif }: GifPickerModalProps) {
  const [activeTab, setActiveTab] = useState<"library" | "custom">("library");
  const [selectedCategory, setSelectedCategory] = useState<string>("trending");
  const [searchQuery, setSearchQuery] = useState("");
  const [gifs, setGifs] = useState<ReactionGif[]>([]);
  const [loading, setLoading] = useState(false);
  const [customUrl, setCustomUrl] = useState("");
  const [customUrlError, setCustomUrlError] = useState("");

  // Fetch GIFs based on search query or category
  useEffect(() => {
    if (!isOpen) return;

    let isMounted = true;
    setLoading(true);

    const controller = new AbortController();
    const timeout = setTimeout(() => {
      const params = new URLSearchParams();
      if (searchQuery.trim()) {
        params.set("q", searchQuery.trim());
      } else if (selectedCategory && selectedCategory !== "all") {
        params.set("category", selectedCategory);
      }

      fetch(`/api/gifs?${params.toString()}`, { signal: controller.signal })
        .then((res) => res.json())
        .then((data) => {
          if (isMounted && data.success && Array.isArray(data.gifs)) {
            setGifs(data.gifs);
          }
        })
        .catch((err) => {
          if (err.name !== "AbortError") {
            console.warn("Failed to load GIFs:", err);
          }
        })
        .finally(() => {
          if (isMounted) setLoading(false);
        });
    }, searchQuery ? 250 : 0);

    return () => {
      isMounted = false;
      clearTimeout(timeout);
      controller.abort();
    };
  }, [isOpen, searchQuery, selectedCategory]);

  if (!isOpen) return null;

  const handleSelect = (url: string) => {
    onSelectGif(url);
    onClose();
  };

  const handleCustomUrlSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = customUrl.trim();
    if (!clean) {
      setCustomUrlError("Please enter a valid GIF image URL.");
      return;
    }

    if (!clean.startsWith("http://") && !clean.startsWith("https://")) {
      setCustomUrlError("URL must start with http:// or https://");
      return;
    }

    onSelectGif(clean);
    setCustomUrl("");
    setCustomUrlError("");
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-md animate-in fade-in duration-200">
      <div
        className="w-full max-w-xl bg-slate-900 border border-slate-700/80 rounded-2xl shadow-2xl flex flex-col max-h-[85vh] overflow-hidden animate-in zoom-in-95 duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-white/10 flex items-center justify-between bg-slate-950/60">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-gradient-to-tr from-purple-600 to-indigo-500 rounded-xl text-white shadow-md">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white tracking-tight">Choose a Reaction GIF</h2>
              <p className="text-xs text-slate-400">Add an expressive reaction to your comment</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Switcher */}
        <div className="px-4 pt-3 flex gap-2 border-b border-white/5 bg-slate-950/30">
          <button
            type="button"
            onClick={() => setActiveTab("library")}
            className={`pb-2.5 px-3 text-xs font-bold border-b-2 transition-all cursor-pointer ${
              activeTab === "library"
                ? "border-purple-500 text-purple-400"
                : "border-transparent text-slate-400 hover:text-slate-200"
            }`}
          >
            Curated Reaction Library
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("custom")}
            className={`pb-2.5 px-3 text-xs font-bold border-b-2 transition-all cursor-pointer flex items-center gap-1.5 ${
              activeTab === "custom"
                ? "border-purple-500 text-purple-400"
                : "border-transparent text-slate-400 hover:text-slate-200"
            }`}
          >
            <LinkIcon className="w-3.5 h-3.5" />
            Paste GIF URL
          </button>
        </div>

        {/* Tab 1: Library & Search */}
        {activeTab === "library" && (
          <div className="flex flex-col flex-1 overflow-hidden p-4 space-y-3">
            {/* Search Bar */}
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search reactions (e.g. shocked, tea, popcorn, anime)..."
                className="w-full bg-slate-950 border border-slate-700/80 rounded-xl pl-9 pr-8 py-2 text-xs text-white placeholder-slate-500 outline-none focus:border-purple-500 focus:ring-1 focus:ring-purple-500"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Category Pills */}
            {!searchQuery && (
              <div className="flex gap-1.5 overflow-x-auto pb-1 scrollbar-thin scrollbar-thumb-slate-700">
                {GIF_CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCategory(cat.id)}
                    className={`whitespace-nowrap px-3 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer shrink-0 ${
                      selectedCategory === cat.id
                        ? "bg-purple-600 text-white font-bold shadow-sm"
                        : "bg-slate-800/80 text-slate-300 hover:bg-slate-700 hover:text-white border border-white/5"
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
            )}

            {/* GIF Grid */}
            <div className="flex-1 overflow-y-auto pr-1 space-y-2 min-h-[260px] max-h-[380px]">
              {loading ? (
                <div className="flex flex-col items-center justify-center h-48 gap-2 text-slate-400 text-xs">
                  <div className="w-6 h-6 border-2 border-purple-500 border-t-transparent rounded-full animate-spin" />
                  <span>Loading reaction GIFs...</span>
                </div>
              ) : gifs.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-48 gap-2 text-slate-400 text-xs text-center p-4">
                  <AlertCircle className="w-6 h-6 text-slate-500" />
                  <p>No matching GIFs found for "{searchQuery}".</p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery("");
                      setSelectedCategory("trending");
                    }}
                    className="text-purple-400 hover:underline font-bold mt-1 cursor-pointer"
                  >
                    View Trending Reactions
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {gifs.map((gif) => (
                    <button
                      key={gif.id}
                      type="button"
                      onClick={() => handleSelect(gif.url)}
                      className="group relative rounded-xl overflow-hidden aspect-video sm:aspect-square bg-slate-950 border border-white/10 hover:border-purple-500 hover:scale-[1.02] transition-all cursor-pointer shadow-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
                    >
                      <img
                        src={gif.previewUrl || gif.url}
                        alt={gif.title}
                        loading="lazy"
                        className="w-full h-full object-cover group-hover:opacity-95"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-end p-2">
                        <span className="text-[10px] font-bold text-white truncate w-full text-left">
                          {gif.title}
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Tab 2: Custom URL */}
        {activeTab === "custom" && (
          <form onSubmit={handleCustomUrlSubmit} className="p-5 space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-200">GIF Image URL</label>
              <input
                type="url"
                value={customUrl}
                onChange={(e) => {
                  setCustomUrl(e.target.value);
                  setCustomUrlError("");
                }}
                placeholder="https://media.giphy.com/... or https://i.imgur.com/...gif"
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-slate-500 outline-none focus:border-purple-500"
                autoFocus
              />
              <p className="text-[11px] text-slate-400">
                Paste any direct link to an animated GIF from Giphy, Tenor, Imgur, or any web host.
              </p>
              {customUrlError && (
                <p className="text-xs text-rose-400 font-semibold">{customUrlError}</p>
              )}
            </div>

            {/* Live Preview */}
            {customUrl && (
              <div className="space-y-1.5">
                <span className="text-[11px] text-slate-400 font-bold uppercase tracking-wider">Preview:</span>
                <div className="rounded-xl overflow-hidden border border-white/10 max-h-48 bg-slate-950 flex items-center justify-center p-2">
                  <img
                    src={customUrl}
                    alt="Preview"
                    className="max-h-44 object-contain rounded-lg"
                    onError={() => setCustomUrlError("Unable to load image from this URL. Make sure it points directly to an image.")}
                  />
                </div>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-white/10">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-semibold text-slate-400 hover:text-white rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!customUrl.trim()}
                className="px-4 py-2 bg-purple-600 hover:bg-purple-500 disabled:opacity-40 text-xs font-bold text-white rounded-lg shadow-md transition-all cursor-pointer disabled:cursor-not-allowed"
              >
                Attach GIF
              </button>
            </div>
          </form>
        )}

        {/* Footer */}
        <div className="px-4 py-2.5 bg-slate-950 border-t border-white/10 flex items-center justify-between text-[11px] text-slate-500">
          <span>Powered by FicForge Reaction Library</span>
          <span>Click any GIF to attach</span>
        </div>
      </div>
    </div>
  );
}
