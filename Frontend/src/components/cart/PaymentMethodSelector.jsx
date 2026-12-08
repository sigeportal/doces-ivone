import React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CreditCard, Smartphone, Banknote } from "lucide-react";

const paymentMethods = [
  {
    id: "pix",
    name: "PIX",
    description: "Pagamento rápido — instruções após confirmação",
    icon: Smartphone,
  },
  {
    id: "cartao",
    name: "Cartão na Entrega",
    description: "Aceitamos crédito e débito na maquininha",
    icon: CreditCard,
  },
  {
    id: "dinheiro",
    name: "Dinheiro",
    description: "Pagamento em espécie no ato da entrega",
    icon: Banknote,
  },
];

export default function PaymentMethodSelector({ selectedMethod, onMethodChange }) {
  return (
    <Card className="rounded-3xl bg-card border border-border shadow-sm overflow-hidden">
      <CardHeader className="p-4 sm:p-6 pb-3">
        <CardTitle className="font-serif-title flex items-center gap-2.5 text-base sm:text-lg text-foreground">
          <CreditCard className="w-5 h-5 text-primary" />
          <span>Forma de Pagamento *</span>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2.5 p-3.5 sm:p-6 pt-2">
        {paymentMethods.map((method) => {
          const isSelected = selectedMethod === method.id;
          return (
            <button
              key={method.id}
              type="button"
              onClick={() => onMethodChange(method.id)}
              className={`w-full flex items-center gap-3 p-3 sm:p-4 rounded-2xl border text-left transition-all ${
                isSelected
                  ? "bg-primary text-primary-foreground border-primary shadow-md shadow-primary/20"
                  : "bg-muted/40 hover:bg-muted text-foreground border-border"
              }`}
            >
              <div
                className={`p-2.5 rounded-xl flex-shrink-0 ${
                  isSelected
                    ? "bg-primary-foreground/15 text-primary-foreground"
                    : "bg-secondary text-primary border border-border"
                }`}
              >
                <method.icon className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="font-bold text-sm sm:text-base leading-tight">{method.name}</div>
                <div
                  className={`text-xs mt-0.5 break-words ${
                    isSelected ? "text-primary-foreground/85" : "text-muted-foreground"
                  }`}
                >
                  {method.description}
                </div>
              </div>
            </button>
          );
        })}
      </CardContent>
    </Card>
  );
}
