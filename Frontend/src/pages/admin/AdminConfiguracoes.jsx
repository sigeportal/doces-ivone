import { useState, useEffect } from 'react';
import { toast } from 'sonner';
import { 
  Clock, 
  Bike, 
  Save, 
  CheckCircle2
} from 'lucide-react';
import AdminLayout from '@/components/admin/AdminLayout';
import { AdminCatalogService } from '@/services/adminCatalog';
import { AdminOrdersService } from '@/services/adminOrders';
import { maskPhoneBR } from '@/utils/formatters';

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
      toast.error(`Erro ao salvar configurações: ${err.message}`);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <AdminLayout onRefresh={loadSettings} isRefreshing={isLoading}>
      <div className="space-y-5 sm:space-y-6">
        {/* Cabeçalho */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
          <div>
            <h2 className="text-xl sm:text-2xl font-black tracking-tight text-foreground">
              Configurações do Restaurante
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Gerencie horários de funcionamento semanais e integração com motoboy
            </p>
          </div>

          <button
            type="button"
            onClick={handleSaveAll}
            disabled={isSaving}
            className="w-full sm:w-auto px-5 py-2.5 rounded-xl text-xs font-bold bg-primary text-primary-foreground hover:bg-primary/90 flex items-center justify-center gap-2 shadow transition-all disabled:opacity-50"
          >
            <Save className="w-4 h-4 shrink-0" />
            <span>{isSaving ? 'Salvando...' : 'Salvar Configurações'}</span>
          </button>
        </div>

        {savedSuccess && (
          <div className="p-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-xs font-bold flex items-center gap-2 shadow-sm animate-fade-in">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>Configurações e horários de funcionamento salvos com sucesso!</span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Card: Horários de Funcionamento */}
          <div className="lg:col-span-8 rounded-2xl border border-border bg-card shadow-sm overflow-hidden">
            <div className="p-4 border-b border-border bg-muted/20 flex items-center gap-2 font-bold text-sm">
              <Clock className="w-4 h-4 text-primary shrink-0" />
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
                      className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 hover:bg-muted/10 transition-colors"
                    >
                      {/* Dia da Semana e Status */}
                      <div className="flex items-center gap-3 sm:w-44 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleToggleDay(index)}
                          aria-label={`Alternar funcionamento de ${item.dia}`}
                          aria-pressed={isOpen}
                          className={`w-10 h-6 rounded-full transition-colors relative p-0.5 shrink-0 ${
                            isOpen ? 'bg-emerald-500' : 'bg-muted-foreground/30'
                          }`}
                        >
                          <div
                            className={`w-5 h-5 rounded-full bg-white shadow-sm transition-transform ${
                              isOpen ? 'translate-x-4' : 'translate-x-0'
                            }`}
                          />
                        </button>
                        <div className="min-w-0">
                          <span className="font-bold text-sm text-foreground block truncate">{item.dia}</span>
                          <span className={`text-[11px] font-semibold ${isOpen ? 'text-emerald-500' : 'text-muted-foreground'}`}>
                            {isOpen ? 'Aberto' : 'Fechado'}
                          </span>
                        </div>
                      </div>

                      {/* Inputs de Horário */}
                      {isOpen ? (
                        <div className="grid grid-cols-[1fr_auto_1fr] sm:flex items-center gap-2 sm:gap-3 w-full sm:w-auto">
                          <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2 min-w-0">
                            <span className="text-[11px] sm:text-xs text-muted-foreground font-semibold">Abertura</span>
                            <input
                              type="time"
                              value={item.inicio || '18:00'}
                              onChange={(e) => handleHourChange(index, 'inicio', e.target.value)}
                              className="w-full sm:w-auto h-9 px-2.5 sm:px-3 rounded-lg border border-border bg-background text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-primary/30"
                            />
                          </div>

                          <span className="text-muted-foreground text-xs font-bold self-end sm:self-center pb-2 sm:pb-0">às</span>

                          <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2 min-w-0">
                            <span className="text-[11px] sm:text-xs text-muted-foreground font-semibold">Fechamento</span>
                            <input
                              type="time"
                              value={item.fim || '23:30'}
                              onChange={(e) => handleHourChange(index, 'fim', e.target.value)}
                              className="w-full sm:w-auto h-9 px-2.5 sm:px-3 rounded-lg border border-border bg-background text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-primary/30"
                            />
                          </div>
                        </div>
                      ) : (
                        <div className="text-xs italic text-muted-foreground sm:text-right">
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
          <div className="lg:col-span-4 rounded-2xl border border-border bg-card shadow-sm p-5 space-y-4">
            <div className="flex items-center gap-2 font-bold text-sm border-b border-border pb-3">
              <Bike className="w-4 h-4 text-primary shrink-0" />
              <span>Integração de Entrega &amp; WhatsApp do Motoboy</span>
            </div>

            <div className="space-y-3">
              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase text-muted-foreground block">
                  Telefone Celular do Entregador (com DDD)
                </label>
                <input
                  type="tel"
                  inputMode="numeric"
                  placeholder="Ex: (65) 99999-8888"
                  value={maskPhoneBR(motoboy.telefone || '')}
                  onChange={(e) => setMotoboy({ ...motoboy, telefone: maskPhoneBR(e.target.value) })}
                  className="w-full h-10 px-3.5 rounded-xl border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                />
                <p className="text-[11px] text-muted-foreground leading-relaxed">
                  Este número receberá a notificação formatada via WhatsApp quando qualquer pedido for despachado para entrega.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </AdminLayout>
  );
}
