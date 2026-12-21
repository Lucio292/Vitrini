import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useToast } from './ToastContext.jsx';

const CartContext = createContext(null);
const CART_KEY = 'vitrine_cart';

export function CartProvider({ children }) {
  const notify = useToast();
  const [items, setItems] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(CART_KEY)) || [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    localStorage.setItem(CART_KEY, JSON.stringify(items));
  }, [items]);

  const addItem = useCallback((product) => {
    const storeId = product.store_id;
    if (items.length && items[0].storeId !== storeId) {
      notify('Seu carrinho já contém itens de outra loja. Esvazie-o antes de continuar.', 'error');
      return false;
    }
    setItems((current) => {
      const existing = current.find((item) => item.productId === product.id);
      if (existing) {
        return current.map((item) => item.productId === product.id
          ? { ...item, quantity: Math.min(item.quantity + 1, 99) }
          : item);
      }
      return [...current, {
        productId: product.id,
        storeId,
        storeName: product.store_name || '',
        name: product.name,
        price: Number(product.price),
        emoji: product.emoji || '🛍️',
        image_url: product.image_url || '',
        quantity: 1,
        notes: '',
      }];
    });
    notify(`${product.name} adicionado ao carrinho.`);
    return true;
  }, [items, notify]);

  const updateQuantity = useCallback((productId, quantity) => {
    setItems((current) => current
      .map((item) => item.productId === productId ? { ...item, quantity: Math.max(1, Math.min(99, quantity)) } : item));
  }, []);

  const removeItem = useCallback((productId) => {
    setItems((current) => current.filter((item) => item.productId !== productId));
  }, []);

  const setNotes = useCallback((productId, notes) => {
    setItems((current) => current.map((item) => item.productId === productId ? { ...item, notes } : item));
  }, []);

  const clear = useCallback(() => setItems([]), []);

  const value = useMemo(() => ({
    items,
    count: items.reduce((sum, item) => sum + item.quantity, 0),
    subtotal: items.reduce((sum, item) => sum + item.price * item.quantity, 0),
    storeId: items[0]?.storeId || null,
    storeName: items[0]?.storeName || '',
    addItem,
    updateQuantity,
    removeItem,
    setNotes,
    clear,
  }), [items, addItem, updateQuantity, removeItem, setNotes, clear]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) throw new Error('useCart deve ser usado dentro de CartProvider');
  return context;
}
