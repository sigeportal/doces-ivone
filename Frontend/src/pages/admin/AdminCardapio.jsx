import { useState, useEffect, useMemo, useRef } from 'react';
import { toast } from 'sonner';
import ConfirmModal from '@/components/ui/ConfirmModal';
import { 
  Plus, 
  Search, 
  Edit, 
  Trash2, 
  FolderPlus, 
  UtensilsCrossed, 
  X, 
  Image as ImageIcon,
  Layers,
  Power,
  Upload,
  Loader2,
  Link as LinkIcon
} from 'lucide-react';
import AdminLayout from '@/components/admin/AdminLayout';
import { AdminCatalogService } from '@/services/adminCatalog';
import { formatCurrency } from '@/services/adminOrders';
import { resolveImageUrl, resizeImageFile, formatBytes, extractRawBase64 } from '@/utils/imageUtils';

export default function AdminCardapio() {
  const [activeTab, setActiveTab] = useState('produtos'); // 'produtos' | 'categorias'
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  // Filtros
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('ALL');

  // Modais de Edição/Criação
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [isProcessingProductImage, setIsProcessingProductImage] = useState(false);
  const [productImageStats, setProductImageStats] = useState(null);
  const [showManualProductImageInput, setShowManualProductImageInput] = useState(false);
  const productFileInputRef = useRef(null);

  const [productForm, setProductForm] = useState({
    nome: '',
    valor: '',
    codCategoria: 1,
    descricao: '',
    imagem: '',
    estado: 1,
  });

  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState(null);
  const [isProcessingCategoryImage, setIsProcessingCategoryImage] = useState(false);
  const [categoryImageStats, setCategoryImageStats] = useState(null);
  const categoryFileInputRef = useRef(null);

  const [categoryForm, setCategoryForm] = useState({
    nome: '',
    imagem: '',
  });
  const [confirmAction, setConfirmAction] = useState(null); // { type: 'product' | 'category', id }
  const [isDeleting, setIsDeleting] = useState(false);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [prods, cats] = await Promise.all([
        AdminCatalogService.getProducts(),
        AdminCatalogService.getCategories(),
      ]);
      setProducts(prods);
      setCategories(cats);
    } catch (err) {
      console.error('Erro ao carregar cardápio:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    if (!productModalOpen && !categoryModalOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setProductModalOpen(false);
        setCategoryModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [productModalOpen, categoryModalOpen]);

  // Produtos filtrados
  const filteredProducts = useMemo(() => {
    return products.filter((prod) => {
      const matchesSearch =
        (prod.nome && prod.nome.toLowerCase().includes(searchTerm.toLowerCase())) ||
        (prod.descricao && prod.descricao.toLowerCase().includes(searchTerm.toLowerCase()));
      const matchesCat =
        selectedCategory === 'ALL' || String(prod.codCategoria) === String(selectedCategory);
      return matchesSearch && matchesCat;
    });
  }, [products, searchTerm, selectedCategory]);

  // Handlers para Produto
  const handleOpenProductModal = (product = null) => {
    setProductImageStats(null);
    setShowManualProductImageInput(false);
    if (product) {
      setEditingProduct(product);
      setProductForm({
        codigo: product.codigo,
        nome: product.nome || '',
        valor: product.valor || '',
        codCategoria: product.codCategoria || (categories[0]?.codigo ?? 1),
        descricao: product.descricao || '',
        imagem: product.imagem || '',
        estado: product.estado !== undefined ? product.estado : 1,
      });
    } else {
      setEditingProduct(null);
      setProductForm({
        nome: '',
        valor: '',
        codCategoria: categories[0]?.codigo ?? 1,
        descricao: '',
        imagem: '',
        estado: 1,
      });
    }
    setProductModalOpen(true);
  };

  // Handler de seleção e resize de imagem do Produto
  const handleProductImageSelect = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      toast.warning('Por favor selecione um arquivo de imagem válido (JPG, PNG, WebP, etc).');
      return;
    }

    try {
      setIsProcessingProductImage(true);
      const result = await resizeImageFile(file, {
        maxWidth: 800,
        maxHeight: 800,
        quality: 0.82,
      });

      // Salva no formulário como base64 puro (padrão do backend)
      setProductForm((prev) => ({
        ...prev,
        imagem: result.rawBase64,
      }));

      setProductImageStats({
        originalSize: result.originalSize,
        newSize: result.newSize,
        width: result.width,
        height: result.height,
      });
    } catch (err) {
      console.error('Erro ao redimensionar imagem:', err);
      toast.error(`Falha ao processar imagem: ${err.message}`);
    } finally {
      setIsProcessingProductImage(false);
      if (productFileInputRef.current) {
        productFileInputRef.current.value = '';
      }
    }
  };

  const handleRemoveProductImage = () => {
    setProductForm((prev) => ({ ...prev, imagem: '' }));
    setProductImageStats(null);
  };

  const handleSaveProduct = async (e) => {
    e.preventDefault();
    if (!productForm.nome.trim() || !productForm.valor) {
      toast.warning('Por favor informe o nome e o preço do item.');
      return;
    }

    try {
      // Garante formato limpo de Base64 puro para o banco
      let imagemParaSalvar = productForm.imagem ? productForm.imagem.trim() : '';
      if (imagemParaSalvar && !imagemParaSalvar.startsWith('http://') && !imagemParaSalvar.startsWith('https://')) {
        imagemParaSalvar = extractRawBase64(imagemParaSalvar);
      }

      if (editingProduct) {
        await AdminCatalogService.updateProduct({
          ...productForm,
          imagem: imagemParaSalvar,
          codigo: editingProduct.codigo,
        });
      } else {
        await AdminCatalogService.createProduct({
          ...productForm,
          imagem: imagemParaSalvar,
        });
      }
      setProductModalOpen(false);
      loadData();
      toast.success(editingProduct ? 'Produto atualizado!' : 'Produto cadastrado!');
    } catch (err) {
      toast.error(`Erro ao salvar produto: ${err.message}`);
    }
  };

  const handleDeleteProduct = (id) => {
    setConfirmAction({ type: 'product', id });
  };

  const handleToggleProductStatus = async (product) => {
    const nextState = product.estado === 1 ? 0 : 1;
    try {
      await AdminCatalogService.updateProduct({
        ...product,
        estado: nextState,
      });
      setProducts((prev) =>
        prev.map((p) => (p.codigo === product.codigo ? { ...p, estado: nextState } : p))
      );
      toast.success(nextState === 1 ? 'Produto ativado.' : 'Produto pausado.');
    } catch (err) {
      toast.error(`Erro ao alterar status: ${err.message}`);
    }
  };

  // Handlers para Categoria
  const handleOpenCategoryModal = (cat = null) => {
    setCategoryImageStats(null);
    if (cat) {
      setEditingCategory(cat);
      setCategoryForm({ nome: cat.nome || '', imagem: cat.imagem || '' });
    } else {
      setEditingCategory(null);
      setCategoryForm({ nome: '', imagem: '' });
    }
    setCategoryModalOpen(true);
  };

  const handleCategoryImageSelect = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      toast.warning('Por favor selecione um arquivo de imagem válido.');
      return;
    }

    try {
      setIsProcessingCategoryImage(true);
      const result = await resizeImageFile(file, {
        maxWidth: 500,
        maxHeight: 500,
        quality: 0.82,
      });

      setCategoryForm((prev) => ({
        ...prev,
        imagem: result.rawBase64,
      }));

      setCategoryImageStats({
        originalSize: result.originalSize,
        newSize: result.newSize,
        width: result.width,
        height: result.height,
      });
    } catch (err) {
      console.error('Erro ao redimensionar imagem da categoria:', err);
      toast.error(`Falha ao processar imagem: ${err.message}`);
    } finally {
      setIsProcessingCategoryImage(false);
      if (categoryFileInputRef.current) {
        categoryFileInputRef.current.value = '';
      }
    }
  };

  const handleSaveCategory = async (e) => {
    e.preventDefault();
    if (!categoryForm.nome.trim()) {
      toast.warning('Informe o nome da categoria.');
      return;
    }

    try {
      let imagemParaSalvar = categoryForm.imagem ? categoryForm.imagem.trim() : '';
      if (imagemParaSalvar && !imagemParaSalvar.startsWith('http://') && !imagemParaSalvar.startsWith('https://')) {
        imagemParaSalvar = extractRawBase64(imagemParaSalvar);
      }

      if (editingCategory) {
        await AdminCatalogService.updateCategory({
          codigo: editingCategory.codigo,
          nome: categoryForm.nome,
          imagem: imagemParaSalvar,
        });
      } else {
        await AdminCatalogService.createCategory({
          ...categoryForm,
          imagem: imagemParaSalvar,
        });
      }
      setCategoryModalOpen(false);
      loadData();
      toast.success(editingCategory ? 'Categoria atualizada!' : 'Categoria cadastrada!');
    } catch (err) {
      toast.error(`Erro ao salvar categoria: ${err.message}`);
    }
  };

  const handleDeleteCategory = (id) => {
    setConfirmAction({ type: 'category', id });
  };

  const handleConfirmDelete = async () => {
    if (!confirmAction) return;
    setIsDeleting(true);
    try {
      if (confirmAction.type === 'product') {
        await AdminCatalogService.deleteProduct(confirmAction.id);
        toast.success('Item excluído do cardápio.');
      } else {
        await AdminCatalogService.deleteCategory(confirmAction.id);
        toast.success('Categoria excluída.');
      }
      setConfirmAction(null);
      loadData();
    } catch (err) {
      toast.error(
        `Erro ao excluir ${confirmAction.type === 'product' ? 'produto' : 'categoria'}: ${err.message}`
      );
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <AdminLayout onRefresh={loadData} isRefreshing={isLoading}>
      <div className="space-y-5 sm:space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
          <div>
            <h2 className="text-xl sm:text-2xl font-black tracking-tight text-foreground">
              Gestão de Cardápio
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Cadastre, edite e pause itens e categorias do seu delivery
            </p>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            {activeTab === 'produtos' ? (
              <button
                type="button"
                onClick={() => handleOpenProductModal()}
                className="w-full sm:w-auto px-4 py-2.5 sm:py-2 rounded-xl text-xs font-bold bg-primary text-primary-foreground hover:bg-primary/90 flex items-center justify-center gap-1.5 shadow transition-all"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span>Novo Produto</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleOpenCategoryModal()}
                className="w-full sm:w-auto px-4 py-2.5 sm:py-2 rounded-xl text-xs font-bold bg-primary text-primary-foreground hover:bg-primary/90 flex items-center justify-center gap-1.5 shadow transition-all"
              >
                <FolderPlus className="w-4 h-4 shrink-0" />
                <span>Nova Categoria</span>
              </button>
            )}
          </div>
        </div>

        {/* Abas */}
        <div className="flex items-center gap-2 border-b border-border overflow-x-auto hide-scrollbar">
          <button
            type="button"
            onClick={() => setActiveTab('produtos')}
            className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold border-b-2 transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'produtos'
                ? 'border-primary text-primary'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
          >
            <UtensilsCrossed className="w-4 h-4 shrink-0" />
            <span>Produtos ({products.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('categorias')}
            className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold border-b-2 transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'categorias'
                ? 'border-primary text-primary'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
          >
            <Layers className="w-4 h-4 shrink-0" />
            <span>Categorias ({categories.length})</span>
          </button>
        </div>

        {/* Conteúdo Aba: Produtos */}
        {activeTab === 'produtos' && (
          <div className="space-y-4">
            {/* Barra de Filtros */}
            <div className="p-3.5 sm:p-4 rounded-2xl border border-border bg-card shadow-sm flex flex-col md:flex-row gap-3 md:items-center justify-between">
              <div className="relative w-full md:flex-1 md:max-w-md">
                <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <input
                  type="text"
                  placeholder="Buscar produto por nome ou descrição..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full h-10 pl-9 pr-4 rounded-xl border border-border bg-background text-xs focus:outline-none focus:ring-2 focus:ring-primary/30"
                />
              </div>

              <div className="w-full md:w-56">
                <select
                  value={selectedCategory}
                  onChange={(e) => setSelectedCategory(e.target.value)}
                  aria-label="Filtrar por categoria"
                  className="w-full h-10 px-3 rounded-xl border border-border bg-background text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-primary/30"
                >
                  <option value="ALL">Todas as Categorias</option>
                  {categories.map((c) => (
                    <option key={c.codigo} value={c.codigo}>
                      {c.nome}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Grid de Produtos */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {isLoading ? (
                <div className="col-span-full py-12 text-center text-xs text-muted-foreground animate-pulse">
                  Carregando produtos do cardápio...
                </div>
              ) : filteredProducts.length === 0 ? (
                <div className="col-span-full py-12 text-center text-xs text-muted-foreground italic border border-dashed border-border rounded-2xl">
                  Nenhum produto encontrado.
                </div>
              ) : (
                filteredProducts.map((p) => {
                  const catNome = categories.find((c) => c.codigo === p.codCategoria)?.nome || 'Geral';
                  const isAtivo = p.estado === 1;
                  const imgSrc = resolveImageUrl(p.imagem);

                  return (
                    <div
                      key={p.codigo}
                      className="rounded-2xl border border-border bg-card shadow-sm hover:shadow-md transition-all overflow-hidden flex flex-col justify-between min-w-0"
                    >
                      {/* Topo do Card com Imagem e Status */}
                      <div className="min-w-0">
                        <div className="h-40 w-full bg-muted/40 relative overflow-hidden flex items-center justify-center">
                          {imgSrc ? (
                            <img
                              src={imgSrc}
                              alt={p.nome}
                              className="w-full h-full object-cover"
                              onError={(e) => {
                                e.currentTarget.style.display = 'none';
                              }}
                            />
                          ) : (
                            <div className="w-full h-full flex flex-col items-center justify-center bg-muted/30 text-muted-foreground/40 gap-1.5">
                              <UtensilsCrossed className="w-8 h-8" />
                              <span className="text-[10px] font-semibold">Sem foto</span>
                            </div>
                          )}
                          <span
                            className={`absolute top-2.5 right-2.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold border backdrop-blur-md ${
                              isAtivo
                                ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
                                : 'bg-rose-500/20 text-rose-700 dark:text-rose-300 border-rose-500/30'
                            }`}
                          >
                            {isAtivo ? 'Disponível' : 'Pausado'}
                          </span>
                        </div>

                        <div className="p-4 space-y-1.5 min-w-0">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-primary block truncate">
                            {catNome}
                          </span>
                          <h4 className="font-extrabold text-sm text-foreground leading-snug line-clamp-2">
                            {p.nome}
                          </h4>
                          {p.descricao && (
                            <p className="text-xs text-muted-foreground line-clamp-2 leading-relaxed">
                              {p.descricao}
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Rodapé com Preço e Ações */}
                      <div className="px-4 pb-4 pt-3 border-t border-border/50 flex items-center justify-between gap-2">
                        <span className="font-black text-base text-primary tabular-nums truncate">
                          {formatCurrency(p.valor)}
                        </span>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleToggleProductStatus(p)}
                            title={isAtivo ? 'Pausar item no delivery' : 'Reativar item'}
                            aria-label={isAtivo ? `Pausar ${p.nome}` : `Reativar ${p.nome}`}
                            className={`h-8 w-8 inline-flex items-center justify-center rounded-lg border text-xs transition-colors ${
                              isAtivo
                                ? 'border-border hover:bg-rose-500/10 hover:text-rose-500 text-muted-foreground'
                                : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-500'
                            }`}
                          >
                            <Power className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenProductModal(p)}
                            title="Editar Produto"
                            aria-label={`Editar ${p.nome}`}
                            className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-border hover:bg-muted text-muted-foreground transition-colors"
                          >
                            <Edit className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteProduct(p.codigo)}
                            title="Excluir Produto"
                            aria-label={`Excluir ${p.nome}`}
                            className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-border hover:bg-rose-500/10 hover:text-rose-500 hover:border-rose-500/30 text-muted-foreground transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* Conteúdo Aba: Categorias */}
        {activeTab === 'categorias' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {categories.map((c) => {
              const count = products.filter((p) => p.codCategoria === c.codigo).length;
              const catImg = resolveImageUrl(c.imagem);

              return (
                <div
                  key={c.codigo}
                  className="p-4 rounded-2xl border border-border bg-card shadow-sm flex items-center justify-between gap-3 min-w-0"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className="w-12 h-12 rounded-xl bg-primary/10 text-primary flex items-center justify-center font-bold overflow-hidden border border-border shrink-0">
                      {catImg ? (
                        <img src={catImg} alt={c.nome} className="w-full h-full object-cover" />
                      ) : (
                        <Layers className="w-5 h-5" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <h4 className="font-bold text-sm text-foreground truncate">{c.nome}</h4>
                      <p className="text-xs text-muted-foreground truncate">{count} produto(s) vinculado(s)</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleOpenCategoryModal(c)}
                      title="Editar Categoria"
                      aria-label={`Editar categoria ${c.nome}`}
                      className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-border hover:bg-muted text-muted-foreground transition-colors"
                    >
                      <Edit className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteCategory(c.codigo)}
                      title="Excluir Categoria"
                      aria-label={`Excluir categoria ${c.nome}`}
                      className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-border hover:bg-rose-500/10 hover:text-rose-500 transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Modal de Criação / Edição de Produto */}
      {productModalOpen && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setProductModalOpen(false);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 sm:p-4 backdrop-blur-sm"
        >
          <div className="bg-card text-card-foreground border border-border rounded-2xl shadow-2xl max-w-lg w-full max-h-[92vh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-4 sm:px-5 py-4 border-b border-border bg-muted/20 shrink-0">
              <h3 className="font-bold text-base flex items-center gap-2">
                <UtensilsCrossed className="w-4 h-4 text-primary shrink-0" />
                <span>{editingProduct ? 'Editar Produto' : 'Novo Produto'}</span>
              </h3>
              <button
                type="button"
                onClick={() => setProductModalOpen(false)}
                aria-label="Fechar modal de produto"
                className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-muted-foreground hover:bg-muted transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="flex flex-col flex-1 min-h-0">
              <div className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1">
                <div className="space-y-1">
                  <label className="text-xs font-bold uppercase text-muted-foreground">Nome do Produto</label>
                  <input
                    type="text"
                    required
                    value={productForm.nome}
                    onChange={(e) => setProductForm({ ...productForm, nome: e.target.value })}
                    placeholder="Ex: Bolo de Pote Ninho com Nutella"
                    className="w-full h-10 px-3 rounded-xl border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-bold uppercase text-muted-foreground">Preço (R$)</label>
                    <input
                      type="number"
                      step="0.01"
                      required
                      value={productForm.valor}
                      onChange={(e) => setProductForm({ ...productForm, valor: e.target.value })}
                      placeholder="15.00"
                      className="w-full h-10 px-3 rounded-xl border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-xs font-bold uppercase text-muted-foreground">Categoria</label>
                    <select
                      value={productForm.codCategoria}
                      onChange={(e) => setProductForm({ ...productForm, codCategoria: Number(e.target.value) })}
                      className="w-full h-10 px-3 rounded-xl border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                    >
                      {categories.map((c) => (
                        <option key={c.codigo} value={c.codigo}>
                          {c.nome}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold uppercase text-muted-foreground">Descrição</label>
                  <textarea
                    rows={2}
                    value={productForm.descricao}
                    onChange={(e) => setProductForm({ ...productForm, descricao: e.target.value })}
                    placeholder="Ingredientes e detalhes do produto..."
                    className="w-full px-3 py-2 rounded-xl border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                  />
                </div>

                {/* SELEÇÃO E PREVIEW DA IMAGEM DO PRODUTO */}
                <div className="space-y-2 pt-2 border-t border-border/50">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-xs font-bold uppercase text-muted-foreground flex items-center gap-1.5">
                      <ImageIcon className="w-3.5 h-3.5 text-primary shrink-0" />
                      <span>Imagem do Produto</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowManualProductImageInput(!showManualProductImageInput)}
                      className="text-[11px] text-muted-foreground hover:text-primary flex items-center gap-1 transition-colors"
                    >
                      <LinkIcon className="w-3 h-3 shrink-0" />
                      <span>{showManualProductImageInput ? 'Ocultar URL/Base64 manual' : 'Inserir URL/Base64 manual'}</span>
                    </button>
                  </div>

                  {/* Input Invisível para upload de arquivo */}
                  <input
                    ref={productFileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleProductImageSelect}
                    className="hidden"
                  />

                  {/* Área de Preview / Upload */}
                  <div className="rounded-2xl border-2 border-dashed border-border bg-muted/20 p-3.5 sm:p-4 transition-all">
                    {isProcessingProductImage ? (
                      <div className="py-8 flex flex-col items-center justify-center gap-2 text-primary animate-pulse">
                        <Loader2 className="w-7 h-7 animate-spin" />
                        <span className="text-xs font-bold text-center">Redimensionando e otimizando imagem...</span>
                      </div>
                    ) : productForm.imagem ? (
                      <div className="space-y-3">
                        <div className="flex flex-col sm:flex-row items-center gap-4">
                          {/* Imagem Preview */}
                          <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-xl border border-border overflow-hidden bg-background flex-shrink-0 shadow-sm relative group">
                            <img
                              src={resolveImageUrl(productForm.imagem)}
                              alt="Preview"
                              className="w-full h-full object-cover"
                            />
                          </div>

                          {/* Detalhes da imagem otimizada */}
                          <div className="flex-1 min-w-0 space-y-1.5 text-center sm:text-left">
                            <div className="flex flex-wrap items-center gap-1.5 justify-center sm:justify-start">
                              <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                                ✓ Base64 Pronto p/ Banco
                              </span>
                              {productImageStats && (
                                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-primary/10 text-primary border border-primary/20">
                                  {productImageStats.width}x{productImageStats.height}px
                                </span>
                              )}
                            </div>

                            <p className="text-xs text-muted-foreground break-words">
                              {productImageStats ? (
                                <>
                                  Reduzido de <strong className="text-foreground">{formatBytes(productImageStats.originalSize)}</strong> para <strong className="text-emerald-600 dark:text-emerald-400">{formatBytes(productImageStats.newSize)}</strong> ({Math.round((1 - productImageStats.newSize / productImageStats.originalSize) * 100)}% mais leve)
                                </>
                              ) : (
                                <>Tamanho estimado no banco: <strong className="text-foreground">{formatBytes(productForm.imagem.length * 0.75)}</strong></>
                              )}
                            </p>

                            {/* Botões de Ação na Imagem */}
                            <div className="flex flex-wrap items-center gap-2 pt-1 justify-center sm:justify-start">
                              <button
                                type="button"
                                onClick={() => productFileInputRef.current?.click()}
                                className="h-8 px-3 rounded-lg text-xs font-bold border border-border bg-background hover:bg-muted text-foreground flex items-center gap-1.5 shadow-sm"
                              >
                                <Upload className="w-3.5 h-3.5 text-primary" />
                                <span>Trocar Foto</span>
                              </button>
                              <button
                                type="button"
                                onClick={handleRemoveProductImage}
                                className="h-8 px-3 rounded-lg text-xs font-bold border border-rose-500/20 bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 flex items-center gap-1.5"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Remover</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    ) : (
                      /* Dropzone / Botão de Selecionar Imagem */
                      <div className="py-5 sm:py-6 flex flex-col items-center justify-center text-center space-y-3">
                        <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center">
                          <Upload className="w-6 h-6" />
                        </div>
                        <div className="space-y-0.5">
                          <p className="text-xs font-bold text-foreground">
                            Selecione uma foto do seu computador ou celular
                          </p>
                          <p className="text-[11px] text-muted-foreground max-w-xs">
                            O app faz o <strong>resize automático para até 800x800px</strong> em JPEG leve antes de salvar no banco.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => productFileInputRef.current?.click()}
                          className="h-9 px-4 rounded-xl text-xs font-bold bg-primary text-primary-foreground hover:bg-primary/90 flex items-center gap-2 shadow transition-all"
                        >
                          <Upload className="w-4 h-4" />
                          <span>Buscar Imagem...</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Campo manual de texto/URL */}
                  {showManualProductImageInput && (
                    <div className="space-y-1 pt-1 animate-in fade-in duration-200">
                      <label className="text-[10px] font-bold uppercase text-muted-foreground">
                        Texto Base64 ou URL Externa
                      </label>
                      <input
                        type="text"
                        value={productForm.imagem}
                        onChange={(e) => {
                          setProductForm({ ...productForm, imagem: e.target.value });
                          setProductImageStats(null);
                        }}
                        placeholder="Cole aqui o link ou Base64..."
                        className="w-full h-10 px-3 rounded-xl border border-border bg-background text-xs font-mono focus:outline-none focus:ring-2 focus:ring-primary/30"
                      />
                    </div>
                  )}
                </div>
              </div>

              <div className="p-4 border-t border-border bg-card flex flex-col-reverse sm:flex-row sm:justify-end gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setProductModalOpen(false)}
                  className="h-10 px-4 text-xs font-semibold rounded-xl border border-border hover:bg-muted w-full sm:w-auto"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isProcessingProductImage}
                  className="h-10 px-4 text-xs font-bold rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 shadow disabled:opacity-50 w-full sm:w-auto"
                >
                  Salvar Produto
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal de Categoria */}
      {categoryModalOpen && (
        <div
          onClick={(e) => {
            if (e.target === e.currentTarget) setCategoryModalOpen(false);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3 sm:p-4 backdrop-blur-sm"
        >
          <div className="bg-card text-card-foreground border border-border rounded-2xl shadow-2xl max-w-sm w-full max-h-[90vh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between p-4 border-b border-border bg-muted/20 shrink-0">
              <h3 className="font-bold text-sm flex items-center gap-2">
                <Layers className="w-4 h-4 text-primary shrink-0" />
                <span>{editingCategory ? 'Editar Categoria' : 'Nova Categoria'}</span>
              </h3>
              <button
                type="button"
                onClick={() => setCategoryModalOpen(false)}
                aria-label="Fechar modal de categoria"
                className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-muted-foreground hover:bg-muted transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveCategory} className="flex flex-col flex-1 min-h-0">
              <div className="p-4 space-y-3 overflow-y-auto flex-1">
                <div className="space-y-1">
                  <label className="text-xs font-bold uppercase text-muted-foreground">Nome da Categoria</label>
                  <input
                    type="text"
                    required
                    value={categoryForm.nome}
                    onChange={(e) => setCategoryForm({ ...categoryForm, nome: e.target.value })}
                    placeholder="Ex: Tortas & Bolos"
                    className="w-full h-10 px-3 rounded-xl border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                  />
                </div>

                {/* Imagem da Categoria com Upload e Preview */}
                <div className="space-y-2 pt-1 border-t border-border/50">
                  <label className="text-xs font-bold uppercase text-muted-foreground flex items-center gap-1.5">
                    <ImageIcon className="w-3.5 h-3.5 text-primary shrink-0" />
                    <span>Imagem da Categoria (Opcional)</span>
                  </label>

                  <input
                    ref={categoryFileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleCategoryImageSelect}
                    className="hidden"
                  />

                  <div className="p-3 rounded-xl border border-border bg-muted/20 flex items-center gap-3">
                    <div className="w-14 h-14 rounded-lg border border-border bg-background overflow-hidden flex items-center justify-center flex-shrink-0">
                      {categoryForm.imagem ? (
                        <img
                          src={resolveImageUrl(categoryForm.imagem)}
                          alt="Categoria"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Layers className="w-6 h-6 text-muted-foreground/40" />
                      )}
                    </div>

                    <div className="flex-1 min-w-0 space-y-1">
                      {categoryForm.imagem ? (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => categoryFileInputRef.current?.click()}
                            className="h-8 px-2.5 text-[11px] font-bold border border-border rounded-lg hover:bg-muted"
                          >
                            Trocar
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setCategoryForm({ ...categoryForm, imagem: '' });
                              setCategoryImageStats(null);
                            }}
                            className="h-8 px-2.5 text-[11px] font-bold text-rose-500 rounded-lg hover:bg-rose-500/10"
                          >
                            Remover
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => categoryFileInputRef.current?.click()}
                          className="h-9 px-3 text-xs font-bold bg-primary text-primary-foreground hover:bg-primary/90 rounded-xl flex items-center gap-1.5"
                        >
                          <Upload className="w-3.5 h-3.5" />
                          <span>Buscar Foto...</span>
                        </button>
                      )}
                      {categoryImageStats && (
                        <p className="text-[10px] text-muted-foreground">
                          {categoryImageStats.width}x{categoryImageStats.height}px ({formatBytes(categoryImageStats.newSize)})
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              <div className="p-4 border-t border-border bg-card flex flex-col-reverse sm:flex-row sm:justify-end gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setCategoryModalOpen(false)}
                  className="h-10 px-4 text-xs font-semibold rounded-xl border border-border hover:bg-muted w-full sm:w-auto"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isProcessingCategoryImage}
                  className="h-10 px-4 text-xs font-bold rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50 w-full sm:w-auto"
                >
                  Salvar Categoria
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={Boolean(confirmAction)}
        title={
          confirmAction?.type === 'product'
            ? 'Excluir item do cardápio'
            : 'Excluir categoria'
        }
        description={
          confirmAction?.type === 'product'
            ? 'Tem certeza que deseja excluir este item do cardápio? Esta ação não poderá ser desfeita.'
            : 'Tem certeza que deseja excluir esta categoria? Esta ação não poderá ser desfeita.'
        }
        confirmText="Excluir"
        variant="danger"
        isLoading={isDeleting}
        onCancel={() => setConfirmAction(null)}
        onConfirm={handleConfirmDelete}
      />
    </AdminLayout>
  );
}
