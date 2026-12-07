import React, {useEffect, useMemo, useState} from 'react';
import {
  AlertCircle,
  Edit3,
  Lock,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import {generateId} from '../services/tripRepository';
import {
  Expense,
  ExpenseCategory,
  MemberBalance,
  SplitType,
  TripBundle,
  TripMember,
} from '../types/trip';
import {
  computeEqualSplits,
  CURRENCY_META,
  formatMoney,
  getTripDayNumber,
  isMemberActiveOnDate,
  toMinorUnits,
} from '../utils/finance';

interface ExpensesTabProps {
  bundle: TripBundle;
  balances: MemberBalance[];
  currentMember: TripMember | null;
  onSaveExpense: (expense: Expense) => Promise<void>;
  onDeleteExpense: (expenseId: string) => Promise<void>;
  showAddModal: boolean;
  setShowAddModal: (open: boolean) => void;
}

const CATEGORIES: ExpenseCategory[] = [
  'Stay',
  'Food',
  'Transport',
  'Activities',
  'Shopping',
  'Other',
];

export const ExpensesTab: React.FC<ExpensesTabProps> = ({
  bundle,
  balances,
  currentMember,
  onSaveExpense,
  onDeleteExpense,
  showAddModal,
  setShowAddModal,
}) => {
  const isAdmin = currentMember?.role === 'admin';
  const isClosed = bundle.trip.status === 'closed';
  const currency = bundle.trip.base_currency;
  const currencySymbol = CURRENCY_META[currency]?.symbol ?? '₹';

  const [categoryFilter, setCategoryFilter] = useState<'All' | ExpenseCategory>(
    'All',
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);

  // Modal Form State
  const [title, setTitle] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('Food');
  const [expenseDate, setExpenseDate] = useState(bundle.trip.start_date);
  const [paidById, setPaidById] = useState(
    currentMember?.id ?? bundle.members[0]?.id ?? '',
  );
  const [splitType, setSplitType] = useState<SplitType>('equal');
  const [isFixedAdvance, setIsFixedAdvance] = useState(false);
  const [notes, setNotes] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [adminOverrideIds, setAdminOverrideIds] = useState<string[]>([]);
  const [exactAmounts, setExactAmounts] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');

  const memberMap = useMemo(() => {
    const m = new Map<string, TripMember>();
    for (const mem of bundle.members) m.set(mem.id, mem);
    return m;
  }, [bundle.members]);

  // Reset form when opening Add modal
  useEffect(() => {
    if (showAddModal && !editingExpense) {
      const defaultDate = bundle.trip.start_date;
      setTitle('');
      setAmountInput('');
      setCategory('Food');
      setExpenseDate(defaultDate);
      setPaidById(currentMember?.id ?? bundle.members[0]?.id ?? '');
      setSplitType('equal');
      setIsFixedAdvance(false);
      setNotes('');
      const eligible = bundle.members
        .filter((m) => isMemberActiveOnDate(m, defaultDate))
        .map((m) => m.id);
      setSelectedIds(eligible);
      setAdminOverrideIds([]);
      setExactAmounts({});
      setFormError('');
    }
  }, [showAddModal, editingExpense, bundle.members, bundle.trip.start_date, currentMember]);

  const openEditModal = (exp: Expense) => {
    setEditingExpense(exp);
    setTitle(exp.title);
    setAmountInput((exp.amount_cents / 100).toString());
    setCategory(exp.category);
    setExpenseDate(exp.expense_date);
    setPaidById(exp.paid_by_member_id);
    setSplitType(exp.split_type);
    setIsFixedAdvance(exp.is_fixed_advance);
    setNotes(exp.notes ?? '');
    setSelectedIds(exp.splits.map((s) => s.member_id));
    setAdminOverrideIds(
      exp.splits.filter((s) => s.admin_override).map((s) => s.member_id),
    );
    const exactMap: Record<string, string> = {};
    for (const sp of exp.splits) {
      exactMap[sp.member_id] = (sp.share_cents / 100).toString();
    }
    setExactAmounts(exactMap);
    setFormError('');
    setShowAddModal(true);
  };

  // Auto-select only active members whenever expenseDate changes for new entries
  const handleDateChange = (nextDate: string) => {
    setExpenseDate(nextDate);
    const eligible = bundle.members
      .filter((m) => isMemberActiveOnDate(m, nextDate))
      .map((m) => m.id);
    setSelectedIds(eligible);
    setAdminOverrideIds([]);
  };

  const toggleParticipant = (member: TripMember) => {
    const activeOnDate = isMemberActiveOnDate(member, expenseDate);
    if (!activeOnDate && !isAdmin) return;

    setSelectedIds((prev) => {
      const exists = prev.includes(member.id);
      if (exists) {
        setAdminOverrideIds((ov) => ov.filter((id) => id !== member.id));
        return prev.filter((id) => id !== member.id);
      } else {
        if (!activeOnDate && isAdmin) {
          setAdminOverrideIds((ov) => Array.from(new Set([...ov, member.id])));
        }
        return [...prev, member.id];
      }
    });
  };

  const totalCents = toMinorUnits(Number(amountInput));
  const equalPreview = useMemo(
    () => computeEqualSplits(totalCents, selectedIds),
    [totalCents, selectedIds],
  );

  const exactSumCents = useMemo(() => {
    return selectedIds.reduce((sum, id) => {
      return sum + toMinorUnits(Number(exactAmounts[id] || 0));
    }, 0);
  }, [selectedIds, exactAmounts]);

  const handleDistributeRemaining = () => {
    if (selectedIds.length === 0 || totalCents <= 0) return;
    const splits = computeEqualSplits(totalCents, selectedIds);
    const next: Record<string, string> = {};
    for (const s of splits) {
      next[s.memberId] = (s.shareCents / 100).toFixed(2);
    }
    setExactAmounts(next);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!title.trim()) {
      setFormError('Enter an expense title.');
      return;
    }
    if (totalCents <= 0) {
      setFormError('Enter an amount greater than 0.');
      return;
    }
    if (!paidById) {
      setFormError('Select who paid for this expense.');
      return;
    }
    if (selectedIds.length === 0) {
      setFormError('Select at least one member in the split.');
      return;
    }

    const expId = editingExpense?.id ?? generateId();
    let finalSplits: Expense['splits'] = [];

    if (splitType === 'equal') {
      const computed = computeEqualSplits(totalCents, selectedIds);
      finalSplits = computed.map((item) => ({
        id: generateId(),
        expense_id: expId,
        member_id: item.memberId,
        share_cents: item.shareCents,
        admin_override: adminOverrideIds.includes(item.memberId),
      }));
    } else {
      if (exactSumCents !== totalCents) {
        setFormError(
          `Exact shares (${formatMoney(exactSumCents, currency, {forceDecimals: true})}) must equal total (${formatMoney(totalCents, currency, {forceDecimals: true})}).`,
        );
        return;
      }
      finalSplits = selectedIds.map((memberId) => ({
        id: generateId(),
        expense_id: expId,
        member_id: memberId,
        share_cents: toMinorUnits(Number(exactAmounts[memberId] || 0)),
        admin_override: adminOverrideIds.includes(memberId),
      }));
    }

    const expense: Expense = {
      id: expId,
      trip_id: bundle.trip.id,
      title: title.trim(),
      amount_cents: totalCents,
      category,
      expense_date: expenseDate,
      paid_by_member_id: paidById,
      split_type: splitType,
      is_fixed_advance: isFixedAdvance,
      notes: notes.trim() || null,
      created_at: editingExpense?.created_at ?? new Date().toISOString(),
      splits: finalSplits,
    };

    await onSaveExpense(expense);
    setEditingExpense(null);
    setShowAddModal(false);
  };

  const filteredExpenses = useMemo(() => {
    return [...bundle.expenses]
      .sort((a, b) => b.expense_date.localeCompare(a.expense_date))
      .filter((exp) => {
        if (categoryFilter !== 'All' && exp.category !== categoryFilter) {
          return false;
        }
        if (
          searchQuery.trim() &&
          !exp.title.toLowerCase().includes(searchQuery.trim().toLowerCase())
        ) {
          return false;
        }
        return true;
      });
  }, [bundle.expenses, categoryFilter, searchQuery]);

  return (
    <div className="space-y-6">
      {/* Live Running Net Balances Strip */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Live Running Balances
            </h2>
            <p className="text-xs text-slate-500">
              Net balance = Paid minus Consumed share across active dates.
            </p>
          </div>
          {isClosed && (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-1.5 self-start">
              <Lock className="w-3.5 h-3.5" />
              Trip Closed (Reopen in Settlement to edit)
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {balances.map((b) => {
            const isPositive = b.netCents > 0;
            const isNegative = b.netCents < 0;
            return (
              <div
                key={b.member.id}
                className="rounded-xl border border-slate-200 p-3.5 bg-slate-50/50 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                    <span className="truncate">{b.member.name}</span>
                    {!b.member.is_active && (
                      <span className="text-xs text-rose-700 font-normal">
                        · Left
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                    Paid {formatMoney(b.paidCents, currency)} · Share{' '}
                    {formatMoney(b.consumedCents, currency)}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div
                    className={`text-sm font-bold font-mono tabular-nums ${
                      isPositive
                        ? 'text-emerald-700'
                        : isNegative
                          ? 'text-rose-700'
                          : 'text-slate-600'
                    }`}
                  >
                    {formatMoney(b.netCents, currency, {showSign: true})}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {isPositive
                      ? 'Gets back'
                      : isNegative
                        ? 'Owes'
                        : 'Settled'}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Filter Toolbar & Expense Ledger */}
      <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-100 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-sm">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search expenses..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full min-h-[44px] pl-10 pr-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600 focus:bg-white"
              />
            </div>

            {!isClosed && (
              <button
                type="button"
                onClick={() => {
                  setEditingExpense(null);
                  setShowAddModal(true);
                }}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add Expense</span>
              </button>
            )}
          </div>

          {/* Interactive Category Filter Segmented Control */}
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl overflow-x-auto">
            {(['All', ...CATEGORIES] as const).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  categoryFilter === cat
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {/* Ledger Rows */}
        {filteredExpenses.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <p className="text-base font-semibold text-slate-900">
              No matching expenses
            </p>
            <p className="text-sm text-slate-600">
              Log your first stay, meal, or transit ticket to track balances.
            </p>
            {!isClosed && (
              <button
                type="button"
                onClick={() => {
                  setEditingExpense(null);
                  setShowAddModal(true);
                }}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 text-white text-sm font-semibold cursor-pointer"
              >
                Log First Expense
              </button>
            )}
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredExpenses.map((exp) => {
              const payer = memberMap.get(exp.paid_by_member_id);
              const dayNum = getTripDayNumber(
                bundle.trip.start_date,
                exp.expense_date,
              );
              const splitText = exp.splits
                .map(
                  (s) =>
                    `${memberMap.get(s.member_id)?.name ?? 'Member'} (${formatMoney(s.share_cents, currency)})`,
                )
                .join(', ');
              const excludedCount = bundle.members.length - exp.splits.length;

              return (
                <div
                  key={exp.id}
                  className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="font-medium text-slate-700">
                        {exp.category}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {dayNum >= 1 ? `Day ${dayNum} · ` : ''}
                        {exp.expense_date}
                      </span>
                      {exp.is_fixed_advance && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-indigo-700 font-semibold">
                            Fixed Advance Cost
                          </span>
                        </>
                      )}
                      {excludedCount > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-slate-600">
                            {excludedCount} outside-date excluded
                          </span>
                        </>
                      )}
                    </div>

                    <h3 className="text-base font-bold text-slate-900 truncate">
                      {exp.title}
                    </h3>

                    <p className="text-xs text-slate-600">
                      Paid by{' '}
                      <span className="font-semibold text-slate-900">
                        {payer?.name ?? 'Unknown'}
                      </span>{' '}
                      · Split ({exp.split_type}): {splitText}
                    </p>
                    {exp.notes && (
                      <p className="text-xs text-slate-500">{exp.notes}</p>
                    )}
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                    <div className="text-left sm:text-right">
                      <p className="text-lg font-bold font-mono tabular-nums text-slate-900">
                        {formatMoney(exp.amount_cents, currency)}
                      </p>
                      <p className="text-xs text-slate-500 tabular-nums">
                        {exp.splits.length}{' '}
                        {exp.splits.length === 1 ? 'person' : 'people'}
                      </p>
                    </div>
                    {!isClosed && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          aria-label={`Edit ${exp.title}`}
                          onClick={() => openEditModal(exp)}
                          className="min-h-[44px] min-w-[44px] rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 inline-flex items-center justify-center cursor-pointer"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete ${exp.title}`}
                          onClick={() => onDeleteExpense(exp.id)}
                          className="min-h-[44px] min-w-[44px] rounded-xl border border-slate-200 text-slate-500 hover:text-rose-600 hover:border-rose-200 hover:bg-rose-50 inline-flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Add / Edit Expense Modal */}
      {showAddModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full sm:max-w-xl bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 p-5 sm:p-6 max-h-[92vh] overflow-y-auto space-y-5">
            <div className="w-10 h-1.5 bg-slate-300 rounded-full mx-auto sm:hidden" />
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">
                {editingExpense ? 'Edit Expense' : 'Add Trip Expense'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setEditingExpense(null);
                  setShowAddModal(false);
                }}
                className="min-h-[44px] px-3 text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Cancel
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Expense Title
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Jaipur Heritage Hotel"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Amount ({currencySymbol})
                  </label>
                  <input
                    type="number"
                    required
                    min="0.01"
                    step="0.01"
                    placeholder="0.00"
                    value={amountInput}
                    onChange={(e) => setAmountInput(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) =>
                      setCategory(e.target.value as ExpenseCategory)
                    }
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Expense Date
                  </label>
                  <input
                    type="date"
                    required
                    value={expenseDate}
                    onChange={(e) => handleDateChange(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 text-sm font-mono text-slate-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Paid By (1 Person)
                  </label>
                  <select
                    value={paidById}
                    onChange={(e) => setPaidById(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900"
                  >
                    {bundle.members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                        {!isMemberActiveOnDate(m, expenseDate)
                          ? ' (outside date)'
                          : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <label className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 flex items-center gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={isFixedAdvance}
                    onChange={(e) => setIsFixedAdvance(e.target.checked)}
                    className="w-4 h-4 accent-indigo-700"
                  />
                  <span className="text-xs font-semibold text-slate-800">
                    Inherent / Fixed Advance Cost
                  </span>
                </label>
              </div>

              {/* Split Type Segmented Control */}
              <div className="space-y-3 pt-1">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-semibold text-slate-700">
                    Split Among (auto-filtered for {expenseDate})
                  </span>
                  <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                    <button
                      type="button"
                      onClick={() => setSplitType('equal')}
                      className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                        splitType === 'equal'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600'
                      }`}
                    >
                      Equal Split
                    </button>
                    <button
                      type="button"
                      onClick={() => setSplitType('exact')}
                      className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                        splitType === 'exact'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600'
                      }`}
                    >
                      Exact Amounts
                    </button>
                  </div>
                </div>

                <div className="border border-slate-200 rounded-xl divide-y divide-slate-100">
                  {bundle.members.map((member) => {
                    const activeOnDate = isMemberActiveOnDate(
                      member,
                      expenseDate,
                    );
                    const isChecked = selectedIds.includes(member.id);
                    const lockedOut = !activeOnDate && !isAdmin;
                    const equalShare =
                      equalPreview.find((p) => p.memberId === member.id)
                        ?.shareCents ?? 0;

                    return (
                      <div
                        key={member.id}
                        className={`p-3 flex items-center justify-between gap-3 ${
                          !activeOnDate ? 'bg-slate-50/80' : 'bg-white'
                        }`}
                      >
                        <label
                          className={`flex items-center gap-3 min-w-0 flex-1 ${
                            lockedOut ? 'cursor-not-allowed opacity-70' : 'cursor-pointer'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={isChecked}
                            disabled={lockedOut}
                            onChange={() => toggleParticipant(member)}
                            className="w-5 h-5 accent-indigo-700 shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
                              <span>{member.name}</span>
                              {member.id === paidById && (
                                <span className="text-xs font-normal text-indigo-700">
                                  · Payer
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-slate-500">
                              {activeOnDate ? (
                                `Active on ${expenseDate}`
                              ) : member.join_date > expenseDate ? (
                                <span className="text-amber-700">
                                  Joined later ({member.join_date})
                                  {isAdmin
                                    ? ' · Admin override available'
                                    : ' · Excluded'}
                                </span>
                              ) : (
                                <span className="text-rose-700">
                                  Left earlier ({member.leave_date})
                                  {isAdmin
                                    ? ' · Admin override available'
                                    : ' · Excluded'}
                                </span>
                              )}
                            </div>
                          </div>
                        </label>

                        {splitType === 'equal' ? (
                          <span className="text-sm font-mono font-semibold tabular-nums text-slate-900 shrink-0">
                            {isChecked
                              ? formatMoney(equalShare, currency)
                              : '—'}
                          </span>
                        ) : (
                          <input
                            type="number"
                            min="0"
                            step="0.01"
                            disabled={!isChecked}
                            placeholder="0.00"
                            value={isChecked ? (exactAmounts[member.id] ?? '') : ''}
                            onChange={(e) =>
                              setExactAmounts((prev) => ({
                                ...prev,
                                [member.id]: e.target.value,
                              }))
                            }
                            className="w-28 min-h-[40px] px-2.5 py-1 rounded-lg border border-slate-300 text-right text-sm font-mono tabular-nums disabled:bg-slate-100"
                          />
                        )}
                      </div>
                    );
                  })}
                </div>

                {splitType === 'exact' && (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span
                      className={`font-mono tabular-nums font-semibold ${
                        exactSumCents === totalCents
                          ? 'text-emerald-700'
                          : 'text-amber-700'
                      }`}
                    >
                      Assigned: {formatMoney(exactSumCents, currency, {forceDecimals: true})}{' '}
                      / {formatMoney(totalCents, currency, {forceDecimals: true})}
                    </span>
                    <button
                      type="button"
                      onClick={handleDistributeRemaining}
                      className="text-indigo-700 font-semibold hover:underline cursor-pointer"
                    >
                      Auto-fill equal shares
                    </button>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Notes (optional)
                </label>
                <input
                  type="text"
                  placeholder="Receipt reference or booking note"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm text-slate-900"
                />
              </div>

              {formError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="pt-2 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setEditingExpense(null);
                    setShowAddModal(false);
                  }}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="min-h-[44px] px-5 py-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-sm font-semibold cursor-pointer"
                >
                  {editingExpense ? 'Update Expense' : 'Save Expense'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
