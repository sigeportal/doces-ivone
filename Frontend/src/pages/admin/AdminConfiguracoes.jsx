import React, { useState, useEffect } from 'react';
import { 
  Clock, 
  Store, 
  Bike, 
  Save, 
  CheckCircle2, 
  AlertCircle, 
  Power,
  Calendar,
  Settings
} from 'lucide-react';
import AdminLayout from '@/components/admin/AdminLayout';
import { AdminCatalogService } from '@/services/adminCatalog';
import { AdminOrdersService } from '@/services/adminOrders';

export default function AdminConfiguracoes() {
  const [operatingHours, setOperatingHours] = useState([]);
  const [motoboy, setMotoboy] = useState({ id: 1, telefone: '', nome: 'Motoboy Padrão' });
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);

  const loadSettings = async () => {
    setIsLoading(true);
    try {
      const [hours, motoboyData] = await Promise.all([
        AdminCatalogService.getOperatingHours(),
        AdminOrdersService.fetchMotoboy(1),
      ]);
      setOperatingHours(hours);
      if (motoboyData) {
        setMotoboy(motoboyData);
      }
    } catch (err) {
      console.error('Erro ao carregar configurações:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadSettings();
  }, []);

  const handleHourChange = (index, field, value) => {
    setOperatingHours((prev) => {
      const updated = [...prev];
      updated[index] = { ...updated[index], [field]: value };
      return updated;
    });
  };

  const handleToggleDay = (index) => {
    setOperatingHours((prev) => {
      const updated = [...prev];
      const current = updated[index].funciona !== undefined ? updated[index].funciona : updated[index].funcionaInt === 1;
      updated[index] = { ...updated[index], funciona: !current, funcionaInt: !current ? 1 : 0 };
      return updated;
    });
  };

  const handleSaveAll = async (e) => {
    e.preventDefault();
    setIsSaving(true);
    setSavedSuccess(false);

    try {
      // Salva cada dia de funcionamento
      await Promise.all(
        operatingHours.map((h) =>
          AdminCatalogService.updateOperatingHour({
            ...h,
            funciona: h.funciona !== undefined ? h.funciona : h.funcionaInt === 1,
          })
        )
      );

      setSavedSuccess(true);
      setTimeout(() => setSavedSuccess(false), 3000);
    } catch (err) {
      alert(`Erro ao salvar configurações: ${err.message}`);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <AdminLayout onRefresh={loadSettings} isRefreshing={isLoading}>
      <div className="space-y-6 max-w-4xl">
        {/* Cabeçalho */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-2xl font-black tracking-tight text-foreground">
              Configurações do Restaurante
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Gerencie horários de funcionamento semanais e integração com motoboy
            </p>
          </div>

          <button
            onClick={handleSaveAll}
            disabled={isSaving}
            className="self-start sm:self-auto px-5 py-2.5 rounded-xl text-xs font-bold bg-primary text-primary-foreground hover:bg-primary/90 flex items-center gap-2 shadow transition-all disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            <span>{isSaving ? 'Salvando...' : 'Salvar Configurações'}</span>
          </button>
        </div>

        {savedSuccess && (
          <div className="p-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-xs font-bold flex items-center gap-2 shadow-sm animate-fade-in">
            <CheckCircle2 className="w-4 h-4" />
            <span>Configurações e horários de funcionamento salvos com sucesso!</span>
          </div>
        )}

        {/* Card: Horários de Funcionamento */}
        <div className="rounded-2xl border border-border bg-card shadow-sm overflow-hidden">
          <div className="p-4 border-b border-border bg-muted/20 flex items-center gap-2 font-bold text-sm">
            <Clock className="w-4 h-4 text-primary" />
            <span>Horários de Funcionamento por Dia</span>
          </div>

          <div className="divide-y divide-border">
            {isLoading ? (
              <div className="p-8 text-center text-xs text-muted-foreground animate-pulse">
                Carregando horários cadastrados...
              </div>
            ) : operatingHours.length === 0 ? (
              <div className="p-8 text-center text-xs text-muted-foreground italic">
                Nenhum horário cadastrado no servidor.
              </div>
            ) : (
              operatingHours.map((item, index) => {
                const isOpen = item.funciona !== undefined ? item.funciona : item.funcionaInt === 1;

                return (
                  <div
                    key={item.codigo || index}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-muted/10 transition-colors"
                  >
                    {/* Dia da Semana e Status */}
                    <div className="flex items-center gap-3 w-44">
                      <button
                        type="button"
                        onClick={() => handleToggleDay(index)}
                        className={`w-9 h-5 rounded-full transition-colors relative p-0.5 ${
                          isOpen ? 'bg-emerald-500' : 'bg-muted-foreground/30'
                        }`}
                      >
                        <div
                          className={`w-4 h-4 rounded-full bg-white transition-transform ${
                            isOpen ? 'translate-x-4' : 'translate-x-0'
                          }`}
                        />
                      </button>
                      <div>
                        <span className="font-bold text-sm text-foreground block">{item.dia}</span>
                        <span className={`text-[10px] font-semibold ${isOpen ? 'text-emerald-500' : 'text-muted-foreground'}`}>
                          {isOpen ? 'Aberto' : 'Fechado'}
                        </span>
                      </div>
                    </div>

                    {/* Inputs de Horário */}
                    {isOpen ? (
                      <div className="flex items-center gap-3">
                        <div className="flex items-center gap-2">
                          <span className="text-xs text-muted-foreground font-semibold">Abertura:</span>
                          <input
                            type="time"
                            value={item.inicio || '18:00'}
                            onChange={(e) => handleHourChange(index, 'inicio', e.target.value)}
                            className="px-3 py-1.5 rounded-lg border border-border bg-background text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-primary/30"
                          />
                        </div>

                        <span className="text-muted-foreground text-xs font-bold">às</span>

                        <div className="flex items-center gap-2">
                          <span className="text-xs text-muted-foreground font-semibold">Fechamento:</span>
                          <input
                            type="time"
                            value={item.fim || '23:30'}
                            onChange={(e) => handleHourChange(index, 'fim', e.target.value)}
                            className="px-3 py-1.5 rounded-lg border border-border bg-background text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-primary/30"
                          />
                        </div>
                      </div>
                    ) : (
                      <div className="text-xs italic text-muted-foreground">
                        Estabelecimento não realiza entregas neste dia
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Card: Dados do Motoboy */}
        <div className="rounded-2xl border border-border bg-card shadow-sm p-5 space-y-4">
          <div className="flex items-center gap-2 font-bold text-sm border-b border-border pb-3">
            <Bike className="w-4 h-4 text-primary" />
            <span>Integração de Entrega & WhatsApp do Motoboy</span>
          </div>

          <div className="space-y-3">
            <div className="space-y-1">
              <label className="text-xs font-bold uppercase text-muted-foreground">
                Telefone Celular do Entregador (com DDD)
              </label>
              <input
                type="text"
                placeholder="Ex: 65999998888"
                value={motoboy.telefone || ''}
                onChange={(e) => setMotoboy({ ...motoboy, telefone: e.target.value })}
                className="w-full sm:w-80 px-3.5 py-2.5 rounded-xl border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
              <p className="text-[11px] text-muted-foreground">
                Este número receberá a notificação formatada via WhatsApp quando qualquer pedido for despachado para entrega.
              </p>
            </div>
          </div>
        </div>
      </div>
    </AdminLayout>
  );
}
