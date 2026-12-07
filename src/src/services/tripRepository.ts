import {isSupabaseConfigured, supabase} from '../lib/supabase';
import {
  ChecklistItem,
  CurrencyCode,
  Expense,
  MemberRole,
  Trip,
  TripBundle,
  TripMember,
  TripStop,
} from '../types/trip';

const STORAGE_KEY = 'tripsplit_bundles_v1';
const UNSYNCED_KEY = 'tripsplit_unsynced_ids_v1';

let pendingMutationCount = 0;

export function hasPendingMutations(): boolean {
  return pendingMutationCount > 0;
}

async function withMutationLock<T>(fn: () => Promise<T>): Promise<T> {
  pendingMutationCount += 1;
  try {
    return await fn();
  } finally {
    pendingMutationCount = Math.max(0, pendingMutationCount - 1);
  }
}

export function generateId(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `id-${Math.random().toString(36).slice(2, 10)}-${Date.now()}`;
}

export function generateJoinCode(origin: string): string {
  const letters = origin
    .replace(/[^a-zA-Z]/g, '')
    .toUpperCase()
    .slice(0, 3)
    .padEnd(3, 'X');
  const digits = Math.floor(1000 + Math.random() * 9000);
  return `${letters}-${digits}`;
}

function readLocalBundles(): TripBundle[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeLocalBundles(bundles: TripBundle[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(bundles));
  } catch {
    // Ignore quota errors cleanly
  }
}

function readUnsyncedTripIds(): Set<string> {
  try {
    const raw = localStorage.getItem(UNSYNCED_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed) : new Set();
  } catch {
    return new Set();
  }
}

function markTripUnsynced(tripId: string, unsynced: boolean): void {
  try {
    const set = readUnsyncedTripIds();
    if (unsynced) {
      set.add(tripId);
    } else {
      set.delete(tripId);
    }
    localStorage.setItem(UNSYNCED_KEY, JSON.stringify(Array.from(set)));
  } catch {
    // Ignore storage errors
  }
}

function upsertLocalBundle(bundle: TripBundle): TripBundle[] {
  const existing = readLocalBundles();
  const idx = existing.findIndex((b) => b.trip.id === bundle.trip.id);
  const next =
    idx >= 0
      ? existing.map((b, i) => (i === idx ? bundle : b))
      : [bundle, ...existing];
  writeLocalBundles(next);
  return next;
}

async function syncBundleToSupabase(bundle: TripBundle): Promise<boolean> {
  if (!isSupabaseConfigured) {
    markTripUnsynced(bundle.trip.id, true);
    return false;
  }
  try {
    const {error: tripErr} = await supabase.from('trips').upsert(bundle.trip);
    if (tripErr) {
      markTripUnsynced(bundle.trip.id, true);
      return false;
    }

    if (bundle.members.length > 0) {
      await supabase.from('trip_members').upsert(bundle.members);
    }
    if (bundle.stops.length > 0) {
      await supabase.from('trip_stops').upsert(bundle.stops);
    }
    await Promise.all(
      bundle.expenses.map(async (exp) => {
        const {splits, ...expRow} = exp;
        await supabase.from('expenses').upsert(expRow);
        if (splits.length > 0) {
          await supabase.from('expense_splits').upsert(splits);
        }
      }),
    );
    if (bundle.checklist.length > 0) {
      await supabase.from('checklist_items').upsert(bundle.checklist);
    }
    markTripUnsynced(bundle.trip.id, false);
    return true;
  } catch {
    markTripUnsynced(bundle.trip.id, true);
    return false;
  }
}

export async function loadAllTrips(): Promise<TripBundle[]> {
  const local = readLocalBundles();
  if (!isSupabaseConfigured) return local;

  try {
    const {data: trips, error} = await supabase
      .from('trips')
      .select('*')
      .order('created_at', {ascending: false});

    if (error || !trips) {
      return local;
    }

    const typedTrips = trips as Trip[];
    if (typedTrips.length === 0) {
      const unsyncedIds = readUnsyncedTripIds();
      const remainingUnsynced = local.filter((b) => unsyncedIds.has(b.trip.id));
      writeLocalBundles(remainingUnsynced);
      return remainingUnsynced;
    }

    const tripIds = typedTrips.map((t) => t.id);

    const [membersRes, stopsRes, expensesRes, checklistRes] = await Promise.all([
      supabase
        .from('trip_members')
        .select('*')
        .in('trip_id', tripIds)
        .order('created_at', {ascending: true}),
      supabase
        .from('trip_stops')
        .select('*')
        .in('trip_id', tripIds)
        .order('position', {ascending: true}),
      supabase
        .from('expenses')
        .select('*')
        .in('trip_id', tripIds)
        .order('expense_date', {ascending: true}),
      supabase
        .from('checklist_items')
        .select('*')
        .in('trip_id', tripIds)
        .order('created_at', {ascending: false}),
    ]);

    const rawExpenses = (expensesRes.data ?? []) as Array<
      Omit<Expense, 'splits'>
    >;
    const expIds = rawExpenses.map((e) => e.id);
    const splitsRes =
      expIds.length > 0
        ? await supabase
            .from('expense_splits')
            .select('*')
            .in('expense_id', expIds)
        : {data: []};

    const membersByTrip = new Map<string, TripMember[]>();
    for (const m of (membersRes.data ?? []) as TripMember[]) {
      const list = membersByTrip.get(m.trip_id) ?? [];
      list.push(m);
      membersByTrip.set(m.trip_id, list);
    }

    const stopsByTrip = new Map<string, TripStop[]>();
    for (const s of (stopsRes.data ?? []) as TripStop[]) {
      const list = stopsByTrip.get(s.trip_id) ?? [];
      list.push({
        ...s,
        position: Number(s.position),
        leg_distance_km:
          s.leg_distance_km !== null && s.leg_distance_km !== undefined
            ? Number(s.leg_distance_km)
            : null,
      });
      stopsByTrip.set(s.trip_id, list);
    }

    const splitsByExpense = new Map<string, Expense['splits']>();
    for (const sp of (splitsRes.data ?? []) as Expense['splits']) {
      const list = splitsByExpense.get(sp.expense_id) ?? [];
      list.push({
        ...sp,
        share_cents: Number(sp.share_cents),
      });
      splitsByExpense.set(sp.expense_id, list);
    }

    const expensesByTrip = new Map<string, Expense[]>();
    for (const e of rawExpenses) {
      const list = expensesByTrip.get(e.trip_id) ?? [];
      list.push({
        ...e,
        amount_cents: Number(e.amount_cents),
        splits: splitsByExpense.get(e.id) ?? [],
      });
      expensesByTrip.set(e.trip_id, list);
    }

    const checklistByTrip = new Map<string, ChecklistItem[]>();
    for (const item of (checklistRes.data ?? []) as ChecklistItem[]) {
      const list = checklistByTrip.get(item.trip_id) ?? [];
      list.push(item);
      checklistByTrip.set(item.trip_id, list);
    }

    const remoteBundles: TripBundle[] = typedTrips.map((trip) => ({
      trip,
      members: membersByTrip.get(trip.id) ?? [],
      stops: (stopsByTrip.get(trip.id) ?? []).sort(
        (a, b) => a.position - b.position,
      ),
      expenses: expensesByTrip.get(trip.id) ?? [],
      checklist: checklistByTrip.get(trip.id) ?? [],
    }));

    const remoteIds = new Set(remoteBundles.map((b) => b.trip.id));
    for (const id of remoteIds) {
      markTripUnsynced(id, false);
    }
    const unsyncedIds = readUnsyncedTripIds();
    const localUnsynced = local.filter(
      (b) => !remoteIds.has(b.trip.id) && unsyncedIds.has(b.trip.id),
    );

    const merged = [...localUnsynced, ...remoteBundles];
    writeLocalBundles(merged);
    return merged;
  } catch {
    return local;
  }
}

export function subscribeToTripChanges(onRemoteChange: () => void): () => void {
  if (!isSupabaseConfigured) {
    return () => {};
  }

  let debounceTimer: ReturnType<typeof setTimeout> | null = null;
  const triggerDebounced = () => {
    if (debounceTimer) {
      clearTimeout(debounceTimer);
    }
    debounceTimer = setTimeout(() => {
      debounceTimer = null;
      onRemoteChange();
    }, 150);
  };

  const channel = supabase
    .channel(`tripsplit-realtime-${Math.random().toString(36).slice(2, 8)}`)
    .on(
      'postgres_changes',
      {event: '*', schema: 'public', table: 'trips'},
      triggerDebounced,
    )
    .on(
      'postgres_changes',
      {event: '*', schema: 'public', table: 'trip_stops'},
      triggerDebounced,
    )
    .on(
      'postgres_changes',
      {event: '*', schema: 'public', table: 'trip_members'},
      triggerDebounced,
    )
    .on(
      'postgres_changes',
      {event: '*', schema: 'public', table: 'expenses'},
      triggerDebounced,
    )
    .on(
      'postgres_changes',
      {event: '*', schema: 'public', table: 'expense_splits'},
      triggerDebounced,
    )
    .on(
      'postgres_changes',
      {event: '*', schema: 'public', table: 'checklist_items'},
      triggerDebounced,
    )
    .subscribe();

  return () => {
    if (debounceTimer) {
      clearTimeout(debounceTimer);
    }
    void supabase.removeChannel(channel);
  };
}

export async function saveFullTripBundle(bundle: TripBundle): Promise<TripBundle[]> {
  return withMutationLock(async () => {
    const next = upsertLocalBundle(bundle);
    await syncBundleToSupabase(bundle);
    return next;
  });
}

export async function createNewTrip(input: {
  name: string;
  origin: string;
  destination: string;
  startDate: string;
  endDate: string;
  currency: CurrencyCode;
  adminName: string;
}): Promise<TripBundle> {
  return withMutationLock(async () => {
    const tripId = generateId();
    const now = new Date().toISOString();
    const adminId = generateId();

    const bundle: TripBundle = {
      trip: {
        id: tripId,
        name: input.name.trim(),
        origin: input.origin.trim(),
        destination: input.destination.trim(),
        start_date: input.startDate,
        end_date: input.endDate,
        base_currency: input.currency,
        join_code: generateJoinCode(input.origin),
        status: 'active',
        closed_at: null,
        created_at: now,
      },
      members: [
        {
          id: adminId,
          trip_id: tripId,
          name: input.adminName.trim() || 'Trip Admin',
          role: 'admin',
          join_date: input.startDate,
          leave_date: null,
          is_active: true,
          avatar_color: '#1D4ED8',
          created_at: now,
        },
      ],
      stops: [
        {
          id: generateId(),
          trip_id: tripId,
          position: 0,
          name: input.origin.trim(),
          stop_type: 'origin',
          arrival_datetime: null,
          departure_datetime: `${input.startDate}T08:00`,
          stay_duration: 'Start',
          notes: null,
          mode_to_next: 'Cab',
          leg_duration: null,
          leg_distance_km: null,
          leg_notes: null,
          created_at: now,
        },
        {
          id: generateId(),
          trip_id: tripId,
          position: 1,
          name: input.destination.trim(),
          stop_type: 'destination',
          arrival_datetime: `${input.endDate}T12:00`,
          departure_datetime: null,
          stay_duration: null,
          notes: null,
          mode_to_next: null,
          leg_duration: null,
          leg_distance_km: null,
          leg_notes: null,
          created_at: now,
        },
      ],
      expenses: [],
      checklist: [],
    };

    upsertLocalBundle(bundle);
    await syncBundleToSupabase(bundle);
    return bundle;
  });
}

const AVATAR_COLORS = [
  '#1D4ED8',
  '#059669',
  '#D97706',
  '#7C3AED',
  '#0891B2',
  '#BE123C',
  '#4F46E5',
];

export async function joinTripWithCode(
  joinCode: string,
  memberName: string,
  joinDate: string,
): Promise<{bundle: TripBundle; member: TripMember} | null> {
  return withMutationLock(async () => {
    const cleanCode = joinCode.trim().toUpperCase();
    const all = await loadAllTrips();
    const match = all.find((b) => b.trip.join_code.toUpperCase() === cleanCode);
    if (!match) return null;

    const existingMember = match.members.find(
      (m) => m.name.trim().toLowerCase() === memberName.trim().toLowerCase(),
    );
    if (existingMember) {
      return {bundle: match, member: existingMember};
    }

    const newMember: TripMember = {
      id: generateId(),
      trip_id: match.trip.id,
      name: memberName.trim(),
      role: 'member',
      join_date: joinDate,
      leave_date: null,
      is_active: true,
      avatar_color: AVATAR_COLORS[match.members.length % AVATAR_COLORS.length],
      created_at: new Date().toISOString(),
    };

    const updated: TripBundle = {
      ...match,
      members: [...match.members, newMember],
    };
    upsertLocalBundle(updated);
    if (isSupabaseConfigured) {
      try {
        await supabase.from('trip_members').upsert(newMember);
      } catch {
        // fallback already saved
      }
    }
    return {bundle: updated, member: newMember};
  });
}

export async function addMemberToTrip(
  bundle: TripBundle,
  input: {name: string; role: MemberRole; joinDate: string},
): Promise<TripBundle> {
  return withMutationLock(async () => {
    const newMember: TripMember = {
      id: generateId(),
      trip_id: bundle.trip.id,
      name: input.name.trim(),
      role: input.role,
      join_date: input.joinDate,
      leave_date: null,
      is_active: true,
      avatar_color: AVATAR_COLORS[bundle.members.length % AVATAR_COLORS.length],
      created_at: new Date().toISOString(),
    };
    const updated: TripBundle = {
      ...bundle,
      members: [...bundle.members, newMember],
    };
    upsertLocalBundle(updated);
    if (isSupabaseConfigured) {
      try {
        await supabase.from('trip_members').upsert(newMember);
      } catch {
        // noop
      }
    }
    return updated;
  });
}

export async function updateMemberInTrip(
  bundle: TripBundle,
  member: TripMember,
): Promise<TripBundle> {
  return withMutationLock(async () => {
    const updated: TripBundle = {
      ...bundle,
      members: bundle.members.map((m) => (m.id === member.id ? member : m)),
    };
    upsertLocalBundle(updated);
    if (isSupabaseConfigured) {
      try {
        await supabase.from('trip_members').upsert(member);
      } catch {
        // noop
      }
    }
    return updated;
  });
}

export async function saveStopsForTrip(
  bundle: TripBundle,
  stops: TripStop[],
): Promise<TripBundle> {
  return withMutationLock(async () => {
    const normalized = stops.map((s, idx) => ({
      ...s,
      position: idx,
      stop_type:
        idx === 0
          ? ('origin' as const)
          : idx === stops.length - 1
            ? ('destination' as const)
            : ('stop' as const),
      mode_to_next: idx === stops.length - 1 ? null : (s.mode_to_next ?? 'Cab'),
    }));

    const updated: TripBundle = {...bundle, stops: normalized};
    upsertLocalBundle(updated);
    if (isSupabaseConfigured) {
      try {
        if (normalized.length > 0) {
          await supabase.from('trip_stops').upsert(normalized);
          const keepIds = new Set(normalized.map((s) => s.id));
          const staleIds = bundle.stops
            .map((s) => s.id)
            .filter((id) => !keepIds.has(id));
          if (staleIds.length > 0) {
            await supabase.from('trip_stops').delete().in('id', staleIds);
          }
        } else {
          await supabase.from('trip_stops').delete().eq('trip_id', bundle.trip.id);
        }
      } catch {
        // noop
      }
    }
    return updated;
  });
}

export async function saveExpenseForTrip(
  bundle: TripBundle,
  expense: Expense,
): Promise<TripBundle> {
  return withMutationLock(async () => {
    const exists = bundle.expenses.some((e) => e.id === expense.id);
    const expenses = exists
      ? bundle.expenses.map((e) => (e.id === expense.id ? expense : e))
      : [...bundle.expenses, expense];

    const updated: TripBundle = {...bundle, expenses};
    upsertLocalBundle(updated);
    if (isSupabaseConfigured) {
      try {
        const {splits, ...expRow} = expense;
        await supabase.from('expenses').upsert(expRow);
        await supabase
          .from('expense_splits')
          .delete()
          .eq('expense_id', expense.id);
        if (splits.length > 0) {
          await supabase.from('expense_splits').insert(splits);
        }
      } catch {
        // noop
      }
    }
    return updated;
  });
}

export async function deleteExpenseFromTrip(
  bundle: TripBundle,
  expenseId: string,
): Promise<TripBundle> {
  return withMutationLock(async () => {
    const updated: TripBundle = {
      ...bundle,
      expenses: bundle.expenses.filter((e) => e.id !== expenseId),
    };
    upsertLocalBundle(updated);
    if (isSupabaseConfigured) {
      try {
        await supabase.from('expenses').delete().eq('id', expenseId);
      } catch {
        // noop
      }
    }
    return updated;
  });
}

export async function saveChecklistItemForTrip(
  bundle: TripBundle,
  item: ChecklistItem,
): Promise<TripBundle> {
  return withMutationLock(async () => {
    const exists = bundle.checklist.some((c) => c.id === item.id);
    const checklist = exists
      ? bundle.checklist.map((c) => (c.id === item.id ? item : c))
      : [item, ...bundle.checklist];
    const updated: TripBundle = {...bundle, checklist};
    upsertLocalBundle(updated);
    if (isSupabaseConfigured) {
      try {
        await supabase.from('checklist_items').upsert(item);
      } catch {
        // noop
      }
    }
    return updated;
  });
}

export async function deleteChecklistItemFromTrip(
  bundle: TripBundle,
  itemId: string,
): Promise<TripBundle> {
  return withMutationLock(async () => {
    const updated: TripBundle = {
      ...bundle,
      checklist: bundle.checklist.filter((c) => c.id !== itemId),
    };
    upsertLocalBundle(updated);
    if (isSupabaseConfigured) {
      try {
        await supabase.from('checklist_items').delete().eq('id', itemId);
      } catch {
        // noop
      }
    }
    return updated;
  });
}

export async function setTripStatus(
  bundle: TripBundle,
  status: 'active' | 'closed',
): Promise<TripBundle> {
  return withMutationLock(async () => {
    const updatedTrip: Trip = {
      ...bundle.trip,
      status,
      closed_at: status === 'closed' ? new Date().toISOString() : null,
    };
    const updated: TripBundle = {...bundle, trip: updatedTrip};
    upsertLocalBundle(updated);
    if (isSupabaseConfigured) {
      try {
        await supabase
          .from('trips')
          .update({status, closed_at: updatedTrip.closed_at})
          .eq('id', bundle.trip.id);
      } catch {
        // noop
      }
    }
    return updated;
  });
}

export async function removeTrip(tripId: string): Promise<TripBundle[]> {
  return withMutationLock(async () => {
    markTripUnsynced(tripId, false);
    const next = readLocalBundles().filter((b) => b.trip.id !== tripId);
    writeLocalBundles(next);
    if (isSupabaseConfigured) {
      try {
        await supabase.from('trips').delete().eq('id', tripId);
      } catch {
        // noop
      }
    }
    return next;
  });
}
