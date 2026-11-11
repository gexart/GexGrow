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
import { api, reportLoadError } from '../../lib/api';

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
  useEffect(() => {
    api<{ categories: MenuCategory[] }>('/api/restaurant/menu')
      .then((r) => setCategories(r.categories))
      .catch(() => reportLoadError());
  }, []);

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

  const toggleAvailability = (itemId: string) => {
    setCategories((prev) =>
      prev.map((c) => ({
        ...c,
        items: c.items.map((it) =>
          it.id === itemId ? { ...it, isAvailable: !it.isAvailable } : it,
        ),
      })),
    );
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
