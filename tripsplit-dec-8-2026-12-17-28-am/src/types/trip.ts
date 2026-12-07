export type CurrencyCode = 'INR' | 'USD' | 'EUR' | 'GBP' | 'THB' | 'JPY' | 'AED';

export type MemberRole = 'admin' | 'member';

export type TravelMode =
  | 'Car'
  | 'Cab'
  | 'Bus'
  | 'Train'
  | 'Flight'
  | 'Bike/Two-wheeler'
  | 'Walking';

export type ExpenseCategory =
  | 'Stay'
  | 'Food'
  | 'Transport'
  | 'Activities'
  | 'Shopping'
  | 'Other';

export type SplitType = 'equal' | 'exact';

export type ChecklistCategory =
  | 'Documents'
  | 'Clothing'
  | 'Gear & Tech'
  | 'Health & Toiletries'
  | 'Group Tasks';

export interface Trip {
  id: string;
  name: string;
  origin: string;
  destination: string;
  start_date: string;
  end_date: string;
  base_currency: CurrencyCode;
  join_code: string;
  status: 'active' | 'closed';
  closed_at: string | null;
  created_at: string;
}

export interface TripMember {
  id: string;
  trip_id: string;
  name: string;
  role: MemberRole;
  join_date: string;
  leave_date: string | null;
  is_active: boolean;
  avatar_color: string;
  created_at: string;
}

export interface TripStop {
  id: string;
  trip_id: string;
  position: number;
  name: string;
  stop_type: 'origin' | 'stop' | 'destination';
  arrival_datetime: string | null;
  departure_datetime: string | null;
  stay_duration: string | null;
  notes: string | null;
  mode_to_next: TravelMode | null;
  leg_duration: string | null;
  leg_distance_km: number | null;
  leg_notes: string | null;
  created_at: string;
}

export interface ExpenseSplit {
  id: string;
  expense_id: string;
  member_id: string;
  share_cents: number;
  admin_override: boolean;
}

export interface Expense {
  id: string;
  trip_id: string;
  title: string;
  amount_cents: number;
  category: ExpenseCategory;
  expense_date: string;
  paid_by_member_id: string;
  split_type: SplitType;
  is_fixed_advance: boolean;
  notes: string | null;
  created_at: string;
  splits: ExpenseSplit[];
}

export interface ChecklistItem {
  id: string;
  trip_id: string;
  title: string;
  category: ChecklistCategory;
  assigned_member_id: string | null;
  due_date: string | null;
  is_completed: boolean;
  created_at: string;
}

export interface TripBundle {
  trip: Trip;
  members: TripMember[];
  stops: TripStop[];
  expenses: Expense[];
  checklist: ChecklistItem[];
}

export interface MemberBalance {
  member: TripMember;
  paidCents: number;
  consumedCents: number;
  netCents: number;
}

export interface SettlementTransfer {
  fromMemberId: string;
  fromName: string;
  toMemberId: string;
  toName: string;
  amountCents: number;
}
