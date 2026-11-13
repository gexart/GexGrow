# GexGrow — Full Product Roadmap (compiled 13-11-2026)

Domain: **gexgrow.com** (website) · **connect.gexgrow.com** (software) · **admin.gexgrow.com** (Gexart super-admin) · **api.gexgrow.com**.
Goal: a module-by-module business OS for Indian businesses, at least as deep as Swipe / Zoho Books / Petpooja, with CRM at Salesforce level.

Legend: ✅ works today (screen + server logic) · ⚠️ partial (menu exists but wrong/missing screen or server only) · 🔜 to build · ❌ removed

---

## Part A — Platform-wide changes

### A1. Website (gexgrow.com)
- ✅ Home, Features, Solutions, Pricing (module picker + 18% GST), Book a Demo, About, Contact
- ✅ Legal: Privacy (DPDP), Terms, Refund & Cancellation, Shipping/Delivery
- ✅ SEO basics: sitemap.xml, robots.txt, JSON-LD
- ✅ Header buttons: Login / Create account → connect.gexgrow.com
- 🔜 Richer homepage: all modules with icons, screenshots, comparison table, testimonials, FAQ
- 🔜 One landing page per module (SEO): billing software, restaurant POS, retail POS, CRM, HR & payroll, manufacturing, GST/e-invoice, accounting
- 🔜 Industry pages: restaurant/café, kirana/retail, pharmacy, wholesale/distributor, manufacturer, services/agency
- 🔜 City pages for local search (e.g. "billing software Kolkata")
- 🔜 Blog / GST guides section for Google traffic
- 🔜 Free tools for traffic: GST calculator, GSTIN checker, invoice generator, HSN finder
- 🔜 Live chat / WhatsApp button, demo booking calendar
- 🔜 Hindi and Bengali versions of key pages
- 🔜 Remove all Online Store mentions

### A2. Login & signup (connect.gexgrow.com)
- ✅ Login: mobile OTP / email OTP / password
- ✅ Signup: verified mobile + email → name → company details (GSTIN check auto-fills state + PAN) → choose modules → trial or pay (Razorpay) → workspace
- ✅ Expired plan → read-only banner; no plan → resume at "choose modules"
- 🔜 Signup module step: "Recommended for {business type}", per-module price + GST, sticky summary / phone bottom sheet (verify & polish)
- 🔜 Pay per module, monthly/yearly; add/remove modules later (prorated add, remove at renewal)
- 🔜 GST invoice from Gexart emailed after payment
- 🔜 Onboarding checklist only for chosen modules
- 🔜 Two-factor login (OTP on new device), IP / device restrictions for enterprise customers

### A3. Module Home (launcher) — NEW
- ✅ Today: one long sidebar with every bought module
- 🔜 After login: **Home** page with big module cards (logo, name, one line, key numbers)
- 🔜 Click a card → opens **only that module**, full-size, with its own sidebar, own dashboard, own + New menu, own search
- 🔜 "All modules" button in every module to return Home
- 🔜 Not-bought modules shown locked → "Add module" page with price
- 🔜 Remember last-used module; role-based landing (Cashier → POS, Waiter → Tables, Kitchen → KDS, Employee → HR self-service)
- 🔜 Home widgets: today's sales across modules, alerts, tasks, trial days left
- 🔜 Mobile: module grid on Home, bottom tabs per module

### A4. Users & roles — Master Admin + per-module users
- ⚠️ Today: roles, permission matrix and cashier PINs exist in the server; no per-module split, limited screens
- 🔜 **Master Admin** (owner): sees and controls all modules, all users, all settings, billing/subscription
- 🔜 **Module Admin**: manages users and settings of one module only
- 🔜 Ready-made roles per module:
  - Billing: Accountant, Sales Executive, Purchase Executive, Viewer
  - Inventory: Store Keeper, Purchase Officer
  - POS: Store Manager, Cashier
  - Restaurant: Manager, Captain/Waiter, Kitchen, Delivery Boy
  - CRM: Sales Head, Sales Rep, Support Agent, Marketing
  - HR: HR Manager, Employee (self-service)
  - Manufacturing: Production Manager, Shop-floor Worker, Quality Inspector
  - Projects: Project Manager, Team Member, Client (portal)
- 🔜 Custom roles: tick permissions per screen and action (view / create / edit / delete / approve / export / print)
- 🔜 Field-level control (e.g. hide cost price, profit, salaries)
- 🔜 Branch-level access
- 🔜 One person can hold different roles in different modules
- 🔜 Users page inside every module + master Users page across all modules
- 🔜 Invite by mobile/email, deactivate, force logout, reset PIN
- 🔜 Activity log per user and per module; login history
- 🔜 Time-based access (e.g. cashier can log in only during shift)

### A5. Shared data — one master list, access granted by Master Admin
- 🔜 One master list each for **Customers, Vendors, Products** used by all modules
- 🔜 Master Admin → **Data Sharing** settings: per module, per list: no access / view / view + add / full edit
- 🔜 Module without access does not show that list at all
- 🔜 **Customer 360** profile: invoices, POS bills, restaurant visits, CRM deals, loyalty, tickets, payments — filtered by the viewer's permissions
- 🔜 Duplicate check by mobile / GSTIN / email; merge duplicates
- 🔜 GSTIN auto-fetch: type a GSTIN anywhere (customer, vendor, company, invoice) → legal name, trade name, address, state, registration type and active/cancelled status filled automatically from the GST network (needs a GST data provider key; state + PAN already auto-fill today)
- 🔜 Customer tags and segments shared across modules
- 🔜 Every access and change logged

### A6. Common features in every module
- 🔜 Every list: search, filters, date presets (Today, 7 days, This month, Last month, custom, FY 24-25 / 25-26 / 26-27), sort, column chooser, bulk actions, pagination, totals bar, empty/loading/error states
- 🔜 Every form: inline validation, keyboard shortcuts, autosave draft, unsaved-changes warning, works at 360px
- 🔜 Excel/PDF export and print on every report
- 🔜 Attachments on any record
- 🔜 Comments and @mentions on any record
- 🔜 Approval engine usable by every module
- 🔜 Custom fields on any record; custom forms
- 🔜 Workflow automation ("when X happens, do Y") across modules
- 🔜 Report & dashboard builder (drag-and-drop, saved views, scheduled email)
- 🔜 Audit log for every field change
- 🔜 Ask GexGrow AI: questions in plain language, next-best-action, auto-written messages
- 🔜 Hindi and Bengali interface (catalogue exists, needs wiring)
- 🔜 Voice entry ("add 5 kg sugar to the bill")
- 🔜 Offline mode in every module
- 🔜 Daily business summary for the owner on WhatsApp at 9 pm
- 🔜 Light + dark mode, 360px phone, mobile app parity
- 🔜 Notifications centre + WhatsApp/SMS/email alerts per event

### A7. Removed
- ❌ **Online Store (e-commerce) module** — remove from module catalogue, signup, pricing, website, sidebar, app pages and API (`apps/api/src/services/ecommerce.ts`, `routes/ecommerce.ts`, `apps/app/src/pages/ecommerce`). Owner to confirm before code deletion.

---

## Part B — Modules

### B1. Billing & Accounting (core, required)

**Works today**
- ✅ GST invoices (intra/inter-state, cess, discounts, round-off), A4 + thermal print, public share link with UPI QR
- ✅ Credit notes, invoice cancellation with journal reversal, payments against invoices
- ✅ Purchase bills with ITC, debit notes, payments out, expenses with receipts
- ✅ Customers & vendors with ledgers; products with Excel import (Swipe/Vyapar/Tally headers); bank accounts with UPI
- ✅ Double-entry accounting, chart of accounts, trial balance, P&L, balance sheet, GSTR-1, aging

**Gaps (menu exists, not working)**
- ⚠️ Quotations, Proforma Invoices, Sales Orders, Delivery Challans, Packing Lists → only show the invoice list (quotation table exists, no logic)
- ⚠️ Purchase Orders → only show the purchase list
- ⚠️ Payments Received, Payments Made, Payment Links, Payment Reminders, Recurring invoices, Insights, Integrations → "Page Not Found"

**Sidebar structure (to build)**
- Dashboard
- Sales: Invoices (main) · Quotations/Estimates · Proforma Invoices · Sales Orders · Delivery Challans · Packing Lists · Credit Notes · Sales Returns · Recurring Invoices · Payment Links · Payments Received · Indirect Income
- Purchases: Purchase Orders · Purchase Bills · Goods Receipt Notes · Debit Notes · Payments Made · Expenses · Recurring Expenses
- Parties: Customers · Vendors
- Products & Services
- Inventory (if bought)
- E-Invoices · E-Way Bills (if bought)
- Accounting: Chart of Accounts · Journals/Vouchers · Bank & Cash
- Reports · Insights
- Users & Roles · Settings

**Sales list**
- 🔜 Totals at top: total sales, paid, pending, overdue
- 🔜 Period filter: All · Today · Last 7 days · This month · Last month · pick a month · calendar year 2025/2026 · FY 24-25 · FY 25-26 · FY 26-27 · custom range
- 🔜 Status filter: All · Paid · Partially paid · Pending · Overdue · Draft · Cancelled
- 🔜 Filters by customer, salesperson, branch, payment mode; overdue "since X days" under status
- 🔜 Bulk: print, send, mark paid, export

**Create invoice (and every other document)**
- 🔜 Select existing customer **or create new inline** → saved to Customers automatically
- 🔜 Select existing product **or add new inline** → saved to Products automatically
- 🔜 Dispatch/shipping address: pick saved or add new (saved to the party); multiple shipping addresses per customer
- 🔜 Bank details: pick saved bank to print, or add new
- 🔜 Signature: pick saved signature or upload
- 🔜 Transport details: LR no., transporter, vehicle no.
- 🔜 Notes & terms: multiple saved sets, pick per document; per-customer terms
- 🔜 Custom fields, attachments
- 🔜 Copy last invoice, saved templates for repeat customers
- 🔜 Party-wise rate history (last price charged to this customer)

**Document flow & types**
- 🔜 Conversions with links ("Converted from QT/12"): Quotation → Sales Order → Delivery Challan / Packing List → Invoice → Credit Note; Proforma → Invoice; PO → GRN → Bill
- 🔜 Partial receipts and partial deliveries
- 🔜 Bill of Supply (composition / exempt), cash memo for walk-ins
- 🔜 Export invoices (LUT, foreign currency, exchange rate gain/loss)
- 🔜 Sales returns with stock going back
- 🔜 Advance receipts adjusted against future invoices
- 🔜 Recurring invoices (rent, AMC) sent automatically
- 🔜 Batch invoicing (monthly bills for many customers at once)
- 🔜 Invoices in Hindi / Bengali
- 🔜 Multiple GSTINs, invoice from the right one
- 🔜 Inter-company transactions between own companies

**Payments & collections**
- 🔜 WhatsApp / email invoice in one click with PDF + payment link
- 🔜 Razorpay payment links per invoice, auto mark paid
- 🔜 UPI QR on invoice, payments auto-matched
- 🔜 Automatic reminders (3 days before, due date, 7 days after)
- 🔜 Collection workflows: reminder → call task → credit hold
- 🔜 Credit-control dashboard, promised-to-pay dates, collection-agent assignment
- 🔜 Credit-limit warning / block
- 🔜 Customer statements; dunning letters and legal-notice templates
- 🔜 Customer self-service portal (all invoices, ledger, pay online)

**Pricing**
- 🔜 Price lists by customer group (wholesale, retail, dealer)
- 🔜 Scheme discounts (buy 10 get 1)
- 🔜 TCS on sales, TDS on purchases per invoice

**Control**
- 🔜 Approval workflows (discount / amount limits)
- 🔜 Version history on every document
- 🔜 E-sign (Aadhaar) on invoices and quotes
- 🔜 Revenue recognition for subscriptions / AMCs

**Document settings (per document type)**
- 🔜 Prefix / series / number format with FY per branch
- 🔜 Custom prefix AND suffix on every document number, with tokens ({FY}, {YYYY}, {MM}, {BRANCH}) — e.g. GX/{FY}/0042/KOL
- 🔜 Customer-wise numbering: a customer can have its own prefix/suffix or its own series (owner decision pending on which)
- 🔜 Live preview of the next number before saving; gapless per series per FY kept
- 🔜 3+ templates, colours, show/hide columns, custom headers, terms per type, signature, bank, UPI QR
- 🔜 Customer-specific layouts

**Reports & insights**
- 🔜 Sales by customer / item / HSN / salesperson / period / branch; purchases; expenses; GSTR-1 / 3B / HSN; receivables & payables aging; day book; cash/bank book; P&L; balance sheet; trial balance; party ledger; TDS
- 🔜 Insights: KPIs, trends, top customers/items, cash-flow forecast, overdue alerts, plain-text insights ("Sales up 12% vs last month"), top 10 unpaid customers widget
- 🔜 Opening balances and opening stock import

### B2. Inventory
**Works today**
- ✅ Stock by warehouse with valuation, transfers, adjustments with journal posting, batches & expiry (FEFO), low stock, recipes (BOM)
- ⚠️ All sub-menus open the same page

**To build**
- 🔜 Separate screens: Stock overview · Warehouses · Transfers · Adjustments · Batches & Expiry · Low Stock · Barcode Labels · GRN · Damaged stock
- 🔜 Units with conversion (Box = 12 Pcs); variants (size/colour matrix); serial/IMEI with warranty lookup
- 🔜 Rack/bin locations; min/max per warehouse; reorder level → auto PO; purchase requisition with approval
- 🔜 Item images + sharable catalogue; item groups & brands; vendor-code cross-reference
- 🔜 MRP-based billing (pharmacy/FMCG); MRP and price-change history
- 🔜 Opening stock by batch; GRN against PO; inward quality check
- 🔜 Stock reservation against sales orders; consignment stock at dealers
- 🔜 Landed cost (freight/duty) allocation
- 🔜 Cycle counting; phone-camera stock count; printable count sheets
- 🔜 Pick, pack & ship with picklists
- 🔜 Damaged stock register; expiry write-off / supplier return
- 🔜 Reports: dead stock, slow/fast moving, ABC analysis, stock ageing, valuation (FIFO / weighted average), item ledger
- 🔜 Demand forecasting from sales history
- 🔜 Barcode label printing (TSC / Zebra)
- 🔜 Users & roles: Store Keeper, Purchase Officer

### B3. Retail POS — full workspace
**Works today**
- ✅ Full-screen billing, barcode + weighing-scale barcodes, hold/recall, split payment, cash shifts with X/Z reports, thermal printing, offline billing with sync, customer display screen

**POS sidebar (to build)**
- 🔜 POS Billing (full-screen register)
- 🔜 Customers: add/edit, history, loyalty, credit balance (shared master list, if permitted)
- 🔜 Products: add/edit, prices, barcodes, quick categories (shared master list, if permitted)
- 🔜 Stock at this store/counter
- 🔜 Returns & exchanges (credit-note slip)
- 🔜 Held bills & bill history (reprint, cancel with reason + manager PIN)
- 🔜 Shifts & cash: opening/closing, cash in/out, denomination entry, shortage/excess with reason
- 🔜 Offers & coupons
- 🔜 POS reports: daily, item-wise, cashier-wise, payment-mode-wise, top sellers
- 🔜 POS users: cashiers, PINs, discount limits, shift-time access
- 🔜 POS settings: printers, scale, receipt design, counters

**Billing features**
- 🔜 POS bill number with custom prefix / suffix per counter and branch (e.g. POS1/{FY}/00042), and customer-wise numbering
- 🔜 GSTIN auto-fetch when adding a B2B customer at the counter
- 🔜 Customer lookup by mobile in one keystroke
- 🔜 Keyboard-only mode, shortcut keys for every action
- 🔜 Quick-add favourites grid (rearrange tiles); image-based search; PLU codes for loose items
- 🔜 Loyalty points, coupons, gift vouchers, store credit
- 🔜 Promotion engine: BOGO, combos, slab discounts, bank-card offers, happy-hour pricing, member prices
- 🔜 Credit sales within customer due limit
- 🔜 Bill-level / line-level discount limits per cashier
- 🔜 Salesperson tagging for commission
- 🔜 "Scan to pay" UPI QR on customer display
- 🔜 Digital receipts on SMS/WhatsApp; feedback QR on receipt
- 🔜 Multi-counter with live view of each counter; shared stock
- 🔜 Daily sales summary to owner on WhatsApp
- 🔜 Footfall vs bills conversion (with sensor)

### B4. Restaurant (incl. Swiggy / Zomato)
**Works today**
- ✅ Floors & tables with live status, order punching, KOT, kitchen display (KDS) by station, move/merge tables, void with reason
- ✅ Bill settlement with service charge + 5% GST, split payment, recipe-based stock deduction, day-end report
- ✅ Online orders screen (Swiggy/Zomato via UrbanPiper) — test mode until keys; QR table ordering; payout reconciliation
- ✅ Menu engineering matrix (in Manufacturing)

**Restaurant sidebar (to build)**
- Dashboard (total revenue, covers, average bill, running tables) · Tables & Orders · Takeaway · Delivery · Online Orders (Swiggy/Zomato) · Kitchen Display · Menu · Customers · Raw Materials & Stock · Reservations · Reports (sales, GSTR-1, Tally export) · Users & Roles · Settings

**Floor & ordering**
- 🔜 10 default tables on setup; areas/sections (AC, Non-AC, Rooftop)
- 🔜 Running-table timer with colour; per-course timer (starter, main, dessert); table cleaning status
- 🔜 Captain/waiter app on phone; table-side tablet ordering
- 🔜 Modifiers & add-ons, combos, half/full portions
- 🔜 Split bill by item or equally; merge; transfer
- 🔜 Reservations, waitlist, pre-orders, banquets/events with advance
- 🔜 Running tab for regulars

**Kitchen**
- 🔜 KOT per station on separate printers (Tandoor, Chinese, Bar)
- 🔜 Kitchen-delay alerts to manager
- 🔜 Item availability (86 list) synced to Swiggy/Zomato
- 🔜 Wastage log with reason; staff meals
- 🔜 Central kitchen with indents/transfers to outlets

**Billing & pricing**
- 🔜 Restaurant bill and KOT numbers with custom prefix / suffix per outlet and order type (dine-in, takeaway, delivery, Swiggy, Zomato), and customer-wise numbering
- 🔜 GSTIN auto-fetch for corporate / B2B guests
- 🔜 Separate price menus: dine-in / takeaway / delivery / each aggregator
- 🔜 Parcel charges and packaging items
- 🔜 Dine-in coupons; complimentary/NC orders with reason
- 🔜 Restaurant staff can create products/menu items and raw materials

**QR & delivery**
- 🔜 Table QR: auto-generate, print, or enter manually
- 🔜 Own ordering link / WhatsApp ordering (zero commission)
- 🔜 Delivery boy assignment and tracking; rider arrival alerts

**Swiggy / Zomato**
- 🔜 One alert screen with sound for all incoming orders
- 🔜 Auto-accept rules (time window), prep-time tracking
- 🔜 Item on/off and store close on both platforms from one place
- 🔜 Platform-wise prices, sales and commission report; short-payment flags

**Guests**
- 🔜 Guest profiles (favourites, allergies, visits); feedback QR on bill

**Reports**
- 🔜 Total revenue, item-wise, waiter-wise (with tips), hourly heatmap, table turnover, average spend per cover, food cost % per dish (updates when ingredient prices change), GSTR-1, Tally export, day-end by payment mode and channel

### B5. Accounting Pro
**Works today**
- ✅ Vouchers (journal, contra, receipt, payment), opening balances, bank reconciliation (CSV import, auto-match), cheques (PDC, bounce), TDS/TCS, GSTR-1 JSON, 3B, 2B reconciliation, Tally XML export, period lock, GST-month lock, year-end close, cost centres with budgets, fixed assets with depreciation, valuation method toggle

**To build**
- 🔜 Separate screens for each tool (currently tabs on one page)
- 🔜 Automatic bank feeds (Account Aggregator); XLSX/PDF statement import
- 🔜 TDS return (26Q) export; GST payment challan tracking; ITC reversal (Rule 42/43); "ITC at risk" list
- 🔜 Two-way Tally sync
- 🔜 Schedule III financial statements; cash-flow statement; ratio analysis; budget vs actual; department/cost-centre P&L
- 🔜 Consolidation across companies
- 🔜 Bill-wise outstanding; party-wise interest on overdue
- 🔜 Post-dated cheque reminders; petty cash book per branch
- 🔜 Loan & EMI schedules; partner/director capital accounts
- 🔜 Accruals and prepaid schedules; expense allocation across branches
- 🔜 Lock periods per user role; monthly closing checklist
- 🔜 CA login with limited access; audit-ready export pack; MCA-compliant audit trail

### B6. E-Invoice & E-Way Bill
**Works today**
- ✅ IRN + signed QR, e-way bill Part A/B, vehicle update, 24-hour cancel, bulk IRN, plain-language error messages — test mode until a GST provider is connected
- ⚠️ No list screens; only from inside an invoice

**To build**
- 🔜 E-Invoices list and E-Way Bills list screens; status on invoice list
- 🔜 Optional auto-IRN on invoice save; auto-retry when portal is down
- 🔜 Credit/debit notes as e-invoices; QR on thermal receipts
- 🔜 E-way bills from challans, job-work and branch transfers; bulk and consolidated e-way bills
- 🔜 Distance auto-calculated from PIN codes; vehicle update from phone; bulk vehicle update; vehicle change history
- 🔜 Expiry alerts and validity extension; "due in 24 hours" dashboard
- 🔜 GSTIN active-status check before billing
- 🔜 Alert when turnover crosses the e-invoice limit
- 🔜 Reports: invoices missing e-invoice; e-way bill vs GSTR-1 mismatches

### B7. CRM & Loyalty (Salesforce-level)
**Works today**
- ✅ Leads with scoring and duplicate check, round-robin assignment, lead → customer, deal pipeline (Kanban), activities, loyalty points, gift cards, WhatsApp campaigns with opt-out, feedback with Google review redirect

**Sales**
- 🔜 Accounts with parent/branch hierarchy, contacts, opportunities
- 🔜 Multiple pipelines (new sales, renewals, dealers) with own stages and probability
- 🔜 Custom lead-scoring and assignment rules; territories by state/city/PIN; escalation if not picked up
- 🔜 Forecasting (commit / best case / pipeline) by person and team; targets & quotas with live achievement
- 🔜 Quote builder with discount approval → sales order in one click; quote-open tracking
- 🔜 Contracts, AMCs and renewal alerts
- 🔜 Deal rotting alerts; win/loss reasons; competitor tracking; sales playbooks per stage; product interest per lead
- 🔜 Salesperson leaderboard

**Communication & marketing**
- 🔜 Activity timeline per customer (calls, WhatsApp, email, invoices, payments, complaints)
- 🔜 WhatsApp and email inbox inside CRM; click-to-call with recording (Exotel/Knowlarity)
- 🔜 Meeting scheduler link
- 🔜 Lead capture: website forms, Facebook, IndiaMART, JustDial, missed call, WhatsApp; bulk Excel import
- 🔜 Lead source ROI
- 🔜 Marketing journeys (WhatsApp/SMS/email drips) with A/B tests
- 🔜 Segments (frequent, lapsed, high value); win-back for 90-day inactive customers
- 🔜 Birthday / anniversary / first-purchase-anniversary offers
- 🔜 Loyalty tiers (Silver/Gold/Platinum); referral rewards

**Service & field**
- 🔜 Support tickets with SLA timers, escalation, customer portal, CSAT
- 🔜 Customer health score
- 🔜 Field sales app: GPS check-in, visit notes, photos, route plan; map view of customers and leads
- 🔜 Follow-up reminders and "today's calls" list

**Tools**
- 🔜 Workflow builder (no code); custom objects and fields
- 🔜 Report & dashboard builder; morning dashboard email
- 🔜 AI: next best action, auto-written follow-ups, deals at risk

### B8. HR & Payroll
**Works today**
- ✅ Employee directory, salary structure, geofenced check-in/out, regularisation, leave (CL/SL/EL), payroll with EPF/ESI/PT, payslips, salary advances with EMI, accounting posting, bank salary CSV

**To build**
- 🔜 Separate screens for each tool
- 🔜 Org chart with reporting lines
- 🔜 Selfie attendance with GPS; biometric device sync (eSSL, ZKTeco); shift rosters; overtime and late-mark rules; late penalties
- 🔜 Holiday calendar per branch; comp-off; leave encashment; leave approval on phone
- 🔜 Salary revisions with arrears; incentives/commission linked to sales; bonus (Bonus Act); gratuity
- 🔜 Minimum wages check per state
- 🔜 Form 16, PF/ESI challan data, tax-declaration and investment-proof collection; statutory compliance calendar
- 🔜 Payslips on WhatsApp, in Hindi/Bengali
- 🔜 Employee self-service app; HR helpdesk
- 🔜 Recruitment: job posts, applicant tracking, interviews, offer letters; onboarding checklists
- 🔜 Performance: goals, KPIs, 360° feedback
- 🔜 Expense claims with receipts and approval; asset allocation (laptop, phone, uniform)
- 🔜 Document storage (Aadhaar, PAN, offer letter)
- 🔜 Birthday and work-anniversary alerts
- 🔜 Exit and full & final settlement
- 🔜 Reports: headcount, attrition, payroll register

### B9. Manufacturing
**Works today**
- ✅ Multi-level BOM with scrap/labour/overhead, production orders (plan → issue → finished goods) with costing and journal posting, job work in/out, MRP-lite shortages, wastage, food costing, menu engineering

**To build**
- 🔜 Separate screens per tool
- 🔜 Alternate materials in BOM
- 🔜 Production planning from sales orders; raw-material reservation; production by shift; production calendar
- 🔜 Work centres and routings; capacity planning; machine and worker allocation
- 🔜 Shop-floor app (start/stop jobs, report output)
- 🔜 OEE and downtime; preventive maintenance
- 🔜 Quality checks at each stage; rejection and rework; quality certificate for finished goods
- 🔜 Batch numbers for finished goods; traceability from batch back to raw-material lot
- 🔜 Packing and labelling stage; material issue slips
- 🔜 Subcontracting with stock at job-worker
- 🔜 Scrap and by-products
- 🔜 Costing: batch-wise, labour per unit, power/fuel per batch, standard vs actual variance
- 🔜 Reports: production vs plan, shortages

### B10. Projects & Timesheets
**Works today**
- ⚠️ Not built — in catalogue and menu only; no server routes, no screens

**To build**
- 🔜 Projects per customer; project templates
- 🔜 Tasks (Kanban), task dependencies, Gantt timeline
- 🔜 Timesheets with start/stop timer; billable vs non-billable; hourly rates per person; timesheet approval
- 🔜 Budgets, milestone billing, retainers/advances, retention money; invoice from project
- 🔜 Project expenses and purchase orders
- 🔜 Resource planning; change requests with cost impact; risk register
- 🔜 Earned-value tracking; project-wise profit
- 🔜 Client portal and approvals/sign-offs; weekly status email to client
- 🔜 Project chat/comments; document storage

### B11. Multi-Branch
**Works today**
- ✅ Branches with own document series and warehouses; staff and roles; branch settings

**To build**
- 🔜 Branch comparison dashboard; live sales ticker; branch ranking
- 🔜 Branch-wise targets vs achievement
- 🔜 Transfers between branches with challan; branch stock requests to head office; central purchasing
- 🔜 Branch-wise pricing; push price changes to all branches
- 🔜 Branch GSTINs, branch-wise GST returns
- 🔜 Branch bank accounts; separate invoice designs per branch
- 🔜 Head-office approval for large branch expenses
- 🔜 Branch opening/closing times; staff limited to their branch
- 🔜 Consolidated P&L

### B12. Integrations & API
**Works today (server only)**
- ✅ API keys, outgoing webhooks, approval rules, custom fields, Tally/Vyapar/Swipe import, Ask AI, print bridge, mobile app shell, offline sync
- ⚠️ Integrations page has no screen

**To build**
- 🔜 Integrations page: card per integration with status, Connect flow, settings
- 🔜 Payments: Razorpay, PhonePe, Paytm, Cashfree (links + reconciliation)
- 🔜 Messaging: WhatsApp Business API, SMS (MSG91), email (Brevo)
- 🔜 Accounting: Tally two-way, Busy, Marg, Zoho Books, QuickBooks import
- 🔜 Logistics: Shiprocket, Delhivery (courier rate comparison)
- 🔜 Leads: IndiaMART, JustDial, Facebook lead ads
- 🔜 Calling: Exotel, Knowlarity
- 🔜 Hardware: biometric devices (eSSL, ZKTeco), barcode printers (TSC, Zebra), weighing scales
- 🔜 Google Sheets export, Google Drive/Dropbox backup
- 🔜 Webhooks with logs and replay; Zapier/Make; public API docs
- 🔜 App marketplace; white-label for partners/CAs

---

## Part C — Build order (two parts)

### Part 1 — Launch-ready core (sell, bill, serve, grow)
Goal: a product we can sell and customers can run their business on every day. Ends with a deploy.
1. **Module Home + single-module workspaces**, Master Admin and per-module users & roles; **remove Online Store** everywhere (A3, A4, A7)
2. **Shared data permissions** (Customer 360) and the **full POS workspace** (A5, B3)
3. **Billing**: fix gaps (all document types, payments screens), then full depth — filters, inline create, dispatch/bank/signature, conversions, collections (B1)
4. **Restaurant** depth — 10 tables, QR, Swiggy/Zomato, kitchen, reports (B4)
5. **CRM** to Salesforce level (B7)
6. **Website** + SEO pages and **signup** polish; Part 1 tests, screenshots (1440/360, light/dark), deploy (A1, A2)

### Part 2 — Enterprise depth
Goal: every remaining module at full depth plus the shared platform tools. Ends with the final deploy.
7. **Platform layer**: approvals, custom fields, workflow builder, report builder, audit log, AI, Hindi/Bengali (A6)
8. **Inventory, Accounting Pro, E-Invoice / E-Way Bill** screens and depth (B2, B5, B6)
9. **HR & Payroll, Manufacturing, Projects** (Projects built from scratch) (B8, B9, B10)
10. **Integrations page, Multi-Branch** depth; final tests (unit + API + end-to-end), screenshots, deploy (B11, B12)

## Part D — Pending from owner
- GST data provider account for GSTIN auto-fetch (public GSTIN search API, e.g. via the GSP)
- Decision: customer-wise numbering = separate series per customer, or customer code inside the main series
- Razorpay live keys (subscriptions + merchant payment links)
- UrbanPiper account for Swiggy/Zomato
- GST Suvidha Provider (GSP) credentials for e-invoice / e-way bill
- WhatsApp Business API account, SMS gateway, email provider
- Exotel/Knowlarity (click-to-call), if wanted
- Cloudflare account and DNS for gexgrow.com
- Confirmation to delete the Online Store code
