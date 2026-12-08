import React from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Plus, Minus, Trash2, ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import { createPageUrl } from "@/utils";
import { resolveImageUrl } from "@/utils/imageUtils";

export default function CartSummary({
  cart,
  total,
  onUpdateQuantity,
  isDrawer = false,
  onCloseDrawer,
  products = []
}) {
  const isItemAvailable = (cartItem) => {
    if (!products || products.length === 0) return true;
    const product = products.find(p => p.id === cartItem.productId || p.id === cartItem.id);
    return product ? product.available !== 0 : true;
  };

  if (cart.length === 0) {
    return (
      <div className="rounded-3xl bg-card border border-border p-6 text-center shadow-sm">
        <div className="w-14 h-14 rounded-2xl bg-muted/60 border border-border flex items-center justify-center mx-auto mb-3 text-2xl">
          🛍️
        </div>
        <h3 className="font-serif-title font-bold text-base text-foreground mb-1">
          Sua sacola está vazia
        </h3>
        <p className="text-xs text-muted-foreground leading-relaxed max-w-xs mx-auto">
          Escolha seus doces e bolos favoritos no cardápio para começar seu pedido.
        </p>
      </div>
    );
  }

  const totalItems = cart.reduce((sum, item) => sum + item.quantity, 0);
  const hasUnavailableItems = cart.some(item => !isItemAvailable(item));

  return (
    <div className={`flex flex-col ${isDrawer ? 'flex-1 min-h-0 justify-between h-full' : 'rounded-3xl bg-card border border-border shadow-sm p-5 sticky top-28 space-y-4'}`}>
      {!isDrawer && (
        <div className="flex items-center justify-between pb-3 border-b border-border shrink-0">
          <div className="flex items-center gap-2">
            <span className="text-base" aria-hidden="true">🛍️</span>
            <h3 className="font-serif-title font-bold text-lg text-foreground">
              Sua Sacola
            </h3>
          </div>
          <Badge className="bg-primary text-primary-foreground font-black text-xs px-2.5 py-0.5 rounded-full">
            {totalItems} {totalItems === 1 ? "item" : "itens"}
          </Badge>
        </div>
      )}

      {/* Lista de itens da Sacola com Scroll */}
      <div className={`overflow-y-auto space-y-2.5 pr-1 hide-scrollbar ${isDrawer ? 'flex-1 min-h-0 max-h-[46vh] sm:max-h-[50vh]' : 'max-h-80'}`}>
        {cart.map((item, idx) => {
          const available = isItemAvailable(item);
          const imgSrc = resolveImageUrl(item.image_url || item.imagem || item.image);

          return (
            <div
              key={`${item.id}-${idx}`}
              className={`flex items-center gap-3 p-3 rounded-2xl border transition-all ${
                !available
                  ? "bg-destructive/10 border-destructive/30"
                  : "bg-muted/40 hover:bg-muted/70 border-border/60"
              }`}
            >
              {imgSrc ? (
                <img
                  src={imgSrc}
                  alt={item.name}
                  className="w-12 h-12 rounded-xl object-cover shrink-0 border border-border/50"
                />
              ) : (
                <div className="w-12 h-12 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center text-lg shrink-0">
                  🧁
                </div>
              )}

              <div className="flex-1 min-w-0">
                <h4
                  className={`font-semibold text-xs leading-snug line-clamp-1 ${
                    !available ? "text-muted-foreground line-through" : "text-foreground"
                  }`}
                >
                  {item.name}
                </h4>

                {item.additionals && item.additionals.length > 0 && (
                  <div className="mt-0.5 space-y-0.5">
                    {item.additionals.map((additional) => (
                      <p key={additional.codigo} className="text-[10px] text-muted-foreground truncate">
                        + {additional.nome} (R$ {parseFloat(additional.valor).toFixed(2).replace('.', ',')})
                      </p>
                    ))}
                  </div>
                )}

                <p className={`font-bold text-xs mt-1 ${!available ? "text-muted-foreground" : "text-primary"}`}>
                  R$ {(item.finalPrice || item.price).toFixed(2).replace('.', ',')}
                </p>
              </div>

              {/* Controles de Quantidade */}
              <div className="flex items-center gap-1 bg-card border border-border rounded-xl p-0.5 shadow-sm shrink-0">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 rounded-lg hover:bg-muted"
                  onClick={() => onUpdateQuantity(item, item.quantity - 1)}
                  aria-label="Diminuir quantidade"
                >
                  {item.quantity === 1 ? (
                    <Trash2 className="w-3.5 h-3.5 text-destructive" />
                  ) : (
                    <Minus className="w-3.5 h-3.5 text-foreground" />
                  )}
                </Button>

                <span className="font-bold text-xs min-w-4 text-center text-foreground px-1">
                  {item.quantity}
                </span>

                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className={`h-7 w-7 rounded-lg hover:bg-muted ${item.uniquePiece ? "opacity-40 cursor-not-allowed" : ""}`}
                  onClick={() => onUpdateQuantity(item, item.quantity + 1)}
                  disabled={!available || item.uniquePiece}
                  aria-label="Aumentar quantidade"
                >
                  <Plus className="w-3.5 h-3.5 text-foreground" />
                </Button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Rodapé com Subtotal e Botão Fechar Pedido (Sempre Visível / Pinned) */}
      <div className={`border-t border-border pt-3 space-y-3 shrink-0 bg-card ${isDrawer ? 'mt-3 pt-3' : ''}`}>
        <div className="flex justify-between items-center px-1">
          <span className="text-sm font-medium text-muted-foreground">Subtotal dos doces</span>
          <span className="font-black text-xl text-primary">
            R$ {total.toFixed(2).replace('.', ',')}
          </span>
        </div>

        {hasUnavailableItems ? (
          <Button disabled className="w-full bg-muted text-muted-foreground rounded-2xl py-4 sm:py-5 text-xs font-bold cursor-not-allowed">
            Remova os itens indisponíveis
          </Button>
        ) : (
          <Link
            to={createPageUrl("Carrinho")}
            onClick={() => { if (onCloseDrawer) onCloseDrawer(); }}
            className="block"
          >
            <Button className="w-full bg-primary hover:bg-primary/90 text-primary-foreground rounded-2xl py-4 sm:py-5 font-bold text-sm sm:text-base shadow-lg shadow-primary/25 flex items-center justify-center gap-2 transition-all">
              <span>Ir para o Carrinho</span>
              <ArrowRight className="w-4 h-4" />
            </Button>
          </Link>
        )}
      </div>
    </div>
  );
}
