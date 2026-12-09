import React, { useState, useEffect, useRef } from "react";
import { toast } from "sonner";
import { OrderService, AuthService, transformAPIOrder } from "@/components/api/services";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Package, RefreshCw, UserCheck } from "lucide-react";
import { Link } from "react-router-dom";
import { createPageUrl } from "@/utils";
import OrderCard from "../components/orders/OrderCard";
import { useOrderNotifications } from "../components/notifications/useOrderNotifications";
import NotificationPrompt from "../components/notifications/NotificationPrompt";
import AuthModal from "../components/auth/AuthModal";

export default function Pedidos() {
  const [currentUser, setCurrentUser] = useState(null);
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [notificationsSupported, setNotificationsSupported] = useState(true);
  const [showAuthModal, setShowAuthModal] = useState(false);

  const { hasPermission, requestPermission } = useOrderNotifications(30000);
  const intervalRef = useRef(null);

  useEffect(() => {
    loadOrders();

    if (!("Notification" in window) || !("serviceWorker" in navigator)) {
      setNotificationsSupported(false);
    }

    const handleSessionChange = () => {
      loadOrders();
    };
    window.addEventListener("user_session_changed", handleSessionChange);

    intervalRef.current = setInterval(() => {
      if (!document.hidden) {
        loadOrders(true);
      }
    }, 30000);

    return () => {
      clearInterval(intervalRef.current);
      window.removeEventListener("user_session_changed", handleSessionChange);
    };
  }, []);

  const loadOrders = async (silent = false) => {
    try {
      if (!silent) setLoading(true);
      else setRefreshing(true);

      const user = await AuthService.getCurrentUser();
      const numericCustomerId = Number(user?.id);

      if (!user || !Number.isInteger(numericCustomerId) || numericCustomerId <= 0) {
        setCurrentUser(null);
        setOrders([]);
        return;
      }

      setCurrentUser(user);

      const data = await OrderService.list(
        { customer_id: numericCustomerId },
        { cache: "no-store" }
      );

      const transformedOrders = Array.isArray(data)
        ? data.map(transformAPIOrder)
        : data.orders?.map(transformAPIOrder) || [];

      transformedOrders.sort((a, b) => {
        const idA = parseInt(a.id, 10);
        const idB = parseInt(b.id, 10);
        if (idA !== idB) return idB - idA;
        return new Date(b.created_date) - new Date(a.created_date);
      });

      setOrders(transformedOrders);
    } catch (error) {
      console.error("Erro ao carregar pedidos:", error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const handleManualRefresh = () => {
    loadOrders();
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center min-h-96">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary" />
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 py-8 sm:py-10">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-serif-title text-2xl sm:text-3xl font-bold text-foreground mb-1">
            Meus Pedidos
          </h1>
          <p className="text-muted-foreground text-xs sm:text-sm">
            Acompanhe o preparo e a entrega das suas delícias em tempo real
          </p>
        </div>

        {currentUser && (
          <Button
            variant="outline"
            size="icon"
            onClick={handleManualRefresh}
            disabled={refreshing}
            className="rounded-full border-border hover:bg-muted"
            title="Atualizar pedidos"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin text-primary" : ""}`} />
          </Button>
        )}
      </div>

      {notificationsSupported && !hasPermission && currentUser && (
        <NotificationPrompt
          onAllow={() => {
            if ("Notification" in window && "serviceWorker" in navigator) {
              requestPermission();
            } else {
              toast.info("Notificações não são suportadas neste navegador.");
            }
          }}
          onDismiss={() => {}}
        />
      )}

      {refreshing && (
        <div className="mb-4 p-3 bg-secondary/70 border border-border rounded-2xl flex items-center gap-2 text-xs sm:text-sm text-foreground">
          <RefreshCw className="w-4 h-4 animate-spin text-primary" />
          Atualizando status dos pedidos...
        </div>
      )}

      {/* Caso o usuário ainda não esteja autenticado: tela amigável */}
      {!currentUser ? (
        <Card className="rounded-3xl bg-card border border-border shadow-sm text-center py-12 px-6 max-w-lg mx-auto">
          <CardContent className="space-y-4">
            <div className="w-16 h-16 rounded-full bg-secondary border border-border flex items-center justify-center mx-auto text-3xl">
              🧁
            </div>
            <h2 className="font-serif-title text-xl sm:text-2xl font-bold text-foreground">
              Acompanhe suas Encomendas
            </h2>
            <p className="text-muted-foreground text-xs sm:text-sm leading-relaxed max-w-md mx-auto">
              Entre com sua conta Google ou e-mail para acompanhar o preparo e a entrega dos seus pedidos ao vivo.
            </p>
            <div className="pt-2 flex flex-col sm:flex-row gap-3 justify-center">
              <Button
                onClick={() => setShowAuthModal(true)}
                className="rounded-full px-7 py-5 bg-primary hover:bg-primary/90 text-primary-foreground font-bold shadow-md shadow-primary/25 text-sm"
              >
                Entrar com Google / E-mail
              </Button>
              <Link to={createPageUrl("Menu")}>
                <Button variant="outline" className="rounded-full px-6 py-5 border-border text-sm">
                  Ver Cardápio
                </Button>
              </Link>
            </div>
          </CardContent>
        </Card>
      ) : orders.length === 0 ? (
        <Card className="rounded-3xl bg-card border border-border shadow-sm text-center py-12">
          <CardContent>
            <div className="w-16 h-16 rounded-full bg-secondary border border-border flex items-center justify-center mx-auto mb-4">
              <Package className="w-7 h-7 text-primary" />
            </div>
            <h2 className="font-serif-title text-xl font-bold text-foreground mb-2">
              Você ainda não fez nenhum pedido
            </h2>
            <p className="text-muted-foreground mb-6 text-sm max-w-md mx-auto">
              Escolha suas sobremesas favoritas no cardápio da Doces Ivone e acompanhe tudo por aqui!
            </p>
            <Link to={createPageUrl("Menu")}>
              <Button className="rounded-full px-7 py-5 bg-primary hover:bg-primary/90 text-primary-foreground font-bold">
                Ver Cardápio de Delícias
              </Button>
            </Link>
          </CardContent>
        </Card>
      ) : (
        <div className="flex flex-col space-y-5">
          {orders.map((order) => (
            <OrderCard key={order.id} order={order} />
          ))}
        </div>
      )}

      {/* Modal de Login */}
      <AuthModal
        isOpen={showAuthModal}
        onClose={() => setShowAuthModal(false)}
        onSuccess={() => loadOrders()}
        title="Entre para ver seus pedidos"
      />
    </div>
  );
}
