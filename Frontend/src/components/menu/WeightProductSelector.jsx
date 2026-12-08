import React from 'react';
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Scale, X } from "lucide-react";

export default function WeightProductSelector({ 
  options, 
  selectedOptions = [],
  onToggleOption,
  onConfirm,
  onClose,
  disabledOptionIds = []
}) {
  if (!options || options.length === 0) return null;

  const isDisabled = (option) => disabledOptionIds.includes(option.id);

  const totals = selectedOptions.reduce((acc, option) => {
    const w = option.weight;
    acc.kg += w;
    acc.price += option.price;
    return acc;
  }, { kg: 0, price: 0 });

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose}>
      <Card
        className="w-full max-w-md bg-card text-foreground border border-border rounded-3xl overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-5 border-b border-border flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-primary/15 flex items-center justify-center text-primary">
              <Scale className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-serif-title font-bold text-lg leading-tight">Escolha o Tamanho / Peso</h3>
              <p className="text-xs text-muted-foreground">Selecione uma ou mais opções disponíveis</p>
            </div>
          </div>
          <Button
            variant="ghost"
            size="icon"
            className="text-muted-foreground hover:text-foreground rounded-full"
            onClick={onClose}
          >
            <X className="h-5 w-5" />
          </Button>
        </div>

        <ScrollArea className="max-h-[55vh]">
          <div className="p-4 space-y-2.5">
            {options.map((option) => {
              const selected = selectedOptions.some(o => o.id === option.id);
              const disabled = isDisabled(option);
              return (
                <div
                  key={option.id}
                  role="button"
                  tabIndex={0}
                  className={`p-3.5 rounded-2xl border transition-all cursor-pointer flex items-center justify-between
                    ${disabled ? 'opacity-45 cursor-not-allowed bg-muted border-border' : ''}
                    ${selected ? 'border-primary bg-primary/10 shadow-sm' : 'border-border bg-card hover:border-primary/60 hover:bg-muted/60'}`}
                  onClick={() => !disabled && onToggleOption(option)}
                  onKeyDown={(e) => { if (!disabled && (e.key === 'Enter' || e.key === ' ')) onToggleOption(option); }}
                >
                  <div>
                    <h4 className="font-semibold text-sm text-foreground">{option.name}</h4>
                    {option.description && (
                      <p className="text-xs text-muted-foreground mt-0.5">{option.description}</p>
                    )}
                  </div>
                  <div className="text-right">
                    <span className="text-primary font-black text-sm">
                      R$ {option.price.toFixed(2).replace('.', ',')}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </ScrollArea>

        <div className="p-4 border-t border-border bg-muted/50">
          <div className="flex items-center justify-between mb-3">
            <div className="text-xs text-muted-foreground">
              Peso selecionado: <span className="font-bold text-foreground">{totals.kg}g</span>
            </div>
            <div className="text-sm text-primary font-black">
              R$ {totals.price.toFixed(2).replace('.', ',')}
            </div>
          </div>
          <Button 
            className="w-full bg-primary hover:opacity-90 text-primary-foreground rounded-2xl py-5 font-bold text-xs uppercase tracking-wider"
            onClick={() => {
              if (selectedOptions && selectedOptions.length > 0) {
                onConfirm(selectedOptions);
                onClose();
              }
            }}
            disabled={!selectedOptions || selectedOptions.length === 0}
          >
            Confirmar Seleção ({selectedOptions ? selectedOptions.length : 0}) — R$ {totals.price.toFixed(2).replace('.', ',')}
          </Button>
        </div>
      </Card>
    </div>
  );
}
