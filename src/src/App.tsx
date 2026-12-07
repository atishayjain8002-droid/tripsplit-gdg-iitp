import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  ArrowLeft,
  CheckSquare,
  ListChecks,
  Map as MapIcon,
  Plus,
  Receipt,
  Scale,
  Users,
} from 'lucide-react';
import {ChecklistTab} from './components/ChecklistTab';
import {ExpensesTab} from './components/ExpensesTab';
import {HomeView} from './components/HomeView';
import {MembersPanel} from './components/MembersPanel';
import {RoutePlannerTab} from './components/RoutePlannerTab';
import {SettlementTab} from './components/SettlementTab';
import {createSampleRajasthanTrip} from './data/sampleRajasthanTrip';
import {
  addMemberToTrip,
  createNewTrip,
  deleteChecklistItemFromTrip,
  deleteExpenseFromTrip,
  hasPendingMutations,
  joinTripWithCode,
  loadAllTrips,
  removeTrip,
  saveChecklistItemForTrip,
  saveExpenseForTrip,
  saveFullTripBundle,
  saveStopsForTrip,
  setTripStatus,
  subscribeToTripChanges,
  updateMemberInTrip,
} from './services/tripRepository';
import {
  ChecklistItem,
  CurrencyCode,
  Expense,
  MemberRole,
  TripBundle,
  TripMember,
  TripStop,
} from './types/trip';
import {computeMemberBalances, formatMoney} from './utils/finance';

type WorkspaceTab = 'expenses' | 'route' | 'members' | 'checklist' | 'settlement';

export default function App() {
  const [trips, setTrips] = useState<TripBundle[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTripId, setActiveTripId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('expenses');
  const [viewerByTrip, setViewerByTrip] = useState<Record<string, string>>({});

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showAddExpenseModal, setShowAddExpenseModal] = useState(false);
  const [initialJoinCode, setInitialJoinCode] = useState('');

  const isSilentFetchingRef = useRef(false);
  const lastSnapshotRef = useRef<string>('');

  const applyTripsIfChanged = useCallback((loaded: TripBundle[]) => {
    const serialized = JSON.stringify(loaded);
    if (serialized === lastSnapshotRef.current) return;
    lastSnapshotRef.current = serialized;
    setTrips(loaded);
  }, []);

  const silentRefetch = useCallback(async () => {
    if (isSilentFetchingRef.current || hasPendingMutations()) return;
    isSilentFetchingRef.current = true;
    try {
      const loaded = await loadAllTrips();
      if (!hasPendingMutations()) {
        applyTripsIfChanged(loaded);
      }
    } finally {
      isSilentFetchingRef.current = false;
    }
  }, [applyTripsIfChanged]);

  useEffect(() => {
    let mounted = true;
    const params = new URLSearchParams(window.location.search);
    const joinParam = params.get('join');
    if (joinParam) {
      setInitialJoinCode(joinParam.toUpperCase());
    }

    loadAllTrips().then((loaded) => {
      if (!mounted) return;
      applyTripsIfChanged(loaded);
      if (joinParam) {
        const matched = loaded.find(
          (b) => b.trip.join_code.toUpperCase() === joinParam.toUpperCase(),
        );
        if (matched) {
          setActiveTripId(matched.trip.id);
        }
      }
      setLoading(false);
    });

    const unsubscribeRealtime = subscribeToTripChanges(() => {
      void silentRefetch();
    });

    const pollInterval = window.setInterval(() => {
      void silentRefetch();
    }, 3000);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void silentRefetch();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      mounted = false;
      unsubscribeRealtime();
      window.clearInterval(pollInterval);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [applyTripsIfChanged, silentRefetch]);

  useEffect(() => {
    lastSnapshotRef.current = JSON.stringify(trips);
  }, [trips]);

  const activeBundle = useMemo(
    () => trips.find((t) => t.trip.id === activeTripId) ?? null,
    [trips, activeTripId],
  );

  const currentMember = useMemo<TripMember | null>(() => {
    if (!activeBundle) return null;
    const selectedId = viewerByTrip[activeBundle.trip.id];
    if (selectedId) {
      const found = activeBundle.members.find((m) => m.id === selectedId);
      if (found) return found;
    }
    return (
      activeBundle.members.find((m) => m.role === 'admin') ??
      activeBundle.members[0] ??
      null
    );
  }, [activeBundle, viewerByTrip]);

  const activeBalances = useMemo(() => {
    if (!activeBundle) return [];
    return computeMemberBalances(activeBundle.members, activeBundle.expenses);
  }, [activeBundle]);

  const replaceBundleInState = (updated: TripBundle) => {
    setTrips((prev) =>
      prev.some((t) => t.trip.id === updated.trip.id)
        ? prev.map((t) => (t.trip.id === updated.trip.id ? updated : t))
        : [updated, ...prev],
    );
  };

  const handleLoadSampleTrip = async () => {
    const sample = createSampleRajasthanTrip();
    const updatedList = await saveFullTripBundle(sample);
    setTrips(updatedList);
    setActiveTripId(sample.trip.id);
    setActiveTab('expenses');
  };

  const handleCreateTrip = async (input: {
    name: string;
    origin: string;
    destination: string;
    startDate: string;
    endDate: string;
    currency: CurrencyCode;
    adminName: string;
  }) => {
    const created = await createNewTrip(input);
    setTrips((prev) => [created, ...prev]);
    setActiveTripId(created.trip.id);
    setActiveTab('route');
  };

  const handleJoinTrip = async (
    joinCode: string,
    memberName: string,
    joinDate: string,
  ): Promise<boolean> => {
    const res = await joinTripWithCode(joinCode, memberName, joinDate);
    if (!res) return false;
    replaceBundleInState(res.bundle);
    setViewerByTrip((prev) => ({
      ...prev,
      [res.bundle.trip.id]: res.member.id,
    }));
    setActiveTripId(res.bundle.trip.id);
    setActiveTab('expenses');
    return true;
  };

  const handleDeleteTrip = async (tripId: string) => {
    const remaining = await removeTrip(tripId);
    setTrips(remaining);
    if (activeTripId === tripId) {
      setActiveTripId(null);
    }
  };

  const handleAddMember = async (input: {
    name: string;
    role: MemberRole;
    joinDate: string;
  }) => {
    if (!activeBundle) return;
    const updated = await addMemberToTrip(activeBundle, input);
    replaceBundleInState(updated);
  };

  const handleUpdateMember = async (member: TripMember) => {
    if (!activeBundle) return;
    const updated = await updateMemberInTrip(activeBundle, member);
    replaceBundleInState(updated);
  };

  const handleSaveStops = async (stops: TripStop[]) => {
    if (!activeBundle) return;
    const updated = await saveStopsForTrip(activeBundle, stops);
    replaceBundleInState(updated);
  };

  const handleSaveExpense = async (expense: Expense) => {
    if (!activeBundle) return;
    const updated = await saveExpenseForTrip(activeBundle, expense);
    replaceBundleInState(updated);
  };

  const handleDeleteExpense = async (expenseId: string) => {
    if (!activeBundle) return;
    const updated = await deleteExpenseFromTrip(activeBundle, expenseId);
    replaceBundleInState(updated);
  };

  const handleSaveChecklistItem = async (item: ChecklistItem) => {
    if (!activeBundle) return;
    const updated = await saveChecklistItemForTrip(activeBundle, item);
    replaceBundleInState(updated);
  };

  const handleDeleteChecklistItem = async (itemId: string) => {
    if (!activeBundle) return;
    const updated = await deleteChecklistItemFromTrip(activeBundle, itemId);
    replaceBundleInState(updated);
  };

  const handleToggleTripStatus = async (status: 'active' | 'closed') => {
    if (!activeBundle) return;
    const updated = await setTripStatus(activeBundle, status);
    replaceBundleInState(updated);
  };

  const totalSpendCents = activeBundle
    ? activeBundle.expenses.reduce((s, e) => s + e.amount_cents, 0)
    : 0;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {/* Desktop Top Bar (Strict 3-zone contract) + Compact Mobile Header */}
      <header className="sticky top-0 z-30 h-14 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-7xl mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-8">
          {/* Zone 1: Brand / Back Control */}
          <div className="flex items-center gap-3 min-w-0 shrink-0">
            {activeBundle ? (
              <button
                type="button"
                onClick={() => setActiveTripId(null)}
                className="min-h-[44px] min-w-[44px] -ml-2 px-2 rounded-lg text-slate-700 hover:text-slate-900 hover:bg-slate-100 inline-flex items-center gap-2 transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4 shrink-0" />
                <span className="text-base font-bold tracking-tight whitespace-nowrap">
                  TripSplit
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setActiveTripId(null)}
                className="text-lg font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer"
              >
                TripSplit
              </button>
            )}
          </div>

          {/* Zone 2: Single-line Navigation Links (Desktop) */}
          {activeBundle ? (
            <nav
              aria-label="Trip sections"
              className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
            >
              {(
                [
                  {id: 'expenses', label: 'Expenses'},
                  {id: 'route', label: 'Route'},
                  {id: 'members', label: 'Members'},
                  {id: 'checklist', label: 'Checklist'},
                  {id: 'settlement', label: 'Settlement'},
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    activeTab === item.id
                      ? 'text-indigo-700 font-semibold border-b-2 border-indigo-700'
                      : 'hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </nav>
          ) : (
            <div className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
              <button
                type="button"
                onClick={handleLoadSampleTrip}
                className="hover:text-slate-900 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                Sample Trip
              </button>
            </div>
          )}

          {/* Zone 3: Single Primary Action */}
          <div className="flex items-center shrink-0">
            {activeBundle ? (
              <button
                type="button"
                disabled={activeBundle.trip.status === 'closed'}
                onClick={() => {
                  setActiveTab('expenses');
                  setShowAddExpenseModal(true);
                }}
                className="min-h-[40px] px-4 py-1.5 rounded-xl bg-indigo-700 hover:bg-indigo-800 disabled:bg-slate-300 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
              >
                <Plus className="w-4 h-4" />
                <span>Add Expense</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setShowCreateModal(true)}
                className="min-h-[40px] px-4 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>New Trip</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content Viewport */}
      <main className={`flex-1 ${activeBundle ? 'pb-24 md:pb-12' : 'pb-12'}`}>
        {loading ? (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-4">
            <div className="h-32 rounded-2xl bg-slate-200/70 animate-pulse" />
            <div className="h-64 rounded-2xl bg-slate-200/70 animate-pulse" />
          </div>
        ) : !activeBundle ? (
          <HomeView
            trips={trips}
            onSelectTrip={(id) => {
              setActiveTripId(id);
              setActiveTab('expenses');
            }}
            onLoadSampleTrip={handleLoadSampleTrip}
            onCreateTrip={handleCreateTrip}
            onJoinTrip={handleJoinTrip}
            onDeleteTrip={handleDeleteTrip}
            showCreateModal={showCreateModal}
            setShowCreateModal={setShowCreateModal}
            initialJoinCode={initialJoinCode}
          />
        ) : (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
            {/* Active Trip Context Header */}
            <section className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span className="font-mono font-semibold text-slate-800">
                    {activeBundle.trip.join_code}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {activeBundle.trip.origin} → {activeBundle.trip.destination}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    {activeBundle.trip.start_date} to {activeBundle.trip.end_date}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span
                    className={
                      activeBundle.trip.status === 'closed'
                        ? 'text-amber-700 font-semibold'
                        : 'text-emerald-700 font-semibold'
                    }
                  >
                    {activeBundle.trip.status === 'closed'
                      ? 'Closed'
                      : 'Active'}
                  </span>
                </div>
                <h1 className="text-2xl font-bold text-slate-900 truncate">
                  {activeBundle.trip.name}
                </h1>
              </div>

              <div className="flex flex-wrap items-center gap-4 shrink-0">
                <div>
                  <span className="text-xs text-slate-500 block">
                    Viewing As
                  </span>
                  <select
                    aria-label="Switch active member profile"
                    value={currentMember?.id ?? ''}
                    onChange={(e) =>
                      setViewerByTrip((prev) => ({
                        ...prev,
                        [activeBundle.trip.id]: e.target.value,
                      }))
                    }
                    className="mt-0.5 min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-900 cursor-pointer"
                  >
                    {activeBundle.members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name} ({m.role === 'admin' ? 'Admin' : 'Member'})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="h-9 w-px bg-slate-200 hidden sm:block" />

                <div>
                  <span className="text-xs text-slate-500 block">
                    Total Spent
                  </span>
                  <span className="text-lg font-bold font-mono tabular-nums text-slate-900">
                    {formatMoney(totalSpendCents, activeBundle.trip.base_currency)}
                  </span>
                </div>
              </div>
            </section>

            {/* Tab Views */}
            {activeTab === 'expenses' && (
              <ExpensesTab
                bundle={activeBundle}
                balances={activeBalances}
                currentMember={currentMember}
                onSaveExpense={handleSaveExpense}
                onDeleteExpense={handleDeleteExpense}
                showAddModal={showAddExpenseModal}
                setShowAddModal={setShowAddExpenseModal}
              />
            )}

            {activeTab === 'route' && (
              <RoutePlannerTab
                bundle={activeBundle}
                onSaveStops={handleSaveStops}
              />
            )}

            {activeTab === 'members' && (
              <MembersPanel
                bundle={activeBundle}
                currentMember={currentMember}
                onSelectViewer={(memberId) =>
                  setViewerByTrip((prev) => ({
                    ...prev,
                    [activeBundle.trip.id]: memberId,
                  }))
                }
                onAddMember={handleAddMember}
                onUpdateMember={handleUpdateMember}
              />
            )}

            {activeTab === 'checklist' && (
              <ChecklistTab
                bundle={activeBundle}
                onSaveItem={handleSaveChecklistItem}
                onDeleteItem={handleDeleteChecklistItem}
              />
            )}

            {activeTab === 'settlement' && (
              <SettlementTab
                bundle={activeBundle}
                balances={activeBalances}
                currentMember={currentMember}
                onToggleTripStatus={handleToggleTripStatus}
              />
            )}
          </div>
        )}
      </main>

      {/* Mobile Fixed Bottom Thumb-Zone Navigation (only inside an active trip, <= 15% mobile height combined with 56px header) */}
      {activeBundle && (
        <nav
          aria-label="Mobile trip navigation"
          className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-16 bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-5 items-center"
        >
          {(
            [
              {id: 'expenses', label: 'Expenses', Icon: Receipt},
              {id: 'route', label: 'Route', Icon: MapIcon},
              {id: 'members', label: 'Group', Icon: Users},
              {id: 'checklist', label: 'Pack', Icon: CheckSquare},
              {id: 'settlement', label: 'Settle', Icon: Scale},
            ] as const
          ).map(({id, label, Icon}) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`h-full min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                  active ? 'text-indigo-700' : 'text-slate-500'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-semibold tracking-tight whitespace-nowrap">
                  {label}
                </span>
              </button>
            );
          })}
        </nav>
      )}

      {/* Quiet Footer on Home */}
      {!activeBundle && (
        <footer className="border-t border-slate-200 bg-white py-6">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
            <span className="flex items-center gap-2 font-medium text-slate-700">
              <ListChecks className="w-4 h-4 text-indigo-700" />
              TripSplit — Multi-stop routes, fair member splits, and instant settlements.
            </span>
            <span>Deterministic integer-unit ledger</span>
          </div>
        </footer>
      )}
    </div>
  );
}
