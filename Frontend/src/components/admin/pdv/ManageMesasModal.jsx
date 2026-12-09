import { useState, useEffect } from 'react';
import { X, Plus, Pencil, Trash2, Check, AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import ConfirmModal from '@/components/ui/ConfirmModal';
import { AdminPdvService } from '@/services/adminPdv';

export default function ManageMesasModal({ isOpen, onClose, mesas = [], onUpdated }) {
  const [newName, setNewName] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [editingName, setEditingName] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [mesaToDelete, setMesaToDelete] = useState(null);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg('');
    setNewName('');
    setEditingId(null);
    setMesaToDelete(null);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape' && !mesaToDelete) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose, mesaToDelete]);

  if (!isOpen) return null;

  const handleCreate = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setBusy(true);
    try {
      const nextNum = mesas.length + 1;
      const nomeFinal = newName.trim() || `Mesa ${String(nextNum).padStart(2, '0')}`;
      await AdminPdvService.createMesa(nomeFinal);
      setNewName('');
      await onUpdated?.();
      toast.success(`${nomeFinal} adicionada com sucesso.`);
    } catch (err) {
      setErrorMsg(err.message);
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleSaveEdit = async (codigo) => {
    if (!editingName.trim()) {
      toast.warning('Informe o nome da mesa.');
      return;
    }
    setErrorMsg('');
    setBusy(true);
    try {
      await AdminPdvService.updateMesa(codigo, editingName.trim());
      setEditingId(null);
      await onUpdated?.();
      toast.success('Mesa renomeada.');
    } catch (err) {
      setErrorMsg(err.message);
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleRequestDelete = (mesa) => {
    if (mesa.estado === 'O') {
      const msg = 'Não é possível excluir uma mesa ocupada. Feche a conta antes.';
      setErrorMsg(msg);
      toast.warning(msg);
      return;
    }
    setMesaToDelete(mesa);
  };

  const handleConfirmDelete = async () => {
    if (!mesaToDelete) return;
    setErrorMsg('');
    setBusy(true);
    try {
      await AdminPdvService.deleteMesa(mesaToDelete.codigo);
      const removedName = mesaToDelete.nome;
      setMesaToDelete(null);
      await onUpdated?.();
      toast.success(`"${removedName}" excluída.`);
    } catch (err) {
      setErrorMsg(err.message);
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div
        onClick={(e) => {
          if (e.target === e.currentTarget && !mesaToDelete) onClose();
        }}
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 sm:p-4 backdrop-blur-sm"
      >
        <div className="bg-card text-card-foreground border border-border rounded-2xl shadow-2xl max-w-md w-full max-h-[85vh] flex flex-col overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-border bg-muted/30">
            <div>
              <h3 className="font-extrabold text-base">Gerenciar Mesas</h3>
              <p className="text-[11px] text-muted-foreground">
                Crie, renomeie ou remova mesas livremente
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar"
              className="h-8 w-8 rounded-lg text-muted-foreground hover:bg-muted inline-flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
            {errorMsg && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <form onSubmit={handleCreate} className="flex gap-2">
              <input
                type="text"
                placeholder={`Ex: Mesa ${String(mesas.length + 1).padStart(2, '0')} ou Varanda`}
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                maxLength={50}
                className="flex-1 h-10 px-3 rounded-xl border border-border bg-background text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
              />
              <button
                type="submit"
                disabled={busy}
                className="h-10 px-4 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 text-xs font-bold flex items-center gap-1.5 shrink-0 disabled:opacity-50"
              >
                <Plus className="w-4 h-4" />
                <span>Adicionar</span>
              </button>
            </form>

            <div className="divide-y divide-border rounded-xl border border-border overflow-hidden">
              {mesas.length === 0 ? (
                <div className="p-6 text-center text-xs text-muted-foreground italic">
                  Nenhuma mesa cadastrada ainda.
                </div>
              ) : (
                mesas.map((mesa) => {
                  const isOccupied = mesa.estado === 'O';
                  const isEditing = editingId === mesa.codigo;
                  return (
                    <div key={mesa.codigo} className="p-3 flex items-center justify-between gap-2 bg-card">
                      {isEditing ? (
                        <div className="flex items-center gap-2 flex-1">
                          <input
                            type="text"
                            value={editingName}
                            onChange={(e) => setEditingName(e.target.value)}
                            maxLength={50}
                            autoFocus
                            className="flex-1 h-8 px-2.5 rounded-lg border border-primary bg-background text-xs font-semibold"
                          />
                          <button
                            type="button"
                            onClick={() => handleSaveEdit(mesa.codigo)}
                            disabled={busy}
                            className="h-8 w-8 rounded-lg bg-emerald-500 text-white inline-flex items-center justify-center"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="h-8 w-8 rounded-lg border border-border text-muted-foreground inline-flex items-center justify-center"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <>
                          <div className="min-w-0 flex-1 flex items-center gap-2">
                            <span className="font-bold text-xs sm:text-sm truncate">{mesa.nome}</span>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                isOccupied
                                  ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30'
                                  : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
                              }`}
                            >
                              {isOccupied ? 'Ocupada' : 'Livre'}
                            </span>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingId(mesa.codigo);
                                setEditingName(mesa.nome);
                              }}
                              title="Renomear mesa"
                              aria-label={`Renomear ${mesa.nome}`}
                              className="h-8 w-8 rounded-lg border border-border hover:bg-muted text-muted-foreground hover:text-foreground inline-flex items-center justify-center"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRequestDelete(mesa)}
                              disabled={busy || isOccupied}
                              title={isOccupied ? 'Mesa ocupada não pode ser excluída' : 'Excluir mesa'}
                              aria-label={`Excluir ${mesa.nome}`}
                              className="h-8 w-8 rounded-lg border border-border hover:bg-rose-500/10 hover:text-rose-500 text-muted-foreground inline-flex items-center justify-center disabled:opacity-40 disabled:cursor-not-allowed"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>

      <ConfirmModal
        isOpen={Boolean(mesaToDelete)}
        title="Excluir mesa"
        description={
          mesaToDelete
            ? `Deseja excluir "${mesaToDelete.nome}"? Esta ação não poderá ser desfeita.`
            : ''
        }
        confirmText="Excluir mesa"
        variant="danger"
        isLoading={busy}
        onCancel={() => setMesaToDelete(null)}
        onConfirm={handleConfirmDelete}
      />
    </>
  );
}
