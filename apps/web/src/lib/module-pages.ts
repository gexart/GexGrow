/** One search-friendly landing page per module: /<slug>. Content is what the software really does today. */
export interface ModulePage {
  slug: string;
  name: string;
  /** <title>, ~60 chars, main keyword first */
  title: string;
  /** meta description, ~155 chars */
  description: string;
  h1: string;
  intro: string;
  features: { title: string; text: string }[];
  whoFor: string[];
  faqs: { q: string; a: string }[];
}

export const MODULE_PAGES: ModulePage[] = [
  {
    slug: 'gst-billing-software',
    name: 'GST Billing',
    title: 'GST Billing & Invoicing Software for India | GexGrow',
    description: 'Create GST invoices, quotations, proforma, delivery challans, purchase orders and e-way bill ready documents. 60 invoice designs, GSTIN auto-fetch, WhatsApp sharing.',
    h1: 'GST billing and invoicing software for Indian businesses',
    intro: 'Make a GST invoice in seconds, share it on WhatsApp and get paid by UPI. Every document a growing business needs, numbered your way.',
    features: [
      { title: 'All sales and purchase documents', text: 'Quotation, proforma, sales order, delivery challan, packing list, invoice, credit and debit notes, purchase order and purchase bill — convert one into the next in a click.' },
      { title: 'CGST/SGST or IGST, automatically', text: 'Tax is split by place of supply. Prices with or without GST, line and bill discounts, round-off.' },
      { title: 'GSTIN auto-fetch', text: 'Type a GSTIN and the party name and address fill in. Add customers and products right from the invoice screen.' },
      { title: 'Your own bill numbers', text: 'Custom prefix and suffix per document type and financial year, even customer-wise. Gapless numbering.' },
      { title: '60 invoice designs', text: 'A4 and thermal formats with your logo, signature, bank details, UPI link, dispatch address and transport details.' },
      { title: 'Payments and reminders', text: 'Record part payments, see overdue bills, and send WhatsApp payment reminders.' },
      { title: 'Filter sales by period', text: 'This month, last month, last 7 days or any financial year, with totals and status counts.' },
      { title: 'Team with roles', text: 'Add billing staff with their own role. Only the owner sees settings and reports you choose.' },
    ],
    whoFor: ['Traders and distributors', 'Manufacturers', 'Service businesses and agencies', 'Wholesalers and retailers'],
    faqs: [
      { q: 'Is GexGrow invoice format GST compliant?', a: 'Yes. Invoices carry GSTIN, HSN/SAC, place of supply, tax split and all details required for a GST tax invoice.' },
      { q: 'Can I set my own invoice number format?', a: 'Yes. Set prefix, suffix and the financial-year format per document, and even a separate prefix for a specific customer.' },
      { q: 'Can I convert a quotation into an invoice?', a: 'Yes. Quotations, proforma and sales orders convert into an invoice with one click, and purchase orders into purchase bills.' },
      { q: 'Does it work on mobile?', a: 'Yes. GexGrow runs in the browser on phone, tablet and computer.' },
    ],
  },
  {
    slug: 'retail-pos-software',
    name: 'Retail POS',
    title: 'Retail POS Billing Software with Barcode | GexGrow',
    description: 'Fast retail POS for shops and supermarts: barcode scanning, split payments, offers and coupons, loyalty points, bill history, returns and daily shift reports.',
    h1: 'Retail POS software for shops, marts and showrooms',
    intro: 'A quick counter for busy hours. Scan, apply the offer, take cash, UPI or card, and print — every sale lands in your books and stock.',
    features: [
      { title: 'Barcode-first counter', text: 'Scan or search products, change quantity with the keyboard, and bill in seconds.' },
      { title: 'Split payments', text: 'Take part cash, part UPI and part card on one bill.' },
      { title: 'Offers and coupons', text: 'Percent or flat bill discounts, buy X get Y, item offers, happy hours and coupon codes — the best offer applies automatically.' },
      { title: 'Loyalty points', text: 'Customers earn points by phone number and redeem them at the counter (with the CRM module).' },
      { title: 'Bill history and returns', text: 'Find any bill, reprint it or take a return.' },
      { title: 'Reports and shifts', text: 'Sales by payment mode, top items, and shift-wise cash summary.' },
      { title: 'Stock updates itself', text: 'Every sale reduces stock in the right warehouse and posts to accounts.' },
      { title: 'Thermal printing', text: '58 mm and 80 mm receipts with your shop name and GST details.' },
    ],
    whoFor: ['Grocery stores and supermarts', 'Apparel and footwear shops', 'Electronics and hardware stores', 'Pharmacies and gift shops'],
    faqs: [
      { q: 'Does the POS work with a barcode scanner?', a: 'Yes. Any USB or Bluetooth barcode scanner that types into the screen works.' },
      { q: 'Can I run offers like buy 1 get 1?', a: 'Yes. Buy X get Y, percent or flat discounts, item offers, time-based offers and coupon codes are supported.' },
      { q: 'Are POS sales part of my GST reports?', a: 'Yes. Every POS bill is a GST invoice and appears in your sales, GSTR-1 and accounts.' },
    ],
  },
  {
    slug: 'restaurant-pos-software',
    name: 'Restaurant POS',
    title: 'Restaurant POS & Billing Software with KOT | GexGrow',
    description: 'Restaurant billing with table management, KOT to kitchen stations, kitchen display, QR table ordering, Swiggy and Zomato orders, day close and GST reports.',
    h1: 'Restaurant POS software with tables, KOT and QR ordering',
    intro: 'Run the floor, the kitchen and the cash counter from one screen — dine-in, takeaway, delivery and online orders together.',
    features: [
      { title: 'Table floor plan', text: 'Areas and tables with live status. Start with 10 tables and add more any time. Move and merge tables.' },
      { title: 'KOT to the right station', text: 'Each dish goes to its kitchen station — kitchen, tandoor, Chinese, bar, dessert.' },
      { title: 'Kitchen display', text: 'Chefs see tickets with waiting time and mark items ready.' },
      { title: 'QR table ordering', text: 'Guests scan a table QR, order from your live menu and the KOT goes to the kitchen.' },
      { title: 'Swiggy and Zomato orders', text: 'Online orders in the same screen with platform prices and payout tracking (via your aggregator integration).' },
      { title: 'Menu by staff', text: 'Add categories and dishes with GST, veg / non-veg and station; mark items sold out.' },
      { title: 'Day close and GST', text: 'Revenue by order type and payment mode, GSTR-1 data and Tally-ready exports.' },
      { title: 'Recipe stock', text: 'Ingredients reduce from stock as dishes are sold.' },
    ],
    whoFor: ['Fine dine and family restaurants', 'Cafés and QSRs', 'Cloud kitchens', 'Bakeries and sweet shops'],
    faqs: [
      { q: 'Can the kitchen get orders on a screen?', a: 'Yes. The kitchen display shows every KOT by station with timers. Printing KOTs works too.' },
      { q: 'Do you support QR code ordering?', a: 'Yes. Generate a QR for each table; guests order from your menu and the kitchen gets the KOT.' },
      { q: 'What GST rate is used for restaurant food?', a: 'You choose per dish: 5% for most restaurants, 18% where applicable, or 0%.' },
    ],
  },
  {
    slug: 'inventory-management-software',
    name: 'Inventory',
    title: 'Inventory & Stock Management Software India | GexGrow',
    description: 'Track stock across warehouses with batches, expiry, transfers, low-stock alerts and stock valuation. Connected to billing, POS and purchase.',
    h1: 'Inventory management software for Indian SMEs',
    intro: 'Know what you have, where it is and what it is worth — updated by every sale and purchase.',
    features: [
      { title: 'Multiple warehouses', text: 'Stock per warehouse and branch with transfers between them.' },
      { title: 'Batches and expiry', text: 'Track batch numbers and expiry dates; sell the earliest expiry first.' },
      { title: 'Low-stock alerts', text: 'Set reorder levels and see what to buy.' },
      { title: 'Stock valuation', text: 'Weighted average cost kept up to date by purchase bills.' },
      { title: 'Adjustments with reasons', text: 'Damage, loss and counts recorded with an audit trail.' },
      { title: 'Shared product list', text: 'One product master used by billing, POS and restaurant (as your admin allows).' },
    ],
    whoFor: ['Distributors and wholesalers', 'Retail chains', 'Pharmacies', 'Manufacturers'],
    faqs: [
      { q: 'Does stock update automatically when I bill?', a: 'Yes. Invoices, POS bills and restaurant orders reduce stock; purchase bills add it.' },
      { q: 'Can I manage more than one godown?', a: 'Yes. Add warehouses and move stock between them.' },
    ],
  },
  {
    slug: 'crm-software',
    name: 'CRM',
    title: 'CRM Software for Small Business in India | GexGrow',
    description: 'Leads, sales pipeline with forecast, follow-ups, support tickets with SLA, loyalty points, gift cards, WhatsApp campaigns and Google review requests.',
    h1: 'CRM software to win and keep more customers',
    intro: 'From the first enquiry to the repeat customer: track leads, close deals, solve complaints on time and bring customers back.',
    features: [
      { title: 'Leads with scoring', text: 'Capture leads from walk-in, website, WhatsApp, IndiaMART, Justdial and ads; duplicates are blocked by phone.' },
      { title: 'Sales pipeline', text: 'Move deals from new to won; each stage has its chance of winning.' },
      { title: 'Sales forecast', text: 'Expected revenue by month, win rate and why deals are lost.' },
      { title: 'Follow-ups', text: 'Calls, meetings and tasks with due dates and overdue warnings.' },
      { title: 'Support tickets', text: 'Ticket numbers, priority-based response deadlines, notes and status.' },
      { title: 'Loyalty and gift cards', text: 'Points per ₹100, redemption rules and secure gift card codes.' },
      { title: 'WhatsApp campaigns', text: 'Personalised messages to customers, opt-outs respected.' },
      { title: 'Reviews', text: 'Collect ratings and send happy customers to your Google review page.' },
    ],
    whoFor: ['B2B sales teams', 'Service businesses', 'Retailers with repeat customers', 'Restaurants'],
    faqs: [
      { q: 'Can a lead become a customer in billing?', a: 'Yes. Convert a lead and it joins your shared customer list, ready for invoices.' },
      { q: 'Can I send WhatsApp campaigns without the WhatsApp API?', a: 'Yes. Without a WhatsApp Business account, each message is prepared as a one-tap link to send from your phone.' },
    ],
  },
  {
    slug: 'accounting-software',
    name: 'Accounting',
    title: 'Accounting Software with GST Reports | GexGrow',
    description: 'Double-entry accounting that posts itself from every bill: ledgers, trial balance, profit and loss, balance sheet, GSTR-1 and Tally export.',
    h1: 'Accounting software that keeps your books by itself',
    intro: 'Every invoice, purchase, payment and expense posts to the right ledger, so your reports are always ready.',
    features: [
      { title: 'Automatic posting', text: 'Sales, purchases, receipts, payments and POS bills post double-entry journals.' },
      { title: 'Trial balance, P&L, balance sheet', text: 'Live reports for any period.' },
      { title: 'GST reports', text: 'GSTR-1 data and tax summaries.' },
      { title: 'Tally export', text: 'Hand your accountant data they can import.' },
      { title: 'Bank and cash', text: 'Cash and bank ledgers with payment modes.' },
      { title: 'Audit trail', text: 'Who changed what, and when.' },
    ],
    whoFor: ['Business owners', 'Accountants and CAs', 'Finance teams'],
    faqs: [{ q: 'Do I need to know accounting?', a: 'No. Bill and record payments as usual; the entries are made for you.' }],
  },
  {
    slug: 'hr-payroll-software',
    name: 'HR & Payroll',
    title: 'HR, Attendance & Payroll Software India | GexGrow',
    description: 'Staff records, attendance, leave and monthly payroll with salary slips for Indian small businesses.',
    h1: 'HR and payroll software for growing teams',
    intro: 'Keep staff details, attendance and salaries in one place, with roles that match your team.',
    features: [
      { title: 'Staff records', text: 'Employee details, roles and branches.' },
      { title: 'Attendance and leave', text: 'Daily attendance and leave tracking.' },
      { title: 'Payroll', text: 'Monthly salary runs and salary slips.' },
      { title: 'Roles and access', text: 'Give each person access only to the modules they need.' },
    ],
    whoFor: ['Shops and restaurants with staff', 'Offices and agencies', 'Factories'],
    faqs: [{ q: 'Can staff log in?', a: 'Yes. Invite staff by email with a role per module.' }],
  },
  {
    slug: 'manufacturing-software',
    name: 'Manufacturing',
    title: 'Manufacturing & Production Software for SMEs | GexGrow',
    description: 'Bill of materials, production orders, raw material consumption and finished goods stock for small manufacturers in India.',
    h1: 'Manufacturing software for small and mid-size factories',
    intro: 'Plan production from your bill of materials and keep raw material and finished goods stock right.',
    features: [
      { title: 'Bill of materials', text: 'Raw materials and quantities for each product.' },
      { title: 'Production orders', text: 'Consume raw material and add finished goods in one step.' },
      { title: 'Connected stock', text: 'Uses the same inventory as billing and purchase.' },
    ],
    whoFor: ['Food processing', 'Garments', 'Small engineering units'],
    faqs: [{ q: 'Does production update stock?', a: 'Yes. Raw materials go down and finished goods go up when a production order is completed.' }],
  },
];

export const modulePage = (slug: string) => MODULE_PAGES.find((m) => m.slug === slug);

export const STATIC_PAGES = ['', '/features', '/pricing', '/demo', '/about', '/contact', '/privacy-policy', '/terms-of-service', '/refund-cancellation', '/shipping-delivery'];
