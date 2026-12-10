# FamilyMan

A family-management mobile app: members and pets, the head of the family, family and personal expenses, budgets, savings and wallet, recurring bills, vehicles, a family calendar, sticky notes with @mentions, a family group chat and time-limited secret planning chats.

- **App:** `mobile/`, built with React Native, Expo SDK 58 and Expo Router (TypeScript)
- **Backend:** `supabase/`, using Supabase for sign-in, the Postgres database with per-family access rules, live chat and photo storage

## Features

| Area | What it does |
|---|---|
| Sign-up & family | When you sign up, you either create a family (you become its **head and admin**) or join one with an **invite code**. Creating the family also creates its **group chat**. Members you add at sign-up can later link their own account by picking their name when they join. |
| Members & pets | Add or remove members and pets, each with a profile photo, relation and date of birth. Admins can hand the head role to another member, make someone an admin, or remove a member. |
| Expenses | Anyone in the family can add an expense. **Family** expenses are visible to everyone. **Personal** expenses are visible only to the person who added them. You can browse by month and filter by member, and the app totals spending by category. |
| Family tree | Family → **🌳 Family tree** draws everyone as a tree: couples side by side, children below, eldest first. The tree is worked out from each person's relation (Son, Mother, Niece…), and you can set **Child of** and **Partner** on anyone to fix or extend it. The database keeps partner links mutual and blocks impossible links (someone being their own ancestor). |
| Bills | Bills live inside expenses: when adding or editing a family expense, **Attach a bill** lets you pay an existing bill or turn the expense into a new recurring bill. The Money tab shows a **Bills due** strip with one-tap Pay. Recurring bills such as mobile and TV recharges, the EB bill, credit cards, rent, EMIs and fees, repeating monthly, quarterly, half-yearly or yearly. **Mark paid** records the expense and moves the due date forward. Each bill keeps a payment history, and the app sends a local reminder at 9 AM the day before a bill is due. |
| Budget | Monthly or yearly budgets, overall and per category, for the family (admins set these) or for yourself. Shows spending against each budget, and can copy last month's budget. |
| Savings & wallet | A family wallet for adding or taking out money, plus savings goals with progress and a suggested amount to save each month. |
| Vehicles | Two-wheelers and cars, logging fuel (litres and odometer) and maintenance costs, with average mileage and insurance and service due dates. |
| Calendar | Shows birthdays (created automatically from each member's or pet's date of birth), anniversaries, relatives' events and festivals, plus bill due dates. |
| Celebration | On an event day, Home shows a celebration banner with the person's photo and how many years it is, and the whole family can post wishes on it. |
| Sticky notes | Short notes on Home such as "@Mom, I'll be late from college today". The person tagged sees **FOR YOU** on the note and can tap **Got it**. Notes expire after a day, 3 days or a week. |
| Secret planning chats | Surprise planning that the person being celebrated **cannot see**. The plan's creator chooses where it hides (Calendar, Chat, More, Budget, Savings or Vehicles). Only people in the plan see a small lock there; everyone else sees nothing. Opening it needs a **PIN**, or fingerprint/Face ID if you turn that on. It locks again when you leave the app or after 3 minutes, and screenshots and app-switcher previews are blocked. Each plan can use **disappearing messages** (1 hour, 24 hours or 7 days). Every secret chat **must have an end date**: no later than the event day, and at most 90 days away. After that date it closes and is deleted. The database enforces these rules, not just the app. |

## Try it without a backend (demo mode)

If `mobile/.env.local` has no Supabase keys, the app runs in **demo mode**: a sample family (the Kumars) is stored on the phone, and every feature works offline. Run `cd mobile && npm install && npx expo start`, then scan the QR code with Expo Go.

The sample family has a birthday today, a surprise being planned that is hidden from Priya, sticky notes, bills that are overdue or due soon, fuel logs, budgets and savings goals. All dates are relative to the day you open the app. In **More → Demo mode** you can switch between family members, or reset the sample data.

## Setup

### 1. Backend (Supabase)

1. Create a project at https://supabase.com.
2. Apply the migrations, in order:
   - Supabase CLI: `supabase link --project-ref <ref>`, then `supabase db push`
   - Or paste `supabase/migrations/20261210000000_init.sql` into the SQL editor and run it, then do the same with `20261210000100_calendar_notes_planning.sql`.
3. Optional: enable the **pg_cron** extension (Database → Extensions) *before* running the second migration. This deletes expired secret chats every night. Without it, expired chats are still hidden by the database and are deleted the next time a plan member opens the screen where it hides.
4. Under Authentication → Providers, email is on by default. To test faster, you can turn off "Confirm email".

### 2. App

```bash
cd mobile
cp .env.example .env.local    # then fill in the project URL and anon/publishable key (Project Settings → API)
npm install
npx expo start
```

The app uses `expo-notifications` and `expo-image-picker`. Most features work in Expo Go. For reliable bill reminders and for store builds, use a development build: `npx expo run:android`, or `npx eas-cli@latest build --profile development`.

### Checks

```bash
cd mobile && npx tsc --noEmit && npx expo lint      # app
cd supabase/tests && npm install && npm test       # 47 database tests: access rules, secret chats, bills, birthdays
```

The database tests run the migrations on an in-memory Postgres (PGlite), with small stand-ins for Supabase's `auth` and `storage` schemas.

## Notes and limitations

- **Push notifications to other phones aren't built yet**: new chat messages, @mentions, or a wish arriving. These need a push service (Expo Push plus a Supabase Edge Function or database webhook). Tagged notes and celebrations update live for anyone with the app open. Bill reminders are local notifications on each phone.
- Dates are typed as `YYYY-MM-DD`, which works the same everywhere. A native date picker could replace this later.
- The default currency is INR and the default timezone is the phone's. Secret chats close at the end of the end date in the family's timezone.
