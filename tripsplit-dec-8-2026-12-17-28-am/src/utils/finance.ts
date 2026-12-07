import {
  CurrencyCode,
  Expense,
  ExpenseCategory,
  MemberBalance,
  SettlementTransfer,
  Trip,
  TripMember,
} from '../types/trip';

export const CURRENCY_META: Record<
  CurrencyCode,
  {symbol: string; locale: string; label: string}
> = {
  INR: {symbol: '₹', locale: 'en-IN', label: 'INR (₹)'},
  USD: {symbol: '$', locale: 'en-US', label: 'USD ($)'},
  EUR: {symbol: '€', locale: 'de-DE', label: 'EUR (€)'},
  GBP: {symbol: '£', locale: 'en-GB', label: 'GBP (£)'},
  THB: {symbol: '฿', locale: 'th-TH', label: 'THB (฿)'},
  JPY: {symbol: '¥', locale: 'ja-JP', label: 'JPY (¥)'},
  AED: {symbol: 'AED ', locale: 'en-AE', label: 'AED'},
};

export function toMinorUnits(amount: number): number {
  if (!Number.isFinite(amount)) return 0;
  return Math.round(amount * 100);
}

export function fromMinorUnits(cents: number): number {
  return cents / 100;
}

export function formatMoney(
  cents: number,
  currency: CurrencyCode = 'INR',
  options?: {showSign?: boolean; forceDecimals?: boolean},
): string {
  const meta = CURRENCY_META[currency] ?? CURRENCY_META.INR;
  const absCents = Math.abs(Math.round(cents));
  const hasFraction = absCents % 100 !== 0;
  const decimals = options?.forceDecimals || hasFraction ? 2 : 0;
  const numeric = new Intl.NumberFormat(meta.locale, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(absCents / 100);

  const prefix =
    cents < 0 ? '-' : options?.showSign && cents > 0 ? '+' : '';
  return `${prefix}${meta.symbol}${numeric}`;
}

/**
 * Checks whether a member is active on a given ISO date (YYYY-MM-DD).
 * Rule: join_date <= expense_date && (leave_date == null || leave_date >= expense_date)
 */
export function isMemberActiveOnDate(
  member: TripMember,
  dateStr: string,
): boolean {
  if (!dateStr) return member.is_active;
  if (member.join_date > dateStr) return false;
  if (member.leave_date && member.leave_date < dateStr) return false;
  if (!member.leave_date && !member.is_active) return false;
  return true;
}

/**
 * Deterministic integer-cent equal split distributing remainder cents
 * one by one to participants so sum(shares) === totalCents always holds.
 */
export function computeEqualSplits(
  totalCents: number,
  participantIds: string[],
): Array<{memberId: string; shareCents: number}> {
  const cleanIds = Array.from(new Set(participantIds));
  if (cleanIds.length === 0 || totalCents <= 0) return [];
  const count = cleanIds.length;
  const base = Math.floor(totalCents / count);
  const remainder = totalCents % count;

  return cleanIds.map((memberId, index) => ({
    memberId,
    shareCents: base + (index < remainder ? 1 : 0),
  }));
}

/**
 * Computes per-member Paid, Consumed, and Net Balance in integer minor units.
 */
export function computeMemberBalances(
  members: TripMember[],
  expenses: Expense[],
): MemberBalance[] {
  const map = new Map<string, {paid: number; consumed: number}>();
  for (const m of members) {
    map.set(m.id, {paid: 0, consumed: 0});
  }

  for (const exp of expenses) {
    const payerEntry = map.get(exp.paid_by_member_id);
    if (payerEntry) {
      payerEntry.paid += exp.amount_cents;
    }
    for (const sp of exp.splits) {
      const splitEntry = map.get(sp.member_id);
      if (splitEntry) {
        splitEntry.consumed += sp.share_cents;
      }
    }
  }

  return members.map((member) => {
    const entry = map.get(member.id) ?? {paid: 0, consumed: 0};
    return {
      member,
      paidCents: entry.paid,
      consumedCents: entry.consumed,
      netCents: entry.paid - entry.consumed,
    };
  });
}

/**
 * Greedy minimum-transaction debt simplification.
 * Resolves circular debts (A -> B -> C -> A) by matching net debtors to net creditors.
 */
export function computeMinimumSettlements(
  balances: MemberBalance[],
): {transfers: SettlementTransfer[]; rawEdgeCount: number} {
  const creditors = balances
    .filter((b) => b.netCents > 0)
    .map((b) => ({
      id: b.member.id,
      name: b.member.name,
      remaining: b.netCents,
    }));

  const debtors = balances
    .filter((b) => b.netCents < 0)
    .map((b) => ({
      id: b.member.id,
      name: b.member.name,
      remaining: -b.netCents,
    }));

  const transfers: SettlementTransfer[] = [];

  while (creditors.length > 0 && debtors.length > 0) {
    creditors.sort((a, b) => b.remaining - a.remaining || a.id.localeCompare(b.id));
    debtors.sort((a, b) => b.remaining - a.remaining || a.id.localeCompare(b.id));

    const creditor = creditors[0];
    const debtor = debtors[0];
    const amount = Math.min(creditor.remaining, debtor.remaining);

    if (amount > 0) {
      transfers.push({
        fromMemberId: debtor.id,
        fromName: debtor.name,
        toMemberId: creditor.id,
        toName: creditor.name,
        amountCents: amount,
      });
    }

    creditor.remaining -= amount;
    debtor.remaining -= amount;

    if (creditor.remaining <= 0) creditors.shift();
    if (debtor.remaining <= 0) debtors.shift();
  }

  return {
    transfers,
    rawEdgeCount: creditors.length + debtors.length,
  };
}

export function countUnsettledDirectEdges(expenses: Expense[]): number {
  const pairs = new Set<string>();
  for (const exp of expenses) {
    for (const sp of exp.splits) {
      if (sp.member_id !== exp.paid_by_member_id && sp.share_cents > 0) {
        pairs.add(`${sp.member_id}->${exp.paid_by_member_id}`);
      }
    }
  }
  return pairs.size;
}

export function computeCategoryBreakdown(
  expenses: Expense[],
): Array<{category: ExpenseCategory; amountCents: number; count: number}> {
  const categories: ExpenseCategory[] = [
    'Stay',
    'Food',
    'Transport',
    'Activities',
    'Shopping',
    'Other',
  ];
  const totals = new Map<ExpenseCategory, {amount: number; count: number}>();
  for (const c of categories) totals.set(c, {amount: 0, count: 0});

  for (const exp of expenses) {
    const prev = totals.get(exp.category) ?? {amount: 0, count: 0};
    prev.amount += exp.amount_cents;
    prev.count += 1;
    totals.set(exp.category, prev);
  }

  return categories
    .map((category) => {
      const data = totals.get(category)!;
      return {category, amountCents: data.amount, count: data.count};
    })
    .filter((item) => item.amountCents > 0);
}

export function computeDailySpend(
  expenses: Expense[],
  tripStartDate: string,
): Array<{date: string; dayLabel: string; amountCents: number; amountMajor: number}> {
  const map = new Map<string, number>();
  for (const exp of expenses) {
    map.set(exp.expense_date, (map.get(exp.expense_date) ?? 0) + exp.amount_cents);
  }

  const startMs = new Date(`${tripStartDate}T00:00:00Z`).getTime();

  return Array.from(map.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, amountCents]) => {
      const currentMs = new Date(`${date}T00:00:00Z`).getTime();
      const dayNum = Math.round((currentMs - startMs) / 86_400_000) + 1;
      const shortDate = date.slice(5); // MM-DD
      return {
        date,
        dayLabel: dayNum >= 1 ? `Day ${dayNum} (${shortDate})` : shortDate,
        amountCents,
        amountMajor: Number((amountCents / 100).toFixed(2)),
      };
    });
}

export function getTripDayNumber(tripStartDate: string, targetDate: string): number {
  const s = new Date(`${tripStartDate}T00:00:00Z`).getTime();
  const t = new Date(`${targetDate}T00:00:00Z`).getTime();
  return Math.round((t - s) / 86_400_000) + 1;
}

export function buildWhatsAppSettlementText(
  trip: Trip,
  balances: MemberBalance[],
  transfers: SettlementTransfer[],
  totalCents: number,
): string {
  const lines: string[] = [
    `*${trip.name}* — Settlement Summary`,
    `${trip.origin} to ${trip.destination} (${trip.start_date} to ${trip.end_date})`,
    `Total Trip Spend: ${formatMoney(totalCents, trip.base_currency)}`,
    '',
    '*Member Balances:*',
  ];

  for (const b of balances) {
    const status =
      b.netCents > 0
        ? `gets back ${formatMoney(b.netCents, trip.base_currency)}`
        : b.netCents < 0
        ? `owes ${formatMoney(-b.netCents, trip.base_currency)}`
        : 'settled';
    lines.push(
      `• ${b.member.name}: Paid ${formatMoney(b.paidCents, trip.base_currency)} | Share ${formatMoney(b.consumedCents, trip.base_currency)} -> ${status}`,
    );
  }

  lines.push('');
  lines.push('*Minimum Transfers to Settle:*');
  if (transfers.length === 0) {
    lines.push('All balances are already settled!');
  } else {
    transfers.forEach((t, idx) => {
      lines.push(
        `${idx + 1}. ${t.fromName} -> ${t.toName}: ${formatMoney(t.amountCents, trip.base_currency)}`,
      );
    });
  }

  return lines.join('\n');
}
