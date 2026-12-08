import React, { useState, useEffect, useCallback, useRef } from "react";
import { Link } from "react-router-dom";
import { Clock, ShoppingBag, Sparkles, Plus, ZoomIn } from "lucide-react";
import { ProductService, WorkingHoursService, transformAPIProduct } from "@/components/api/services";
import { createPageUrl } from "@/utils";
import { useTheme } from "@/hooks/useTheme";
import ProductCard from "../components/menu/ProductCard";
import CategoryFilter from "../components/menu/CategoryFilter";
import SearchBar from "../components/menu/SearchBar";
import CartSummary from "../components/menu/CartSummary";
import ProductCardSkeleton from "../components/menu/ProductCardSkeleton";
import ProductImageModal from "../components/menu/ProductImageModal";
import { resolveImageUrl } from "@/utils/imageUtils";

function isDentroDoHorario(horarios) {
  if (!horarios || horarios.length === 0) return false;

  const agora = new Date();
  const horarioDoDia = horarios.find((h) => h.codigo === agora.getDay() + 1);

  if (!horarioDoDia || !horarioDoDia.funciona) return false;

  const horaCuiaba = parseInt(
    agora.toLocaleString("pt-BR", { hour: "2-digit", hour12: false, timeZone: "America/Cuiaba" }),
    10
  );
  const minutosCuiaba = parseInt(
    agora.toLocaleString("pt-BR", { minute: "2-digit", hour12: false, timeZone: "America/Cuiaba" }),
    10
  );

  const [horaInicio, minutoInicio] = horarioDoDia.inicio.split(":").map(Number);
  const [horaFim, minutoFim] = horarioDoDia.fim.split(":").map(Number);

  const horaAtualEmMinutos = horaCuiaba * 60 + minutosCuiaba;
  const inicioEmMinutos = horaInicio * 60 + minutoInicio;
  const fimEmMinutos = horaFim * 60 + minutoFim;

  return horaAtualEmMinutos >= inicioEmMinutos && horaAtualEmMinutos < fimEmMinutos;
}

function formatTitleCase(text = "") {
  if (!text) return "";
  return text
    .toLowerCase()
    .replace(/(?:^|\s|\S*'|-)\S/g, (char) => char.toUpperCase());
}

export default function Menu() {
  const { currentLogo, isDark } = useTheme();
  const [products, setProducts] = useState([]);
  const [filteredProducts, setFilteredProducts] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState("todos");
  const [searchTerm, setSearchTerm] = useState("");
  const [debouncedSearchTerm, setDebouncedSearchTerm] = useState("");
  const [cart, setCart] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  // Estados para paginação
  const [currentPage, setCurrentPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const ITEMS_PER_PAGE = 10;

  // Ref para o observer do infinite scroll e seção do cardápio
  const observerTarget = useRef(null);
  const cardapioRef = useRef(null);

  const [horarios, setHorarios] = useState([]);
  const [horariosLoaded, setHorariosLoaded] = useState(false);
  const [dentroDoHorario, setDentroDoHorario] = useState(true);
  const [isMobileCartOpen, setIsMobileCartOpen] = useState(false);
  const [showFeaturedImageModal, setShowFeaturedImageModal] = useState(false);

  // Notificações rápidas ao adicionar/remover itens
  const [notification, setNotification] = useState({ message: "", visible: false, type: "success" });

  // Track disabled weight options globally: { [productId]: [optionId, ...] }
  const [disabledWeightOptions, setDisabledWeightOptions] = useState({});

  const disableOptionsForProduct = (productId, optionIds) => {
    setDisabledWeightOptions((prev) => {
      const prevSet = new Set(prev[productId] || []);
      optionIds.forEach((id) => prevSet.add(id));
      return { ...prev, [productId]: Array.from(prevSet) };
    });
  };

  const enableOptionsForProduct = (productId, optionIds) => {
    setDisabledWeightOptions((prev) => {
      const existing = new Set(prev[productId] || []);
      optionIds.forEach((id) => existing.delete(id));
      const next = { ...prev };
      if (existing.size === 0) delete next[productId];
      else next[productId] = Array.from(existing);
      return next;
    });
  };

  const scrollToCardapio = () => {
    cardapioRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const loadProducts = async (page = 1, append = false) => {
    try {
      if (!append) {
        setLoading(true);
      } else {
        setLoadingMore(true);
      }

      const dataHorarios = await WorkingHoursService.list();
      setHorarios(dataHorarios || []);
      const abertoAgora = isDentroDoHorario(dataHorarios);
      setDentroDoHorario(abertoAgora);
      setHorariosLoaded(true);

      const filters = {
        available: true,
        limit: ITEMS_PER_PAGE,
        page: page,
      };

      if (selectedCategory !== "todos") {
        filters.category = selectedCategory;
      }

      if (debouncedSearchTerm) {
        filters.search = debouncedSearchTerm;
      }

      const data = await ProductService.list(filters);

      let transformedProducts = Array.isArray(data)
        ? data.map(transformAPIProduct)
        : data.products?.map(transformAPIProduct) || [];

      // Se estiver fora do horário de funcionamento, marca todos os produtos como indisponíveis
      if (!abertoAgora) {
        transformedProducts = transformedProducts.map((p) => ({
          ...p,
          available: 0,
        }));
      }

      if (transformedProducts.length < ITEMS_PER_PAGE) {
        setHasMore(false);
      }

      if (append) {
        setProducts((prev) => [...prev, ...transformedProducts]);
      } else {
        setProducts(transformedProducts);
      }

      setLoading(false);
      setLoadingMore(false);
    } catch (error) {
      console.error("Erro ao carregar produtos:", error);
      setLoading(false);
      setLoadingMore(false);
    }
  };

  const loadCart = () => {
    const savedCart = localStorage.getItem("doces_ivone_cart");
    if (savedCart) {
      setCart(JSON.parse(savedCart));
    }
  };

  const showNotification = useCallback((message, type = "success") => {
    setNotification({ message, visible: true, type });
  }, []);

  useEffect(() => {
    if (notification.visible) {
      const timer = setTimeout(() => {
        setNotification((prev) => ({ ...prev, visible: false }));
      }, 2800);
      return () => clearTimeout(timer);
    }
  }, [notification.visible]);

  const filterProducts = useCallback(() => {
    const sorted = [...products].sort((a, b) => b.available - a.available);
    setFilteredProducts(sorted);
  }, [products]);

  useEffect(() => {
    const loadHorarios = async () => {
      try {
        const data = await WorkingHoursService.list();
        setHorarios(data || []);
        setDentroDoHorario(isDentroDoHorario(data));
      } catch (error) {
        setDentroDoHorario(false);
      } finally {
        setHorariosLoaded(true);
      }
    };

    loadHorarios();
    loadCart();
  }, []);

  useEffect(() => {
    const interval = setInterval(() => {
      if (horarios.length > 0) {
        setDentroDoHorario(isDentroDoHorario(horarios));
      }
    }, 60000);

    return () => clearInterval(interval);
  }, [horarios]);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (searchTerm.length === 0 || searchTerm.length >= 3) {
        setDebouncedSearchTerm(searchTerm);
      }
    }, 500);

    return () => clearTimeout(timer);
  }, [searchTerm]);

  useEffect(() => {
    filterProducts();
  }, [filterProducts]);

  useEffect(() => {
    setCurrentPage(1);
    setHasMore(true);
    setProducts([]);
    loadProducts(1, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCategory, debouncedSearchTerm]);

  const loadMoreProducts = useCallback(async () => {
    if (!hasMore || loadingMore) return;

    const nextPage = currentPage + 1;
    setCurrentPage(nextPage);
    await loadProducts(nextPage, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasMore, loadingMore, currentPage]);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && hasMore && !loadingMore && !loading) {
          loadMoreProducts();
        }
      },
      { threshold: 0.1 }
    );

    const target = observerTarget.current;
    if (target) {
      observer.observe(target);
    }

    return () => {
      if (target) {
        observer.unobserve(target);
      }
    };
  }, [hasMore, loadingMore, loading, loadMoreProducts]);

  const addToCart = (product, quantity = 1) => {
    setCart((prevCart) => {
      let newCart;

      if (product.weightKg) {
        const existingWeightItem = prevCart.find(
          (item) =>
            item.productId === product.productId &&
            item.id === product.id &&
            JSON.stringify(item.additionals || []) === JSON.stringify(product.additionals || [])
        );

        if (existingWeightItem) {
          newCart = prevCart.map((item) =>
            item.productId === product.productId &&
            item.id === product.id &&
            JSON.stringify(item.additionals || []) === JSON.stringify(product.additionals || [])
              ? { ...item, quantity: item.quantity + quantity }
              : item
          );
        } else {
          newCart = [
            ...prevCart,
            {
              ...product,
              quantity,
              originalProductId: product.productId,
              price: product.finalPrice || product.price,
            },
          ];
        }
      } else {
        const productWithAdditionals = JSON.stringify(product.additionals || []);
        const existingItem = prevCart.find(
          (item) =>
            item.id === product.id &&
            JSON.stringify(item.additionals || []) === productWithAdditionals &&
            !item.weightKg
        );

        if (existingItem) {
          newCart = prevCart.map((item) =>
            item.id === product.id &&
            JSON.stringify(item.additionals || []) === productWithAdditionals &&
            !item.weightKg
              ? { ...item, quantity: item.quantity + quantity }
              : item
          );
        } else {
          newCart = [
            ...prevCart,
            {
              ...product,
              quantity,
              price: product.finalPrice || product.price,
            },
          ];
        }
      }

      localStorage.setItem("doces_ivone_cart", JSON.stringify(newCart));
      window.dispatchEvent(new Event("storage"));
      return newCart;
    });

    showNotification(`🍰 ${formatTitleCase(product.name)} na sacola!`, "success");
  };

  const updateCartQuantity = (product, newQuantity) => {
    const productWithAdditionals = JSON.stringify(product.additionals || []);
    const itemToUpdate = cart.find(
      (item) =>
        item.id === product.id &&
        JSON.stringify(item.additionals || []) === productWithAdditionals
    );

    if (!itemToUpdate) return;

    if (newQuantity === 0) {
      const newCart = cart.filter(
        (item) =>
          !(
            item.id === product.id &&
            JSON.stringify(item.additionals || []) === productWithAdditionals
          )
      );
      setCart(newCart);
      localStorage.setItem("doces_ivone_cart", JSON.stringify(newCart));
      window.dispatchEvent(new Event("storage"));
      showNotification(`${formatTitleCase(itemToUpdate.name)} removido da sacola.`, "info");

      if (itemToUpdate?.uniquePiece && itemToUpdate?.productId && itemToUpdate?.weightOption?.id) {
        enableOptionsForProduct(itemToUpdate.productId, [itemToUpdate.weightOption.id]);
      }
    } else {
      const newCart = cart.map((item) =>
        item.id === product.id &&
        JSON.stringify(item.additionals || []) === productWithAdditionals
          ? { ...item, quantity: newQuantity }
          : item
      );
      setCart(newCart);
      localStorage.setItem("doces_ivone_cart", JSON.stringify(newCart));
      window.dispatchEvent(new Event("storage"));
      showNotification(`Quantidade atualizada na sacola.`, "success");
    }
  };

  const getCartTotal = () => {
    return cart.reduce((total, item) => {
      const itemPrice = item.finalPrice || item.price;
      return total + itemPrice * item.quantity;
    }, 0);
  };

  const totalCartItems = cart.reduce((sum, item) => sum + item.quantity, 0);

  const featuredProduct =
    filteredProducts.find((p) => p.available && !p.weightBased) ||
    filteredProducts[0] ||
    null;

  return (
    <div className="w-full">
      {/* Toast Elegante da Confeitaria */}
      {notification.visible && (
        <div
          className="fixed top-24 left-1/2 -translate-x-1/2 z-50 px-5 py-2.5 rounded-full bg-primary text-primary-foreground border border-border/40 text-xs sm:text-sm font-semibold shadow-xl transition-all duration-300"
          role="status"
          aria-live="polite"
        >
          {notification.message}
        </div>
      )}

      {/* Hero Banner Patisserie (Fiel aos Previews Light Sage & Dark Cacau/Ouro) */}
      <section className="relative py-10 sm:py-14 px-4 bg-gradient-to-b from-muted/80 via-background to-background dark:from-[#1A0809] dark:via-[#260C0E] dark:to-background border-b border-border overflow-hidden">
        {isDark && (
          <div className="pointer-events-none absolute -top-24 -right-24 w-96 h-96 bg-primary/10 rounded-full blur-3xl" />
        )}

        <div className="max-w-6xl mx-auto grid md:grid-cols-2 gap-8 lg:gap-10 items-center relative z-10">
          {/* Coluna Esquerda: Editorial Confeitaria */}
          <div className="space-y-5">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-secondary border border-border text-secondary-foreground dark:text-primary text-xs font-bold uppercase tracking-wider">
              <span>{isDark ? "✨" : "🌸"}</span>
              <span>
                {isDark
                  ? "Receitas Artesanais com Afeto"
                  : "Receitas de Família Feitas com Amor"}
              </span>
            </div>

            <h1 className="font-serif-title text-3xl sm:text-4xl lg:text-5xl font-extrabold text-foreground leading-tight">
              {isDark ? (
                <>
                  A doçura perfeita para os seus{" "}
                  <span className="italic text-primary">melhores momentos.</span>
                </>
              ) : (
                "O sabor suave e inesquecível da verdadeira confeitaria."
              )}
            </h1>

            <p className="text-sm sm:text-base text-muted-foreground leading-relaxed max-w-xl">
              Bolos macios e molhadinhos, tortas requintadas, docinhos enrolados à mão e
              sobremesas artesanais que transformam qualquer ocasião em uma celebração especial.
            </p>

            <div className="flex flex-wrap gap-3 pt-1">
              <button
                type="button"
                onClick={scrollToCardapio}
                className="px-7 py-3.5 rounded-full font-bold text-xs bg-primary hover:bg-primary/90 text-primary-foreground shadow-lg shadow-primary/25 transition-all flex items-center gap-2"
              >
                <span>VER CARDÁPIO DE HOJE</span>
                <span>➔</span>
              </button>

              {cart.length > 0 ? (
                <Link
                  to={createPageUrl("Carrinho")}
                  className="px-6 py-3.5 rounded-full font-semibold text-xs border border-border bg-card text-foreground hover:bg-muted transition-all shadow-sm flex items-center gap-2"
                >
                  <span>Encomendas & Presentes 🎁</span>
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={scrollToCardapio}
                  className="px-6 py-3.5 rounded-full font-semibold text-xs border border-border bg-card text-foreground hover:bg-muted transition-all shadow-sm"
                >
                  Encomendas para Festas 🎁
                </button>
              )}
            </div>
          </div>

          {/* Coluna Direita: Card Destaque da Confeitaria */}
          <div className="relative flex justify-center md:justify-end">
            <div className="w-full max-w-sm rounded-3xl p-5 bg-card border border-border shadow-xl space-y-4">
              <div
                onClick={() => featuredProduct && setShowFeaturedImageModal(true)}
                className={`relative h-56 sm:h-60 rounded-2xl overflow-hidden flex items-center justify-center border border-border/60 cursor-zoom-in group ${
                  isDark ? "bg-[#1A0809]" : "bg-muted/60"
                }`}
                title="Toque para ver a foto ampliada"
              >
                {resolveImageUrl(featuredProduct?.image_url) ? (
                  <>
                    <img
                      src={resolveImageUrl(featuredProduct.image_url)}
                      alt=""
                      aria-hidden="true"
                      className="absolute inset-0 w-full h-full object-cover scale-110 blur-xl opacity-35 pointer-events-none select-none"
                      onError={(e) => {
                        e.currentTarget.style.display = "none";
                      }}
                    />
                    <img
                      src={resolveImageUrl(featuredProduct.image_url)}
                      alt={featuredProduct.name}
                      className="relative z-[1] w-full h-full object-contain transition-transform duration-500 hover:scale-[1.03]"
                      onError={(e) => {
                        e.currentTarget.onerror = null;
                        e.currentTarget.src = currentLogo;
                      }}
                    />
                  </>
                ) : (
                  <div
                    className={`w-full h-full flex items-center justify-center p-6 ${
                      isDark ? "bg-[#220B0D]" : "bg-white"
                    }`}
                  >
                    <img
                      src={currentLogo}
                      alt="Destaque Doces Ivone"
                      className="w-3/4 h-3/4 object-contain"
                    />
                  </div>
                )}

                <span className="absolute top-3 right-3 z-10 bg-primary text-primary-foreground font-bold text-[10px] px-3 py-1 rounded-full uppercase tracking-wider shadow">
                  Destaque do Dia
                </span>

                {featuredProduct && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setShowFeaturedImageModal(true);
                    }}
                    className="absolute bottom-2.5 right-2.5 z-10 p-1.5 rounded-xl bg-black/55 hover:bg-black/80 text-white/95 backdrop-blur-sm transition-all flex items-center gap-1 shadow-sm opacity-85 group-hover:opacity-100"
                    title="Toque para ver a foto ampliada"
                    aria-label="Ver foto em tamanho real"
                  >
                    <ZoomIn className="w-3.5 h-3.5" />
                    <span className="text-[10px] font-semibold pr-0.5 hidden sm:inline">Ampliar</span>
                  </button>
                )}
              </div>

              {featuredProduct ? (
                <div className="space-y-3">
                  <div className="flex justify-between items-start gap-3">
                    <div className="min-w-0">
                      <span className="text-[10px] font-bold text-primary uppercase tracking-wider block">
                        {typeof featuredProduct.category === "string" && isNaN(Number(featuredProduct.category))
                          ? featuredProduct.category
                          : "Confeitaria Artesanal"}
                      </span>
                      <h3 className="font-serif-title text-lg font-bold text-foreground truncate">
                        {formatTitleCase(featuredProduct.name)}
                      </h3>
                    </div>
                    <span className="text-lg font-black text-primary whitespace-nowrap">
                      R$ {Number(featuredProduct.price || 0).toFixed(2).replace(".", ",")}
                    </span>
                  </div>

                  <p className="text-xs text-muted-foreground line-clamp-2 leading-relaxed">
                    {featuredProduct.description ||
                      "Preparado artesanalmente com ingredientes selecionados e todo o carinho da Doces Ivone."}
                  </p>

                  {featuredProduct.available ? (
                    <button
                      type="button"
                      onClick={() => addToCart(featuredProduct, 1)}
                      className="w-full py-2.5 rounded-xl bg-secondary hover:bg-primary hover:text-primary-foreground text-secondary-foreground font-bold text-xs transition-all flex items-center justify-center gap-1.5 border border-border"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Adicionar à Sacola
                    </button>
                  ) : null}
                </div>
              ) : (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold text-primary uppercase tracking-wider flex items-center gap-1">
                      <Sparkles className="w-3 h-3" /> Confeitaria Artesanal
                    </span>
                  </div>
                  <h3 className="font-serif-title text-lg font-bold text-foreground">
                    Vitrine Doces Ivone
                  </h3>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    Doces finos, bolos recheados e sobremesas fresquinhas preparadas diariamente para entrega.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Aviso Elegante de Horário de Funcionamento */}
      {horariosLoaded && !dentroDoHorario && (
        <div className="max-w-6xl mx-auto px-4 pt-6">
          <div
            className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 flex items-start sm:items-center gap-3.5 text-foreground"
            role="alert"
          >
            <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center flex-shrink-0">
              <Clock className="w-5 h-5" />
            </div>
            <div className="text-xs sm:text-sm">
              <p className="font-bold text-amber-800 dark:text-amber-300">
                Confeitaria fechada no momento
              </p>
              {horarios.length > 0 &&
                (() => {
                  const diaHoje = new Date().getDay() + 1;
                  const hoje = horarios.find((h) => h.codigo === diaHoje);
                  if (hoje) {
                    return hoje.funciona ? (
                      <p className="text-muted-foreground mt-0.5">
                        Hoje atendemos das <strong>{hoje.inicio}</strong> às{" "}
                        <strong>{hoje.fim}</strong>. Você já pode conferir as opções da vitrine!
                      </p>
                    ) : (
                      <p className="text-muted-foreground mt-0.5">
                        Hoje não abrimos para entregas. Confira nossa vitrine para o próximo atendimento!
                      </p>
                    );
                  }
                  return null;
                })()}
            </div>
          </div>
        </div>
      )}

      {/* Vitrine & Cardápio */}
      <section
        id="cardapio"
        ref={cardapioRef}
        className="max-w-6xl mx-auto px-4 py-10 space-y-6"
      >
        {/* Cabeçalho da Seção */}
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="font-serif-title text-2xl sm:text-3xl font-bold text-foreground">
              Cardápio de Delícias
            </h2>
            <p className="text-xs sm:text-sm text-muted-foreground mt-1">
              Selecione suas sobremesas favoritas para entrega fresquinha
            </p>
          </div>

          {(selectedCategory !== "todos" || searchTerm) && (
            <button
              type="button"
              onClick={() => {
                setSelectedCategory("todos");
                setSearchTerm("");
              }}
              className="text-xs text-primary font-bold hover:underline"
            >
              Ver tudo ➔
            </button>
          )}
        </div>

        {/* Busca + Categorias */}
        <div className="space-y-4">
          <SearchBar searchTerm={searchTerm} onSearchChange={setSearchTerm} />
          <CategoryFilter
            selectedCategory={selectedCategory}
            onCategoryChange={setSelectedCategory}
          />
        </div>

        {/* Grid Principal: Produtos + Sacola Lateral */}
        <div className="grid lg:grid-cols-4 gap-6 lg:gap-8 items-start pt-2">
          <div className="lg:col-span-3">
            {loading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6">
                {[...Array(6)].map((_, idx) => (
                  <ProductCardSkeleton key={idx} />
                ))}
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6">
                  {filteredProducts.map((product) => (
                    <ProductCard
                      key={product.id}
                      product={product}
                      onAddToCart={addToCart}
                      cartQuantity={cart.reduce(
                        (sum, item) =>
                          sum +
                          (item.productId === product.id || item.id === product.id
                            ? item.quantity
                            : 0),
                        0
                      )}
                      onUpdateQuantity={updateCartQuantity}
                      disabledOptionIds={disabledWeightOptions[product.id] || []}
                      onDisableOptions={(productId, optionIds) =>
                        disableOptionsForProduct(productId, optionIds)
                      }
                      onEnableOptions={(productId, optionIds) =>
                        enableOptionsForProduct(productId, optionIds)
                      }
                    />
                  ))}
                </div>

                {/* Infinite Scroll Observer */}
                <div ref={observerTarget} className="h-10 flex items-center justify-center mt-8">
                  {loadingMore && (
                    <div className="flex items-center gap-2 text-muted-foreground text-sm">
                      <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-primary" />
                      <span>Carregando mais delícias...</span>
                    </div>
                  )}
                </div>

                {filteredProducts.length === 0 && (
                  <div className="rounded-3xl bg-card border border-border text-center py-12 px-4">
                    <div className="text-4xl mb-3">🧁</div>
                    <p className="font-serif-title text-lg font-bold text-foreground">
                      {debouncedSearchTerm && selectedCategory !== "todos"
                        ? `Nenhum doce encontrado para "${debouncedSearchTerm}" em ${selectedCategory}`
                        : debouncedSearchTerm
                        ? `Nenhum doce encontrado para "${debouncedSearchTerm}"`
                        : selectedCategory !== "todos"
                        ? `Nenhum item disponível em ${selectedCategory}`
                        : "Nenhuma delícia disponível no momento"}
                    </p>
                    {searchTerm.length > 0 && searchTerm.length < 3 && (
                      <p className="text-muted-foreground text-xs mt-2">
                        Digite pelo menos 3 letras para buscar no cardápio.
                      </p>
                    )}
                  </div>
                )}
              </>
            )}
          </div>

          {/* Sacola Lateral Desktop */}
          <div className="hidden lg:block">
            <CartSummary
              cart={cart}
              total={getCartTotal()}
              onUpdateQuantity={updateCartQuantity}
              products={products}
              isMobile={false}
            />
          </div>
        </div>
      </section>

      {/* Botão Flutuante de Sacola no Mobile (Estilo iFood / Delivery Moderno) */}
      {cart.length > 0 && (
        <>
          <button
            type="button"
            onClick={() => setIsMobileCartOpen(true)}
            className="lg:hidden fixed bottom-20 left-4 right-4 z-40 flex items-center justify-between px-5 py-3.5 rounded-2xl bg-primary text-primary-foreground font-bold text-sm shadow-2xl shadow-primary/40 border border-white/20 active:scale-[0.98] transition-all"
          >
            <div className="flex items-center gap-2.5">
              <div className="relative">
                <ShoppingBag className="w-5 h-5" />
                <span className="absolute -top-1.5 -right-2 bg-white text-primary text-[10px] font-black w-4 h-4 rounded-full flex items-center justify-center">
                  {totalCartItems}
                </span>
              </div>
              <span>Ver Sacola</span>
            </div>
            <div className="flex items-center gap-2 font-black text-base">
              <span>R$ {getCartTotal().toFixed(2).replace(".", ",")}</span>
              <span className="text-xs opacity-80">➔</span>
            </div>
          </button>

          {/* Bottom Sheet Deslizante de Sacola (iFood Style) */}
          {isMobileCartOpen && (
            <div
              className="fixed inset-0 z-[70] lg:hidden bg-black/60 backdrop-blur-sm flex flex-col justify-end animate-in fade-in duration-200"
              onClick={() => setIsMobileCartOpen(false)}
            >
              <div
                className="bg-card text-foreground rounded-t-3xl border-t border-border w-full max-h-[85vh] shadow-2xl flex flex-col p-4 sm:p-5 pb-6 sm:pb-8 animate-in slide-in-from-bottom duration-300"
                role="dialog"
                aria-modal="true"
                onClick={(e) => e.stopPropagation()}
              >
                {/* Alça do Bottom Sheet */}
                <div className="w-12 h-1.5 bg-muted-foreground/30 rounded-full mx-auto mb-3 shrink-0" />

                <div className="pb-3 mb-2 border-b border-border flex justify-between items-center shrink-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xl">🛍️</span>
                    <h3 className="font-serif-title text-lg font-bold text-foreground">Sua Sacola</h3>
                    <span className="text-xs bg-primary/10 text-primary font-bold px-2 py-0.5 rounded-full">
                      {totalCartItems} {totalCartItems === 1 ? "item" : "itens"}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsMobileCartOpen(false)}
                    className="text-muted-foreground hover:text-foreground p-1.5 rounded-xl hover:bg-muted"
                    aria-label="Fechar sacola"
                  >
                    ✕
                  </button>
                </div>

                <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
                  <CartSummary
                    cart={cart}
                    total={getCartTotal()}
                    onUpdateQuantity={updateCartQuantity}
                    isDrawer={true}
                    onCloseDrawer={() => setIsMobileCartOpen(false)}
                    products={products}
                  />
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* Modal de Foto Ampliada do Produto em Destaque */}
      {featuredProduct && (
        <ProductImageModal
          isOpen={showFeaturedImageModal}
          onClose={() => setShowFeaturedImageModal(false)}
          product={featuredProduct}
          imageSrc={resolveImageUrl(featuredProduct.image_url)}
          onAddToCart={addToCart}
          cartQuantity={cart.reduce(
            (sum, item) =>
              sum +
              (item.productId === featuredProduct.id || item.id === featuredProduct.id
                ? item.quantity
                : 0),
            0
          )}
          onUpdateQuantity={updateCartQuantity}
          isAvailable={featuredProduct.available === 1 || featuredProduct.available === true}
        />
      )}
    </div>
  );
}
