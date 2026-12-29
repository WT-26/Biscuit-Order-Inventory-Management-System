# BiscuitFlow

BiscuitFlow is a bilingual (English / 中文) bakery management application for tracking customer orders, biscuit recipes, baked-can production, ingredient inventory, and ingredient purchasing.

The project uses **Next.js 16**, **React 19**, **Tailwind CSS**, and **Supabase**. The admin and customer websites can be deployed separately on Vercel while sharing the same Supabase project.

## CNY 2027 storefront photos and compact order-value summary

**One-time prerequisite:** Execute `supabase/migrations/20261229_recipe_public_photos.sql` in the **BiscuitFlow Supabase SQL Editor** after backing up the existing project. It adds an optional recipe image URL, updates the public catalog RPC to return `image_url`, and creates an admin-upload-only public-image Storage bucket `biscuit-photos`. The migration does not delete or reset existing orders, recipes, inventory, or production records. Deploying Vercel alone does not run it.

To add photos, open **Biscuit Recipes → Edit recipe → Biscuit jar photo**, choose a cropped WebP/JPEG/PNG file (max 2 MB), wait for the upload to succeed, then click **Save recipe**. For new recipes, save once before adding an image. Photo uploads use the authenticated admin's Supabase Storage folder. The same uploaded jar image is displayed in the customer site's responsive biscuit cards. Missing photos show a biscuit placeholder. Removing a picture from a recipe clears its URL but does not delete stored files.

The customer ordering site has a responsive, photo-first gallery, tap-friendly +/- quantity controls, checkout/contact step and sticky desktop order summary. Existing guest ordering API limits and confirmation process are unchanged.

The dashboard's bottom summary includes **Completed order value** and **All confirmed order value**, excluding Draft and Cancelled orders. For orders with `total_price`, values use the stored price snapshot; for manual/legacy orders lacking a snapshot, values are **estimates** using current recipe prices. This is **order value, not confirmed payments collected or accounting revenue**. The calculation is read-only.

## Admin features

| Area | Purpose |
| --- | --- |
| Dashboard | Summarizes production and shows a compact completed/all-confirmed order value summary at the bottom (RM) |
| Production chart | Displays the recorded cans baked for each biscuit type using contrasting colours and labelled quantities/percentages |
| Customer Orders | Tracks orders, statuses, delivery dates, and each ordered biscuit with its can quantity displayed on a separate line |
| Biscuit Recipes | Stores ingredients, batch yields, selling prices, public visibility, and jar photo uploads |
| Ingredient Inventory | Tracks stock quantities and minimum thresholds, supporting g, kg, ml, L, and pcs |
| Ingredient Calculator | Calculates ingredients needed for upcoming orders using batch-sized production requirements |
| Shopping List | Shows purchase shortages and supports manually added shopping items and receiving stock |
| Production Planning | Plans outstanding biscuit production, records baked cans, and permits controlled deletion of incorrect baking entries |
| Notifications | Displays production, ingredient shortage, and approaching order-deadline alerts |

## Seven-day delivery awareness: ingredient purchase planning

The **Ingredient Calculator** and **Shopping List** share a date-based purchasing planner with exactly two filters: **Next 7 days (default)** and **All orders**. The default window includes **every unfinished order due today through seven days ahead**, but **does not show overdue orders**. Orders are grouped by delivery date, including every order due on the same day without truncation. **All orders** shows the active backlog, including overdue orders until reviewed. Draft, Completed, and Cancelled orders are excluded from planning.

Each selected order card shows:

- Customer name
- Delivery date
- Biscuit names and can quantities

**Permanent order numbers:** New orders start as **Draft** and do not yet have an order number. In **Customer Orders**, the admin clicks **Confirm order** to atomically assign **Order 01**, **Order 02**, etc. A draft cancelled before confirmation never consumes a number. Cancelling an already confirmed order keeps its number permanently (it is never reassigned). The original `id` remains unchanged in Supabase and continues to link recipes, guest contacts, baking allocations, and production data. The customer website's `WEB-...` reference is only an internal request reference before confirmation; it is not a confirmed order number.

### Reviewing overdue orders

When an order's delivery date has passed while its status is **Pending** or **In Progress**, an **Overdue** alert appears on the Dashboard and beside the planner's two date filters, with a red notification dot/count. Click it to open a scrollable review dialog. The dialog lists all eligible overdue orders, including customer name, order number, due date, biscuit types and quantities.

To remove orders, **select them individually** and click **Acknowledge & delete**, then accept the separate irreversible-deletion confirmation. Only selected orders are permanently deleted; **no automatic deletion** occurs. The app verifies that no baking allocations exist and restricts deletion to still Pending/In Progress records. Deletion uses the existing Supabase owner/admin RLS policy and original internal order ID. If the order is linked to guest contact details, those details are also deleted by the existing foreign-key cascade. Previously issued order numbers are not reused because the per-owner confirmation counter advances independently.

**Important:** This is permanent record deletion, not hiding or cancelling. Back up important historical records before deleting; it is not possible to restore the deleted customer/order data through the app. Ingredient stock is **not** restocked and recorded baked events are **not** undone by order deletion. Completing orders and baking inventory are separate actions.

### Ingredient shortage display

The planner recalculates whole-batch ingredient requirements using **all orders selected by the delivery-day window** (including every same-day order) and shows **only ingredients that are insufficient for those orders**. Ingredients already covered by available stock are hidden from the purchase list.

Each shortage card identifies:

- Ingredient name (English and Chinese, where available)
- Required amount, current stock, and additional amount to buy
- Earliest affected order delivery date
- Which selected customer orders and biscuit types use the ingredient
- Number of cans ordered for each relevant biscuit

The planner counts ingredient quantities in **whole recipe batches**, allocating previously baked cans to earlier orders and avoiding duplicated batch requirements when multiple orders can share a batch.

**Example:** If five orders are due on the same day and together require 2,100 g of flour but only 1,560 g is available, the purchase shortage is **540 g**; the fifth order is not omitted. Ingredients with no shortage will not appear in the shortage list.

If a recipe ingredient's unit is incompatible with its inventory unit (for example, `g` versus `pcs`), the planner displays a unit-mismatch warning instead of silently converting values.

### Refrigerator-capacity workflow

1. Check **Next 7 days** to see all orders due during the next week, grouped by delivery day, with overdue orders excluded.
2. Review only ingredients that are short for that production window.
3. Purchase or receive those ingredients as needed. Click **Receive purchased stock**, enter the **actual quantity bought** (which can exceed the shortage), choose a compatible unit, and confirm. Example: shortage 5 g salt, buy 1 kg → add 1,000 g to inventory.
4. Record baking after production.
5. Revisit the planner as new orders arrive or stock changes.

The purchase planner is a **read-only forecast**, not an automatic stock reservation. Actual ingredient inventory is deducted by the existing Supabase `record_baked_cans` workflow when baking is recorded. Receiving stock is a separate explicit action.

The **earliest affected date is the customer's delivery date**, not an automatically calculated purchase-by date. The seven-day window follows the browser's local calendar date, including the full seventh day; orders with invalid or missing due dates appear only under **All orders**. The Dashboard's upcoming-order panel and shortage-notification window use the same seven-day rule, excluding overdue orders. The app currently does not enforce refrigerator capacity limits or reserve stock for future batches.

## Removing incorrect baking records

In **Production Planning → Baking records**, every recorded event has a **Delete** button. The list is scrollable and includes older entries, not only the most recent ten. The app asks for explicit confirmation; cancelling leaves the event untouched. Deletion uses the database function in **`supabase/migrations/20261229_delete_baking_records.sql`**.

**This is a required one-time SQL migration** in the BiscuitFlow Supabase project's SQL Editor before using Delete. Deploying Vercel alone **does not install** the database function. Back up production data first. This project is not accessible through the currently connected Supabase account, so execute this migration in the correct BiscuitFlow project.

The database function checks the signed-in bakery administrator, serializes with baking and order completion updates, and **refuses removal if the remaining baked cans would fall below cans already allocated to completed orders**. The event is deleted atomically; production totals and available baked quantities refresh automatically.

**Ingredient inventory is deliberately NOT restored when an old baking event is deleted.** Existing historical baking entries did not capture the exact ingredient amounts and units deducted at baking time; recipes may have changed since then, so recalculating and automatically restoring from today's recipe could credit the wrong amounts. If you delete a test baking event that deducted ingredient inventory, review and correct the ingredient balances separately via inventory adjustment / receiving the correct stock quantities. Deleting an event never deletes any order or its permanent order number.

## Production dashboard

The dashboard distinguishes:

- **Total baked:** cumulative baking events recorded for each biscuit
- **Available baked:** recorded baked cans not yet allocated to completed orders
- **Outstanding demand:** cans required by active orders
- **Still to bake:** remaining cans after accounting for available baked inventory

An interactive pie / doughnut chart shows the distribution of historically baked cans by biscuit type. Distinct, high-contrast segment colours, white separators, and a labelled legend make each biscuit easier to distinguish. Progress bars show remaining production by biscuit.

## Running locally

Requirements: Node.js and pnpm.

```bash
pnpm install
pnpm dev
```

Open the local URL printed by Next.js. To verify a production build, run:

```bash
pnpm build
```

### Environment variables

Configure the following variables for the relevant Vercel deployment or in a local `.env.local` file:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=your_supabase_project_url
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your_supabase_publishable_key
```

Do not commit real secrets or service-role keys. The browser uses the Supabase publishable key, and authorization must be enforced by Supabase policies and server-side permissions.

## Customer Orders default filter

The **Customer Orders** page opens with **Pending** selected by default, so only pending orders are initially displayed. Click **All** to view Draft, Pending, In Progress, Completed and Cancelled orders together. Use the **Draft** filter to locate customer requests awaiting confirmation; confirming one assigns its permanent number and moves it to Pending. Filtering affects only the display; records remain in Supabase.

Use **Sort by** to arrange the currently filtered orders by **Delivery date** (default: earliest first), **Order number**, or **Total biscuit cans**. Toggle **Ascending / Descending** to reverse the direction. Quantity is summed from each order's biscuit items, converting legacy piece counts using the associated recipe yield. Drafts without numbers and records missing usable quantities sort last. Sorting affects only the display; it does not edit order numbers, dates, quantities or inventory.

## Draft-to-confirm order workflow

1. Admin creates a new order using **New draft order**, or a customer submits a request from the public order page. Both are saved as **Draft**, without a permanent order number.
2. Open **Customer Orders**, check customer, biscuit types, quantities and delivery date, then select **Confirm order**. The database issues the next permanent number and moves the order to **Pending**.
3. **Pending** and **In Progress** orders contribute to production planning, ingredient requirements, shortages, and delivery alerts. Draft and cancelled orders do **not**.
4. Cancelling a draft keeps it unnumbered. Cancelling a confirmed order preserves its already-issued number for historical tracking.
5. Completing an order still uses the existing baked-can allocation rules. Stock is deducted only when baking is recorded, not when a draft is created or confirmed.

### Required one-time Supabase migration

**This feature requires the new SQL migration to be run manually in the existing Supabase project's SQL Editor, before relying on the new UI.** Deploying GitHub/Vercel code **does not** apply migrations to Supabase automatically.

1. Back up your production Supabase database.
2. In the correct Supabase project, open **SQL Editor → New query**.
3. Paste and execute **`supabase/migrations/20261129_draft_confirm_order_numbers.sql`** from this repository.
4. Confirm the query completes successfully; then deploy/refresh the admin and customer sites.
5. Check an existing confirmed order retained its permanent number; create a new draft and cancel it, then confirm another draft and verify the unused number is assigned.
6. Test a customer-site submission; it should appear as **Draft** in the Admin Customer Orders page, and confirmation should assign its number.

The migration adds `created_at`, `order_number`, `confirmed_at`, extends the status constraint for **Draft**, numbers existing **Pending/In Progress/Completed** records chronologically, and creates a per-owner transactional sequence protected from duplicate numbers under concurrent confirmations. It preserves existing database `id` keys and related records.

**Cancelled orders before migration:** Existing cancelled orders without previously assigned permanent numbers remain unnumbered. New cancellations after confirmation retain their permanent numbers.

**Do not delete confirmed orders merely to free up numbers.** Confirmed order numbers are historical identifiers and must not be reused. The database enforces this for retained records.

## Data and migrations

Supabase stores business data such as orders, recipes, stock, shopping items, baked events, and baking allocations.

The production chart and order-based purchasing planner use existing application data. **Permanent order numbering and drafts require the one-time `20261129_draft_confirm_order_numbers.sql` migration** described above.

Previous Supabase migrations live in `supabase/migrations/`. Back up the database before applying a migration, run only migrations needed for your installed schema, and never assume deploying Next.js automatically executes SQL changes.

## Key implementation files

- `app/admin/page.tsx` — admin navigation, order/inventory flows, and page integrations
- `app/admin/ProductionInsights.tsx` — production chart and order-based purchase planner UI
- `lib/production-insights.ts` — date-prioritized, batch-aware planning calculations and upcoming/overdue date filtering
- `lib/order-labels.ts` — permanent order-number display labels
- `lib/biscuit-data.ts` — recipes, stock units, conversion, and general ingredient calculations
- `lib/supabase.ts` — client configuration
- `supabase/migrations/` — database migration scripts

## Important usage notes

- Newly recorded production should be entered through **Production Planning** to keep stock and baking records consistent.
- Changing an ingredient's unit in Inventory does not automatically convert quantities in saved recipes. Ensure the recipe and Inventory use compatible units.
- The order-based planner hides well-stocked ingredients, but the main inventory pages still display all stock.
- The pie chart describes cans **baked historically**, not a live measure of unallocated baked inventory.
