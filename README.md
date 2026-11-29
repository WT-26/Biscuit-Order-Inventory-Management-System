# BiscuitFlow

BiscuitFlow is a bilingual (English / 中文) bakery management application for tracking customer orders, biscuit recipes, baked-can production, ingredient inventory, and ingredient purchasing.

The project uses **Next.js 16**, **React 19**, **Tailwind CSS**, and **Supabase**. The admin and customer websites can be deployed separately on Vercel while sharing the same Supabase project.

## Admin features

| Area | Purpose |
| --- | --- |
| Dashboard | Summarizes orders, available baked cans, historical cans baked, and remaining production by biscuit |
| Production chart | Displays the recorded cans baked for each biscuit type using contrasting colours and labelled quantities/percentages |
| Customer Orders | Tracks orders, statuses, biscuit types, quantities, and delivery dates |
| Biscuit Recipes | Stores ingredients per batch, pieces and cans per batch, selling price, and public visibility |
| Ingredient Inventory | Tracks stock quantities and minimum thresholds, supporting g, kg, ml, L, and pcs |
| Ingredient Calculator | Calculates ingredients needed for upcoming orders using batch-sized production requirements |
| Shopping List | Shows purchase shortages and supports manually added shopping items and receiving stock |
| Production Planning | Plans outstanding biscuit production and records baked cans |
| Notifications | Displays production, ingredient shortage, and approaching order-deadline alerts |

## First 3 orders: ingredient purchase planning

The **Ingredient Calculator** and **Shopping List** include an order-based purchase planner. Its default view is **First 3 Orders**, ordered by the earliest delivery date. Users can switch to **Next Order** or **All Orders**.

Each selected order card shows:

- Customer name
- Delivery date
- Biscuit names and can quantities

Orders use short **display labels** such as **Order 01**, **Order 02**, and **Order 03** across admin pages, planning, and alerts instead of exposing long `WEB-...` guest IDs. These labels are derived from the full order list (creation timestamp when available, otherwise a deterministic identifier order). Original order IDs remain unchanged in Supabase and are still used internally for order updates, baking allocations, and guest contact links. The displayed number may change if older orders are imported or creation timestamps are unavailable and the order list changes.

### Ingredient shortage display

The planner shows **only ingredients that are insufficient for the selected orders**. Ingredients already covered by available stock are hidden from the purchase list.

Each shortage card identifies:

- Ingredient name (English and Chinese, where available)
- Required amount, current stock, and additional amount to buy
- Earliest affected order delivery date
- Which selected customer orders and biscuit types use the ingredient
- Number of cans ordered for each relevant biscuit

The planner counts ingredient quantities in **whole recipe batches**, allocating previously baked cans to earlier orders and avoiding duplicated batch requirements when multiple orders can share a batch.

**Example:** If the next three orders together require 2,100 g of flour and 1,560 g is available, the purchase shortage is **540 g**. Ingredients with no shortage will not appear in the shortage list.

If a recipe ingredient's unit is incompatible with its inventory unit (for example, `g` versus `pcs`), the planner displays a unit-mismatch warning instead of silently converting values.

### Refrigerator-capacity workflow

1. Check the three earliest outstanding orders.
2. Review only ingredients that are short for that production window.
3. Purchase or receive those ingredients as needed. Click **Receive purchased stock**, enter the **actual quantity bought** (which can exceed the shortage), choose a compatible unit, and confirm. Example: shortage 5 g salt, buy 1 kg → add 1,000 g to inventory.
4. Record baking after production.
5. Revisit the planner as new orders arrive or stock changes.

The purchase planner is a **read-only forecast**, not an automatic stock reservation. Actual ingredient inventory is deducted by the existing Supabase `record_baked_cans` workflow when baking is recorded. Receiving stock is a separate explicit action.

The **earliest affected date is the customer's delivery date**, not an automatically calculated purchase-by date. The app currently does not enforce refrigerator capacity limits or reserve stock for future batches.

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

## Data and migrations

Supabase stores business data such as orders, recipes, stock, shopping items, baked events, and baking allocations.

The order-based planner and the latest readability/shortage-display improvements use existing application data; **they do not require a new SQL migration**.

Previous Supabase migrations live in `supabase/migrations/`. Back up the database before applying a migration, run only migrations needed for your installed schema, and never assume deploying Next.js automatically executes SQL changes.

## Key implementation files

- `app/admin/page.tsx` — admin navigation, order/inventory flows, and page integrations
- `app/admin/ProductionInsights.tsx` — production chart and order-based purchase planner UI
- `lib/production-insights.ts` — date-prioritized, batch-aware planning calculations
- `lib/biscuit-data.ts` — recipes, stock units, conversion, and general ingredient calculations
- `lib/supabase.ts` — client configuration
- `supabase/migrations/` — database migration scripts

## Important usage notes

- Newly recorded production should be entered through **Production Planning** to keep stock and baking records consistent.
- Changing an ingredient's unit in Inventory does not automatically convert quantities in saved recipes. Ensure the recipe and Inventory use compatible units.
- The order-based planner hides well-stocked ingredients, but the main inventory pages still display all stock.
- The pie chart describes cans **baked historically**, not a live measure of unallocated baked inventory.
