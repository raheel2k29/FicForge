import { prisma } from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import {
  CREATOR_SPLIT_RATIO,
  SPARK_USD_RATE,
  MIN_PAYOUT_THRESHOLD_USD,
} from "@/lib/commerce";

export const CREATOR_CLEARING_DAYS = 7;
export const CREATOR_CLEARING_MS = CREATOR_CLEARING_DAYS * 24 * 60 * 60 * 1000;
export const PASS_HALF_SPARKS = 25;
export const PASS_FULL_SPARKS = 50;
export const PASS_EXPIRY_DAYS = 30;
export const PASS_EXPIRY_MS = PASS_EXPIRY_DAYS * 24 * 60 * 60 * 1000;
export const PASS_PRE_EXPIRY_MS = 5 * 24 * 60 * 60 * 1000;

export function formatHalfPassUnits(units: number): string {
  const clean = Math.max(0, Math.floor(units || 0));
  const full = Math.floor(clean / 2);
  const half = clean % 2 === 1;
  if (full === 0 && !half) return "0 Passes";
  if (full === 0 && half) return "½ Pass";
  if (full === 1 && !half) return "1 Pass";
  if (half) return `${full}½ Passes`;
  return `${full} Passes`;
}

/**
 * Compute spendable consumer Sparks strictly from purchased + bonus buckets.
 * Creator `earnedSparks` are backed by CreatorVault USD and NEVER mixed into spendable balance
 * unless explicitly converted via `convertClearedVaultToSpendableSparks`.
 */
export function computeSpendableSparks(wallet: {
  purchasedSparks?: number | null;
  bonusSparks?: number | null;
} | null | undefined): number {
  if (!wallet) return 0;
  return Math.max(0, (wallet.purchasedSparks || 0) + (wallet.bonusSparks || 0));
}

/**
 * Resolve the authenticated PostgreSQL User record from a session payload
 */
export async function resolveDbUser(session: { id?: string; username?: string; email?: string } | null) {
  if (!session) return null;
  if (session.id) {
    const byId = await prisma.user.findUnique({
      where: { id: session.id },
      include: { wallet: true, membership: true, vault: true, profile: true },
    });
    if (byId) return byId;
  }
  if (session.username || session.email) {
    return prisma.user.findFirst({
      where: {
        OR: [
          ...(session.username ? [{ username: { equals: session.username, mode: "insensitive" as const } }] : []),
          ...(session.email ? [{ email: { equals: session.email, mode: "insensitive" as const } }] : []),
        ],
      },
      include: { wallet: true, membership: true, vault: true, profile: true },
    });
  }
  return null;
}

/**
 * Ensure a user has a SparksWallet row in PostgreSQL and reconcile spendable `balanceSparks`
 * strictly as `purchasedSparks + bonusSparks` (zero double-spend against CreatorVault).
 */
export async function ensureSparksWallet(userId: string, tx: Prisma.TransactionClient | typeof prisma = prisma) {
  let wallet = await tx.sparksWallet.findUnique({ where: { userId } });
  if (!wallet) {
    wallet = await tx.sparksWallet.create({
      data: {
        userId,
        purchasedSparks: 0,
        bonusSparks: 0,
        earnedSparks: 0,
        balanceSparks: 0,
      },
    });
  }
  const spendable = computeSpendableSparks(wallet);
  if (wallet.balanceSparks !== spendable) {
    wallet = await tx.sparksWallet.update({
      where: { id: wallet.id },
      data: { balanceSparks: spendable },
    });
  }
  return wallet;
}

/**
 * Ensure a creator has a CreatorVault row in PostgreSQL
 */
export async function ensureCreatorVault(userId: string, tx: Prisma.TransactionClient | typeof prisma = prisma) {
  let vault = await tx.creatorVault.findUnique({ where: { userId } });
  if (!vault) {
    vault = await tx.creatorVault.create({
      data: {
        userId,
        clearedBalanceUsd: 0,
        pendingHoldingUsd: 0,
        isEligibleForPayout: false,
      },
    });
  }
  return vault;
}

/**
 * Deduct spendable Sparks atomically across bonus -> purchased buckets ONLY.
 * Never touches `earnedSparks` (preventing double-spend against CreatorVault USD).
 * Returns the updated wallet merged with `{ bonusUsed, purchasedUsed }` for audit logging.
 */
export async function deductSpendableSparks(
  tx: Prisma.TransactionClient,
  userId: string,
  amount: number
) {
  if (amount <= 0) {
    throw new Error("Sparks amount must be greater than zero.");
  }

  const wallet = await ensureSparksWallet(userId, tx);
  const totalAvailable = computeSpendableSparks(wallet);
  if (totalAvailable < amount) {
    if (wallet.earnedSparks > 0) {
      throw new Error(
        `Insufficient spendable Sparks (${totalAvailable} available, ${amount} required). Creator Vault earnings are kept separate—convert cleared Vault USD into spendable Sparks from your Wallet.`
      );
    }
    throw new Error(
      `Insufficient Sparks balance. You have ${totalAvailable} Sparks, but ${amount} Sparks are required.`
    );
  }

  let remaining = amount;
  const deductBonus = Math.min(wallet.bonusSparks, remaining);
  remaining -= deductBonus;

  const deductPurchased = Math.min(wallet.purchasedSparks, remaining);
  remaining -= deductPurchased;

  const newBonus = wallet.bonusSparks - deductBonus;
  const newPurchased = wallet.purchasedSparks - deductPurchased;
  const newTotal = newBonus + newPurchased;

  const updated = await tx.sparksWallet.update({
    where: { id: wallet.id },
    data: {
      bonusSparks: newBonus,
      purchasedSparks: newPurchased,
      balanceSparks: newTotal,
      totalSpentSparks: { increment: amount },
    },
  });

  return {
    ...updated,
    bonusUsed: deductBonus,
    purchasedUsed: deductPurchased,
  };
}

/**
 * Credit creator earned Sparks & allocate 82% USD into CreatorVault pendingHoldingUsd
 * with an explicit 7-day `clearsAt` timestamp for automated clearing.
 */
export async function creditCreatorEarnings(
  tx: Prisma.TransactionClient,
  creatorUserId: string,
  sparksAmount: number,
  txType: "TIP_AUTHOR" | "FAST_PASS_UNLOCK",
  referenceId: string,
  note: string,
  breakdown?: { purchasedUsed?: number; bonusUsed?: number; halfPassUnitsUsed?: number }
) {
  const creatorWallet = await ensureSparksWallet(creatorUserId, tx);
  const spendable = computeSpendableSparks(creatorWallet);

  const updatedWallet = await tx.sparksWallet.update({
    where: { id: creatorWallet.id },
    data: {
      earnedSparks: { increment: sparksAmount },
      totalEarnedSparks: { increment: sparksAmount },
      balanceSparks: spendable,
    },
  });

  const grossUsd = sparksAmount * SPARK_USD_RATE;
  const creatorUsd = Number((grossUsd * CREATOR_SPLIT_RATIO).toFixed(3));
  const clearsAt = new Date(Date.now() + CREATOR_CLEARING_MS);

  await tx.sparksTransaction.create({
    data: {
      walletId: creatorWallet.id,
      amount: sparksAmount,
      purchasedUsed: breakdown?.purchasedUsed ?? 0,
      bonusUsed: breakdown?.bonusUsed ?? 0,
      halfPassUnitsUsed: breakdown?.halfPassUnitsUsed ?? 0,
      creatorUsd,
      clearsAt,
      clearedAt: null,
      type: txType,
      status: "COMPLETED",
      referenceId,
      note,
    },
  });

  const vault = await ensureCreatorVault(creatorUserId, tx);
  const newPending = Number((Number(vault.pendingHoldingUsd) + creatorUsd).toFixed(3));
  const clearedNum = Number(vault.clearedBalanceUsd);

  await tx.creatorVault.update({
    where: { id: vault.id },
    data: {
      pendingHoldingUsd: newPending,
      isEligibleForPayout: clearedNum >= MIN_PAYOUT_THRESHOLD_USD,
    },
  });

  return { updatedWallet, creatorUsd, clearsAt };
}

/**
 * Idempotent 7-Day Holding Auto-Settlement Engine.
 * Safely backfills legacy earning rows lacking `clearsAt` and atomically moves matured
 * `pendingHoldingUsd` into `clearedBalanceUsd` without any possibility of double-clearing.
 */
export async function settleMaturedCreatorEarnings(userId: string) {
  const now = new Date();

  return prisma.$transaction(async (tx) => {
    const wallet = await ensureSparksWallet(userId, tx);
    let vault = await ensureCreatorVault(userId, tx);

    // 1. Backfill legacy earning transactions created before `clearsAt` existed
    if (Number(vault.pendingHoldingUsd) > 0) {
      const legacyRows = await tx.sparksTransaction.findMany({
        where: {
          walletId: wallet.id,
          type: { in: ["TIP_AUTHOR", "FAST_PASS_UNLOCK"] },
          amount: { gt: 0 },
          clearsAt: null,
          clearedAt: null,
        },
      });

      for (const row of legacyRows) {
        const computedUsd = Number((row.amount * SPARK_USD_RATE * CREATOR_SPLIT_RATIO).toFixed(2));
        const computedClearsAt = new Date(row.createdAt.getTime() + CREATOR_CLEARING_MS);
        await tx.sparksTransaction.update({
          where: { id: row.id },
          data: {
            creatorUsd: row.creatorUsd ?? computedUsd,
            clearsAt: computedClearsAt,
          },
        });
      }
    }

    // 2. Find all matured, uncleared creator earning transactions
    const maturedRows = await tx.sparksTransaction.findMany({
      where: {
        walletId: wallet.id,
        type: { in: ["TIP_AUTHOR", "FAST_PASS_UNLOCK"] },
        amount: { gt: 0 },
        clearedAt: null,
        clearsAt: { lte: now },
      },
    });

    if (maturedRows.length === 0) {
      return { settledUsd: 0, settledCount: 0, vault };
    }

    let claimedUsd = 0;
    let claimedCount = 0;

    for (const row of maturedRows) {
      const claim = await tx.sparksTransaction.updateMany({
        where: { id: row.id, clearedAt: null },
        data: { clearedAt: now },
      });
      if (claim.count === 1) {
        const rowUsd =
          row.creatorUsd !== null && row.creatorUsd !== undefined
            ? Number(row.creatorUsd)
            : Number((row.amount * SPARK_USD_RATE * CREATOR_SPLIT_RATIO).toFixed(2));
        claimedUsd = Number((claimedUsd + rowUsd).toFixed(2));
        claimedCount += 1;
      }
    }

    if (claimedCount === 0 || claimedUsd <= 0) {
      return { settledUsd: 0, settledCount: 0, vault };
    }

    const currentPending = Number(vault.pendingHoldingUsd);
    const currentCleared = Number(vault.clearedBalanceUsd);
    const actualMoveUsd = Number(Math.min(currentPending, claimedUsd).toFixed(2));

    if (actualMoveUsd > 0) {
      const nextPending = Number(Math.max(0, currentPending - actualMoveUsd).toFixed(2));
      const nextCleared = Number((currentCleared + actualMoveUsd).toFixed(2));
      vault = await tx.creatorVault.update({
        where: { id: vault.id },
        data: {
          pendingHoldingUsd: nextPending,
          clearedBalanceUsd: nextCleared,
          isEligibleForPayout: nextCleared >= MIN_PAYOUT_THRESHOLD_USD,
        },
      });
    }

    return {
      settledUsd: actualMoveUsd,
      settledCount: claimedCount,
      vault,
    };
  });
}

/**
 * Atomically convert Cleared Creator Vault USD into Spendable Wallet Sparks ($1.00 = 100 Sparks).
 * Deducts both `CreatorVault.clearedBalanceUsd` and `SparksWallet.earnedSparks` while crediting
 * `SparksWallet.purchasedSparks`, preventing any double-spend.
 */
export async function convertClearedVaultToSpendableSparks(userId: string, requestedUsd: number) {
  const cleanUsd = Number((Number(requestedUsd) || 0).toFixed(2));
  if (cleanUsd < 1) {
    throw new Error("Minimum conversion amount is $1.00 USD (100 Sparks).");
  }

  await settleMaturedCreatorEarnings(userId);

  return prisma.$transaction(async (tx) => {
    const vault = await ensureCreatorVault(userId, tx);
    const clearedUsd = Number(vault.clearedBalanceUsd);
    if (clearedUsd < cleanUsd) {
      throw new Error(
        `Insufficient cleared Creator Vault balance ($${clearedUsd.toFixed(2)} available, $${cleanUsd.toFixed(2)} requested).`
      );
    }

    const sparksToCredit = Math.round(cleanUsd / SPARK_USD_RATE); // $1.00 = 100 Sparks
    const earnedEquivalent = Math.round(cleanUsd / (SPARK_USD_RATE * CREATOR_SPLIT_RATIO));

    const newCleared = Number((clearedUsd - cleanUsd).toFixed(2));
    const updatedVault = await tx.creatorVault.update({
      where: { id: vault.id },
      data: {
        clearedBalanceUsd: newCleared,
        isEligibleForPayout: newCleared >= MIN_PAYOUT_THRESHOLD_USD,
      },
    });

    const wallet = await ensureSparksWallet(userId, tx);
    const deductEarned = Math.min(wallet.earnedSparks, earnedEquivalent);
    const newPurchased = wallet.purchasedSparks + sparksToCredit;
    const newSpendable = newPurchased + wallet.bonusSparks;

    const updatedWallet = await tx.sparksWallet.update({
      where: { id: wallet.id },
      data: {
        earnedSparks: wallet.earnedSparks - deductEarned,
        purchasedSparks: newPurchased,
        balanceSparks: newSpendable,
      },
    });

    await tx.sparksTransaction.create({
      data: {
        walletId: wallet.id,
        amount: sparksToCredit,
        purchasedUsed: sparksToCredit,
        bonusUsed: 0,
        creatorUsd: -cleanUsd,
        type: "VAULT_TO_WALLET",
        status: "COMPLETED",
        referenceId: vault.id,
        note: `Converted $${cleanUsd.toFixed(2)} Cleared Creator Vault earnings into ${sparksToCredit.toLocaleString()} spendable Sparks`,
      },
    });

    await tx.notification
      .create({
        data: {
          userId,
          type: "SYSTEM",
          title: `⚡ Converted $${cleanUsd.toFixed(2)} Vault Earnings → +${sparksToCredit.toLocaleString()} Sparks`,
          message: `You transferred $${cleanUsd.toFixed(2)} USD from your Cleared Creator Vault into ${sparksToCredit.toLocaleString()} spendable Sparks. New wallet balance: ${newSpendable.toLocaleString()} Sparks.`,
          actionTaken: `Vault → Wallet (+${sparksToCredit} ⚡)`,
          isAppealable: false,
        },
      })
      .catch(() => {});

    return {
      sparksCredited: sparksToCredit,
      usdConverted: cleanUsd,
      newSpendableBalance: newSpendable,
      newClearedUsd: newCleared,
      wallet: updatedWallet,
      vault: updatedVault,
    };
  });
}

/**
 * Reconcile active non-expired ChapterPassGrant rows into `SparksWallet.halfPassUnits`,
 * and trigger an in-app pre-expiry notification when passes expire within 5 days.
 */
export async function reconcileActiveChapterPasses(
  userId: string,
  tx: Prisma.TransactionClient | typeof prisma = prisma
) {
  const now = new Date();
  const wallet = await ensureSparksWallet(userId, tx);

  const activeGrants = await tx.chapterPassGrant.findMany({
    where: {
      walletId: wallet.id,
      unitsRemaining: { gt: 0 },
      expiresAt: { gt: now },
    },
    orderBy: { expiresAt: "asc" },
  });

  const totalUnits = activeGrants.reduce((sum, g) => sum + g.unitsRemaining, 0);
  if (wallet.halfPassUnits !== totalUnits) {
    await tx.sparksWallet.update({
      where: { id: wallet.id },
      data: { halfPassUnits: totalUnits },
    });
  }

  // Pre-expiry reminder (within 5 days)
  const soonThreshold = new Date(now.getTime() + PASS_PRE_EXPIRY_MS);
  const expiringSoon = activeGrants.filter(
    (g) => g.expiresAt <= soonThreshold && !g.expiryNotifiedAt
  );
  if (expiringSoon.length > 0) {
    const expiringUnits = expiringSoon.reduce((s, g) => s + g.unitsRemaining, 0);
    const earliest = expiringSoon[0].expiresAt;
    await tx.chapterPassGrant.updateMany({
      where: { id: { in: expiringSoon.map((g) => g.id) }, expiryNotifiedAt: null },
      data: { expiryNotifiedAt: now },
    });
    await tx.notification
      .create({
        data: {
          userId,
          type: "SYSTEM",
          title: `⏳ ${formatHalfPassUnits(expiringUnits)} Expiring Soon`,
          message: `You have ${formatHalfPassUnits(expiringUnits)} expiring on ${earliest.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}. Use them on early-access Original Fiction chapters before they expire.`,
          actionTaken: "Chapter Pass Expiry Notice",
          isAppealable: false,
        },
      })
      .catch(() => {});
  }

  return {
    halfPassUnits: totalUnits,
    activeGrants,
    nextExpiryAt: activeGrants[0]?.expiresAt || null,
  };
}

/**
 * Grant monthly Chapter Passes (2 Half-Pass units per Full Pass) idempotently per billing cycle.
 */
export async function grantMonthlyChapterPasses(
  tx: Prisma.TransactionClient,
  userId: string,
  tier: string,
  fullPassesCount: number,
  billingCycleRef: string,
  source: "MEMBERSHIP_SUBSCRIPTION" | "MEMBERSHIP_RENEWAL"
) {
  if (fullPassesCount <= 0) return null;

  const existing = await tx.chapterPassGrant.findUnique({
    where: { billingCycleRef },
  });
  if (existing) return existing;

  const wallet = await ensureSparksWallet(userId, tx);
  const units = fullPassesCount * 2;
  const expiresAt = new Date(Date.now() + PASS_EXPIRY_MS);

  const grant = await tx.chapterPassGrant.create({
    data: {
      walletId: wallet.id,
      unitsGranted: units,
      unitsRemaining: units,
      source,
      tier,
      billingCycleRef,
      expiresAt,
    },
  });

  await reconcileActiveChapterPasses(userId, tx);
  return grant;
}

/**
 * Atomically deduct `unitsNeeded` Half-Pass units in FIFO order (earliest expiring first).
 */
export async function deductChapterPassUnits(
  tx: Prisma.TransactionClient,
  userId: string,
  unitsNeeded: number
) {
  if (unitsNeeded <= 0) return { unitsDeducted: 0, remainingUnits: 0 };

  const { halfPassUnits, activeGrants } = await reconcileActiveChapterPasses(userId, tx);
  if (halfPassUnits < unitsNeeded) {
    throw new Error(
      `Insufficient Chapter Passes. You have ${formatHalfPassUnits(halfPassUnits)}, but ${formatHalfPassUnits(unitsNeeded)} required.`
    );
  }

  let remainingToDeduct = unitsNeeded;
  for (const grant of activeGrants) {
    if (remainingToDeduct <= 0) break;
    const take = Math.min(grant.unitsRemaining, remainingToDeduct);
    if (take > 0) {
      await tx.chapterPassGrant.update({
        where: { id: grant.id },
        data: { unitsRemaining: grant.unitsRemaining - take },
      });
      remainingToDeduct -= take;
    }
  }

  const wallet = await ensureSparksWallet(userId, tx);
  const newUnits = Math.max(0, halfPassUnits - unitsNeeded);
  await tx.sparksWallet.update({
    where: { id: wallet.id },
    data: { halfPassUnits: newUnits },
  });

  return { unitsDeducted: unitsNeeded, remainingUnits: newUnits };
}
