import React from "react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Clock, MapPin, Phone, User as UserIcon, Package, CreditCard, Gift } from "lucide-react";
import { format } from "date-fns";

const statusColors = [
  "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30",
  "bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30",
  "bg-purple-500/15 text-purple-700 dark:text-purple-300 border-purple-500/30",
  "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30",
];

const statusLabels = [
  "Aguardando Confirmação",
  "Preparando com Carinho",
  "Saiu para Entrega",
  "Entregue",
];

const paymentLabels = {
  pix: "PIX",
  cartao: "Cartão",
  dinheiro: "Dinheiro",
};

function formatEstimatedDelivery(value) {
  if (!value || value === 0) return null;

  if (typeof value === "number" && value > 0 && value < 1) {
    const totalMs = Math.round(value * 86400000);
    const d = new Date(totalMs);
    const hours = String(((d.getUTCHours() - 4) + 24) % 24).padStart(2, "0");
    const minutes = String(d.getUTCMinutes()).padStart(2, "0");
    return `${hours}:${minutes}`;
  }

  if (typeof value === "string" && /^\d{2}:\d{2}/.test(value.trim())) {
    return value.trim().slice(0, 5);
  }

  try {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) {
      return format(parsed, "HH:mm");
    }
  } catch {
    return null;
  }

  return null;
}

export default function OrderCard({ order }) {
  const statusIndex = parseInt(order.status, 10);
  const estimatedDeliveryLabel = formatEstimatedDelivery(order.estimated_delivery);

  return (
    <Card className="rounded-3xl bg-card border border-border shadow-sm overflow-hidden">
      <CardHeader className="bg-secondary/60 border-b border-border p-4 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 bg-primary text-primary-foreground rounded-2xl flex items-center justify-center shadow-sm">
              <Package className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-serif-title font-bold text-base sm:text-lg text-foreground">
                Pedido #{order.id}
              </h3>
              <p className="text-muted-foreground text-xs">
                {`${order.created_date} às ${order.hour}`}
              </p>
            </div>
          </div>
          <Badge
            className={`${
              statusColors[statusIndex] || "bg-muted text-foreground border-border"
            } border font-semibold px-3.5 py-1.5 rounded-full text-xs w-fit`}
          >
            {statusLabels[statusIndex] || "Em andamento"}
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="p-4 sm:p-6 space-y-5">
        {/* Informações do Cliente */}
        <div className="grid sm:grid-cols-2 gap-4">
          <div className="flex items-start gap-3">
            <UserIcon className="w-4 h-4 text-primary mt-0.5 flex-shrink-0" />
            <div className="min-w-0">
              <p className="font-semibold text-foreground text-sm">{order.customer_name}</p>
              {order.customer_phone && (
                <div className="flex items-center gap-1.5 mt-0.5">
                  <Phone className="w-3.5 h-3.5 text-muted-foreground" />
                  <p className="text-muted-foreground text-xs">{order.customer_phone}</p>
                </div>
              )}
            </div>
          </div>

          <div className="flex items-start gap-3">
            <MapPin className="w-4 h-4 text-primary mt-0.5 flex-shrink-0" />
            <div className="min-w-0">
              <p className="text-muted-foreground text-xs sm:text-sm break-words">
                {order.delivery_address}
              </p>
            </div>
          </div>
        </div>

        {/* Itens do Pedido */}
        <div>
          <h4 className="font-serif-title font-bold mb-2.5 text-sm sm:text-base text-foreground">
            Itens da Encomenda
          </h4>
          <div className="bg-muted/50 border border-border rounded-2xl p-3.5 sm:p-4 space-y-2.5">
            {order.items?.map((item, index) => (
              <React.Fragment key={item.codigo || item.id || index}>
                <div className="flex justify-between items-center gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="bg-primary/15 text-primary rounded-full w-6 h-6 flex items-center justify-center text-xs font-bold flex-shrink-0">
                      {item.quantidade}
                    </span>
                    <span className="font-medium text-xs sm:text-sm text-foreground truncate">
                      {item.nome}
                    </span>
                  </div>
                  <span className="font-bold text-xs sm:text-sm text-foreground whitespace-nowrap">
                    R$ {Number(item.valor || 0).toFixed(2).replace(".", ",")}
                  </span>
                </div>
                {item.adicionais && item.adicionais.length > 0 && (
                  <div className="pl-8 space-y-0.5">
                    {item.adicionais.map((additional) => (
                      <p key={additional.codigo} className="text-xs text-muted-foreground truncate">
                        + {additional.nome || additional.adicional?.nome} (R${" "}
                        {parseFloat(additional.valor).toFixed(2).replace(".", ",")})
                      </p>
                    ))}
                  </div>
                )}
              </React.Fragment>
            ))}
          </div>
        </div>

        {/* Resumo Financeiro */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pt-1">
          <div className="flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-primary" />
            <span className="text-muted-foreground text-xs sm:text-sm">Pagamento:</span>
            <Badge variant="outline" className="text-xs rounded-full border-border">
              {paymentLabels[order.payment_method] || order.payment_method}
            </Badge>
          </div>

          <div className="text-right w-full sm:w-auto">
            <div className="space-y-1">
              <div className="flex justify-between gap-6 text-xs text-muted-foreground">
                <span>Subtotal:</span>
                <span>R$ {order.subtotal.toFixed(2).replace(".", ",")}</span>
              </div>
              <div className="flex justify-between gap-6 text-xs text-muted-foreground">
                <span>Entrega:</span>
                <span>R$ {order.delivery_fee.toFixed(2).replace(".", ",")}</span>
              </div>
              <div className="flex justify-between gap-6 font-bold text-base border-t border-border pt-1.5">
                <span className="text-foreground">Total:</span>
                <span className="text-primary font-black">
                  R$ {order.total_amount.toFixed(2).replace(".", ",")}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Estimativa de Entrega */}
        {estimatedDeliveryLabel &&
          statusIndex !== 3 &&
          order.status !== "entregue" &&
          order.status !== "cancelado" && (
            <div className="flex items-center gap-2.5 p-3 bg-secondary/70 border border-border rounded-2xl">
              <Clock className="w-4 h-4 text-primary flex-shrink-0" />
              <span className="text-foreground font-medium text-xs sm:text-sm">
                Previsão de entrega: {estimatedDeliveryLabel}
              </span>
            </div>
          )}

        {/* Observações / Dedicatória */}
        {order.notes && (
          <div className="flex items-start gap-2.5 p-3.5 bg-muted/60 border border-border rounded-2xl">
            <Gift className="w-4 h-4 text-primary mt-0.5 flex-shrink-0" />
            <div>
              <p className="font-bold text-foreground mb-0.5 text-xs">
                Observações & Detalhes:
              </p>
              <p className="text-muted-foreground text-xs sm:text-sm break-words">{order.notes}</p>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
