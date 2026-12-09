import { useState, useMemo, useEffect } from 'react';
import { Search, Plus, SlidersHorizontal, X, Check, Minus } from 'lucide-react';
import { formatCurrency } from '@/services/adminOrders';
import { AdminPdvService } from '@/services/adminPdv';
import { resolveImageUrl } from '@/utils/imageUtils';

export default function PdvCatalog({ categories = [], products = [], onAddItem, compact = false }) {
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [additionalsCache, setAdditionalsCache] = useState({});

  // Modal de personalização do produto (peso, adicionais, obs)
  const [configProduct, setConfigProduct] = useState(null);
  const [selectedOption, setSelectedOption] = useState(null);
  const [itemQty, setItemQty] = useState(1);
  const [selectedAdditionals, setSelectedAdditionals] = useState({});
  const [itemObs, setItemObs] = useState('');
  const [loadingAdi, setLoadingAdi] = useState(false);

  const activeProducts = useMemo(() => {
    return products.filter((p) => Number(p.estado) === 1 || p.estado === true);
  }, [products]);

  const filteredProducts = useMemo(() => {
    return activeProducts.filter((p) => {
      const matchCat =
        selectedCategory === 'ALL' || Number(p.codCategoria) === Number(selectedCategory);
      const q = search.trim().toLowerCase();
      const matchSearch =
        !q ||
        (p.nome && p.nome.toLowerCase().includes(q)) ||
        (p.descricao && p.descricao.toLowerCase().includes(q));
      return matchCat && matchSearch;
    });
  }, [activeProducts, selectedCategory, search]);

  const loadAdditionalsForCategory = async (catId) => {
    if (!catId) return [];
    if (additionalsCache[catId]) return additionalsCache[catId];
    const list = await AdminPdvService.getAdicionaisPorCategoria(catId);
    const active = list.filter((a) => !a.estado || String(a.estado).toUpperCase() === 'ATIVO' || a.estado === '1');
    setAdditionalsCache((prev) => ({ ...prev, [catId]: active }));
    return active;
  };

  const openConfigModal = async (product) => {
    setConfigProduct(product);
    const opcoes = Array.isArray(product.opcoes) ? product.opcoes : [];
    setSelectedOption(opcoes.length > 0 ? opcoes[0] : null);
    setItemQty(1);
    setSelectedAdditionals({});
    setItemObs('');

    if (product.codCategoria && !additionalsCache[product.codCategoria]) {
      setLoadingAdi(true);
      await loadAdditionalsForCategory(product.codCategoria);
      setLoadingAdi(false);
    }
  };

  const handleQuickAdd = async (product) => {
    const opcoes = Array.isArray(product.opcoes) ? product.opcoes : [];
    if (opcoes.length > 0) {
      openConfigModal(product);
      return;
    }

    const adis = await loadAdditionalsForCategory(product.codCategoria);
    if (adis.length > 0) {
      openConfigModal(product);
      return;
    }

    onAddItem({
      pro: Number(product.codigo),
      nome: product.nome,
      quantidade: 1,
      valor: Number(product.valor) || 0,
      obs: '',
      adicionais: [],
    });
  };

  const toggleAdditional = (adi) => {
    setSelectedAdditionals((prev) => {
      const next = { ...prev };
      if (next[adi.codigo]) {
        delete next[adi.codigo];
      } else {
        next[adi.codigo] = {
          codigo: Number(adi.codigo),
          nome: adi.nome,
          quantidade: 1,
          valor: Number(adi.valor) || 0,
        };
      }
      return next;
    });
  };

  const confirmConfigAdd = () => {
    if (!configProduct) return;

    let unitPrice = Number(configProduct.valor) || 0;
    let displayName = configProduct.nome;

    if (selectedOption) {
      const peso = Number(selectedOption.peso) || 0;
      const calcPrice = peso > 0 ? (unitPrice * peso) / 1000 : 0;
      unitPrice = calcPrice > 0 ? calcPrice : Number(selectedOption.valor) || unitPrice;
      const pesoLabel = peso >= 1000 ? `${peso / 1000}kg` : `${peso}g`;
      displayName = `${configProduct.nome} (${pesoLabel})`;
    }

    const adicionaisList = Object.values(selectedAdditionals);

    onAddItem({
      pro: Number(configProduct.codigo),
      nome: displayName,
      quantidade: itemQty,
      valor: unitPrice,
      obs: itemObs.trim(),
      adicionais: adicionaisList,
    });

    setConfigProduct(null);
  };

  const categoryAdditionals = configProduct
    ? additionalsCache[configProduct.codCategoria] || []
    : [];

  useEffect(() => {
    if (!configProduct) return;
    const onKey = (e) => {
      if (e.key === 'Escape') setConfigProduct(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [configProduct]);

  return (
    <div className="space-y-3.5">
      {/* Busca */}
      <div className="relative">
        <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <input
          type="text"
          placeholder="Buscar produto no cardápio..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full h-10 pl-9 pr-9 rounded-xl border border-border bg-background text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
        />
        {search && (
          <button
            type="button"
            onClick={() => setSearch('')}
            aria-label="Limpar busca"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-muted-foreground hover:text-foreground"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Categorias */}
      <div className="flex items-center gap-1.5 overflow-x-auto hide-scrollbar pb-1">
        <button
          type="button"
          onClick={() => setSelectedCategory('ALL')}
          className={`px-3 py-1.5 rounded-full text-xs font-bold border whitespace-nowrap shrink-0 transition-colors ${
            selectedCategory === 'ALL'
              ? 'bg-primary text-primary-foreground border-primary shadow-sm'
              : 'bg-card text-muted-foreground border-border hover:text-foreground'
          }`}
        >
          Todos ({activeProducts.length})
        </button>
        {categories.map((cat) => (
          <button
            key={cat.codigo}
            type="button"
            onClick={() => setSelectedCategory(cat.codigo)}
            className={`px-3 py-1.5 rounded-full text-xs font-bold border whitespace-nowrap shrink-0 transition-colors ${
              Number(selectedCategory) === Number(cat.codigo)
                ? 'bg-primary text-primary-foreground border-primary shadow-sm'
                : 'bg-card text-muted-foreground border-border hover:text-foreground'
            }`}
          >
            {cat.nome}
          </button>
        ))}
      </div>

      {/* Grade de Produtos */}
      {filteredProducts.length === 0 ? (
        <div className="p-8 rounded-2xl border border-dashed border-border text-center text-xs text-muted-foreground italic">
          Nenhum produto encontrado.
        </div>
      ) : (
        <div
          className={`grid gap-2.5 ${
            compact
              ? 'grid-cols-1 sm:grid-cols-2'
              : 'grid-cols-1 min-[480px]:grid-cols-2 lg:grid-cols-3'
          }`}
        >
          {filteredProducts.map((product) => {
            const hasOptions = Array.isArray(product.opcoes) && product.opcoes.length > 0;
            return (
              <div
                key={product.codigo}
                className="group rounded-xl border border-border bg-card hover:border-primary/40 hover:shadow-sm transition-all p-3 flex flex-col justify-between gap-2.5"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  {product.imagem ? (
                    <img
                      src={resolveImageUrl(product.imagem)}
                      alt={product.nome}
                      className="w-12 h-12 rounded-lg object-cover border border-border shrink-0 bg-muted"
                    />
                  ) : (
                    <div className="w-12 h-12 rounded-lg border border-border bg-muted/40 flex items-center justify-center text-xs font-black text-muted-foreground shrink-0">
                      {product.nome?.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <h4 className="font-bold text-xs sm:text-sm text-foreground leading-snug line-clamp-2">
                      {product.nome}
                    </h4>
                    <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                      <span className="font-black text-xs sm:text-sm text-primary tabular-nums">
                        {formatCurrency(product.valor)}
                        {hasOptions ? '/kg' : ''}
                      </span>
                      {hasOptions && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-600 dark:text-amber-400 text-[9px] font-bold uppercase">
                          Pesos
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={() => handleQuickAdd(product)}
                    className="flex-1 h-8 px-2.5 rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 text-xs font-bold flex items-center justify-center gap-1 transition-all active:scale-95"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Adicionar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openConfigModal(product)}
                    title="Opções / Observação"
                    aria-label={`Opções de ${product.nome}`}
                    className="h-8 w-8 rounded-lg border border-border hover:bg-muted text-muted-foreground hover:text-foreground inline-flex items-center justify-center transition-colors shrink-0"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal de Opções / Adicionais / Observação */}
      {configProduct && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setConfigProduct(null);
          }}
          className="fixed inset-0 z-[65] flex items-center justify-center bg-black/70 p-3 sm:p-4 backdrop-blur-sm"
        >
          <div className="bg-card text-card-foreground border border-border rounded-2xl shadow-2xl max-w-md w-full max-h-[90vh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3.5 border-b border-border bg-muted/30">
              <div className="min-w-0">
                <h3 className="font-extrabold text-sm sm:text-base truncate">{configProduct.nome}</h3>
                <p className="text-[11px] text-muted-foreground">
                  Valor base: {formatCurrency(configProduct.valor)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setConfigProduct(null)}
                className="h-8 w-8 rounded-lg text-muted-foreground hover:bg-muted inline-flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {/* Subprodutos / Pesos */}
              {Array.isArray(configProduct.opcoes) && configProduct.opcoes.length > 0 && (
                <div className="space-y-2">
                  <label className="text-xs font-bold uppercase text-muted-foreground block">
                    Tamanho / Peso
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {configProduct.opcoes.map((opt) => {
                      const peso = Number(opt.peso) || 0;
                      const calc = peso > 0 ? ((Number(configProduct.valor) || 0) * peso) / 1000 : Number(opt.valor) || 0;
                      const isSel = selectedOption?.codigo === opt.codigo;
                      return (
                        <button
                          key={opt.codigo}
                          type="button"
                          onClick={() => setSelectedOption(opt)}
                          className={`p-2.5 rounded-xl border text-left transition-all ${
                            isSel
                              ? 'border-primary bg-primary/10 text-primary ring-2 ring-primary/20'
                              : 'border-border hover:bg-muted/40'
                          }`}
                        >
                          <div className="font-bold text-xs">
                            {peso >= 1000 ? `${peso / 1000}kg` : `${peso}g`}
                          </div>
                          <div className="text-[11px] font-semibold tabular-nums mt-0.5">
                            {formatCurrency(calc)}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Adicionais */}
              {(loadingAdi || categoryAdditionals.length > 0) && (
                <div className="space-y-2">
                  <label className="text-xs font-bold uppercase text-muted-foreground block">
                    Adicionais
                  </label>
                  {loadingAdi ? (
                    <p className="text-xs text-muted-foreground animate-pulse">Carregando adicionais...</p>
                  ) : (
                    <div className="space-y-1.5">
                      {categoryAdditionals.map((adi) => {
                        const checked = Boolean(selectedAdditionals[adi.codigo]);
                        return (
                          <button
                            key={adi.codigo}
                            type="button"
                            onClick={() => toggleAdditional(adi)}
                            className={`w-full px-3 py-2 rounded-xl border flex items-center justify-between text-xs transition-colors ${
                              checked
                                ? 'border-primary bg-primary/10 font-bold text-foreground'
                                : 'border-border hover:bg-muted/30 text-muted-foreground'
                            }`}
                          >
                            <span className="flex items-center gap-2">
                              <span
                                className={`w-4 h-4 rounded border flex items-center justify-center ${
                                  checked
                                    ? 'bg-primary border-primary text-primary-foreground'
                                    : 'border-muted-foreground/40'
                                }`}
                              >
                                {checked && <Check className="w-3 h-3" />}
                              </span>
                              <span>{adi.nome}</span>
                            </span>
                            <span className="tabular-nums font-semibold">
                              +{formatCurrency(adi.valor)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Quantidade */}
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase text-muted-foreground">Quantidade</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setItemQty((q) => Math.max(1, q - 1))}
                    className="h-8 w-8 rounded-lg border border-border hover:bg-muted inline-flex items-center justify-center"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="w-8 text-center font-black text-sm tabular-nums">{itemQty}</span>
                  <button
                    type="button"
                    onClick={() => setItemQty((q) => q + 1)}
                    className="h-8 w-8 rounded-lg border border-border hover:bg-muted inline-flex items-center justify-center"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Observação */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold uppercase text-muted-foreground block">
                  Observação do item (opcional)
                </label>
                <input
                  type="text"
                  maxLength={100}
                  placeholder="Ex: sem granulado, embalado para presente..."
                  value={itemObs}
                  onChange={(e) => setItemObs(e.target.value)}
                  className="w-full h-9 px-3 rounded-xl border border-border bg-background text-xs focus:outline-none focus:ring-2 focus:ring-primary/30"
                />
              </div>
            </div>

            <div className="p-3.5 border-t border-border bg-card flex gap-2">
              <button
                type="button"
                onClick={() => setConfigProduct(null)}
                className="h-10 px-4 rounded-xl border border-border text-xs font-semibold hover:bg-muted"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={confirmConfigAdd}
                className="flex-1 h-10 px-4 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm"
              >
                <Plus className="w-4 h-4" />
                <span>Adicionar ao Pedido</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
