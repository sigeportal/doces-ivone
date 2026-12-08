import React, { useState, useEffect } from 'react';
import { AdditionalService } from '@/components/api/services';
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";

export default function ProductAdditionals({ categoryId, onAdditionalsChange, initialAdditionals = [] }) {
  const [additionals, setAdditionals] = useState([]);
  const [selectedAdditionals, setSelectedAdditionals] = useState(initialAdditionals);
  const [total, setTotal] = useState(
    initialAdditionals.reduce((sum, item) => sum + (parseFloat(item.valor) || 0), 0)
  );

  useEffect(() => {
    loadAdditionals();
  }, [categoryId]);

  const loadAdditionals = async () => {
    if (categoryId) {
      try {
        const data = await AdditionalService.getByCategory(categoryId);
        setAdditionals(Array.isArray(data) ? data : []);
      } catch {
        setAdditionals([]);
      }
    }
  };

  const handleAdditionalChange = (additional, checked) => {
    let newSelected;
    if (checked) {
      newSelected = [...selectedAdditionals, {
        codigo: additional.codigo,
        nome: additional.nome,
        estado: additional.estado,
        valor: parseFloat(additional.valor || 0)
      }];
    } else {
      newSelected = selectedAdditionals.filter(item => item.codigo !== additional.codigo);
    }

    setSelectedAdditionals(newSelected);

    // Calcular novo total
    const newTotal = newSelected.reduce((sum, item) => sum + (item.valor || 0), 0);
    setTotal(newTotal);

    // Notificar componente pai sobre mudanças
    onAdditionalsChange(newSelected, newTotal);
  };

  if (!additionals.length) return null;

  return (
    <div className="space-y-2 mt-3 pt-2.5 border-t border-border/60">
      <div className="flex items-center justify-between">
        <h4 className="font-bold text-[11px] uppercase tracking-wider text-primary">
          Extras & Caldas
        </h4>
        <span className="text-[10px] text-muted-foreground">Opcional</span>
      </div>
      <div className="grid grid-cols-1 gap-1.5 max-h-36 overflow-y-auto pr-0.5 hide-scrollbar">
        {additionals.map((additional) => {
          const isSelected = selectedAdditionals.some(item => item.codigo === additional.codigo);
          return (
            <div
              key={additional.codigo}
              className={`flex items-center space-x-2 p-2 rounded-xl transition-all duration-200 cursor-pointer border ${
                isSelected
                  ? 'bg-primary/10 border-primary/50 shadow-sm'
                  : 'bg-muted/60 border-border/50 hover:border-primary/40'
              }`}
              onClick={() => handleAdditionalChange(additional, !isSelected)}
            >
              <Checkbox
                id={`additional-${additional.codigo}`}
                checked={isSelected}
                onCheckedChange={(checked) => handleAdditionalChange(additional, checked)}
                onClick={(e) => e.stopPropagation()}
              />
              <div className="flex-1 min-w-0">
                <div className="flex justify-between items-center gap-2">
                  <Label
                    htmlFor={`additional-${additional.codigo}`}
                    className={`text-xs font-medium cursor-pointer truncate ${
                      isSelected ? 'text-foreground font-semibold' : 'text-muted-foreground'
                    }`}
                    onClick={(e) => e.stopPropagation()}
                  >
                    {additional.nome}
                  </Label>
                  <span className="text-[11px] font-bold whitespace-nowrap text-primary">
                    + R$ {parseFloat(additional.valor || 0).toFixed(2).replace('.', ',')}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
      {selectedAdditionals.length > 0 && (
        <div className="flex justify-between items-center bg-primary/10 px-2.5 py-1.5 rounded-xl text-[11px]">
          <span className="font-medium text-foreground">
            Adicionais: <strong className="text-primary">R$ {total.toFixed(2).replace('.', ',')}</strong>
          </span>
          <span className="text-muted-foreground">
            {selectedAdditionals.length} {selectedAdditionals.length === 1 ? 'selecionado' : 'selecionados'}
          </span>
        </div>
      )}
    </div>
  );
}
