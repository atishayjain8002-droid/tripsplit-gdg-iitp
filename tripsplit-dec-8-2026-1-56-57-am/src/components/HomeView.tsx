import React, {useState} from 'react';
import {
  ArrowRight,
  Calendar,
  Compass,
  FolderOpen,
  Plus,
  Trash2,
  UserPlus,
} from 'lucide-react';
import {CurrencyCode, TripBundle} from '../types/trip';
import {CURRENCY_META, formatMoney} from '../utils/finance';

interface HomeViewProps {
  trips: TripBundle[];
  onSelectTrip: (tripId: string) => void;
  onLoadSampleTrip: () => void;
  onCreateTrip: (input: {
    name: string;
    origin: string;
    destination: string;
    startDate: string;
    endDate: string;
    currency: CurrencyCode;
    adminName: string;
  }) => Promise<void>;
  onJoinTrip: (
    joinCode: string,
    memberName: string,
    joinDate: string,
  ) => Promise<boolean>;
  onDeleteTrip: (tripId: string) => void;
  showCreateModal: boolean;
  setShowCreateModal: (open: boolean) => void;
  initialJoinCode?: string;
}

const CURRENCIES: CurrencyCode[] = ['INR', 'USD', 'EUR', 'GBP', 'THB', 'JPY', 'AED'];

export const HomeView: React.FC<HomeViewProps> = ({
  trips,
  onSelectTrip,
  onLoadSampleTrip,
  onCreateTrip,
  onJoinTrip,
  onDeleteTrip,
  showCreateModal,
  setShowCreateModal,
  initialJoinCode = '',
}) => {
  const today = new Date().toISOString().slice(0, 10);
  const fiveDaysLater = new Date(Date.now() + 4 * 86_400_000)
    .toISOString()
    .slice(0, 10);

  const [name, setName] = useState('');
  const [origin, setOrigin] = useState('');
  const [destination, setDestination] = useState('');
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(fiveDaysLater);
  const [currency, setCurrency] = useState<CurrencyCode>('INR');
  const [adminName, setAdminName] = useState('');
  const [creating, setCreating] = useState(false);

  const [joinCode, setJoinCode] = useState(initialJoinCode);
  const [joinName, setJoinName] = useState('');
  const [joinDate, setJoinDate] = useState(today);
  const [joinError, setJoinError] = useState('');
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !origin.trim() || !destination.trim() || !adminName.trim()) {
      return;
    }
    setCreating(true);
    try {
      await onCreateTrip({
        name,
        origin,
        destination,
        startDate,
        endDate: endDate < startDate ? startDate : endDate,
        currency,
        adminName,
      });
      setName('');
      setOrigin('');
      setDestination('');
      setAdminName('');
      setShowCreateModal(false);
    } finally {
      setCreating(false);
    }
  };

  const handleJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setJoinError('');
    if (!joinCode.trim() || !joinName.trim()) {
      setJoinError('Enter both a join code and your name.');
      return;
    }
    const ok = await onJoinTrip(joinCode, joinName, joinDate);
    if (!ok) {
      setJoinError(
        'No trip matched that join code. Load the sample Rajasthan trip or verify the code.',
      );
    } else {
      setJoinCode('');
      setJoinName('');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10 space-y-10">
      {/* Hero Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-7 flex flex-col justify-between bg-white border border-slate-200 rounded-2xl p-6 sm:p-8">
          <div className="space-y-4">
            <p className="text-xs font-medium text-indigo-700 tracking-tight">
              Group Itinerary & Expense Ledger
            </p>
            <h1 className="text-3xl sm:text-4xl lg:text-[2.65rem] font-bold tracking-tight text-slate-900 leading-[1.15] text-balance">
              Plan multi-stop routes and split every rupee fairly.
            </h1>
            <p className="text-base text-slate-600 leading-relaxed max-w-2xl">
              Map your stops with travel modes and CO₂ estimates, auto-exclude late joiners from earlier bills, and close the trip with minimum WhatsApp-ready settlements.
            </p>
          </div>

          <div className="pt-6 mt-6 border-t border-slate-100 flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-3">
            <button
              type="button"
              onClick={onLoadSampleTrip}
              className="min-h-[46px] px-5 py-2.5 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Compass className="w-4 h-4 shrink-0" />
              <span>Load Sample Rajasthan Trip</span>
            </button>
            <button
              type="button"
              onClick={() => setShowCreateModal(true)}
              className="min-h-[46px] px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>Create New Trip</span>
            </button>
          </div>
        </div>

        <div className="lg:col-span-5 rounded-2xl overflow-hidden border border-slate-200 bg-slate-100 min-h-[220px] lg:min-h-full relative">
          {!heroImgFailed ? (
            <img
              src="/src/assets/images/tripsplit_hero_journey_1796641422596.jpg"
              alt="Travel notebook, brass compass, train tickets, and smartphone on slate stone"
              referrerPolicy="no-referrer"
              onError={() => setHeroImgFailed(true)}
              className="w-full h-full object-cover lg:h-full"
            />
          ) : (
            <div className="w-full h-full min-h-[220px] flex flex-col items-center justify-center p-8 bg-gradient-to-br from-slate-100 to-indigo-50 text-slate-600">
              <Compass className="w-10 h-10 text-indigo-700 mb-3" />
              <p className="text-sm font-semibold text-slate-900">
                Multi-Stop Route & Fair Settlement
              </p>
            </div>
          )}
        </div>
      </section>

      {/* Trips List + Join by Code */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Saved Trips */}
        <div className="lg:col-span-8 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold text-slate-900 tracking-tight">
              Your Trips
            </h2>
            <span className="text-sm text-slate-500 tabular-nums">
              {trips.length} {trips.length === 1 ? 'trip' : 'trips'}
            </span>
          </div>

          {trips.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-4">
              <div className="w-11 h-11 rounded-xl bg-slate-100 text-slate-600 mx-auto flex items-center justify-center">
                <FolderOpen className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-semibold text-slate-900">
                  No trips yet
                </h3>
                <p className="text-sm text-slate-600 max-w-md mx-auto">
                  Start with the pre-populated Rajasthan sample trip to explore late-joiner splits and route legs, or create your own trip.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={onLoadSampleTrip}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
                >
                  Load Sample Rajasthan Trip
                </button>
                <button
                  type="button"
                  onClick={() => setShowCreateModal(true)}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-900 text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
                >
                  Create New Trip
                </button>
              </div>
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-2xl divide-y divide-slate-100 overflow-hidden">
              {trips.map((bundle) => {
                const totalCents = bundle.expenses.reduce(
                  (sum, e) => sum + e.amount_cents,
                  0,
                );
                const activeCount = bundle.members.filter(
                  (m) => m.is_active,
                ).length;

                return (
                  <div
                    key={bundle.trip.id}
                    className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => onSelectTrip(bundle.trip.id)}
                      className="text-left flex-1 min-w-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 rounded-lg"
                    >
                      <div className="flex items-center gap-2 text-xs text-slate-500 mb-1">
                        <span className="font-mono font-medium text-slate-700">
                          {bundle.trip.join_code}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {bundle.trip.status === 'closed' ? 'Closed' : 'Active'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">
                          {bundle.stops.length} stops
                        </span>
                      </div>
                      <h3 className="text-lg font-bold text-slate-900 truncate">
                        {bundle.trip.name}
                      </h3>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-slate-600 mt-1">
                        <span>
                          {bundle.trip.origin} → {bundle.trip.destination}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <Calendar className="w-3.5 h-3.5 text-slate-400" />
                          {bundle.trip.start_date} to {bundle.trip.end_date}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">
                          {activeCount} active / {bundle.members.length} members
                        </span>
                      </div>
                    </button>

                    <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                      <div className="text-left sm:text-right">
                        <p className="text-xs text-slate-500">Total Spend</p>
                        <p className="text-base font-bold font-mono tabular-nums text-slate-900">
                          {formatMoney(totalCents, bundle.trip.base_currency)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onSelectTrip(bundle.trip.id)}
                        className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <span>Open</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${bundle.trip.name}`}
                        onClick={() => onDeleteTrip(bundle.trip.id)}
                        className="min-h-[44px] min-w-[44px] rounded-xl border border-slate-200 text-slate-500 hover:text-rose-600 hover:border-rose-200 hover:bg-rose-50 inline-flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Join Existing Trip via Invite Code */}
        <aside className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="space-y-1">
            <h2 className="text-lg font-bold text-slate-900">
              Join a Trip
            </h2>
            <p className="text-sm text-slate-600">
              Joining mid-trip? Enter the invite code and your join date so earlier bills stay excluded.
            </p>
          </div>

          <form onSubmit={handleJoinSubmit} className="space-y-3.5">
            <div>
              <label
                htmlFor="join-code-input"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Invite / Join Code
              </label>
              <input
                id="join-code-input"
                type="text"
                placeholder="e.g. RAJ-4821"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm font-mono uppercase text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
              />
            </div>

            <div>
              <label
                htmlFor="join-name-input"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Your Name
              </label>
              <input
                id="join-name-input"
                type="text"
                placeholder="e.g. Neha"
                value={joinName}
                onChange={(e) => setJoinName(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
              />
            </div>

            <div>
              <label
                htmlFor="join-date-input"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Join Date
              </label>
              <input
                id="join-date-input"
                type="date"
                value={joinDate}
                onChange={(e) => setJoinDate(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
              />
            </div>

            {joinError && (
              <p className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2">
                {joinError}
              </p>
            )}

            <button
              type="submit"
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              <span>Join Trip</span>
            </button>
          </form>
        </aside>
      </section>

      {/* Create New Trip Modal */}
      {showCreateModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-trip-title"
        >
          <div className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-2xl border border-slate-200 p-5 sm:p-6 max-h-[90vh] overflow-y-auto space-y-5">
            <div className="w-10 h-1.5 bg-slate-300 rounded-full mx-auto sm:hidden" />
            <div className="flex items-center justify-between">
              <h2
                id="create-trip-title"
                className="text-xl font-bold text-slate-900"
              >
                Create New Trip
              </h2>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="min-h-[44px] px-3 text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Cancel
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Trip Name
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Spiti Valley Roadtrip"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Origin City
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Chandigarh"
                    value={origin}
                    onChange={(e) => setOrigin(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Destination City
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Kaza"
                    value={destination}
                    onChange={(e) => setDestination(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Start Date
                  </label>
                  <input
                    type="date"
                    required
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    End Date
                  </label>
                  <input
                    type="date"
                    required
                    min={startDate}
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Base Currency
                  </label>
                  <select
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                  >
                    {CURRENCIES.map((c) => (
                      <option key={c} value={c}>
                        {CURRENCY_META[c].label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Your Name (Trip Admin)
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Aman"
                    value={adminName}
                    onChange={(e) => setAdminName(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-600"
                  />
                </div>
              </div>

              <div className="pt-2 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="min-h-[44px] px-5 py-2 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50"
                >
                  {creating ? 'Creating...' : 'Create Trip'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
