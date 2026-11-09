# GexPro Design System — follow exactly on every screen

Visual reference files (in `docs/reference/`):
- `crm-dashboard.png` → **overall app look** (sidebar, top bar, cards, fonts). Copy this look.
- `swipe-sales-list.png` → **invoice list** layout and status pills.
- `swipe-create-invoice-1.png`, `swipe-create-invoice-2.png` → **create invoice** layout and flow.
- `gexpro-logo.png` / `.svg` → logo. `brand-guidelines.pdf` → brand rules.
- `petpooja-*.png` → restaurant table/KOT screens (if provided).

## 1. Brand tokens (put in `packages/ui/src/tokens.css` as CSS variables + Tailwind theme)

| Token | Hex | Use |
|---|---|---|
| `--midnight` | `#111C2E` | Sidebar bg, primary dark buttons ("+ New"), headings in light mode |
| `--flux-orange` | `#FF7A1A` | Brand accent: active nav bar/icon, links, focus ring, highlights, primary CTA on marketing site |
| `--graphite-blue` | `#2E3F5C` | Sidebar hover/active bg, secondary surfaces in dark mode |
| `--ledger-green` | `#12B76A` | Paid / success / profit |
| `--paper` | `#F7F5F2` | Marketing site warm background |
| `--mist` | `#EBEFF4` | Borders, dividers, table header bg |
| `--canvas` | `#F6F7F9` | App page background (light) |
| `--card` | `#FFFFFF` | Cards (light) |
| `--text` | `#111827` | Main text (light) |
| `--text-muted` | `#6B7280` | Labels, helper text |
| `--danger` | `#E5484D` | Errors, overdue, delete |
| `--warning` | `#F5A524` | Partially paid, low stock |
| `--info` | `#3B82F6` | Info badges |

Dark mode (`.dark`): canvas `#0B1220`, card `#111C2E`, border `#22314A`, text `#E6EAF2`,
muted `#8A94A6`, sidebar `#0B1220`. Dark mode should feel like the Swipe screenshots.

## 2. Typography
- **App (connect + admin): Inter** for everything (400/500/600/700). Turn on `font-variant-numeric: tabular-nums` for all amounts, quantities and tables.
- **Marketing site: Poppins** for headings (600/700), Inter for body.
- Sizes: page title 24px/600 · section title 16px/600 · body 14px/400 · label 14px/500 muted ·
  helper 13px muted · KPI value 24px/600 · table text 14px · sidebar item 15px/500 ·
  sidebar section label 11px/600 uppercase, letter-spacing 0.12em, muted.
- Self-host fonts with `@fontsource/inter` and `@fontsource/poppins` (no Google Fonts CDN).

## 3. Layout shell (copy the CRM screenshot)
**Sidebar (desktop ≥1024px)**: width 264px, bg midnight, full height, fixed.
- Top: GexPro logo (white version) + business name + "Change business" (switcher) below it.
- Nav groups with uppercase section labels, e.g.:
  - (no label) Dashboard
  - SELL: Sales (Invoices, Quotations, Credit Notes, Payments In), POS, Restaurant (Tables, KOT, Kitchen Display, Menu)
  - BUY: Purchases (Bills, Purchase Orders, Debit Notes, Payments Out), Expenses
  - STOCK: Products & Services, Inventory (Stock, Warehouses, Adjustments, Transfers)
  - PEOPLE: Customers, Vendors, CRM*, HR*
  - MONEY: Accounting (Chart of Accounts, Journals, Bank), Reports
  - SYSTEM: Users & Roles, Branches, Settings, Subscription
  - (*) modules not purchased show a small lock icon and open an upgrade screen.
- Item: 40px tall, 12px radius, icon 18px lucide outline + label. Hover bg `rgba(255,255,255,0.06)`.
  **Active**: bg `#1C2A42`, 3px flux-orange bar at left edge, icon flux-orange, text white.
- Collapsible groups with chevron (like Swipe's "Sales ▾").
- Bottom: Invite users · Settings · Help · collapse button (`|←`). Collapsed sidebar = 72px icons only with tooltips.

**Top bar**: height 72px, white (card colour), 1px bottom border.
- Left: global search input (rounded 10px, 480px max, placeholder "Search invoices, customers, products…", `Ctrl K` kbd chip on right). Ctrl/Cmd+K opens command palette (navigate + quick actions).
- Right: **"+ New"** button (midnight bg, white text, 10px radius) → dropdown: Invoice, POS Bill, Quotation, Purchase, Expense, Customer, Product, Payment.
  Then branch selector, theme toggle (moon/sun), notifications bell with red dot, avatar circle with initials (midnight bg) + name → menu (Profile, Devices, Logout).

**Content**: padding 32px desktop / 16px phone, max width none (full), bg canvas.
Page header: title (24px/600) + subtitle muted ("Team-wide figures from live records") on left;
filters/period select ("This month ▾") and primary action on right.

**Mobile (<768px)**: sidebar becomes left drawer (hamburger in top bar); bottom tab bar with
5 items: Home, Sales, POS/Tables, Items, More. Top bar shows logo, search icon, + New, avatar.
Tables turn into stacked cards. Sticky bottom action bar for forms.

## 4. Components (build in `packages/ui`, show all on `/dev/ui` page in development only)
- **KPI card** (CRM style): white, 1px border mist, 12px radius, 20px padding, no heavy shadow
  (`0 1px 2px rgba(16,24,40,.04)`). Left: 40px icon tile (10px radius, bg `#FFF3EA`, icon flux-orange 20px).
  Right: label (14px muted), value (24px/600), helper line (13px muted, e.g. "₹18,000 pending").
  Grid: 5 per row ≥1440px, 4 ≥1280, 3 ≥1024, 2 ≥640, 1 below.
- **Panel card**: header row with icon tile + title + subtitle, optional right link ("All tasks"); 1px divider; body.
- **Empty state**: centered 56px round grey icon circle, title 16px/600, helper 14px muted, optional button.
- **Status pill** (rounded 6px, 12px/600, padding 2px 8px):
  paid = green bg `#E7F8EF` text `#0E8A50` · partially paid = amber bg `#FEF3E2` text `#B45309` ·
  unpaid/pending = orange bg `#FFF1E7` text `#C2410C` · overdue = red bg `#FDECEC` text `#C62828` ·
  draft = slate bg `#EEF1F5` text `#475569` · cancelled = grey bg `#F1F1F1` text `#6B7280` line-through.
  Under the pill, small red "since 7 days" text when overdue (Swipe style).
- **Payment mode chip**: Cash, UPI, Card, Net Banking, Cheque, Credit — neutral chip.
- **Data table** (TanStack Table): header row bg mist, 13px/600 muted, sortable arrows, filter funnel icon
  per column (Swipe style); rows 64px with 2-line cells (main + small muted sub-line, e.g. bill no + "by Pranay");
  row hover actions on right: ₹ (record payment), View, Send (WhatsApp/email), ••• menu;
  checkbox selection + bulk actions; pagination "1 / 3" with round prev/next buttons.
- **Sticky totals bar** under lists (Swipe style): chips "Total ₹14,76,527.00" (blue-grey), "Paid ₹…" (green), "Pending ₹…" (purple/amber).
- **Tabs with counts**: "All 24 · Pending · Paid · Cancelled · Drafts", active underline flux-orange (2px).
- **Buttons**: primary = midnight (light) / flux-orange (dark mode + marketing); secondary = white with border;
  ghost; destructive red. Height 40px (POS 56px). Radius 10px. Always show spinner while loading.
- **Inputs**: 40px, radius 10px, 1px border mist, focus ring 2px flux-orange/40%. Labels above, 14px/500.
  Currency inputs right-aligned with ₹ prefix. Date input shows DD-MM-YYYY.
- **Toasts** bottom-right (desktop) / top (phone). **Dialogs** and **Sheets** (side drawer for quick create).
- **Command palette** (cmdk).
- Icons: `lucide-react` only, outline, 1.75 stroke.

## 5. Key screen layouts
**Dashboard**: "Good evening, {firstName}" + subtitle; period select. Row of KPI cards: Sales, Collected, Receivable,
Payable, Expenses, Gross profit, Low-stock items, Running tables (restaurant), Today's bills. Then panels:
Sales trend (line chart, recharts), Top products, Payment-mode split, Recent activity table, Low stock list, Due invoices.

**Invoice list**: exactly like `swipe-sales-list.png` (title "Sales" + "Document Settings" + blue/primary "+ Create Invoice";
tabs; search + period dropdown + Actions + column settings; table; sticky totals bar).

**Create invoice**: exactly like `swipe-create-invoice-*.png`:
1. Header: back arrow, "Create Invoice" + business name; **series selector** in 3 parts [prefix ▾][number][/FY ▾]; Save button.
2. Row: Type (Regular / Bill of Supply / Export / SEZ) · Custom headers · Settings.
3. Card "Select Customer" (+ Create Customer) with search · Invoice date · Due date · Reference.
4. Products & Services: search-or-scan box (autofocus), Qty, "+ Add to Bill". Dropdown rows show name, available qty
   (red if ≤ 0), unit, HSN, price + "+ tax 18%". "Add New Product" at bottom.
5. Line items table: #, item, HSN, qty, unit, price, discount (% or ₹), tax %, amount; drag to reorder; delete.
6. Left: Notes (saved templates dropdown), Terms & Conditions (saved templates), toggles: Reverse charge, E-way bill (Phase 2), Attach files (max 5).
   Right: Extra discount (₹/%), Taxable amount, CGST/SGST or IGST breakup, Cess, Round off toggle, **Total Amount (big)**, Total discount;
   Select bank (shown on PDF); Add payment (notes, amount, date, mode) + "Mark as fully paid".
7. Sticky footer: Save as Draft · Save and Print ▾ (A4 / Thermal 80mm / Thermal 58mm) · Save →.
Keyboard: `Ctrl+S` save, `Ctrl+P` save & print, `Alt+N` new line, `Esc` close dropdown.

**Retail POS**: full-screen, no sidebar. Left 65%: scan/search bar, item grid by category (big tiles) or list;
Right 35%: cart (qty steppers 48px), customer phone quick-add, discount, totals, big pay buttons Cash / UPI / Card / Split,
"Hold bill" and "Recall" buttons. F-keys: F2 search, F4 customer, F8 hold, F10 pay, F12 print.

**Restaurant tables**: floor tabs (Ground, Terrace, AC Hall); table tiles 120×100px showing table no., pax, running time,
amount; colours: blank = white border, running = blue `#DBEAFE`, KOT printed = amber, bill printed = green, needs attention = red.
Top filters: Dine-in / Takeaway / Delivery / Online. Click table → order screen (menu categories left, items centre, order right
with "Send KOT", "Print Bill", "Settle").

**Kitchen display (KDS)**: dark full-screen grid of KOT cards (table, time elapsed with colour turning amber after 10 min, red after 20),
items with qty and notes, buttons "Start" → "Ready" → "Served".

## 6. Print templates
- A4 GST tax invoice: logo, business name, address, GSTIN, state + code, invoice no/date/due date, place of supply,
  bill-to/ship-to with GSTIN, items table (HSN, qty, rate, discount, taxable, CGST/SGST or IGST rate+amount),
  HSN-wise tax summary, totals, amount in words, bank details + UPI QR (UPI deep link `upi://pay?pa=..&pn=..&am=..&tn=..`),
  notes, terms, signature box "For {Business}" + "Authorised Signatory", footer "Powered by GexPro".
- Thermal 80mm and 58mm: monospace-friendly compact layout, same mandatory GST fields, QR at bottom.
- KOT slip: KOT no, table, captain, time, items + qty + notes, large font.

## 7. Accessibility & quality
Colour contrast ≥ 4.5:1 for text. Every icon button has `aria-label`. Focus visible. Forms usable by keyboard only.
Skeleton loaders (not spinners) for page loads. Lighthouse ≥ 90 on marketing site.

