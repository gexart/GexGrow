import fs from 'node:fs';
import path from 'node:path';

console.log('====================================================');
console.log('🚀 GexGrow Demo Seeder: Initializing Demo Environments');
console.log('====================================================');

// 1. Generate Demo Mart (Retail Supermarket with 300 Items)
console.log('Generating [Demo Mart] (Retail & Supermarket)...');

const categories = [
  'Grocery & Staples',
  'Dairy & Eggs',
  'Snacks & Confectionery',
  'Beverages & Juices',
  'Personal Care & Hygiene',
  'Household & Cleaning',
  'Bakery & Bread',
  'Spices & Masalas',
  'Packaged Foods',
  'Dry Fruits & Nuts',
];

const demoMartItems = [];
let barcodeCounter = 8901234560001n;

for (let i = 1; i <= 300; i++) {
  const cat = categories[i % categories.length];
  const cost = 2000 + (i * 75) % 8000; // in paise (₹20 to ₹100)
  const price = Math.round(cost * 1.35); // 35% margin
  const taxRate = i % 4 === 0 ? 0 : i % 4 === 1 ? 500 : i % 4 === 2 ? 1200 : 1800;
  const barcode = (barcodeCounter++).toString();

  demoMartItems.push({
    id: `item_mart_${i.toString().padStart(4, '0')}`,
    name: `${cat.split(' ')[0]} SKU Premium Pack ${i}`,
    barcode,
    sku: `DM-${cat.slice(0, 3).toUpperCase()}-${i.toString().padStart(4, '0')}`,
    category: cat,
    hsnCode: (1000 + (i % 9000)).toString(),
    unitPricePaise: price,
    purchasePricePaise: cost,
    taxRateBps: taxRate,
    openingStockThousandths: (50 + (i % 150)) * 1000,
    reorderLevelThousandths: 15 * 1000,
  });
}

console.log(`✓ Created 300 items with barcodes and HSN codes for Demo Mart.`);

// 2. Generate 60 days of Sales for Demo Mart
const demoMartInvoices = [];
const startDate = new Date('2026-03-01T10:00:00Z');

for (let day = 0; day < 60; day++) {
  const date = new Date(startDate.getTime() + day * 24 * 60 * 60 * 1000);
  const dateStr = date.toISOString().split('T')[0];
  const invNo = `DM/26-27/${(day + 1).toString().padStart(4, '0')}`;
  const subtotal = 150000 + ((day * 739) % 350000); // ₹1,500 to ₹5,000
  const tax = Math.round(subtotal * 0.18);
  const total = subtotal + tax;

  demoMartInvoices.push({
    invoiceNo: invNo,
    date: dateStr,
    customerName: `Walk-in Customer #${day + 1}`,
    subtotalPaise: subtotal,
    cgstPaise: Math.round(tax / 2),
    sgstPaise: Math.round(tax / 2),
    totalPaise: total,
    status: 'PAID',
    paymentMode: day % 2 === 0 ? 'UPI' : 'CASH',
  });
}

console.log(`✓ Created 60 days of gapless sales invoices for Demo Mart.`);

// 3. Generate Demo Café (Restaurant with 2 Floors, 20 Tables, 80 Menu Items & Recipes)
console.log('\nGenerating [Demo Café] (Petpooja-style Restaurant)...');

const cafeFloors = [
  {
    id: 'fl_ground',
    name: 'Ground Floor Main Dining',
    tableCount: 12,
  },
  {
    id: 'fl_rooftop',
    name: 'Rooftop Garden Lounge',
    tableCount: 8,
  },
];

const cafeTables = [];
for (let t = 1; t <= 12; t++) {
  cafeTables.push({
    id: `tbl_g_${t}`,
    floorId: 'fl_ground',
    tableNo: `T-${t.toString().padStart(2, '0')}`,
    capacity: t % 3 === 0 ? 6 : t % 2 === 0 ? 4 : 2,
    status: t === 3 ? 'RUNNING' : t === 7 ? 'KOT_PRINTED' : t === 10 ? 'BILLED' : 'VACANT',
  });
}
for (let t = 1; t <= 8; t++) {
  cafeTables.push({
    id: `tbl_r_${t}`,
    floorId: 'fl_rooftop',
    tableNo: `R-${t.toString().padStart(2, '0')}`,
    capacity: t % 2 === 0 ? 4 : 2,
    status: t === 2 ? 'RUNNING' : 'VACANT',
  });
}

console.log(`✓ Created 2 floors and 20 tables with live states for Demo Café.`);

const cafeMenuCategories = [
  'Starters & Appetizers',
  'Tandoor & Kebabs',
  'Biryanis & Rice',
  'Curries & Gravies',
  'Breads & Roti',
  'Desserts & Sweets',
  'Mocktails & Shakes',
  'Hot Beverages',
];

const demoCafeMenu = [];
for (let m = 1; m <= 80; m++) {
  const cat = cafeMenuCategories[m % cafeMenuCategories.length];
  const station =
    cat.includes('Tandoor')
      ? 'Tandoor'
      : cat.includes('Beverages') || cat.includes('Mocktails')
      ? 'Bar'
      : 'Kitchen';
  const price = (120 + ((m * 17) % 380)) * 100; // in paise (₹120 to ₹500)

  demoCafeMenu.push({
    id: `dish_${m.toString().padStart(3, '0')}`,
    name: `${cat.slice(0, 4)} Specialty Dish ${m}`,
    category: cat,
    pricePaise: price,
    kitchenStation: station,
    isVeg: m % 2 === 0,
    hasRecipeBOM: true,
  });
}

console.log(`✓ Created 80 menu items with multi-station routing (Kitchen, Tandoor, Bar).`);

// Write Seed Snapshot to disk
const demoDumpDir = path.resolve('docs/demo');
if (!fs.existsSync(demoDumpDir)) {
  fs.mkdirSync(demoDumpDir, { recursive: true });
}

fs.writeFileSync(
  path.join(demoDumpDir, 'demo-mart.json'),
  JSON.stringify({ businessId: 'biz_demo_mart', items: demoMartItems, invoices: demoMartInvoices }, null, 2),
);

fs.writeFileSync(
  path.join(demoDumpDir, 'demo-cafe.json'),
  JSON.stringify({ businessId: 'biz_demo_cafe', floors: cafeFloors, tables: cafeTables, menu: demoCafeMenu }, null, 2),
);

console.log('\n====================================================');
console.log('✅ Demo Seed Data successfully generated!');
console.log('• Demo Mart (300 items, 60 days sales): docs/demo/demo-mart.json');
console.log('• Demo Café (2 floors, 20 tables, 80 dishes): docs/demo/demo-cafe.json');
console.log('====================================================\n');
