import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { CafeCartData } from '../types/store';
import { storeService } from '../services/storeService';
import { useAuth } from './AuthContext';

interface CartContextValue {
  cart: CafeCartData | null;
  totalItems: number;
  loading: boolean;
  refreshCart: () => Promise<void>;
  addToCart: (input: { productId: string; variantId?: string; quantity?: number }) => Promise<CafeCartData>;
  updateQuantity: (cartItemId: string, quantity: number) => Promise<CafeCartData>;
  removeItem: (cartItemId: string) => Promise<CafeCartData>;
}

const CartContext = createContext<CartContextValue | undefined>(undefined);

export const CartProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated } = useAuth();
  const [cart, setCart] = useState<CafeCartData | null>(null);
  const [loading, setLoading] = useState(false);

  const refreshCart = useCallback(async () => {
    if (!isAuthenticated) {
      setCart(null);
      return;
    }
    setLoading(true);
    try {
      const res = await storeService.getCart();
      if (res.success && res.data) {
        setCart(res.data);
      }
    } catch (err) {
      console.error('Failed to refresh shopping cart:', err);
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    refreshCart();
  }, [refreshCart]);

  const addToCart = async (input: { productId: string; variantId?: string; quantity?: number }) => {
    const res = await storeService.addToCart(input);
    if (res.success && res.data) {
      setCart(res.data);
      return res.data;
    }
    throw new Error('Failed to add item to cart');
  };

  const updateQuantity = async (cartItemId: string, quantity: number) => {
    const res = await storeService.updateCartItem(cartItemId, quantity);
    if (res.success && res.data) {
      setCart(res.data);
      return res.data;
    }
    throw new Error('Failed to update cart item');
  };

  const removeItem = async (cartItemId: string) => {
    const res = await storeService.removeCartItem(cartItemId);
    if (res.success && res.data) {
      setCart(res.data);
      return res.data;
    }
    throw new Error('Failed to remove cart item');
  };

  return (
    <CartContext.Provider
      value={{
        cart,
        totalItems: cart?.totalItems || 0,
        loading,
        refreshCart,
        addToCart,
        updateQuantity,
        removeItem,
      }}
    >
      {children}
    </CartContext.Provider>
  );
};

export const useCart = () => {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error('useCart must be used within a CartProvider');
  }
  return ctx;
};
