import { useState, useEffect } from "react";

export function useCartCount() {
  const [cartCount, setCartCount] = useState(0);

  const updateCartCount = () => {
    try {
      const savedCart = localStorage.getItem("doces_ivone_cart");
      if (savedCart) {
        const cart = JSON.parse(savedCart);
        const total = Array.isArray(cart)
          ? cart.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0)
          : 0;
        setCartCount(total);
      } else {
        setCartCount(0);
      }
    } catch {
      setCartCount(0);
    }
  };

  useEffect(() => {
    // Atualizar na montagem
    updateCartCount();

    // Escutar mudanças no localStorage (inclusive mesma aba via new Event("storage"))
    const handleStorageChange = (e) => {
      if (!e?.key || e.key === "doces_ivone_cart") {
        updateCartCount();
      }
    };

    window.addEventListener("storage", handleStorageChange);

    // Polling para detectar mudanças na mesma aba
    const interval = setInterval(updateCartCount, 1000);

    return () => {
      window.removeEventListener("storage", handleStorageChange);
      clearInterval(interval);
    };
  }, []);

  return cartCount;
}