import React, { useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { MapPin, Clock, Truck } from "lucide-react";
import { WorkingHoursService } from "../api/services";

export default function DeliveryCalculator({ address, onDeliveryFeeChange }) {
  const [horarios, setHorarios] = React.useState([]);

  useEffect(() => {
    loadHorarios();
  }, []);

  useEffect(() => {
    if (address) {
      const fee = 5.0;
      onDeliveryFeeChange(fee);
    }
  }, [address, onDeliveryFeeChange]);

  const loadHorarios = async () => {
    try {
      const data = await WorkingHoursService.list();
      setHorarios(data || []);
    } catch (error) {
      console.error(error);
    }
  };

  const mostrarHorarioFuncionamento = () => {
    if (!horarios || horarios.length === 0) return "Consulte disponibilidade";
    const hoje = new Date();
    const diaAtual = hoje.getDay() + 1;
    const horarioHoje = horarios.find((h) => h.codigo === diaAtual);
    if (horarioHoje && horarioHoje.funciona !== false) {
      const inicio = horarioHoje.inicio || horarioHoje.abre;
      const fim = horarioHoje.fim || horarioHoje.fecha;
      if (inicio && fim) return `${inicio} às ${fim}`;
    }
    return "Fechado hoje";
  };

  return (
    <Card className="rounded-3xl bg-card border border-border shadow-sm overflow-hidden">
      <CardHeader className="p-4 sm:p-6 pb-3">
        <CardTitle className="font-serif-title flex items-center gap-2 text-base sm:text-lg text-foreground">
          <Truck className="w-5 h-5 text-primary" />
          <span>Informações de Entrega</span>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3 p-3.5 sm:p-6 pt-2">
        <div className="flex items-start gap-3 p-3 sm:p-3.5 bg-secondary/70 border border-border rounded-2xl">
          <Clock className="w-4 h-4 text-primary mt-0.5 flex-shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="font-bold text-xs sm:text-sm text-foreground">
              Entrega cuidadosa em 30–45 min
            </p>
            <p className="text-xs text-muted-foreground mt-0.5">
              Atendimento hoje: {mostrarHorarioFuncionamento()}
            </p>
          </div>
        </div>

        <div className="p-3 sm:p-3.5 bg-muted/60 border border-border rounded-2xl">
          <p className="font-bold text-xs sm:text-sm text-foreground mb-0.5">Taxa de Entrega</p>
          <p className="text-xs text-muted-foreground">
            Taxa única de R$ 5,00 para toda a área de cobertura
          </p>
        </div>

        {address && (
          <div className="flex items-start gap-2.5 p-3 sm:p-3.5 bg-muted/60 border border-border rounded-2xl">
            <MapPin className="w-4 h-4 text-primary mt-0.5 flex-shrink-0" />
            <div className="min-w-0 flex-1">
              <p className="font-bold text-xs sm:text-sm text-foreground mb-0.5">
                Destino do Pedido
              </p>
              <p className="text-xs text-muted-foreground break-words">
                {address.length > 80 ? `${address.substring(0, 80)}...` : address}
              </p>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
