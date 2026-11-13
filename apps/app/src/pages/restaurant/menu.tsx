import { useEffect, useState } from 'react';
import {
  Utensils,
  Flame,
  Wine,
  UtensilsCrossed,
  Search,
} from 'lucide-react';
import { Button, Input, PanelCard } from '@gexpro/ui';
import { formatIndianCurrency, paiseToRupees } from '@gexpro/shared';
import { api, ApiError, reportLoadError } from '../../lib/api';

const formatPaise = (paise: number) => formatIndianCurrency(paiseToRupees(paise));

interface MenuItem {
  id: string;
  itemId: string;
  categoryId: string;
  name: string;
  shortCode?: string;
  isVeg: boolean;
  spiceLevel: number;
  prepTimeMinutes: number;
  station: string;
  pricePaise: number;
  isAvailable: boolean;
}

interface MenuCategory {
  id: string;
  name: string;
  sortOrder: number;
  items: MenuItem[];
}

export function RestaurantMenuPage() {
  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [reloadKey, setReloadKey] = useState(0);
  useEffect(() => {
    api<{ categories: MenuCategory[] }>('/api/restaurant/menu')
      .then((r) => setCategories(r.categories))
      .catch(() => reportLoadError());
  }, [reloadKey]);

  // Add category / dish
  const [form, setForm] = useState<null | 'category' | 'dish'>(null);
  const [catName, setCatName] = useState('');
  const [dish, setDish] = useState({ name: '', categoryId: '', price: '', isVeg: true, station: 'Kitchen', gstBp: 500, prep: '15', shortCode: '' });
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const saveCategory = async () => {
    if (!catName.trim()) return setFormError('Enter a category name');
    setSaving(true);
    setFormError(null);
    try {
      await api('/api/restaurant/categories', { body: { name: catName.trim(), sortOrder: categories.length } });
      setCatName('');
      setForm(null);
      setReloadKey((k) => k + 1);
    } catch (e) {
      setFormError(e instanceof ApiError ? e.message : 'Could not save');
    } finally {
      setSaving(false);
    }
  };
  const saveDish = async () => {
    const price = Math.round(Number(dish.price) * 100);
    if (!dish.name.trim()) return setFormError('Enter the dish name');
    if (!dish.categoryId) return setFormError('Choose a category');
    if (!Number.isFinite(price) || price <= 0) return setFormError('Enter a price');
    setSaving(true);
    setFormError(null);
    try {
      await api('/api/restaurant/menu-items', {
        body: {
          name: dish.name.trim(), categoryId: dish.categoryId, pricePaise: price, isVeg: dish.isVeg, station: dish.station,
          taxRateBasisPoints: dish.gstBp, prepTimeMinutes: Math.max(1, Math.trunc(Number(dish.prep) || 15)), shortCode: dish.shortCode.trim() || undefined,
        },
      });
      setDish((d) => ({ ...d, name: '', price: '', shortCode: '' }));
      setForm(null);
      setReloadKey((k) => k + 1);
    } catch (e) {
      setFormError(e instanceof ApiError ? e.message : 'Could not save');
    } finally {
      setSaving(false);
    }
  };

  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');

  const allItems = categories.flatMap((c) =>
    c.items.map((it) => ({ ...it, categoryName: c.name })),
  );

  const filteredItems = allItems.filter((it) => {
    const matchesCat = selectedCategory === 'all' || it.categoryId === selectedCategory;
    const matchesSearch =
      it.name.toLowerCase().includes(search.toLowerCase()) ||
      (it.shortCode && it.shortCode.toLowerCase().includes(search.toLowerCase()));
    return matchesCat && matchesSearch;
  });

  // Saved on the server (sold-out dishes disappear from QR ordering)
  const toggleAvailability = (itemId: string) => {
    const current = allItems.find((i) => i.id === itemId);
    if (!current) return;
    const next = !current.isAvailable;
    setCategories((prev) => prev.map((c) => ({ ...c, items: c.items.map((it) => (it.id === itemId ? { ...it, isAvailable: next } : it)) })));
    api(`/api/restaurant/menu-items/${encodeURIComponent(itemId)}/availability`, { method: 'PUT', body: { isAvailable: next } }).catch(() => {
      setCategories((prev) => prev.map((c) => ({ ...c, items: c.items.map((it) => (it.id === itemId ? { ...it, isAvailable: !next } : it)) })));
      setFormError('Could not change availability. Check your connection.');
    });
  };

  return (
    <div className="flex flex-col gap-6 p-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <Utensils className="h-6 w-6 text-primary" />
            Restaurant Menu & Station Routing
          </h1>
          <p className="text-sm text-muted-foreground">
            Configure menu items, prices, kitchen prep stations (Kitchen, Bar, Tandoor), and instant 86 (out-of-stock) toggling.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => (window.location.href = '/restaurant/tables')}
          >
            Floor & Tables
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => (window.location.href = '/restaurant/kds')}
          >
            KDS Screen
          </Button>
        </div>
      </div>

      {/* Filter and Search Bar */}
      {/* Add category / dish */}
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => { setForm('dish'); setFormError(null); if (!dish.categoryId && categories[0]) setDish((d) => ({ ...d, categoryId: categories[0]!.id })); }} disabled={categories.length === 0}>+ Dish</Button>
        <Button variant="secondary" onClick={() => { setForm('category'); setFormError(null); }}>+ Category</Button>
        {categories.length === 0 && <span className="self-center text-sm text-muted-foreground">Add a category first (e.g. Starters, Main Course, Beverages).</span>}
      </div>
      {formError && <p role="alert" className="rounded-lg border border-danger/30 bg-danger/5 px-4 py-2.5 text-sm text-danger">{formError}</p>}
      {form === 'category' && (
        <form className="flex flex-wrap items-end gap-2 rounded-xl border border-border bg-card p-3" onSubmit={(e) => { e.preventDefault(); void saveCategory(); }}>
          <label className="text-xs font-medium text-foreground">Category name<Input autoFocus value={catName} maxLength={60} onChange={(e) => setCatName(e.target.value)} className="mt-1 w-64" /></label>
          <Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save'}</Button>
          <Button type="button" variant="secondary" onClick={() => setForm(null)}>Cancel</Button>
        </form>
      )}
      {form === 'dish' && (
        <form className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 rounded-xl border border-border bg-card p-4" onSubmit={(e) => { e.preventDefault(); void saveDish(); }}>
          <label className="text-xs font-medium text-foreground lg:col-span-2">Dish name<Input autoFocus value={dish.name} maxLength={120} onChange={(e) => setDish({ ...dish, name: e.target.value })} className="mt-1" /></label>
          <label className="text-xs font-medium text-foreground">Category
            <select className="mt-1 h-10 w-full rounded-[10px] border border-input bg-background px-2 text-sm" value={dish.categoryId} onChange={(e) => setDish({ ...dish, categoryId: e.target.value })}>
              {categories.map((c) => (<option key={c.id} value={c.id}>{c.name}</option>))}
            </select>
          </label>
          <label className="text-xs font-medium text-foreground">Price ₹ (incl. GST)<Input inputMode="decimal" value={dish.price} onChange={(e) => setDish({ ...dish, price: e.target.value.replace(/[^0-9.]/g, '') })} className="mt-1" /></label>
          <label className="text-xs font-medium text-foreground">GST
            <select className="mt-1 h-10 w-full rounded-[10px] border border-input bg-background px-2 text-sm" value={dish.gstBp} onChange={(e) => setDish({ ...dish, gstBp: Number(e.target.value) })}>
              <option value={500}>5% (restaurant)</option>
              <option value={1800}>18% (with AC / bar / hotel)</option>
              <option value={0}>0%</option>
            </select>
          </label>
          <label className="text-xs font-medium text-foreground">Kitchen station
            <select className="mt-1 h-10 w-full rounded-[10px] border border-input bg-background px-2 text-sm" value={dish.station} onChange={(e) => setDish({ ...dish, station: e.target.value })}>
              {['Kitchen', 'Tandoor', 'Chinese', 'Bar', 'Dessert', 'Beverages'].map((st) => (<option key={st} value={st}>{st}</option>))}
            </select>
          </label>
          <label className="text-xs font-medium text-foreground">Prep time (min)<Input inputMode="numeric" value={dish.prep} onChange={(e) => setDish({ ...dish, prep: e.target.value.replace(/\D/g, '') })} className="mt-1" /></label>
          <label className="text-xs font-medium text-foreground">Short code (optional)<Input value={dish.shortCode} maxLength={12} onChange={(e) => setDish({ ...dish, shortCode: e.target.value.toUpperCase() })} className="mt-1" /></label>
          <label className="flex items-center gap-2 text-sm font-medium text-foreground"><input type="checkbox" checked={dish.isVeg} onChange={(e) => setDish({ ...dish, isVeg: e.target.checked })} /> Vegetarian</label>
          <div className="flex gap-2 sm:col-span-2 lg:col-span-4 justify-end">
            <Button type="button" variant="secondary" onClick={() => setForm(null)}>Cancel</Button>
            <Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save dish'}</Button>
          </div>
        </form>
      )}

      <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="relative w-full sm:w-80">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search dish or code..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9"
          />
        </div>

        <div className="flex items-center gap-2 overflow-x-auto w-full sm:w-auto pb-1 sm:pb-0">
          <button
            onClick={() => setSelectedCategory('all')}
            className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-colors ${
              selectedCategory === 'all'
                ? 'bg-primary text-primary-foreground'
                : 'bg-muted text-muted-foreground hover:bg-muted/80'
            }`}
          >
            All Categories ({allItems.length})
          </button>
          {categories.map((c) => (
            <button
              key={c.id}
              onClick={() => setSelectedCategory(c.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium transition-colors whitespace-nowrap ${
                selectedCategory === c.id
                  ? 'bg-primary text-primary-foreground'
                  : 'bg-muted text-muted-foreground hover:bg-muted/80'
              }`}
            >
              {c.name} ({c.items.length})
            </button>
          ))}
        </div>
      </div>

      {/* Items Table */}
      <PanelCard title="Menu Items Catalog">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left border-collapse">
            <thead>
              <tr className="border-b border-border bg-muted/30 text-xs font-semibold text-muted-foreground uppercase">
                <th className="py-3 px-4">Dish Name</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Type</th>
                <th className="py-3 px-4">Station</th>
                <th className="py-3 px-4">Prep Time</th>
                <th className="py-3 px-4 text-right">Price</th>
                <th className="py-3 px-4 text-center">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filteredItems.map((item) => (
                <tr key={item.id} className="hover:bg-muted/20 transition-colors">
                  <td className="py-3 px-4">
                    <div className="font-semibold text-foreground flex items-center gap-2">
                      <span
                        className={`h-2.5 w-2.5 rounded-full ${
                          item.isVeg ? 'bg-emerald-500' : 'bg-red-500'
                        }`}
                      />
                      {item.name}
                      {item.shortCode && (
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-muted text-muted-foreground">
                          {item.shortCode}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="py-3 px-4 text-muted-foreground">{item.categoryName}</td>
                  <td className="py-3 px-4">
                    <span className="text-xs font-medium">
                      {item.isVeg ? 'Vegetarian' : 'Non-Veg'}
                    </span>
                  </td>
                  <td className="py-3 px-4">
                    <span className="inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-md bg-secondary text-secondary-foreground">
                      {item.station === 'Kitchen' && <UtensilsCrossed className="h-3 w-3" />}
                      {item.station === 'Bar' && <Wine className="h-3 w-3" />}
                      {item.station === 'Tandoor' && <Flame className="h-3 w-3" />}
                      {item.station}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-muted-foreground">{item.prepTimeMinutes} mins</td>
                  <td className="py-3 px-4 text-right font-bold text-foreground">
                    {formatPaise(item.pricePaise)}
                  </td>
                  <td className="py-3 px-4 text-center">
                    <button
                      onClick={() => toggleAvailability(item.id)}
                      className={`text-xs px-2.5 py-1 rounded-full font-semibold transition-colors ${
                        item.isAvailable
                          ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20'
                          : 'bg-red-500/10 text-red-600 dark:text-red-400 hover:bg-red-500/20'
                      }`}
                    >
                      {item.isAvailable ? 'Available' : 'Out of Stock (86)'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </PanelCard>
    </div>
  );
}
