import { NextRequest, NextResponse } from "next/server";
import { CURATED_GIFS, GIF_CATEGORIES, ReactionGif } from "@/data/gifLibrary";

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const q = (searchParams.get("q") || "").trim().toLowerCase();
    const category = searchParams.get("category") || "all";
    const limit = Math.min(Math.max(parseInt(searchParams.get("limit") || "24", 10), 1), 50);

    // 1. If GIPHY API Key is provided, proxy live search
    if (process.env.GIPHY_API_KEY) {
      try {
        const giphyUrl = q
          ? `https://api.giphy.com/v1/gifs/search?api_key=${process.env.GIPHY_API_KEY}&q=${encodeURIComponent(q)}&limit=${limit}&rating=pg-13`
          : `https://api.giphy.com/v1/gifs/trending?api_key=${process.env.GIPHY_API_KEY}&limit=${limit}&rating=pg-13`;

        const res = await fetch(giphyUrl, { next: { revalidate: 300 } });
        if (res.ok) {
          const data = await res.json();
          if (data && Array.isArray(data.data) && data.data.length > 0) {
            const gifs: ReactionGif[] = data.data.map((item: any) => ({
              id: item.id || `giphy-${Math.random()}`,
              title: item.title || "Reaction GIF",
              url: item.images?.original?.url || item.images?.downsized_medium?.url || item.images?.fixed_height?.url,
              previewUrl: item.images?.fixed_height_small?.url || item.images?.preview_gif?.url || item.images?.downsized?.url || item.images?.original?.url,
              category: "trending",
              tags: [item.title || "", "giphy"],
            }));

            return NextResponse.json({
              success: true,
              source: "giphy",
              gifs,
              categories: GIF_CATEGORIES,
            });
          }
        }
      } catch (giphyErr) {
        console.warn("[Gifs API] Giphy search failed, falling back to curated library:", giphyErr);
      }
    }

    // 2. If Tenor API Key is provided, proxy live search
    if (process.env.TENOR_API_KEY) {
      try {
        const tenorUrl = q
          ? `https://tenor.googleapis.com/v2/search?key=${process.env.TENOR_API_KEY}&q=${encodeURIComponent(q)}&limit=${limit}&contentfilter=medium`
          : `https://tenor.googleapis.com/v2/featured?key=${process.env.TENOR_API_KEY}&limit=${limit}&contentfilter=medium`;

        const res = await fetch(tenorUrl, { next: { revalidate: 300 } });
        if (res.ok) {
          const data = await res.json();
          if (data && Array.isArray(data.results) && data.results.length > 0) {
            const gifs: ReactionGif[] = data.results.map((item: any) => ({
              id: item.id || `tenor-${Math.random()}`,
              title: item.content_description || "Reaction GIF",
              url: item.media_formats?.gif?.url || item.media_formats?.mediumgif?.url,
              previewUrl: item.media_formats?.tinygif?.url || item.media_formats?.nanogif?.url || item.media_formats?.gif?.url,
              category: "trending",
              tags: [item.content_description || "", "tenor"],
            }));

            return NextResponse.json({
              success: true,
              source: "tenor",
              gifs,
              categories: GIF_CATEGORIES,
            });
          }
        }
      } catch (tenorErr) {
        console.warn("[Gifs API] Tenor search failed, falling back to curated library:", tenorErr);
      }
    }

    // 3. Fallback: Search & Filter Curated GIF Library
    let results = [...CURATED_GIFS];

    // Filter by category if specified and not "all"
    if (category && category !== "all") {
      results = results.filter((g) => g.category === category);
    }

    // Filter by search query if provided
    if (q) {
      const terms = q.split(/\s+/).filter(Boolean);
      results = results.filter((g) => {
        const titleMatch = terms.some((t) => g.title.toLowerCase().includes(t));
        const catMatch = terms.some((t) => g.category.toLowerCase().includes(t));
        const tagMatch = g.tags.some((tag) => terms.some((t) => tag.toLowerCase().includes(t)));
        return titleMatch || catMatch || tagMatch;
      });
    }

    return NextResponse.json({
      success: true,
      source: "curated",
      gifs: results.slice(0, limit),
      categories: GIF_CATEGORIES,
    });
  } catch (error: any) {
    if (error?.digest === "NEXT_PRERENDER_INTERRUPTED") {
      throw error;
    }
    console.error("[Gifs API] Error:", error);
    return NextResponse.json(
      {
        success: false,
        message: "Failed to fetch GIFs",
        gifs: CURATED_GIFS.slice(0, 24),
        categories: GIF_CATEGORIES,
      },
      { status: 500 }
    );
  }
}
