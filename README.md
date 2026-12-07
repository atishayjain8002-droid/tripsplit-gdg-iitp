# TripSplit — Collaborative Multi-Stop Group Trip & Expense Splitter

Built for the **GDG IIT Patna × Hack2Skill PromptWar Hackathon**.

**Live Demo:** https://tripsplit-gdg-iitp-te67.vercel.app/

## Overview
TripSplit is a real-time, multi-user collaborative web application that combines a multi-stop route planner with an intelligent, edge-case-aware group expense splitter and end-of-trip settlement engine.

## Tech Stack
- **Frontend:** React, TypeScript, Tailwind CSS, Lucide Icons, Recharts
- **Backend & Real-Time Database:** Supabase (PostgreSQL + Row-Level Security)
- **Deployment:** Vercel

## Key Features & Edge-Case Handling
1. **Multi-User Collaboration & Roles:** Shareable trip invite links and Join Codes with **Trip Admin** and **Member** roles backed by Supabase.
2. **Multi-Stop Route Timeline:** Add, edit, delete, and reorder stops between Origin and Destination with per-leg travel modes (Train, Flight, Cab, Bus, Car, Bike, Walking), arrival/departure timestamps, and stay durations.
3. **Late-Joiner & Early-Leaver Logic:** Every member stores a `join_date` and optional `leave_date`. When creating an expense on a given date, only active members (`join_date <= expense_date <= leave_date`) are pre-selected by default so late joiners are never unfairly charged for earlier expenses unless explicitly overridden by the Admin.
4. **Deterministic Rounding & Fixed Costs:** Supports Equal Split, Exact Amount Split, and Inherent/Fixed Advance Costs. Remainder paise/rupees on uneven splits (e.g., ₹100 ÷ 3) are distributed deterministically so split shares always sum to the exact expense total.
5. **Minimum-Transaction Debt Simplification:** On trip closure, resolves circular debts (`A → B → C → A`) using a greedy net-balance matching algorithm to produce the fewest possible settlement transfers.

## Extra Features Implemented
- **One-Click Sample Rajasthan Trip Loader:** Pre-populates the complete multi-day Rajasthan itinerary, late joiner (Neha on Day 4), and mid-trip stop insertion for instant testing.
- **Route Distance, Duration & CO₂ Estimator:** Visualizes per-leg travel estimates by transport mode without paid external map APIs.
- **Collaborative Trip Packing/Task Checklist & WhatsApp Settlement Export:** Shared group checklist and one-click formatted settlement summary for group chats.

## Local Setup
1. Clone the repository: `git clone https://github.com`
2. Install dependencies: `npm install react-is --legacy-peer-deps`
3. Copy `.env.example` to `.env` and add your `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
4. Run `supabase_schema.sql` in your Supabase SQL Editor.
5. Start the dev server: `npm run dev`
