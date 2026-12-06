import { prisma } from "@/lib/prisma";

export type StoryMonetizationMode = "FREE" | "SCHEDULED" | "COMPLETE_PAID";

let storyPaidColumnsReadyPromise: Promise<void> | null = null;

/**
 * Paid / Fast Pass chapters are strictly eligible ONLY for Original + Explicit (18+) stories.
 */
export function isStoryPaidEligible(
  classification?: string | null,
  rating?: string | null
): boolean {
  return (
    String(classification || "").toUpperCase() === "ORIGINAL" &&
    String(rating || "").toUpperCase() === "EXPLICIT"
  );
}

/**
 * Ensures Story monetization columns exist in PostgreSQL safely and idempotently.
 */
export async function ensureStoryPaidColumns(): Promise<void> {
  if (storyPaidColumnsReadyPromise) {
    return storyPaidColumnsReadyPromise;
  }

  storyPaidColumnsReadyPromise = (async () => {
    try {
      await prisma.$executeRawUnsafe(`
        ALTER TABLE "Story"
        ADD COLUMN IF NOT EXISTS "monetizationMode" TEXT NOT NULL DEFAULT 'FREE'
      `);
      await prisma.$executeRawUnsafe(`
        ALTER TABLE "Story"
        ADD COLUMN IF NOT EXISTS "chapterPriceSparks" INTEGER NOT NULL DEFAULT 50
      `);
    } catch (err) {
      storyPaidColumnsReadyPromise = null;
      throw err;
    }
  })();

  return storyPaidColumnsReadyPromise;
}
