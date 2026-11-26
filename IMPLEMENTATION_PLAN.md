# ManuFit Implementation Plan

## Screen-to-page mapping for the 12 design-reference screens

1. Landing / Home
   - Source: design-reference screenshots showing landing hero + feature cards
   - App page: `/`

2. How It Works
   - Source: design-reference screenshot with 5-step process
   - App page: `/how-it-works`

3. About / Founder
   - Source: design-reference screenshot with Manu profile and values
   - App page: `/about`

4. Client Daily Check-in
   - Source: design-reference screenshots of daily check-in and mobile variation
   - App page: `/daily-checkin` and `/daily-checkin/form`

5. Simple Portion Guide
   - Source: design-reference portion guide screen
   - App page: `/portion-guide`

6. Trainer Dashboard
   - Source: design-reference dashboard mockup
   - App page: `/` for trainer portal after login

7. Trainer Daily Check-ins
   - Source: trainer check-in board screenshot
   - App page: `/daily-checkin` within trainer portal

8. Trainer Clients
   - Source: client list screenshot
   - App page: `/admin/clients`

9. Trainer Measurements
   - Source: measurement page screenshot
   - App page: `/measurements` or trainer-specific client measurement view

10. Trainer Reports / Progress Report
   - Source: progress report screenshot
   - App page: `/report`

11. Settings / Coach Profile
   - Source: settings page screenshot
   - App page: `/settings`

12. Client Progress Overview / Report view
   - Source: client progress dashboard screenshot
   - App page: client dashboard and report summary views

## Phase order

1. Screen mapping and implementation plan
2. Backend schema + auth/authorization on Express + SQLite
3. Daily check-in + calculations + validation
4. Measurements, progress photos, and comparison
5. Chat + attachment handling
6. Reminder scheduling + notifications
7. Trainer dashboard, clients, settings, reports
8. Frontend polish and responsive adjustments
9. Full validation of real flows with live HTTP tests

## Stack overrides applied

- Express + SQLite + better-sqlite3 instead of Supabase/Postgres
- Local file storage instead of Supabase Storage
- node-cron instead of Supabase Cron/Edge Functions
- 12 screenshots used as primary visual references
- existing tracking-to-check-in naming preserved as already completed

## Current repository notes

- Existing prototype file: [public/fitness-app.html](public/fitness-app.html)
- Existing app foundation: [server/index.ts](server/index.ts), [src/App.tsx](src/App.tsx), [src/auth.tsx](src/auth.tsx)
- Existing auth middleware already present: requireAuth, requireTrainer, scopedClientId
- Next implementation priority: extend the current schema and authorization model to include owner and the complete product requirements
