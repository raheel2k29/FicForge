import { prisma } from "@/lib/prisma";

let followTableReadyPromise: Promise<void> | null = null;

/**
 * Ensures the AuthorFollow table and indexes exist in PostgreSQL.
 * Safe and idempotent across serverless cold starts.
 */
export async function ensureAuthorFollowTable(): Promise<void> {
  if (followTableReadyPromise) {
    return followTableReadyPromise;
  }

  followTableReadyPromise = (async () => {
    try {
      await prisma.$executeRawUnsafe(`
        CREATE TABLE IF NOT EXISTS "AuthorFollow" (
          "id" TEXT NOT NULL,
          "followerId" TEXT NOT NULL,
          "authorId" TEXT NOT NULL,
          "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
          CONSTRAINT "AuthorFollow_pkey" PRIMARY KEY ("id"),
          CONSTRAINT "AuthorFollow_followerId_fkey" FOREIGN KEY ("followerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
          CONSTRAINT "AuthorFollow_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE
        )
      `);
      await prisma.$executeRawUnsafe(`
        CREATE UNIQUE INDEX IF NOT EXISTS "AuthorFollow_followerId_authorId_key"
        ON "AuthorFollow"("followerId", "authorId")
      `);
      await prisma.$executeRawUnsafe(`
        CREATE INDEX IF NOT EXISTS "AuthorFollow_followerId_idx"
        ON "AuthorFollow"("followerId")
      `);
      await prisma.$executeRawUnsafe(`
        CREATE INDEX IF NOT EXISTS "AuthorFollow_authorId_idx"
        ON "AuthorFollow"("authorId")
      `);
    } catch (err) {
      // Allow retry on next request if transient error occurred
      followTableReadyPromise = null;
      throw err;
    }
  })();

  return followTableReadyPromise;
}
