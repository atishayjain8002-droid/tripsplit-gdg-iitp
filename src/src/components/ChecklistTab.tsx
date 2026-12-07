import React, {useMemo, useState} from 'react';
import {Check, Plus, Square, Trash2} from 'lucide-react';
import {generateId} from '../services/tripRepository';
import {
  ChecklistCategory,
  ChecklistItem,
  TripBundle,
} from '../types/trip';

interface ChecklistTabProps {
  bundle: TripBundle;
  onSaveItem: (item: ChecklistItem) => Promise<void>;
  onDeleteItem: (itemId: string) => Promise<void>;
}

const CHECKLIST_CATEGORIES: ChecklistCategory[] = [
  'Documents',
  'Clothing',
  'Gear & Tech',
  'Health & Toiletries',
  'Group Tasks',
];

export const ChecklistTab: React.FC<ChecklistTabProps> = ({
  bundle,
  onSaveItem,
  onDeleteItem,
}) => {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ChecklistCategory>('Group Tasks');
  const [assignedMemberId, setAssignedMemberId] = useState<string>('');
  const [dueDate, setDueDate] = useState<string>(bundle.trip.start_date);
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'done'>(
    'all',
  );
  const [assigneeFilter, setAssigneeFilter] = useState<string>('all');

  const memberMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const mem of bundle.members) m.set(mem.id, mem.name);
    return m;
  }, [bundle.members]);

  const completedCount = bundle.checklist.filter((c) => c.is_completed).length;
  const totalCount = bundle.checklist.length;
  const progressPct =
    totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  const filteredItems = useMemo(() => {
    return bundle.checklist.filter((item) => {
      if (statusFilter === 'pending' && item.is_completed) return false;
      if (statusFilter === 'done' && !item.is_completed) return false;
      if (
        assigneeFilter !== 'all' &&
        item.assigned_member_id !== assigneeFilter
      ) {
        return false;
      }
      return true;
    });
  }, [bundle.checklist, statusFilter, assigneeFilter]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const item: ChecklistItem = {
      id: generateId(),
      trip_id: bundle.trip.id,
      title: title.trim(),
      category,
      assigned_member_id: assignedMemberId || null,
      due_date: dueDate || null,
      is_completed: false,
      created_at: new Date().toISOString(),
    };
    await onSaveItem(item);
    setTitle('');
  };

  const handleToggle = async (item: ChecklistItem) => {
    await onSaveItem({...item, is_completed: !item.is_completed});
  };

  return (
    <div className="space-y-6">
      {/* Progress & Quick Add */}
      <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Collaborative Packing & Task Checklist
            </h2>
            <p className="text-sm text-slate-600">
              Assign shared gear, tickets, and pre-departure tasks across the group.
            </p>
          </div>
          <div className="text-left sm:text-right font-mono tabular-nums">
            <span className="text-lg font-bold text-slate-900">
              {completedCount}/{totalCount}
            </span>
            <span className="text-xs text-slate-500 block">
              {progressPct}% packed & ready
            </span>
          </div>
        </div>

        <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
          <div
            className="h-full bg-indigo-700 transition-all duration-200"
            style={{width: `${progressPct}%`}}
          />
        </div>

        <form
          onSubmit={handleAdd}
          className="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-1 items-end"
        >
          <div className="sm:col-span-5">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Item or Task
            </label>
            <input
              type="text"
              required
              placeholder="e.g. Carry portable first-aid kit"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Category
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as ChecklistCategory)}
              className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900"
            >
              {CHECKLIST_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Assign To
            </label>
            <select
              value={assignedMemberId}
              onChange={(e) => setAssignedMemberId(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900"
            >
              <option value="">Anyone</option>
              {bundle.members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-3 flex gap-2 items-end">
            <div className="flex-1">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Target Date
              </label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full min-h-[44px] px-2.5 py-2 rounded-xl border border-slate-300 text-xs font-mono text-slate-900"
              />
            </div>
            <button
              type="submit"
              className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add</span>
            </button>
          </div>
        </form>
      </section>

      {/* Filters & List */}
      <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-xl self-start">
            {(['all', 'pending', 'done'] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition-colors cursor-pointer ${
                  statusFilter === status
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {status === 'all'
                  ? 'All Items'
                  : status === 'pending'
                    ? 'Remaining'
                    : 'Completed'}
              </button>
            ))}
          </div>

          <select
            aria-label="Filter checklist by member"
            value={assigneeFilter}
            onChange={(e) => setAssigneeFilter(e.target.value)}
            className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
          >
            <option value="all">All Assignees</option>
            {bundle.members.map((m) => (
              <option key={m.id} value={m.id}>
                Assigned to {m.name}
              </option>
            ))}
          </select>
        </div>

        {filteredItems.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">
            No checklist items match this filter.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filteredItems.map((item) => {
              const assignee = item.assigned_member_id
                ? memberMap.get(item.assigned_member_id)
                : null;
              return (
                <div
                  key={item.id}
                  className="px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => handleToggle(item)}
                    className="flex items-center gap-3.5 min-w-0 flex-1 text-left min-h-[44px] cursor-pointer"
                  >
                    <span
                      className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 transition-colors ${
                        item.is_completed
                          ? 'bg-emerald-600 text-white'
                          : 'border border-slate-300 bg-white text-transparent'
                      }`}
                    >
                      {item.is_completed ? (
                        <Check className="w-4 h-4" />
                      ) : (
                        <Square className="w-4 h-4 opacity-0" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <p
                        className={`text-sm font-semibold truncate ${
                          item.is_completed
                            ? 'line-through text-slate-400'
                            : 'text-slate-900'
                        }`}
                      >
                        {item.title}
                      </p>
                      <p className="text-xs text-slate-500">
                        <span>{item.category}</span>
                        {assignee && (
                          <>
                            <span aria-hidden="true"> · </span>
                            <span>{assignee}</span>
                          </>
                        )}
                        {item.due_date && (
                          <>
                            <span aria-hidden="true"> · </span>
                            <span className="font-mono tabular-nums">
                              {item.due_date}
                            </span>
                          </>
                        )}
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    aria-label={`Remove ${item.title}`}
                    onClick={() => onDeleteItem(item.id)}
                    className="min-h-[44px] min-w-[44px] rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 inline-flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
