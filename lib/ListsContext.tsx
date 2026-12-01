import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { useFridge } from './FridgeContext';
import type { Recipe } from './recipes';

export type HiddenRecipe = { id: string; name: string; at: number };
export type ShoppingItem = {
  id: string;
  name: string;
  qty?: number;
  unit?: string;
  recipe?: string; // which recipe it is for
  checked: boolean;
};
export type NewShoppingItem = { name: string; qty?: number; unit?: string; recipe?: string };

const KEY = 'saji-lists-v1';

type ListsState = {
  hidden: HiddenRecipe[];
  hideRecipe: (recipe: Recipe) => void;
  unhideRecipe: (id: string) => void;
  visibleRecipes: Recipe[]; // all recipes except the hidden ones
  shopping: ShoppingItem[];
  addShopping: (items: NewShoppingItem[]) => number; // returns how many were added
  toggleShopping: (id: string) => void;
  removeShopping: (id: string) => void;
  removeShoppingMany: (ids: string[]) => void;
};

const ListsContext = createContext<ListsState | null>(null);

export function ListsProvider({ children }: { children: ReactNode }) {
  const { recipes } = useFridge();
  const [loaded, setLoaded] = useState(false);
  const [hidden, setHidden] = useState<HiddenRecipe[]>([]);
  const [shopping, setShopping] = useState<ShoppingItem[]>([]);

  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(KEY);
        if (raw) {
          const saved = JSON.parse(raw);
          if (Array.isArray(saved.hidden)) {
            setHidden(
              saved.hidden.filter(
                (h: HiddenRecipe) => h && typeof h.id === 'string' && typeof h.name === 'string'
              )
            );
          }
          if (Array.isArray(saved.shopping)) {
            setShopping(
              saved.shopping.filter(
                (s: ShoppingItem) => s && typeof s.id === 'string' && typeof s.name === 'string'
              )
            );
          }
        }
      } catch {
        // start empty
      }
      setLoaded(true);
    })();
  }, []);

  useEffect(() => {
    if (!loaded) return;
    AsyncStorage.setItem(KEY, JSON.stringify({ hidden, shopping })).catch(() => {});
  }, [loaded, hidden, shopping]);

  const hiddenIds = new Set(hidden.map((h) => h.id));
  const visibleRecipes = recipes.filter((r) => !hiddenIds.has(r.id));

  const hideRecipe = (recipe: Recipe) =>
    setHidden((prev) =>
      prev.some((h) => h.id === recipe.id)
        ? prev
        : [{ id: recipe.id, name: recipe.name, at: Date.now() }, ...prev]
    );

  const unhideRecipe = (id: string) => setHidden((prev) => prev.filter((h) => h.id !== id));

  const addShopping = (items: NewShoppingItem[]) => {
    const existing = new Set(shopping.map((s) => s.name.trim().toLowerCase()));
    const toAdd: ShoppingItem[] = [];
    items.forEach((it, index) => {
      const name = it.name.trim();
      const key = name.toLowerCase();
      if (!name || existing.has(key)) return;
      existing.add(key);
      toAdd.push({
        id: `${Date.now()}-${index}`,
        name,
        qty: it.qty,
        unit: it.unit,
        recipe: it.recipe,
        checked: false,
      });
    });
    if (toAdd.length > 0) setShopping((prev) => [...prev, ...toAdd]);
    return toAdd.length;
  };

  const toggleShopping = (id: string) =>
    setShopping((prev) => prev.map((s) => (s.id === id ? { ...s, checked: !s.checked } : s)));

  const removeShopping = (id: string) => setShopping((prev) => prev.filter((s) => s.id !== id));

  const removeShoppingMany = (ids: string[]) =>
    setShopping((prev) => prev.filter((s) => !ids.includes(s.id)));

  return (
    <ListsContext.Provider
      value={{
        hidden,
        hideRecipe,
        unhideRecipe,
        visibleRecipes,
        shopping,
        addShopping,
        toggleShopping,
        removeShopping,
        removeShoppingMany,
      }}
    >
      {children}
    </ListsContext.Provider>
  );
}

export function useLists() {
  const ctx = useContext(ListsContext);
  if (!ctx) throw new Error('useLists must be used inside ListsProvider');
  return ctx;
}