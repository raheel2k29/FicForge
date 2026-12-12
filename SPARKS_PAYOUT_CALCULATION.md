# FicForge — Sparks Payout Calculation Specification

**Reference Files:**  
- Constants: `src/lib/commerce.ts`  
- Earning & Vault Credit Logic: `src/lib/walletHelper.ts` (`creditCreatorEarnings`)  
- Withdrawal & Payout Request API: `src/app/api/creator-vault/route.ts` (`POST /api/creator-vault`)

---

## 1. Core Constants

| Constant | Value | Meaning |
| :--- | :--- | :--- |
| `SPARK_USD_RATE` | `$0.01` per Spark | `100 Sparks = $1.00 USD` gross face value |
| `CREATOR_SPLIT_RATIO` | `0.82` (**82%**) | Creator's net share of gross Sparks value |
| `PLATFORM_FEE_RATIO` | `0.18` (**18%**) | FicForge platform fee |
| `MIN_PAYOUT_THRESHOLD_USD` | `$50.00 USD` | Minimum **cleared** USD balance required to withdraw |
| `MIN_PAYOUT_THRESHOLD_SPARKS` | `5,000 Sparks` | Baseline Sparks threshold reference |
| `MIN_FAST_PASS_SPARKS` | `25 Sparks` | Minimum Fast Pass chapter price (`$0.25` gross / `$0.21` creator share rounded to 2 decimals) |

---

## 2. Step 1 — When a Creator Earns Sparks (Tip or Fast Pass Unlock)

Whenever a reader sends a tip (`TIP_AUTHOR`) or unlocks a Fast Pass chapter (`FAST_PASS_UNLOCK`):

1. **Gross USD Face Value:**
   $$\text{grossUsd} = \text{sparksAmount} \times 0.01$$
2. **Creator Share (82%):**
   $$\text{creatorUsd} = \text{round}_2(\text{grossUsd} \times 0.82)$$
3. **Platform Fee (18%):**
   $$\text{platformUsd} = \text{round}_2(\text{grossUsd} - \text{creatorUsd})$$
4. **Where it goes immediately:**
   - `SparksWallet.earnedSparks` increases by `sparksAmount`
   - `SparksWallet.totalEarnedSparks` increases by `sparksAmount`
   - `CreatorVault.pendingHoldingUsd` increases by `creatorUsd` *(7–14 day anti-fraud / chargeback clearing window)*

### Worked Earning Examples
| Event | Sparks Earned | Gross Face Value | Creator Vault Credit (82%) | Platform Fee (18%) |
| :--- | :---: | :---: | :---: | :---: |
| Fast Pass Unlock (min) | `25 Sparks` | `$0.25` | `$0.21` *(0.205 rounded)* | `$0.04` |
| Reader Tip | `100 Sparks` | `$1.00` | `$0.82` | `$0.18` |
| Reader Tip | `1,000 Sparks` | `$10.00` | `$8.20` | `$1.80` |
| Reader Tip / Multiple Unlocks | `6,100 Sparks` | `$61.00` | `$50.02` | `$10.98` |

> **Important:** Because of the **82% / 18% split**, a creator needs roughly **6,098 earned Sparks** (`6,098 × $0.01 × 0.82 = $50.0036`) to accumulate **$50.00 USD** in cleared Creator Vault earnings.

---

## 3. Step 2 — Clearing Buffer (`pendingHoldingUsd` → `clearedBalanceUsd`)

- New earnings land in **`pendingHoldingUsd`** for the **7–14 day** anti-fraud, refund, and chargeback clearing buffer.
- Once cleared, the balance moves into **`clearedBalanceUsd`**.
- Payout eligibility is determined strictly by:
  $$\text{isEligibleForPayout} = (\text{clearedBalanceUsd} \ge \$50.00)$$

---

## 4. Step 3 — When the Creator Checks Out / Requests a Withdrawal (`REQUEST_PAYOUT`)

When the creator submits a withdrawal on `/withdraw-funds` (`POST /api/creator-vault` with `action: "REQUEST_PAYOUT"`):

1. **PayPal Email Validation:**
   - Must have a valid `paypalEmail` provided or saved on `CreatorVault`.
2. **Amount Validation:**
   - If `amountUsd` is omitted/0, it defaults to the full `clearedBalanceUsd`.
   - Must satisfy:
     $$\$50.00 \le \text{withdrawAmount} \le \text{clearedBalanceUsd}$$
3. **Sparks Equivalent Deducted (`sparksDeducted`):**
   $$\text{sparksEquivalent} = \text{round}\!\left(\frac{\text{withdrawAmount}}{0.01 \times 0.82}\right) = \text{round}\!\left(\frac{\text{withdrawAmount}}{0.0082}\right)$$
   - `deductEarned = min(wallet.earnedSparks, sparksEquivalent)`
4. **Atomic Database Transaction (`prisma.$transaction`):**
   - `CreatorVault.clearedBalanceUsd` decreases by `withdrawAmount`
   - `CreatorVault.isEligibleForPayout` updates to `(newCleared >= 50.00)`
   - `SparksWallet.earnedSparks` decreases by `deductEarned` (and `balanceSparks` recalculates as `purchasedSparks + bonusSparks + newEarnedSparks`)
   - A `PayoutRequest` row is created with `status = "PENDING"`, `amountUsd = withdrawAmount`, and `sparksDeducted = deductEarned`
   - A notification is logged to the creator's inbox confirming the request is queued for the **1st & 15th** semi-monthly payout batch.

### Worked Withdrawal Example
Suppose a creator has **10,000 earned Sparks** cleared:
- Gross value: `10,000 × $0.01 = $100.00`
- Creator Vault `clearedBalanceUsd` (82%): **`$82.00 USD`**
- Creator requests full withdrawal of **`$82.00 USD`**:
  - Eligible? Yes (`$82.00 >= $50.00`)
  - `sparksEquivalent = round(82.00 / 0.0082) = 10,000 Sparks`
  - `CreatorVault.clearedBalanceUsd` becomes `$0.00`
  - `SparksWallet.earnedSparks` decreases by `10,000`
  - `PayoutRequest` created for **`$82.00 USD`** (`PENDING` until dispatched via PayPal Payouts on the 1st or 15th batch / Admin Finance Desk).

---

## 5. Summary Formula Cheat Sheet

- **Sparks → Creator USD:** $\text{Creator USD} = \text{Sparks} \times 0.01 \times 0.82 = \text{Sparks} \times \$0.0082$
- **Creator USD → Sparks Deducted:** $\text{Sparks} = \text{round}(\text{Withdraw USD} \div 0.0082)$
- **Consumer Wallet Distinction:** `purchasedSparks` and `bonusSparks` are consumer spending balances and **cannot** be cashed out; only `CreatorVault.clearedBalanceUsd` (generated from `earnedSparks` at 82%) can be withdrawn.
