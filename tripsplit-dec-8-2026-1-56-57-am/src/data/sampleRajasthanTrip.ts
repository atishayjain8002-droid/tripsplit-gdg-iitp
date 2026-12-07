import {TripBundle} from '../types/trip';
import {computeEqualSplits} from '../utils/finance';

function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}-${Date.now()}`;
}

export function createSampleRajasthanTrip(): TripBundle {
  const tripId = makeId('trip');
  const day1 = '2026-12-10';
  const day2 = '2026-12-11';
  const day3 = '2026-12-12';
  const day4 = '2026-12-13';
  const day5 = '2026-12-14';
  const now = new Date().toISOString();

  const amanId = makeId('mem');
  const riyaId = makeId('mem');
  const karanId = makeId('mem');
  const nehaId = makeId('mem');

  const expHotelId = makeId('exp');
  const expDinnerId = makeId('exp');
  const expScooterId = makeId('exp');

  const hotelSplits = computeEqualSplits(900000, [amanId, riyaId, karanId]);
  const dinnerSplits = computeEqualSplits(240000, [amanId, riyaId, karanId]);
  const scooterSplits = computeEqualSplits(120000, [
    amanId,
    riyaId,
    karanId,
    nehaId,
  ]);

  const uniqueCode = `RAJ-${Math.floor(1000 + Math.random() * 9000)}`;

  return {
    trip: {
      id: tripId,
      name: 'Rajasthan Royal Circuit',
      origin: 'Delhi',
      destination: 'Udaipur',
      start_date: day1,
      end_date: day5,
      base_currency: 'INR',
      join_code: uniqueCode,
      status: 'active',
      closed_at: null,
      created_at: now,
    },
    members: [
      {
        id: amanId,
        trip_id: tripId,
        name: 'Aman',
        role: 'admin',
        join_date: day1,
        leave_date: null,
        is_active: true,
        avatar_color: '#1D4ED8',
        created_at: now,
      },
      {
        id: riyaId,
        trip_id: tripId,
        name: 'Riya',
        role: 'member',
        join_date: day1,
        leave_date: null,
        is_active: true,
        avatar_color: '#059669',
        created_at: now,
      },
      {
        id: karanId,
        trip_id: tripId,
        name: 'Karan',
        role: 'member',
        join_date: day1,
        leave_date: null,
        is_active: true,
        avatar_color: '#D97706',
        created_at: now,
      },
      {
        id: nehaId,
        trip_id: tripId,
        name: 'Neha',
        role: 'member',
        join_date: day4,
        leave_date: null,
        is_active: true,
        avatar_color: '#7C3AED',
        created_at: now,
      },
    ],
    stops: [
      {
        id: makeId('stop'),
        trip_id: tripId,
        position: 0,
        name: 'Delhi',
        stop_type: 'origin',
        arrival_datetime: null,
        departure_datetime: `${day1}T06:10`,
        stay_duration: 'Departure Hub',
        notes: 'Assemble at New Delhi Railway Station by 05:45.',
        mode_to_next: 'Train',
        leg_duration: '4h 35m',
        leg_distance_km: 298,
        leg_notes: 'Ajmer Shatabdi Express (Coach C4)',
        created_at: now,
      },
      {
        id: makeId('stop'),
        trip_id: tripId,
        position: 1,
        name: 'Jaipur',
        stop_type: 'stop',
        arrival_datetime: `${day1}T10:45`,
        departure_datetime: `${day3}T08:30`,
        stay_duration: '2 nights',
        notes: 'Amber Fort, Hawa Mahal, and Johari Bazaar dinner.',
        mode_to_next: 'Cab',
        leg_duration: '2h 15m',
        leg_distance_km: 135,
        leg_notes: 'NH48 highway Innova cab towards Ajmer',
        created_at: now,
      },
      {
        id: makeId('stop'),
        trip_id: tripId,
        position: 2,
        name: 'Ajmer',
        stop_type: 'stop',
        arrival_datetime: `${day3}T10:45`,
        departure_datetime: `${day3}T14:30`,
        stay_duration: '3h 45m',
        notes: 'Added on Day 3 between Jaipur and Pushkar: Dargah Sharif & Ana Sagar.',
        mode_to_next: 'Cab',
        leg_duration: '35m',
        leg_distance_km: 15,
        leg_notes: 'Short ghat road climb across Nag Pahar to Pushkar',
        created_at: now,
      },
      {
        id: makeId('stop'),
        trip_id: tripId,
        position: 3,
        name: 'Pushkar',
        stop_type: 'stop',
        arrival_datetime: `${day3}T15:05`,
        departure_datetime: `${day4}T09:00`,
        stay_duration: '1 night',
        notes: 'Brahma Temple, sunset ghat walk, Neha joins on Day 4 morning.',
        mode_to_next: 'Bus',
        leg_duration: '5h 30m',
        leg_distance_km: 278,
        leg_notes: 'Volvo AC sleeper/seater coach to Udaipur',
        created_at: now,
      },
      {
        id: makeId('stop'),
        trip_id: tripId,
        position: 4,
        name: 'Udaipur',
        stop_type: 'destination',
        arrival_datetime: `${day4}T14:30`,
        departure_datetime: `${day5}T20:00`,
        stay_duration: '2 days',
        notes: 'Lake Pichola, City Palace, and Fateh Sagar scooter loop.',
        mode_to_next: null,
        leg_duration: null,
        leg_distance_km: null,
        leg_notes: null,
        created_at: now,
      },
    ],
    expenses: [
      {
        id: expHotelId,
        trip_id: tripId,
        title: 'Jaipur Heritage Hotel (2 Nights)',
        amount_cents: 900000,
        category: 'Stay',
        expense_date: day1,
        paid_by_member_id: amanId,
        split_type: 'equal',
        is_fixed_advance: true,
        notes: 'Pre-booked fixed advance stay cost for Day 1–3 group (Aman, Riya, Karan).',
        created_at: now,
        splits: hotelSplits.map((s) => ({
          id: makeId('spl'),
          expense_id: expHotelId,
          member_id: s.memberId,
          share_cents: s.shareCents,
          admin_override: false,
        })),
      },
      {
        id: expDinnerId,
        trip_id: tripId,
        title: 'Chokhi Dhani Group Dinner',
        amount_cents: 240000,
        category: 'Food',
        expense_date: day2,
        paid_by_member_id: riyaId,
        split_type: 'equal',
        is_fixed_advance: false,
        notes: 'Day 2 traditional Rajasthani thali dinner.',
        created_at: now,
        splits: dinnerSplits.map((s) => ({
          id: makeId('spl'),
          expense_id: expDinnerId,
          member_id: s.memberId,
          share_cents: s.shareCents,
          admin_override: false,
        })),
      },
      {
        id: expScooterId,
        trip_id: tripId,
        title: 'Udaipur Scooter Rentals (2 Scooters)',
        amount_cents: 120000,
        category: 'Transport',
        expense_date: day4,
        paid_by_member_id: karanId,
        split_type: 'equal',
        is_fixed_advance: false,
        notes: 'Neha joined on Day 4 — split equally among all four members.',
        created_at: now,
        splits: scooterSplits.map((s) => ({
          id: makeId('spl'),
          expense_id: expScooterId,
          member_id: s.memberId,
          share_cents: s.shareCents,
          admin_override: false,
        })),
      },
    ],
    checklist: [
      {
        id: makeId('chk'),
        trip_id: tripId,
        title: 'Download Delhi–Jaipur Shatabdi e-tickets',
        category: 'Documents',
        assigned_member_id: amanId,
        due_date: day1,
        is_completed: true,
        created_at: now,
      },
      {
        id: makeId('chk'),
        trip_id: tripId,
        title: 'Carry driving license for Udaipur scooter rental',
        category: 'Documents',
        assigned_member_id: karanId,
        due_date: day4,
        is_completed: true,
        created_at: now,
      },
      {
        id: makeId('chk'),
        trip_id: tripId,
        title: 'Pack light evening jacket for Pushkar ghats',
        category: 'Clothing',
        assigned_member_id: riyaId,
        due_date: day3,
        is_completed: false,
        created_at: now,
      },
      {
        id: makeId('chk'),
        trip_id: tripId,
        title: '20,000mAh power bank & multi-port charger',
        category: 'Gear & Tech',
        assigned_member_id: nehaId,
        due_date: day4,
        is_completed: false,
        created_at: now,
      },
      {
        id: makeId('chk'),
        trip_id: tripId,
        title: 'Confirm Pushkar to Udaipur sleeper bus boarding point',
        category: 'Group Tasks',
        assigned_member_id: amanId,
        due_date: day3,
        is_completed: false,
        created_at: now,
      },
    ],
  };
}
