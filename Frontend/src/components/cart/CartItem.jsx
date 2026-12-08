import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { Plus, Minus, Trash2 } from "lucide-react";
import { useTheme } from "@/hooks/useTheme";
import { resolveImageUrl } from "@/utils/imageUtils";

function formatTitleCase(text = "") {
  if (!text) return "";
  return text
    .toLowerCase()
    .replace(/(?:^|\s|\S*'|-)\S/g, (char) => char.toUpperCase());
}

export default function CartItem({ item, onUpdateQuantity, isAvailable = true }) {
  const { currentLogo, isDark } = useTheme();
  const [imageError, setImageError] = useState(false);
  const unitPrice = Number(item.finalPrice || item.price || 0);

  const imgSrc = resolveImageUrl(item.image_url || item.imagem || item.image);

  return (
    <div className="p-3 sm:p-4 bg-muted/50 border border-border rounded-2xl transition-colors w-full">
      <div className="flex items-center gap-3">
        {/* Foto do Produto */}
        <div
          className={`w-12 h-12 sm:w-16 sm:h-16 rounded-xl overflow-hidden border border-border flex items-center justify-center shrink-0 ${
            isDark ? "bg-[#1A0809]" : "bg-white"
          }`}
        >
          {imgSrc && !imageError ? (
            <img
              src={imgSrc}
              alt={item.name}
              className="w-full h-full object-cover"
              onError={() => setImageError(true)}
            />
          ) : (
            <img
              src={currentLogo}
              alt="Doces Ivone"
              className="w-4/5 h-4/5 object-contain"
            />
          )}
        </div>

        {/* Título & Informações */}
        <div className="flex-1 min-w-0">
          <h3
            className={`font-serif-title font-bold text-sm sm:text-base truncate ${
              isAvailable ? "text-foreground" : "text-muted-foreground line-through"
            }`}
          >
            {formatTitleCase(item.name)}
          </h3>

          {item.additionals && item.additionals.length > 0 && (
            <div className="mt-0.5 mb-1 space-y-0.5">
              {item.additionals.map((additional) => (
                <p key={additional.codigo} className="text-xs text-muted-foreground truncate">
                  + {additional.nome} (R$ {parseFloat(additional.valor).toFixed(2).replace(".", ",")})
                </p>
              ))}
            </div>
          )}

          <p
            className={`font-bold text-xs sm:text-sm ${
              isAvailable ? "text-primary" : "text-muted-foreground line-through"
            }`}
          >
            R$ {unitPrice.toFixed(2).replace(".", ",")} un.
          </p>

          {!isAvailable && (
            <p className="text-destructive text-xs font-medium mt-0.5">Item indisponível no momento</p>
          )}
        </div>

        {/* Controles Desktop (>= sm) */}
        <div className="hidden sm:flex items-center gap-4 shrink-0">
          <div className="flex items-center gap-1.5 bg-card border border-border rounded-xl p-1">
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 rounded-lg hover:bg-muted"
              onClick={() => onUpdateQuantity(item.id, item.quantity - 1)}
              disabled={!isAvailable && item.quantity > 1}
            >
              {item.quantity === 1 ? (
                <Trash2 className="w-3.5 h-3.5 text-destructive" />
              ) : (
                <Minus className="w-3.5 h-3.5 text-foreground" />
              )}
            </Button>

            <span className="font-bold text-sm min-w-6 text-center text-foreground">
              {item.quantity}
            </span>

            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 rounded-lg hover:bg-muted"
              onClick={() => onUpdateQuantity(item.id, item.quantity + 1)}
              disabled={!isAvailable}
            >
              <Plus className="w-3.5 h-3.5 text-foreground" />
            </Button>
          </div>

          <div className="text-right min-w-[70px]">
            <div
              className={`font-extrabold text-base ${
                isAvailable ? "text-foreground" : "text-muted-foreground line-through"
              }`}
            >
              R$ {(unitPrice * item.quantity).toFixed(2).replace(".", ",")}
            </div>
          </div>
        </div>
      </div>

      {/* Controles Mobile (< sm) */}
      <div className="flex sm:hidden items-center justify-between pt-2.5 mt-2 border-t border-border/50">
        <div className="flex items-center gap-1 bg-card border border-border rounded-xl p-0.5">
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7 rounded-lg hover:bg-muted"
            onClick={() => onUpdateQuantity(item.id, item.quantity - 1)}
            disabled={!isAvailable && item.quantity > 1}
          >
            {item.quantity === 1 ? (
              <Trash2 className="w-3.5 h-3.5 text-destructive" />
            ) : (
              <Minus className="w-3.5 h-3.5 text-foreground" />
            )}
          </Button>

          <span className="font-bold text-xs min-w-6 text-center text-foreground px-1">
            {item.quantity}
          </span>

          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7 rounded-lg hover:bg-muted"
            onClick={() => onUpdateQuantity(item.id, item.quantity + 1)}
            disabled={!isAvailable}
          >
            <Plus className="w-3.5 h-3.5 text-foreground" />
          </Button>
        </div>

        <div className="text-right">
          <span className="text-[11px] text-muted-foreground mr-1.5 font-medium">Subtotal:</span>
          <span
            className={`font-black text-sm ${
              isAvailable ? "text-foreground" : "text-muted-foreground line-through"
            }`}
          >
            R$ {(unitPrice * item.quantity).toFixed(2).replace(".", ",")}
          </span>
        </div>
      </div>
    </div>
  );
}
