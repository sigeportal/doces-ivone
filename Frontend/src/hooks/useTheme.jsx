import React, { createContext, useContext, useEffect, useState } from 'react';
import logo1 from '@/assets/logo_1.jpg';
import logo2 from '@/assets/logo_2.jpg';

const ThemeContext = createContext();

export function ThemeProvider({ children }) {
  const [theme, setTheme] = useState(() => {
    try {
      const saved = localStorage.getItem('doces_ivone_theme');
      if (saved) return saved;
      // Tema claro por padrão para todos os visitantes
      return 'light';
    } catch {
      return 'light';
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('doces_ivone_theme', theme);
    } catch (e) {
      console.warn('Erro ao salvar tema:', e);
    }
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  const isDark = theme === 'dark';
  // Logo 1 para Dark Mode (fundo chocolate escuro), Logo 2 para Light Mode (verde sage e fundo claro)
  const currentLogo = isDark ? logo1 : logo2;

  return (
    <ThemeContext.Provider value={{ theme, setTheme, toggleTheme, isDark, currentLogo, logo1, logo2 }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    // Fallback caso seja usado fora do provider
    return {
      theme: 'light',
      toggleTheme: () => {},
      isDark: false,
      currentLogo: logo2,
      logo1,
      logo2,
    };
  }
  return context;
}
