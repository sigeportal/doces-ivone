import React, { useState, useEffect } from "react";
import { toast } from "sonner";
import { OrderService, AuthService, ProductService, getStoredUserSession, transformOrderToAPI, transformAPIProduct } from "@/components/api/services";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ArrowLeft, MapPin, Gift, Clock, ShoppingBag, User } from "lucide-react";
import { Link } from "react-router-dom";
import { createPageUrl } from "@/utils";
import CartItem from "../components/cart/CartItem";
import DeliveryCalculator from "../components/cart/DeliveryCalculator";
import PaymentMethodSelector from "../components/cart/PaymentMethodSelector";
import OrderSuccessModal from "../components/cart/OrderSuccessModal";
import AuthModal from "../components/auth/AuthModal";

export default function Carrinho() {
  const [cart, setCart] = useState([]);
  const [products, setProducts] = useState([]);
  const [customerData, setCustomerData] = useState({
    id: 0,
    name: "",
    phone: "",
    address: "",
    notes: "",
  });

  // Modal de Login
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [pendingCheckout, setPendingCheckout] = useState(false);

  // Opções especiais de confeitaria (Presente / Dedicatória e Preferência de Entrega)
  const [isGift, setIsGift] = useState(false);
  const [giftMessage, setGiftMessage] = useState("");
  const [deliveryPreference, setDeliveryPreference] = useState("imediata");
  const [scheduledTime, setScheduledTime] = useState("");

  const [paymentMethod, setPaymentMethod] = useState("");
  const [deliveryFee, setDeliveryFee] = useState(5.0);
  const [loading, setLoading] = useState(false);
  const [showSuccessModal, setShowSuccessModal] = useState(false);
  const [validationErrors, setValidationErrors] = useState({
    name: false,
    phone: false,
    address: false,
    paymentMethod: false,
  });

  const nameRef = React.useRef(null);
  const paymentRef = React.useRef(null);
  const phoneRef = React.useRef(null);
  const addressRef = React.useRef(null);

  useEffect(() => {
    loadCart();
    loadProducts();
  }, []);

  const loadProducts = async () => {
    try {
      // Carrega produtos com limite alto para evitar paginação truncada
      const productsData = await ProductService.list({ limit: 500 });
      if (Array.isArray(productsData)) {
        setProducts(productsData.map(transformAPIProduct));
      }
    } catch (error) {
      console.error("Erro ao carregar lista de produtos:", error);
    }
  };

  const isProductAvailable = (productId) => {
    const product = products.find((p) => p.id === productId);
    return product ? (product.available === 1 || product.available === true) : true;
  };

  const getUserLocation = () => {
    if ("geolocation" in navigator) {
      navigator.geolocation.getCurrentPosition(
        async (position) => {
          try {
            const response = await fetch(
              `https://nominatim.openstreetmap.org/reverse?format=json&lat=${position.coords.latitude}&lon=${position.coords.longitude}&addressdetails=1`
            );
            const data = await response.json();

            if (data.address) {
              const address = `${data.address.road || ""} ${data.address.house_number || ""}, ${
                data.address.suburb || data.address.neighbourhood || ""
              }, ${data.address.city || data.address.town || ""}, ${data.address.state || ""} - ${
                data.address.postcode || ""
              }`.trim();
              setCustomerData((prev) => ({
                ...prev,
                address: address,
              }));
            }
          } catch (error) {
            // Ignora falha silenciosamente
          }
        },
        (error) => {
          if (error.code === error.PERMISSION_DENIED) {
            toast.warning("Por favor, permita o acesso à sua localização para usar este recurso.");
          }
        }
      );
    }
  };

  const loadCart = async () => {
    try {
      const savedCart = localStorage.getItem("doces_ivone_cart");
      if (savedCart) {
        setCart(JSON.parse(savedCart));
      }
    } catch {
      setCart([]);
    }

    const currentUser = getStoredUserSession();
    if (currentUser && currentUser.id > 0) {
      setCustomerData((prev) => ({
        ...prev,
        id: currentUser.id,
        name: currentUser.name || prev.name || "",
        phone: currentUser.phone || prev.phone || "",
        address: currentUser.address || prev.address || "",
        notes: prev.notes || "",
      }));
    }
  };

  const saveUserData = async (activeUser, data) => {
    if (!activeUser || !(Number(activeUser.id) > 0)) return;

    try {
      await AuthService.updateProfile({
        name: data.name || activeUser.name,
        phone: data.phone,
        address: data.address,
      });
    } catch {
      // Ignora falha de sync se der erro
    }
  };

  const handleAuthSuccess = async (session) => {
    const mergedData = {
      ...customerData,
      id: Number(session.id),
      name: customerData.name?.trim() || session.name || "",
      phone: customerData.phone?.trim() || session.phone || "",
      address: customerData.address?.trim() || session.address || "",
    };

    setCustomerData(mergedData);
    setShowAuthModal(false);

    if (pendingCheckout) {
      setPendingCheckout(false);
      await submitOrderWithSession(session, mergedData);
    }
  };

  const updateCartQuantity = (productId, newQuantity) => {
    if (newQuantity === 0) {
      const newCart = cart.filter((item) => item.id !== productId);
      setCart(newCart);
      localStorage.setItem("doces_ivone_cart", JSON.stringify(newCart));
      window.dispatchEvent(new Event("storage"));
    } else {
      const newCart = cart.map((item) =>
        item.id === productId ? { ...item, quantity: newQuantity } : item
      );
      setCart(newCart);
      localStorage.setItem("doces_ivone_cart", JSON.stringify(newCart));
      window.dispatchEvent(new Event("storage"));
    }
  };

  const getSubtotal = () => {
    return cart.reduce((total, item) => total + (item.finalPrice || item.price) * item.quantity, 0);
  };

  const getTotal = () => {
    return getSubtotal() + deliveryFee;
  };

  // Monta observação respeitando o limite PED_OBS VARCHAR(100) do Firebird
  const buildOrderNotes = () => {
    const parts = [];
    if (deliveryPreference === "agendada" && scheduledTime) {
      parts.push(`Agendado:${scheduledTime}`);
    }
    if (isGift) {
      parts.push(giftMessage.trim() ? `Presente:${giftMessage.trim()}` : "Para Presente");
    }
    if (customerData.notes?.trim()) {
      parts.push(customerData.notes.trim());
    }
    return parts.join(" | ").slice(0, 100);
  };

  const submitOrderWithSession = async (activeUser, dataSnapshot) => {
    const activeCustomerId = Number(activeUser?.id);
    if (!Number.isInteger(activeCustomerId) || activeCustomerId <= 0) {
      setPendingCheckout(true);
      setShowAuthModal(true);
      return;
    }

    // 2. Validação dos campos obrigatórios
    setValidationErrors({
      name: false,
      phone: false,
      address: false,
      paymentMethod: false,
    });

    const errors = {
      name: !dataSnapshot.name || dataSnapshot.name.trim() === "",
      phone: !dataSnapshot.phone || dataSnapshot.phone.trim() === "",
      address: !dataSnapshot.address || dataSnapshot.address.trim() === "",
      paymentMethod: !paymentMethod,
    };

    if (errors.name || errors.phone || errors.address || errors.paymentMethod) {
      setValidationErrors(errors);
      const focusErrorField = (ref) => {
        if (!ref?.current) return;
        ref.current.scrollIntoView({ behavior: "smooth", block: "center" });
        ref.current.classList.add("ring-2", "ring-destructive");
        setTimeout(() => {
          if (ref.current) ref.current.classList.remove("ring-2", "ring-destructive");
        }, 1500);
      };

      if (errors.name) focusErrorField(nameRef);
      else if (errors.phone) focusErrorField(phoneRef);
      else if (errors.address) focusErrorField(addressRef);
      else if (errors.paymentMethod) focusErrorField(paymentRef);
      return;
    }

    if (cart.length === 0) {
      toast.warning("Adicione produtos à sacola.");
      return;
    }

    setLoading(true);

    try {
      // 3. Verificação de disponibilidade item a item diretamente pelo ID real (/produtos/:id)
      const unavailableItems = [];

      await Promise.all(
        cart.map(async (item) => {
          const targetId = item.originalProductId || item.productId || item.id;
          try {
            const product = await ProductService.getById(targetId);
            const isItemAvailable =
              product &&
              (product.estado === 1 ||
                product.PRO_ESTADO === 1 ||
                product.available === 1 ||
                product.estado === true);

            if (!isItemAvailable) {
              unavailableItems.push(item);
            }
          } catch (err) {
            console.error(`Erro ao consultar disponibilidade do item ${targetId}:`, err);
            if (err?.status === 404) {
              unavailableItems.push(item);
            }
          }
        })
      );

      if (unavailableItems.length > 0) {
        const itemNames = unavailableItems.map((item) => item.name).join(", ");
        setLoading(false);
        toast.warning(
          `Os seguintes itens não estão mais disponíveis: ${itemNames}. Remova-os da sacola para continuar.`
        );
        return;
      }
    } catch (error) {
      setLoading(false);
      toast.error("Erro ao verificar disponibilidade dos produtos. Por favor, tente novamente.");
      return;
    }

    try {
      const orderItems = cart.map((item) => ({
        product_id: Number(item.originalProductId || item.productId || item.id),
        subproduct_id: item.weightKg ? Number(item.weightOption?.id || item.id || 0) : 0,
        product_name: item.name,
        quantity: item.quantity,
        unit_price: item.finalPrice || item.price,
        total_price: (item.finalPrice || item.price) * item.quantity,
        additionals: item.additionals || [],
      }));

      const estimatedDelivery = new Date();
      estimatedDelivery.setMinutes(estimatedDelivery.getMinutes() + 45);

      const orderData = transformOrderToAPI({
        customer_name: dataSnapshot.name,
        customer_phone: dataSnapshot.phone,
        customer_id: activeCustomerId,
        delivery_address: dataSnapshot.address,
        items: orderItems,
        subtotal: getSubtotal(),
        delivery_fee: deliveryFee,
        total_amount: getTotal(),
        payment_method: paymentMethod,
        notes: buildOrderNotes(),
        estimated_delivery: estimatedDelivery.toISOString(),
        status: "0",
      });

      if (
        (!activeUser.phone && dataSnapshot.phone) ||
        (!activeUser.address && dataSnapshot.address)
      ) {
        await saveUserData(activeUser, dataSnapshot);
      }

      await OrderService.create(orderData);

      localStorage.removeItem("doces_ivone_cart");
      window.dispatchEvent(new Event("storage"));

      setShowSuccessModal(true);
    } catch (error) {
      const errorMessage = error.message || "Erro ao processar pedido. Tente novamente.";
      toast.error(errorMessage);
    }
    setLoading(false);
  };

  const handleSubmitOrder = async () => {
    // 1. Garantia obrigatória de conta autenticada antes de qualquer envio de pedido
    const currentUser = getStoredUserSession();
    if (!currentUser) {
      setPendingCheckout(true);
      setShowAuthModal(true);
      return;
    }

    await submitOrderWithSession(currentUser, {
      ...customerData,
      id: currentUser.id,
    });
  };

  const handleCloseSuccessModal = () => {
    setShowSuccessModal(false);
    window.location.href = createPageUrl("Pedidos");
  };

  if (cart.length === 0 && !showSuccessModal) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-10">
        <div className="flex items-center gap-3 mb-8">
          <Link to={createPageUrl("Menu")}>
            <Button variant="outline" size="icon" className="rounded-full h-10 w-10 border-border">
              <ArrowLeft className="w-4 h-4" />
            </Button>
          </Link>
          <h1 className="font-serif-title text-2xl sm:text-3xl font-bold text-foreground">
            Sua Sacola
          </h1>
        </div>

        <Card className="rounded-3xl bg-card border border-border shadow-sm text-center py-12">
          <CardContent>
            <div className="w-16 h-16 rounded-full bg-secondary border border-border flex items-center justify-center mx-auto mb-4 text-3xl">
              🛍️
            </div>
            <h2 className="font-serif-title text-xl font-bold text-foreground mb-2">
              Sua sacola está vazia
            </h2>
            <p className="text-muted-foreground mb-6 text-sm sm:text-base max-w-md mx-auto">
              Escolha bolos, tortas e doces fresquinhos na nossa vitrine artesanal para adoçar o seu dia.
            </p>
            <Link to={createPageUrl("Menu")}>
              <Button className="rounded-full px-7 py-5 bg-primary hover:bg-primary/90 text-primary-foreground font-bold">
                Explorar Cardápio de Delícias
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <>
      <div className="max-w-6xl mx-auto px-4 py-8 sm:py-10">
        <div className="flex items-center gap-3 mb-8">
          <Link to={createPageUrl("Menu")}>
            <Button variant="outline" size="icon" className="rounded-full h-10 w-10 border-border">
              <ArrowLeft className="w-4 h-4" />
            </Button>
          </Link>
          <div>
            <h1 className="font-serif-title text-2xl sm:text-3xl font-bold text-foreground">
              Finalizar Pedido
            </h1>
            <p className="text-xs sm:text-sm text-muted-foreground">
              Revise suas sobremesas e informe os detalhes para entrega
            </p>
          </div>
        </div>

        <div className="grid lg:grid-cols-3 gap-6 lg:gap-8">
          {/* Coluna Esquerda: Itens, Personalização Confeitaria, Entrega e Pagamento */}
          <div className="lg:col-span-2 space-y-6">
            {/* Itens da Sacola */}
            <Card className="rounded-3xl bg-card border border-border shadow-sm">
              <CardHeader className="p-5 sm:p-6 pb-3">
                <CardTitle className="font-serif-title flex items-center gap-2.5 text-lg text-foreground">
                  <ShoppingBag className="w-5 h-5 text-primary" />
                  <span>Itens na Sacola ({cart.length})</span>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 p-5 sm:p-6 pt-2">
                {cart.map((item) => (
                  <CartItem
                    key={`${item.id}-${JSON.stringify(item.additionals || [])}`}
                    item={item}
                    onUpdateQuantity={updateCartQuantity}
                    isAvailable={isProductAvailable(item.originalProductId || item.productId || item.id)}
                  />
                ))}
              </CardContent>
            </Card>

            {/* Toque Especial da Confeitaria: Presente & Horário */}
            <Card className="rounded-3xl bg-card border border-border shadow-sm">
              <CardHeader className="p-5 sm:p-6 pb-3">
                <CardTitle className="font-serif-title flex items-center gap-2.5 text-lg text-foreground">
                  <Gift className="w-5 h-5 text-primary" />
                  <span>Detalhes de Confeitaria & Entrega</span>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-5 p-5 sm:p-6 pt-2">
                {/* Preferência de Horário */}
                <div className="space-y-2">
                  <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-primary" />
                    Preferência de Horário
                  </Label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setDeliveryPreference("imediata")}
                      className={`p-3 rounded-2xl border text-left text-xs sm:text-sm font-semibold transition-all ${
                        deliveryPreference === "imediata"
                          ? "bg-primary text-primary-foreground border-primary shadow-sm"
                          : "bg-muted/50 text-foreground border-border hover:bg-muted"
                      }`}
                    >
                      🚀 Entrega Padrão (30–45 min)
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeliveryPreference("agendada")}
                      className={`p-3 rounded-2xl border text-left text-xs sm:text-sm font-semibold transition-all ${
                        deliveryPreference === "agendada"
                          ? "bg-primary text-primary-foreground border-primary shadow-sm"
                          : "bg-muted/50 text-foreground border-border hover:bg-muted"
                      }`}
                    >
                      🕐 Agendar Horário de Hoje
                    </button>
                  </div>

                  {deliveryPreference === "agendada" && (
                    <div className="pt-2">
                      <Label htmlFor="scheduledTime" className="text-xs text-muted-foreground">
                        Informe o horário desejado:
                      </Label>
                      <Input
                        id="scheduledTime"
                        type="time"
                        value={scheduledTime}
                        onChange={(e) => setScheduledTime(e.target.value)}
                        className="mt-1 max-w-[180px] rounded-xl bg-background border-border"
                      />
                    </div>
                  )}
                </div>

                {/* Opção de Presente / Cartão Dedicatória */}
                <div className="rounded-2xl bg-secondary/60 border border-border p-4 space-y-3">
                  <label className="flex items-center gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={isGift}
                      onChange={(e) => setIsGift(e.target.checked)}
                      className="h-4 w-4 rounded accent-primary"
                    />
                    <span className="text-sm font-semibold text-foreground">
                      🎁 É para presente? Incluir dedicatória especial
                    </span>
                  </label>

                  {isGift && (
                    <div>
                      <Input
                        value={giftMessage}
                        onChange={(e) => setGiftMessage(e.target.value)}
                        maxLength={45}
                        placeholder="Ex: Feliz aniversário! Com carinho, Ana ❤️"
                        className="rounded-xl bg-card border-border text-sm"
                      />
                      <p className="text-[11px] text-muted-foreground mt-1 text-right">
                        {giftMessage.length}/45 caracteres
                      </p>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Dados do Cliente */}
            <Card className="rounded-3xl bg-card border border-border shadow-sm">
              <CardHeader className="p-5 sm:p-6 pb-3">
                <CardTitle className="font-serif-title text-lg text-foreground">
                  Endereço & Contato
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 p-5 sm:p-6 pt-2">
                {/* Banner de convite caso o cliente não tenha feito login ainda */}
                {!customerData.id && (
                  <div className="rounded-2xl bg-secondary/60 border border-border p-3 sm:p-3.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 text-xs text-foreground min-w-0">
                      <User className="w-4 h-4 text-primary flex-shrink-0" />
                      <span className="truncate sm:whitespace-normal">
                        Já tem conta? Entre com Google para carregar seu endereço.
                      </span>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setShowAuthModal(true)}
                      className="rounded-xl border-border text-xs font-bold whitespace-nowrap bg-background hover:bg-muted h-7 px-3 flex-shrink-0"
                    >
                      Fazer Login
                    </Button>
                  </div>
                )}

                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="name" className="text-xs font-semibold flex items-center justify-between">
                      <span>Nome Completo *</span>
                      {validationErrors.name && (
                        <span className="text-destructive text-xs">Obrigatório</span>
                      )}
                    </Label>
                    <Input
                      ref={nameRef}
                      id="name"
                      value={customerData.name}
                      onChange={(e) => {
                        setCustomerData({ ...customerData, name: e.target.value });
                        setValidationErrors({ ...validationErrors, name: false });
                      }}
                      placeholder="Seu nome completo"
                      className={`mt-1 rounded-xl bg-background border-border ${
                        validationErrors.name ? "border-destructive" : ""
                      }`}
                    />
                  </div>
                  <div>
                    <Label htmlFor="phone" className="text-xs font-semibold flex items-center justify-between">
                      <span>Telefone / WhatsApp *</span>
                      {validationErrors.phone && (
                        <span className="text-destructive text-xs">Obrigatório</span>
                      )}
                    </Label>
                    <Input
                      ref={phoneRef}
                      id="phone"
                      value={customerData.phone}
                      onChange={(e) => {
                        const numbers = e.target.value.replace(/\D/g, "");
                        let formattedValue = "";
                        if (numbers.length <= 11) {
                          if (numbers.length > 0) {
                            formattedValue = "(" + numbers.substring(0, 2);
                            if (numbers.length > 2) {
                              formattedValue += ") " + numbers.substring(2, 7);
                              if (numbers.length > 7) {
                                formattedValue += "-" + numbers.substring(7, 11);
                              }
                            }
                          }
                          setCustomerData({ ...customerData, phone: formattedValue });
                          setValidationErrors({ ...validationErrors, phone: false });
                        }
                      }}
                      onKeyDown={(e) => {
                        const allowedKeys = ["Backspace", "Delete", "ArrowLeft", "ArrowRight", "Tab"];
                        if (!allowedKeys.includes(e.key) && !/\d/.test(e.key)) {
                          e.preventDefault();
                        }
                      }}
                      placeholder="(67) 99999-9999"
                      maxLength={15}
                      className={`mt-1 rounded-xl bg-background border-border ${
                        validationErrors.phone ? "border-destructive" : ""
                      }`}
                    />
                  </div>
                </div>

                <div>
                  <Label htmlFor="address" className="text-xs font-semibold flex items-center justify-between mb-1">
                    <div className="flex items-center gap-2">
                      <span>Endereço Completo *</span>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-7 px-2.5 text-xs rounded-full border-border"
                        onClick={getUserLocation}
                      >
                        <MapPin className="w-3 h-3 mr-1 text-primary" />
                        Usar Localização
                      </Button>
                    </div>
                    {validationErrors.address && (
                      <span className="text-destructive text-xs">Obrigatório</span>
                    )}
                  </Label>
                  <Textarea
                    ref={addressRef}
                    id="address"
                    value={customerData.address}
                    onChange={(e) => {
                      setCustomerData({ ...customerData, address: e.target.value });
                      setValidationErrors({ ...validationErrors, address: false });
                    }}
                    placeholder="Rua, número, complemento, bairro e ponto de referência"
                    className={`min-h-20 rounded-xl bg-background border-border ${
                      validationErrors.address ? "border-destructive" : ""
                    }`}
                  />
                </div>

                <div>
                  <Label htmlFor="notes" className="text-xs font-semibold">
                    Observações do Pedido
                  </Label>
                  <Textarea
                    id="notes"
                    value={customerData.notes}
                    maxLength={60}
                    onChange={(e) => setCustomerData({ ...customerData, notes: e.target.value })}
                    placeholder="Ex: Tocar interfone, cuidado com o bolo, troco para R$ 100..."
                    className="mt-1 rounded-xl bg-background border-border"
                  />
                </div>
              </CardContent>
            </Card>

            {/* Método de Pagamento */}
            <div className="relative" ref={paymentRef}>
              <PaymentMethodSelector
                selectedMethod={paymentMethod}
                onMethodChange={(method) => {
                  setPaymentMethod(method);
                  setValidationErrors({ ...validationErrors, paymentMethod: false });
                }}
              />
              {validationErrors.paymentMethod && (
                <div className="mt-2">
                  <span className="text-destructive text-xs font-semibold">
                    Selecione uma forma de pagamento para finalizar
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Coluna Direita: Entrega + Resumo Financeiro */}
          <div className="space-y-6">
            <DeliveryCalculator
              address={customerData.address}
              onDeliveryFeeChange={setDeliveryFee}
            />

            <Card className="rounded-3xl bg-card border border-border shadow-sm sticky top-24">
              <CardHeader className="p-5 sm:p-6 pb-3">
                <CardTitle className="font-serif-title text-lg text-foreground">
                  Resumo do Pedido
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4 p-5 sm:p-6 pt-2">
                <div className="space-y-2.5 text-sm">
                  <div className="flex justify-between text-muted-foreground">
                    <span>Subtotal dos doces</span>
                    <span className="font-medium text-foreground">
                      R$ {getSubtotal().toFixed(2).replace(".", ",")}
                    </span>
                  </div>
                  <div className="flex justify-between text-muted-foreground">
                    <span>Taxa de entrega</span>
                    <span className="font-medium text-foreground">
                      R$ {deliveryFee.toFixed(2).replace(".", ",")}
                    </span>
                  </div>
                  <div className="border-t border-border pt-3">
                    <div className="flex justify-between items-baseline font-bold text-base sm:text-lg">
                      <span className="text-foreground">Total</span>
                      <span className="text-xl font-black text-primary">
                        R$ {getTotal().toFixed(2).replace(".", ",")}
                      </span>
                    </div>
                  </div>
                </div>

                <Button
                  className="w-full rounded-2xl bg-primary hover:bg-primary/90 text-primary-foreground py-6 text-base font-bold shadow-lg shadow-primary/25 transition-all"
                  onClick={handleSubmitOrder}
                  disabled={loading}
                >
                  {loading ? "Enviando Pedido..." : "Confirmar Pedido 🍰"}
                </Button>

                <p className="text-[11px] text-muted-foreground text-center leading-relaxed">
                  {!customerData.id
                    ? "Ao confirmar, você entrará ou criará sua conta para acompanhar o pedido."
                    : "Embalado com proteção térmica e carinho pela equipe Doces Ivone."}
                </p>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>

      {/* Modal de Login Elegante */}
      <AuthModal
        isOpen={showAuthModal}
        onClose={() => {
          setPendingCheckout(false);
          setShowAuthModal(false);
        }}
        onSuccess={handleAuthSuccess}
        title="Entre para fechar seu pedido"
      />

      {/* Modal de Sucesso */}
      <OrderSuccessModal isOpen={showSuccessModal} onClose={handleCloseSuccessModal} />
    </>
  );
}
