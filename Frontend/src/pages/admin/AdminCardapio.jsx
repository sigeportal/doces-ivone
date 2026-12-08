import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  Plus, 
  Search, 
  Edit, 
  Trash2, 
  FolderPlus, 
  UtensilsCrossed, 
  Check, 
  X, 
  Image as ImageIcon,
  DollarSign,
  Layers,
  Power,
  Upload,
  Loader2,
  Sparkles,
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
      alert('Por favor selecione um arquivo de imagem válido (JPG, PNG, WebP, etc).');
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
      alert(`Falha ao processar imagem: ${err.message}`);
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
      alert('Por favor informe o nome e o preço do item.');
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
    } catch (err) {
      alert(`Erro ao salvar produto: ${err.message}`);
    }
  };

  const handleDeleteProduct = async (id) => {
    if (!window.confirm('Tem certeza que deseja excluir este item do cardápio?')) return;
    try {
      await AdminCatalogService.deleteProduct(id);
      loadData();
    } catch (err) {
      alert(`Erro ao excluir produto: ${err.message}`);
    }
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
    } catch (err) {
      alert(`Erro ao alterar status: ${err.message}`);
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
      alert('Por favor selecione um arquivo de imagem válido.');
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
      alert(`Falha ao processar imagem: ${err.message}`);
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
      alert('Informe o nome da categoria.');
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
    } catch (err) {
      alert(`Erro ao salvar categoria: ${err.message}`);
    }
  };

  const handleDeleteCategory = async (id) => {
    if (!window.confirm('Tem certeza que deseja excluir esta categoria?')) return;
    try {
      await AdminCatalogService.deleteCategory(id);
      loadData();
    } catch (err) {
      alert(`Erro ao excluir categoria: ${err.message}`);
    }
  };

  return (
    <AdminLayout onRefresh={loadData} isRefreshing={isLoading}>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-2xl font-black tracking-tight text-foreground">
              Gestão de Cardápio
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Cadastre, edite e pause itens e categorias do seu delivery
            </p>
          </div>

          <div className="flex items-center gap-2">
            {activeTab === 'produtos' ? (
              <button
                onClick={() => handleOpenProductModal()}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-primary text-primary-foreground hover:bg-primary/90 flex items-center gap-1.5 shadow transition-all"
              >
                <Plus className="w-4 h-4" />
                <span>Novo Produto</span>
              </button>
            ) : (
              <button
                onClick={() => handleOpenCategoryModal()}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-primary text-primary-foreground hover:bg-primary/90 flex items-center gap-1.5 shadow transition-all"
              >
                <FolderPlus className="w-4 h-4" />
                <span>Nova Categoria</span>
              </button>
            )}
          </div>
        </div>

        {/* Abas */}
        <div className="flex items-center gap-2 border-b border-border">
          <button
            onClick={() => setActiveTab('produtos')}
            className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold border-b-2 transition-colors ${
              activeTab === 'produtos'
                ? 'border-primary text-primary'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
          >
            <UtensilsCrossed className="w-4 h-4" />
            <span>Produtos ({products.length})</span>
          </button>
          <button
            onClick={() => setActiveTab('categorias')}
            className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold border-b-2 transition-colors ${
              activeTab === 'categorias'
                ? 'border-primary text-primary'
                : 'border-transparent text-muted-foreground hover:text-foreground'
            }`}
          >
            <Layers className="w-4 h-4" />
            <span>Categorias ({categories.length})</span>
          </button>
        </div>

        {/* Conteúdo Aba: Produtos */}
        {activeTab === 'produtos' && (
          <div className="space-y-4">
            {/* Barra de Filtros */}
            <div className="p-4 rounded-2xl border border-border bg-card shadow-sm flex flex-col md:flex-row gap-3 items-center justify-between">
              <div className="relative w-full md:w-80">
                <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <input
                  type="text"
                  placeholder="Buscar produto por nome ou descrição..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 rounded-xl border border-border bg-background text-xs focus:outline-none focus:ring-2 focus:ring-primary/30"
                />
              </div>

              <div className="w-full md:w-auto">
                <select
                  value={selectedCategory}
                  onChange={(e) => setSelectedCategory(e.target.value)}
                  className="w-full md:w-auto px-3 py-2 rounded-xl border border-border bg-background text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-primary/30"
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
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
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
                      className="rounded-2xl border border-border bg-card shadow-sm hover:shadow-md transition-all overflow-hidden flex flex-col justify-between"
                    >
                      {/* Topo do Card com Imagem e Status */}
                      <div>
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
                            className={`absolute top-2.5 right-2.5 px-2 py-0.5 rounded-full text-[10px] font-bold border backdrop-blur-md ${
                              isAtivo
                                ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
                                : 'bg-rose-500/20 text-rose-600 dark:text-rose-400 border-rose-500/30'
                            }`}
                          >
                            {isAtivo ? 'Disponível' : 'Pausado'}
                          </span>
                        </div>

                        <div className="p-4 space-y-1.5">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-primary">
                            {catNome}
                          </span>
                          <h4 className="font-extrabold text-sm text-foreground leading-snug">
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
                      <div className="p-4 pt-0 border-t border-border/50 mt-2 flex items-center justify-between">
                        <span className="font-black text-base text-primary">
                          {formatCurrency(p.valor)}
                        </span>

                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => handleToggleProductStatus(p)}
                            title={isAtivo ? 'Pausar item no delivery' : 'Reativar item'}
                            className={`p-1.5 rounded-lg border text-xs transition-colors ${
                              isAtivo
                                ? 'border-border hover:bg-rose-500/10 hover:text-rose-500 text-muted-foreground'
                                : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-500'
                            }`}
                          >
                            <Power className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleOpenProductModal(p)}
                            title="Editar Produto"
                            className="p-1.5 rounded-lg border border-border hover:bg-muted text-muted-foreground transition-colors"
                          >
                            <Edit className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleDeleteProduct(p.codigo)}
                            title="Excluir Produto"
                            className="p-1.5 rounded-lg border border-border hover:bg-rose-500/10 hover:text-rose-500 hover:border-rose-500/30 text-muted-foreground transition-colors"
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
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {categories.map((c) => {
              const count = products.filter((p) => p.codCategoria === c.codigo).length;
              const catImg = resolveImageUrl(c.imagem);

              return (
                <div
                  key={c.codigo}
                  className="p-4 rounded-2xl border border-border bg-card shadow-sm flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-xl bg-primary/10 text-primary flex items-center justify-center font-bold overflow-hidden border border-border">
                      {catImg ? (
                        <img src={catImg} alt={c.nome} className="w-full h-full object-cover" />
                      ) : (
                        <Layers className="w-5 h-5" />
                      )}
                    </div>
                    <div>
                      <h4 className="font-bold text-sm text-foreground">{c.nome}</h4>
                      <p className="text-xs text-muted-foreground">{count} produtos vinculados</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => handleOpenCategoryModal(c)}
                      className="p-1.5 rounded-lg border border-border hover:bg-muted text-muted-foreground"
                    >
                      <Edit className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => handleDeleteCategory(c.codigo)}
                      className="p-1.5 rounded-lg border border-border hover:bg-rose-500/10 hover:text-rose-500"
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm overflow-y-auto">
          <div className="bg-card text-card-foreground border border-border rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden my-6">
            <div className="flex items-center justify-between p-5 border-b border-border bg-muted/20">
              <h3 className="font-bold text-base flex items-center gap-2">
                <UtensilsCrossed className="w-4 h-4 text-primary" />
                {editingProduct ? 'Editar Produto' : 'Novo Produto'}
              </h3>
              <button
                onClick={() => setProductModalOpen(false)}
                className="p-1 rounded-lg text-muted-foreground hover:bg-muted"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="p-5 space-y-4 max-h-[80vh] overflow-y-auto">
              <div className="space-y-1">
                <label className="text-xs font-bold uppercase text-muted-foreground">Nome do Produto</label>
                <input
                  type="text"
                  required
                  value={productForm.nome}
                  onChange={(e) => setProductForm({ ...productForm, nome: e.target.value })}
                  placeholder="Ex: Bolo de Pote Ninho com Nutella"
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-xs font-bold uppercase text-muted-foreground">Preço (R$)</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={productForm.valor}
                    onChange={(e) => setProductForm({ ...productForm, valor: e.target.value })}
                    placeholder="15.00"
                    className="w-full px-3 py-2 rounded-xl border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold uppercase text-muted-foreground">Categoria</label>
                  <select
                    value={productForm.codCategoria}
                    onChange={(e) => setProductForm({ ...productForm, codCategoria: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-xl border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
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
              <div className="space-y-2 pt-1 border-t border-border/50">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold uppercase text-muted-foreground flex items-center gap-1.5">
                    <ImageIcon className="w-3.5 h-3.5 text-primary" />
                    Imagem do Produto
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowManualProductImageInput(!showManualProductImageInput)}
                    className="text-[11px] text-muted-foreground hover:text-primary flex items-center gap-1 transition-colors"
                  >
                    <LinkIcon className="w-3 h-3" />
                    {showManualProductImageInput ? 'Ocultar URL/Base64 manual' : 'Inserir URL/Base64 manual'}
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
                <div className="rounded-2xl border-2 border-dashed border-border bg-muted/20 p-4 transition-all">
                  {isProcessingProductImage ? (
                    <div className="py-8 flex flex-col items-center justify-center gap-2 text-primary animate-pulse">
                      <Loader2 className="w-7 h-7 animate-spin" />
                      <span className="text-xs font-bold">Redimensionando e otimizando imagem...</span>
                    </div>
                  ) : productForm.imagem ? (
                    <div className="space-y-3">
                      <div className="flex flex-col sm:flex-row items-center gap-4">
                        {/* Imagem Preview */}
                        <div className="w-28 h-28 rounded-xl border border-border overflow-hidden bg-background flex-shrink-0 shadow-sm relative group">
                          <img
                            src={resolveImageUrl(productForm.imagem)}
                            alt="Preview"
                            className="w-full h-full object-cover"
                          />
                        </div>

                        {/* Detalhes da imagem otimizada */}
                        <div className="flex-1 space-y-1.5 text-center sm:text-left">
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

                          <p className="text-xs text-muted-foreground">
                            {productImageStats ? (
                              <>
                                Reduzido de <strong className="text-foreground">{formatBytes(productImageStats.originalSize)}</strong> para <strong className="text-emerald-600 dark:text-emerald-400">{formatBytes(productImageStats.newSize)}</strong> ({Math.round((1 - productImageStats.newSize / productImageStats.originalSize) * 100)}% mais leve)
                              </>
                            ) : (
                              <>Tamanho estimado no banco: <strong className="text-foreground">{formatBytes(productForm.imagem.length * 0.75)}</strong></>
                            )}
                          </p>

                          {/* Botões de Ação na Imagem */}
                          <div className="flex items-center gap-2 pt-1 justify-center sm:justify-start">
                            <button
                              type="button"
                              onClick={() => productFileInputRef.current?.click()}
                              className="px-3 py-1.5 rounded-lg text-xs font-bold border border-border bg-background hover:bg-muted text-foreground flex items-center gap-1.5 shadow-sm"
                            >
                              <Upload className="w-3.5 h-3.5 text-primary" />
                              <span>Trocar Foto</span>
                            </button>
                            <button
                              type="button"
                              onClick={handleRemoveProductImage}
                              className="px-3 py-1.5 rounded-lg text-xs font-bold border border-rose-500/20 bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 flex items-center gap-1.5"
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
                    <div className="py-6 flex flex-col items-center justify-center text-center space-y-3">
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
                        className="px-4 py-2 rounded-xl text-xs font-bold bg-primary text-primary-foreground hover:bg-primary/90 flex items-center gap-2 shadow transition-all"
                      >
                        <Upload className="w-4 h-4" />
                        <span>Buscar Imagem...</span>
                      </button>
                    </div>
                  )}
                </div>

                {/* Campo manual de texto/URL (caso o usuário queira colar link ou inspecionar) */}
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
                      className="w-full px-3 py-2 rounded-xl border border-border bg-background text-xs font-mono focus:outline-none focus:ring-2 focus:ring-primary/30"
                    />
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-border">
                <button
                  type="button"
                  onClick={() => setProductModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold rounded-xl border border-border hover:bg-muted"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isProcessingProductImage}
                  className="px-4 py-2 text-xs font-bold rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 shadow disabled:opacity-50"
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm overflow-y-auto">
          <div className="bg-card text-card-foreground border border-border rounded-2xl shadow-2xl max-w-sm w-full overflow-hidden my-6">
            <div className="flex items-center justify-between p-4 border-b border-border bg-muted/20">
              <h3 className="font-bold text-sm flex items-center gap-2">
                <Layers className="w-4 h-4 text-primary" />
                {editingCategory ? 'Editar Categoria' : 'Nova Categoria'}
              </h3>
              <button
                onClick={() => setCategoryModalOpen(false)}
                className="p-1 rounded-lg text-muted-foreground hover:bg-muted"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveCategory} className="p-4 space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-bold uppercase text-muted-foreground">Nome da Categoria</label>
                <input
                  type="text"
                  required
                  value={categoryForm.nome}
                  onChange={(e) => setCategoryForm({ ...categoryForm, nome: e.target.value })}
                  placeholder="Ex: Tortas & Bolos"
                  className="w-full px-3 py-2 rounded-xl border border-border bg-background text-sm focus:outline-none focus:ring-2 focus:ring-primary/30"
                />
              </div>

              {/* Imagem da Categoria com Upload e Preview */}
              <div className="space-y-2 pt-1 border-t border-border/50">
                <label className="text-xs font-bold uppercase text-muted-foreground flex items-center gap-1.5">
                  <ImageIcon className="w-3.5 h-3.5 text-primary" />
                  Imagem da Categoria (Opcional)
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

                  <div className="flex-1 space-y-1">
                    {categoryForm.imagem ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => categoryFileInputRef.current?.click()}
                          className="px-2 py-1 text-[11px] font-bold border border-border rounded-lg hover:bg-muted"
                        >
                          Trocar
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setCategoryForm({ ...categoryForm, imagem: '' });
                            setCategoryImageStats(null);
                          }}
                          className="px-2 py-1 text-[11px] font-bold text-rose-500 rounded-lg hover:bg-rose-500/10"
                        >
                          Remover
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => categoryFileInputRef.current?.click()}
                        className="px-3 py-1.5 text-xs font-bold bg-primary text-primary-foreground hover:bg-primary/90 rounded-xl flex items-center gap-1.5"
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

              <div className="flex justify-end gap-2 pt-2 border-t border-border">
                <button
                  type="button"
                  onClick={() => setCategoryModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold rounded-xl border border-border hover:bg-muted"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isProcessingCategoryImage}
                  className="px-4 py-2 text-xs font-bold rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
                >
                  Salvar Categoria
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
