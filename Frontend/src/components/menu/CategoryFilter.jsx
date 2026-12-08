import React, { useState, useEffect } from "react";
import { CategoryService } from "@/components/api/services";

function getCategoryIcon(name = "") {
  const n = name.toLowerCase();
  if (n.includes("bolo") || n.includes("caseir")) return "🎂";
  if (n.includes("torta") || n.includes("fatia") || n.includes("sobremesa") || n.includes("pave")) return "🍰";
  if (n.includes("docinho") || n.includes("brigadeiro") || n.includes("gourmet") || n.includes("trufa") || n.includes("doce")) return "🧁";
  if (n.includes("churro")) return "🍯";
  if (n.includes("kit") || n.includes("presente") || n.includes("caixa") || n.includes("cesta")) return "🎁";
  if (n.includes("cafe") || n.includes("café") || n.includes("cha") || n.includes("chá")) return "☕";
  if (n.includes("bebida") || n.includes("refrig") || n.includes("suco") || n.includes("agua") || n.includes("água")) return "🥤";
  if (n.includes("lanche") || n.includes("salgado")) return "🥐";
  return "✨";
}

export default function CategoryFilter({ selectedCategory, onCategoryChange }) {
  const [categories, setCategories] = useState([]);

  const loadCategories = async () => {
    try {
      const data = await CategoryService.list();
      setCategories(Array.isArray(data) ? data : []);
    } catch (e) {
      setCategories([]);
    }
  };

  useEffect(() => {
    loadCategories();
  }, []);

  return (
    <div className="flex gap-2.5 sm:gap-3 overflow-x-auto pb-2 whitespace-nowrap hide-scrollbar">
      {/* Pílula Todos */}
      <button
        type="button"
        onClick={() => onCategoryChange("todos")}
        className={`px-4 sm:px-5 py-2.5 rounded-2xl text-xs flex items-center gap-2 cursor-pointer transition-all shrink-0 ${
          selectedCategory === "todos"
            ? "bg-primary text-primary-foreground font-bold shadow-md"
            : "bg-card text-foreground border border-border hover:border-primary font-semibold shadow-sm"
        }`}
      >
        <span className="text-sm">🎂</span>
        <span>Todos do Cardápio</span>
      </button>

      {categories.map((category) => {
        const isActive = selectedCategory === category.codigo;
        return (
          <button
            type="button"
            key={category.codigo}
            onClick={() => onCategoryChange(category.codigo)}
            className={`px-4 sm:px-5 py-2.5 rounded-2xl text-xs flex items-center gap-2 cursor-pointer transition-all shrink-0 ${
              isActive
                ? "bg-primary text-primary-foreground font-bold shadow-md"
                : "bg-card text-foreground border border-border hover:border-primary font-semibold shadow-sm"
            }`}
          >
            <span className="text-sm">{getCategoryIcon(category.nome)}</span>
            <span>{category.nome}</span>
          </button>
        );
      })}
    </div>
  );
}
