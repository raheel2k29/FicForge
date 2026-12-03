import { prisma } from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import {
  CREATOR_SPLIT_RATIO,
  SPARK_USD_RATE,
  MIN_PAYOUT_THRESHOLD_USD,
} from "@/lib/commerce";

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
 * Ensure a user has a SparksWallet row in PostgreSQL and return total spendable Sparks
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
  const spendable = wallet.purchasedSparks + wallet.bonusSparks + wallet.earnedSparks;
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
 * Deduct spendable Sparks atomically across bonus -> purchased -> earned buckets,
 * and return the updated wallet.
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
  const totalAvailable = wallet.purchasedSparks + wallet.bonusSparks + wallet.earnedSparks;
  if (totalAvailable < amount) {
    throw new Error(
      `Insufficient Sparks balance. You have ${totalAvailable} Sparks, but ${amount} Sparks are required.`
    );
  }

  let remaining = amount;
  const deductBonus = Math.min(wallet.bonusSparks, remaining);
  remaining -= deductBonus;

  const deductPurchased = Math.min(wallet.purchasedSparks, remaining);
  remaining -= deductPurchased;

  const deductEarned = Math.min(wallet.earnedSparks, remaining);
  remaining -= deductEarned;

  const newBonus = wallet.bonusSparks - deductBonus;
  const newPurchased = wallet.purchasedSparks - deductPurchased;
  const newEarned = wallet.earnedSparks - deductEarned;
  const newTotal = newBonus + newPurchased + newEarned;

  return tx.sparksWallet.update({
    where: { id: wallet.id },
    data: {
      bonusSparks: newBonus,
      purchasedSparks: newPurchased,
      earnedSparks: newEarned,
      balanceSparks: newTotal,
      totalSpentSparks: { increment: amount },
    },
  });
}

/**
 * Credit creator earned Sparks & allocate 82% USD into CreatorVault pendingHoldingUsd
 * (7-14 day anti-fraud buffer before moving to clearedBalanceUsd).
 */
export async function creditCreatorEarnings(
  tx: Prisma.TransactionClient,
  creatorUserId: string,
  sparksAmount: number,
  txType: "TIP_AUTHOR" | "FAST_PASS_UNLOCK",
  referenceId: string,
  note: string
) {
  const creatorWallet = await ensureSparksWallet(creatorUserId, tx);
  const updatedWallet = await tx.sparksWallet.update({
    where: { id: creatorWallet.id },
    data: {
      earnedSparks: { increment: sparksAmount },
      totalEarnedSparks: { increment: sparksAmount },
      balanceSparks: creatorWallet.purchasedSparks + creatorWallet.bonusSparks + creatorWallet.earnedSparks + sparksAmount,
    },
  });

  await tx.sparksTransaction.create({
    data: {
      walletId: creatorWallet.id,
      amount: sparksAmount,
      type: txType,
      status: "COMPLETED",
      referenceId,
      note,
    },
  });

  // 82% Creator Share in USD
  const grossUsd = sparksAmount * SPARK_USD_RATE;
  const creatorUsd = Number((grossUsd * CREATOR_SPLIT_RATIO).toFixed(2));

  const vault = await ensureCreatorVault(creatorUserId, tx);
  const newPending = Number((Number(vault.pendingHoldingUsd) + creatorUsd).toFixed(2));
  const clearedNum = Number(vault.clearedBalanceUsd);

  await tx.creatorVault.update({
    where: { id: vault.id },
    data: {
      pendingHoldingUsd: newPending,
      isEligibleForPayout: clearedNum >= MIN_PAYOUT_THRESHOLD_USD,
    },
  });

  return { updatedWallet, creatorUsd };
}
