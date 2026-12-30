import { createContext, useCallback, useEffect, useMemo, useState } from 'react';
import { readStorage, writeStorage } from '../utils/storage';

const CART_STORAGE_KEY = 'arz_cart_v2';

export const CartContext = createContext(null);

function sanitizeInitialCart() {
  const saved = readStorage(CART_STORAGE_KEY, []);
  if (!Array.isArray(saved)) return [];
  return saved.filter(
    (item) =>
      item &&
      typeof item.key === 'string' &&
      typeof item.productId === 'number' &&
      typeof item.quantity === 'number' &&
      item.quantity > 0 &&
      item.quantity <= 100
  );
}

export function CartProvider({ children }) {
  const [items, setItems] = useState(sanitizeInitialCart);

  useEffect(() => {
    writeStorage(CART_STORAGE_KEY, items);
  }, [items]);

  const addItem = useCallback((newItem) => {
    setItems((prev) => {
      const existingIndex = prev.findIndex((item) => item.key === newItem.key);
      if (existingIndex === -1) {
        return [...prev, { ...newItem, quantity: Math.max(1, Number(newItem.quantity) || 1) }];
      }
      return prev.map((item, idx) =>
        idx === existingIndex
          ? {
              ...item,
              ...newItem,
              quantity: Math.min(100, item.quantity + Math.max(1, Number(newItem.quantity) || 1)),
            }
          : item
      );
    });
  }, []);

  const updateItem = useCallback((key, updates) => {
    setItems((prev) => {
      const current = prev.find((item) => item.key === key);
      if (!current) return prev;
      const changed = Object.entries(updates).some(([field, value]) => current[field] !== value);
      return changed
        ? prev.map((item) => (item.key === key ? { ...item, ...updates } : item))
        : prev;
    });
  }, []);

  const updateQuantity = useCallback((key, quantity) => {
    const qty = Math.min(100, Math.floor(Number(quantity)));
    if (!Number.isFinite(qty) || qty <= 0) {
      setItems((prev) => prev.filter((item) => item.key !== key));
      return;
    }
    setItems((prev) => prev.map((item) => (item.key === key ? { ...item, quantity: qty } : item)));
  }, []);

  const removeItem = useCallback((key) => {
    setItems((prev) => prev.filter((item) => item.key !== key));
  }, []);

  const clearCart = useCallback(() => {
    setItems([]);
  }, []);

  const itemCount = useMemo(
    () => items.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0),
    [items]
  );

  const subtotal = useMemo(
    () =>
      items.reduce(
        (sum, item) => sum + (Number(item.unitPrice) || 0) * (Number(item.quantity) || 0),
        0
      ),
    [items]
  );

  const value = useMemo(
    () => ({
      items,
      itemCount,
      subtotal,
      addItem,
      updateItem,
      updateQuantity,
      removeItem,
      clearCart,
    }),
    [items, itemCount, subtotal, addItem, updateItem, updateQuantity, removeItem, clearCart]
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}
