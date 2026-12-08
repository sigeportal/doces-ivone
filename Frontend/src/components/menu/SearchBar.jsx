import React from "react";
import { Input } from "@/components/ui/input";
import { Search, X } from "lucide-react";

export default function SearchBar({ searchTerm, onSearchChange }) {
  return (
    <div className="relative w-full">
      <Search className="absolute left-3.5 sm:left-4 top-1/2 -translate-y-1/2 text-muted-foreground w-4 h-4 sm:w-5 sm:h-5 pointer-events-none" />
      <Input
        type="text"
        placeholder="Buscar bolos, doces, sobremesas ou bebidas..."
        value={searchTerm}
        onChange={(e) => onSearchChange(e.target.value)}
        className="pl-10 sm:pl-12 pr-9 h-11 text-sm bg-card text-foreground border border-border focus-visible:ring-primary focus-visible:border-primary rounded-2xl shadow-sm placeholder:text-muted-foreground/80"
      />
      {searchTerm && (
        <button
          type="button"
          onClick={() => onSearchChange("")}
          aria-label="Limpar busca"
          className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground p-1 rounded-full hover:bg-muted transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}
