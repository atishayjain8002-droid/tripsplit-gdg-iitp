import React, {useMemo, useState} from 'react';
import {
  ArrowRight,
  Check,
  Copy,
  Lock,
  Unlock,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {MemberBalance, TripBundle, TripMember} from '../types/trip';
import {
  buildWhatsAppSettlementText,
  computeCategoryBreakdown,
  computeDailySpend,
  computeMinimumSettlements,
  countUnsettledDirectEdges,
  formatMoney,
} from '../utils/finance';

interface SettlementTabProps {
  bundle: TripBundle;
  balances: MemberBalance[];
  currentMember: TripMember | null;
  onToggleTripStatus: (status: 'active' | 'closed') => Promise<void>;
}

const CHART_COLORS = [
  '#1D4ED8',
  '#059669',
  '#D97706',
  '#7C3AED',
  '#0891B2',
  '#475569',
];

export const SettlementTab: React.FC<SettlementTabProps> = ({
  bundle,
  balances,
  currentMember,
  onToggleTripStatus,
}) => {
  const isAdmin = currentMember?.role === 'admin';
  const isClosed = bundle.trip.status === 'closed';
  const currency = bundle.trip.base_currency;

  const [copiedWhatsApp, setCopiedWhatsApp] = useState(false);

  const totalCents = useMemo(
    () => bundle.expenses.reduce((sum, e) => sum + e.amount_cents, 0),
    [bundle.expenses],
  );

  const perPersonAvgCents = useMemo(() => {
    const count = Math.max(1, bundle.members.length);
    return Math.round(totalCents / count);
  }, [totalCents, bundle.members.length]);

  const categoryBreakdown = useMemo(
    () => computeCategoryBreakdown(bundle.expenses),
    [bundle.expenses],
  );

  const dailySpend = useMemo(
    () => computeDailySpend(bundle.expenses, bundle.trip.start_date),
    [bundle.expenses, bundle.trip.start_date],
  );

  const {transfers} = useMemo(
    () => computeMinimumSettlements(balances),
    [balances],
  );

  const rawDirectEdges = useMemo(
    () => countUnsettledDirectEdges(bundle.expenses),
    [bundle.expenses],
  );

  const whatsappSummary = useMemo(
    () =>
      buildWhatsAppSettlementText(
        bundle.trip,
        balances,
        transfers,
        totalCents,
      ),
    [bundle.trip, balances, transfers, totalCents],
  );

  const handleCopyWhatsApp = async () => {
    try {
      await navigator.clipboard.writeText(whatsappSummary);
      setCopiedWhatsApp(true);
      setTimeout(() => setCopiedWhatsApp(false), 2200);
    } catch {
      setCopiedWhatsApp(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header / Close Trip Control */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span className="font-semibold text-indigo-700">
              {isClosed ? 'Final Closed Settlement' : 'Live Settlement Preview'}
            </span>
            <span aria-hidden="true">·</span>
            <span>{bundle.trip.name}</span>
          </div>
          <h2 className="text-xl font-bold text-slate-900">
            End-of-Trip Analytics & Settlement
          </h2>
          <p className="text-sm text-slate-600">
            {isClosed
              ? 'This trip is closed and expenses are locked. Admins can reopen anytime if an edit is needed.'
              : 'Preview live balances anytime, or close the trip to lock expenses and finalize transfers.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={handleCopyWhatsApp}
            className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-900 text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer"
          >
            {copiedWhatsApp ? (
              <>
                <Check className="w-4 h-4 text-emerald-600" />
                <span>Copied for WhatsApp</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4" />
                <span>Copy Settlement for WhatsApp</span>
              </>
            )}
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={() =>
                onToggleTripStatus(isClosed ? 'active' : 'closed')
              }
              className={`min-h-[44px] px-4 py-2 rounded-xl text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer ${
                isClosed
                  ? 'border border-slate-300 bg-white hover:bg-slate-50 text-slate-900'
                  : 'bg-indigo-700 hover:bg-indigo-800 text-white'
              }`}
            >
              {isClosed ? (
                <>
                  <Unlock className="w-4 h-4" />
                  <span>Reopen Trip</span>
                </>
              ) : (
                <>
                  <Lock className="w-4 h-4" />
                  <span>Close Trip</span>
                </>
              )}
            </button>
          )}
        </div>
      </section>

      {/* Top KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">Total Trip Cost</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {formatMoney(totalCents, currency)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">
            Per-Person Average
          </p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {formatMoney(perPersonAvgCents, currency)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">Expenses Logged</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">
            {bundle.expenses.length}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5">
          <p className="text-xs font-medium text-slate-500">
            Minimum Transfers
          </p>
          <p className="text-2xl font-bold font-mono tabular-nums text-indigo-700 mt-1">
            {transfers.length}
          </p>
        </div>
      </section>

      {/* Charts Row: Category Donut + Day-wise Bar Chart */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Category-wise Donut Chart */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Spending by Category
            </h3>
            <p className="text-xs text-slate-500">
              Share of total cost across stay, food, transport, and activities.
            </p>
          </div>

          {categoryBreakdown.length === 0 ? (
            <div className="h-60 flex items-center justify-center text-sm text-slate-500">
              Add expenses to see category distribution.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
              <div className="sm:col-span-6 h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categoryBreakdown.map((c) => ({
                        name: c.category,
                        value: Number((c.amountCents / 100).toFixed(2)),
                        cents: c.amountCents,
                      }))}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={52}
                      outerRadius={82}
                      paddingAngle={2}
                    >
                      {categoryBreakdown.map((entry, idx) => (
                        <Cell
                          key={entry.category}
                          fill={CHART_COLORS[idx % CHART_COLORS.length]}
                        />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(val) =>
                        formatMoney(
                          Math.round(Number(val ?? 0) * 100),
                          currency,
                        )
                      }
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="sm:col-span-6 space-y-2.5">
                {categoryBreakdown.map((item, idx) => {
                  const pct =
                    totalCents > 0
                      ? Math.round((item.amountCents / totalCents) * 100)
                      : 0;
                  return (
                    <div
                      key={item.category}
                      className="flex items-center justify-between text-xs gap-2"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-xs shrink-0"
                          style={{
                            backgroundColor:
                              CHART_COLORS[idx % CHART_COLORS.length],
                          }}
                        />
                        <span className="font-medium text-slate-700 truncate">
                          {item.category}
                        </span>
                      </div>
                      <span className="font-mono tabular-nums font-semibold text-slate-900 shrink-0">
                        {formatMoney(item.amountCents, currency)} ({pct}%)
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Day-wise Spending Bar Chart */}
        <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Day-wise Spending
            </h3>
            <p className="text-xs text-slate-500">
              Daily total outlay ordered chronologically across the trip.
            </p>
          </div>

          {dailySpend.length === 0 ? (
            <div className="h-60 flex items-center justify-center text-sm text-slate-500">
              Add expenses to visualize daily spending.
            </div>
          ) : (
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={dailySpend}
                  margin={{top: 8, right: 12, left: 0, bottom: 4}}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis
                    dataKey="dayLabel"
                    tick={{fontSize: 11, fill: '#475569'}}
                    axisLine={{stroke: '#cbd5e1'}}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{fontSize: 11, fill: '#475569'}}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    formatter={(val) =>
                      formatMoney(
                        Math.round(Number(val ?? 0) * 100),
                        currency,
                      )
                    }
                  />
                  <Bar
                    dataKey="amountMajor"
                    fill="#1D4ED8"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={48}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </section>

      {/* Paid vs Consumed Table + Minimum Transfers */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Paid vs Consumed Table */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="p-5 border-b border-slate-100">
            <h3 className="text-base font-bold text-slate-900">
              Paid vs. Consumed Breakdown
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Member</th>
                  <th className="py-3 px-4 text-right">Paid</th>
                  <th className="py-3 px-4 text-right">Consumed</th>
                  <th className="py-3 px-4 text-right">Net Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {balances.map((b) => {
                  const isPos = b.netCents > 0;
                  const isNeg = b.netCents < 0;
                  return (
                    <tr key={b.member.id} className="hover:bg-slate-50/60">
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">
                          {b.member.name}
                        </div>
                        <div className="text-xs text-slate-500 font-mono tabular-nums">
                          From {b.member.join_date}
                          {b.member.leave_date
                            ? ` to ${b.member.leave_date}`
                            : ''}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                        {formatMoney(b.paidCents, currency)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                        {formatMoney(b.consumedCents, currency)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div
                          className={`font-mono font-bold tabular-nums ${
                            isPos
                              ? 'text-emerald-700'
                              : isNeg
                                ? 'text-rose-700'
                                : 'text-slate-600'
                          }`}
                        >
                          {formatMoney(b.netCents, currency, {showSign: true})}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {isPos
                            ? 'Gets back'
                            : isNeg
                              ? 'Owes'
                              : 'Settled'}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Greedy Minimum-Transaction Debt Simplification */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="space-y-1">
            <h3 className="text-base font-bold text-slate-900">
              Minimum-Transaction Settlement
            </h3>
            <p className="text-xs text-slate-600">
              Circular debts (A → B → C → A) resolved via greedy matching
              {rawDirectEdges > transfers.length
                ? `: collapsed ${rawDirectEdges} direct obligations into ${transfers.length} transfer${transfers.length === 1 ? '' : 's'}.`
                : '.'}
            </p>
          </div>

          {transfers.length === 0 ? (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-medium text-emerald-800">
              All member balances are completely settled. No transfers needed.
            </div>
          ) : (
            <div className="space-y-2.5">
              {transfers.map((t, idx) => (
                <div
                  key={`${t.fromMemberId}-${t.toMemberId}`}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-2.5 min-w-0 text-sm font-semibold text-slate-900">
                    <span className="w-6 h-6 rounded-full bg-slate-900 text-white text-xs font-mono flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    <span className="truncate">{t.fromName}</span>
                    <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
                    <span className="truncate">{t.toName}</span>
                  </div>
                  <span className="text-base font-bold font-mono tabular-nums text-indigo-700 shrink-0">
                    {formatMoney(t.amountCents, currency)}
                  </span>
                </div>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={handleCopyWhatsApp}
            className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            {copiedWhatsApp ? (
              <>
                <Check className="w-4 h-4 text-emerald-400" />
                <span>WhatsApp Summary Copied!</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4" />
                <span>Copy Settlement for WhatsApp</span>
              </>
            )}
          </button>
        </div>
      </section>
    </div>
  );
};
