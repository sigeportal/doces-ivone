import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import { X, Plus, Minus, Sparkles, Maximize2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useTheme } from "@/hooks/useTheme";

function formatProductName(name = "") {
  if (!name) return "";
  return name
    .toLowerCase()
    .split(" ")
    .map((word) => {
      if (["de", "da", "do", "das", "dos", "com", "e", "ao", "na", "no"].includes(word)) {
        return word;
      }
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(" ")
    .replace(/^./, (c) => c.toUpperCase());
}

function formatCategoryLabel(category) {
  if (typeof category === "string" && category.trim() && isNaN(Number(category))) {
    return category.trim();
  }
  return "Confeitaria Artesanal";
}

export default function ProductImageModal({
  isOpen,
  onClose,
  product,
  imageSrc,
  onAddToCart,
  cartQuantity = 0,
  onUpdateQuantity,
  isAvailable = true,
  onOpenWeightSelector,
}) {
  const { currentLogo, isDark } = useTheme();
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Resetar modo tela cheia quando fechar o modal
  useEffect(() => {
    if (!isOpen) {
      setIsFullscreen(false);
    }
  }, [isOpen]);

  // Travar scroll da página de fundo e lidar com tecla ESC
  useEffect(() => {
    if (!isOpen) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        if (isFullscreen) {
          setIsFullscreen(false);
        } else {
          onClose();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen, isFullscreen, onClose]);

  if (typeof document === "undefined") return null;

  const formattedPrice = Number(product?.price || 0).toFixed(2).replace(".", ",");

  return createPortal(
    <AnimatePresence>
      {isOpen && product && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5">
          {/* Backdrop com desfoque */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="absolute inset-0 bg-black/80 backdrop-blur-md"
            onClick={onClose}
          />

          {/* Card do Modal */}
          <motion.div
            initial={{ scale: 0.94, opacity: 0, y: 12 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.94, opacity: 0, y: 12 }}
            transition={{ type: "spring", stiffness: 320, damping: 28 }}
            onClick={(e) => e.stopPropagation()}
            className="relative z-10 w-full max-w-xl sm:max-w-2xl bg-card text-foreground rounded-3xl border border-border shadow-2xl overflow-hidden max-h-[92dvh] flex flex-col"
          >
            {/* Corpo rolável com imagem sem corte e detalhes */}
            <div className="flex-1 overflow-y-auto">
              {/* Palco da Imagem Inteira */}
              <div
                className={`relative w-full flex items-center justify-center p-2 sm:p-3 ${
                  isDark ? "bg-[#140607]" : "bg-[#F3F6F2]"
                }`}
              >
                {imageSrc ? (
                  <img
                    src={imageSrc}
                    alt={product.name}
                    onClick={() => setIsFullscreen(true)}
                    className="block mx-auto w-auto h-auto max-w-full max-h-[65dvh] sm:max-h-[72dvh] object-contain rounded-2xl select-none cursor-zoom-in"
                  />
                ) : (
                  <div className="flex flex-col items-center justify-center p-8 text-center">
                    <div
                      className={`w-32 h-32 rounded-3xl p-4 border shadow-md flex items-center justify-center mb-3 ${
                        isDark ? "bg-[#1A0809] border-[#D4AF37]/30" : "bg-white border-[#D8DFD6]"
                      }`}
                    >
                      <img
                        src={currentLogo}
                        alt="Doces Ivone"
                        className="w-full h-full object-contain"
                      />
                    </div>
                    <span className="font-serif-title text-base font-bold text-foreground">
                      Doces Ivone
                    </span>
                    <span className="text-xs text-muted-foreground">
                      Foto em tamanho padrão da vitrine
                    </span>
                  </div>
                )}

                {/* Botão de Fechar Superior Direito */}
                <button
                  type="button"
                  onClick={onClose}
                  className="absolute top-3.5 right-3.5 z-20 w-9 h-9 rounded-full bg-black/60 hover:bg-black/85 text-white flex items-center justify-center transition-all shadow-lg backdrop-blur-sm"
                  aria-label="Fechar foto"
                >
                  <X className="w-5 h-5" />
                </button>

                {/* Badge de Destaque Superior Esquerdo */}
                <span
                  className={`absolute top-3.5 left-3.5 z-20 backdrop-blur-md text-xs font-bold px-3 py-1 rounded-xl border flex items-center gap-1.5 shadow ${
                    isDark
                      ? "bg-[#260C0E]/90 text-[#D4AF37] border-[#D4AF37]/35"
                      : "bg-white/90 text-[#4F5A4A] border-[#D8DFD6]"
                  }`}
                >
                  <Sparkles className="w-3 h-3 text-primary" />
                  {product.isWeightBased ? "Sob Medida" : "Especialidade"}
                </span>

                {/* Botão Discreto de Tela Cheia */}
                {imageSrc && (
                  <button
                    type="button"
                    onClick={() => setIsFullscreen(true)}
                    className="absolute bottom-4 right-4 z-20 px-2.5 py-1.5 rounded-xl bg-black/60 hover:bg-black/85 text-white text-[11px] font-semibold backdrop-blur-sm transition-all flex items-center gap-1.5 shadow-md"
                    aria-label="Abrir foto em tela cheia"
                  >
                    <Maximize2 className="w-3.5 h-3.5" />
                    <span>Tela cheia</span>
                  </button>
                )}

                {/* Selo de Indisponível */}
                {!isAvailable && (
                  <div className="absolute inset-0 bg-background/60 backdrop-blur-[2px] flex items-center justify-center z-10">
                    <span className="bg-foreground text-background text-xs sm:text-sm font-bold uppercase tracking-wider py-2 px-4 rounded-full shadow-lg">
                      Indisponível no momento
                    </span>
                  </div>
                )}
              </div>

              {/* Informações do Produto Logo Abaixo da Imagem */}
              <div className="p-4 sm:p-5 space-y-2 border-t border-border/60">
                <span className="text-[11px] font-bold text-primary uppercase tracking-wider block">
                  {formatCategoryLabel(product.category)}
                </span>

                <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1.5 sm:gap-4">
                  <h3 className="font-serif-title font-bold text-lg sm:text-2xl text-foreground leading-snug">
                    {formatProductName(product.name)}
                  </h3>
                  <div className="flex items-baseline gap-1.5 flex-shrink-0">
                    <span className="text-2xl sm:text-3xl font-black text-primary">
                      R$ {formattedPrice}
                    </span>
                    <span className="text-xs text-muted-foreground">unitário</span>
                  </div>
                </div>

                {product.description && (
                  <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed whitespace-pre-line pt-1">
                    {product.description}
                  </p>
                )}
              </div>
            </div>

            {/* Rodapé Fixo com Ações */}
            <div className="p-4 sm:p-5 bg-card border-t border-border flex items-center justify-between gap-3 shrink-0">
              <Button
                type="button"
                variant="outline"
                onClick={onClose}
                className="rounded-2xl border-border px-4 py-5 text-xs font-semibold"
              >
                Voltar
              </Button>

              {isAvailable ? (
                product.isWeightBased ? (
                  <Button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenWeightSelector?.();
                    }}
                    className="flex-1 rounded-2xl bg-primary hover:bg-primary/90 text-primary-foreground py-5 font-bold text-xs sm:text-sm shadow-md"
                  >
                    Escolher Opções de Peso / Fatias
                  </Button>
                ) : cartQuantity === 0 ? (
                  <Button
                    type="button"
                    onClick={() => onAddToCart(product, 1)}
                    className="flex-1 rounded-2xl bg-primary hover:bg-primary/90 text-primary-foreground py-5 font-bold text-xs sm:text-sm shadow-md shadow-primary/25 flex items-center justify-center gap-2"
                  >
                    <Plus className="w-4 h-4" />
                    Adicionar à Sacola
                  </Button>
                ) : (
                  <div className="flex items-center gap-2.5 bg-muted/60 border border-border rounded-2xl p-1.5 flex-1 justify-between max-w-[220px]">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 rounded-xl bg-card hover:bg-muted"
                      onClick={() => onUpdateQuantity(product, cartQuantity - 1)}
                    >
                      <Minus className="w-4 h-4" />
                    </Button>
                    <span className="font-bold text-sm text-foreground">
                      {cartQuantity} na sacola
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 rounded-xl bg-card hover:bg-muted"
                      onClick={() => onUpdateQuantity(product, cartQuantity + 1)}
                    >
                      <Plus className="w-4 h-4" />
                    </Button>
                  </div>
                )
              ) : (
                <Button type="button" disabled className="flex-1 rounded-2xl opacity-60 py-5">
                  Item Indisponível
                </Button>
              )}
            </div>
          </motion.div>

          {/* Overlay Modo Tela Cheia (100% da foto pura) */}
          {isFullscreen && imageSrc && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsFullscreen(false)}
              className="fixed inset-0 z-[60] bg-black/95 flex items-center justify-center p-2 sm:p-4 cursor-zoom-out"
            >
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setIsFullscreen(false);
                }}
                className="fixed top-4 right-4 z-[65] w-10 h-10 rounded-full bg-white/15 hover:bg-white/30 text-white flex items-center justify-center transition-all backdrop-blur-md"
                aria-label="Sair da tela cheia"
              >
                <X className="w-5 h-5" />
              </button>
              <img
                src={imageSrc}
                alt={product.name}
                className="max-w-[96vw] max-h-[92dvh] w-auto h-auto object-contain select-none rounded-xl"
              />
            </motion.div>
          )}
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
}
