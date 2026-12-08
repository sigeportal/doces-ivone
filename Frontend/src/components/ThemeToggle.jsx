import React from 'react';
import { Sun, Moon } from 'lucide-react';
import { useTheme } from '@/hooks/useTheme';

export default function ThemeToggle({ className = '' }) {
  const { toggleTheme, isDark } = useTheme();

  return (
    <button
      onClick={toggleTheme}
      type="button"
      title={isDark ? 'Alternar para Tema Claro (Verde Sage / Logo 2)' : 'Alternar para Tema Escuro (Cacau & Ouro / Logo 1)'}
      aria-label="Alternar tema claro ou escuro"
      className={`h-10 px-3 rounded-full border border-border bg-muted/80 hover:bg-secondary text-foreground transition-all duration-300 flex items-center gap-1.5 shadow-sm ${className}`}
    >
      {isDark ? (
        <>
          <Sun className="w-4 h-4 text-[#D4AF37]" />
          <span className="hidden sm:inline text-[11px] font-semibold text-foreground/90">Claro</span>
        </>
      ) : (
        <>
          <Moon className="w-4 h-4 text-[#4F5A4A]" />
          <span className="hidden sm:inline text-[11px] font-semibold text-[#4F5A4A]">Escuro</span>
        </>
      )}
    </button>
  );
}
