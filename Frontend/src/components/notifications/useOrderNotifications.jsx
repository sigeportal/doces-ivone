import { useEffect, useRef, useState } from "react";
import { OrderService, AuthService, getStoredUserSession } from "@/components/api/services";
import logo from '@/assets/logo_1.jpg'

const statusLabels = {
  "0": "Aguardando Confirmação",
  "1": "Preparando",
  "2": "Saiu para Entrega",
  "3": "Entregue"
};

export function useOrderNotifications(pollingInterval = 30000) {
  const [hasPermission, setHasPermission] = useState(false);
  const [inAppNotifications, setInAppNotifications] = useState([]);
  const lastStatusRef = useRef(null);
  const intervalRef = useRef(null);
  const isPageVisible = useRef(true);

  // Detectar se a página está visível
  useEffect(() => {
    const userSession = getStoredUserSession();

    // Se NÃO houver cliente autenticado válido, não inicia polling
    if (!userSession) {
      return;
    }

    // 3. Se houver token, a lógica continua...
    // Configura o listener de visibilidade da página
    const handleVisibilityChange = () => {
      isPageVisible.current = !document.hidden;
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    // Inicia o processo de pedir permissão e ligar o polling
    requestPermission().then(granted => {
      if (granted) {
        startPolling();
      }
    });

    // 4. Função de limpeza: para o polling e remove o listener
    // quando o componente que usa o hook for desmontado.
    return () => {
      stopPolling();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  // Solicitar permissão para notificações
  const requestPermission = async () => {
    if (!("Notification" in window)) {
      // Browser doesn't support notifications, return false
      return false;
    }

    if (Notification.permission === "granted") {
      setHasPermission(true);
      return true;
    }

    if (Notification.permission !== "denied") {
      const permission = await Notification.requestPermission();
      const granted = permission === "granted";
      setHasPermission(granted);
      return granted;
    }

    return false;
  };

  // Mostrar notificação nativa (quando app está em background)
  const showBrowserNotification = (order, oldStatus, newStatus) => {
    if (!hasPermission) return;

    const title = `Pedido #${order.id} atualizado!`;
    const body = `Status: ${statusLabels[oldStatus]} → ${statusLabels[newStatus]}`;

    const notification = new Notification(title, {
      body,
      icon: logo,
      badge: logo,
      tag: `order-${order.id}`,
      requireInteraction: false,
      vibrate: [200, 100, 200]
    });

    notification.onclick = () => {
      window.focus();
      notification.close();
    };

    setTimeout(() => notification.close(), 10000);
  };

  // Mostrar notificação in-app (quando usuário está navegando)
  const showInAppNotification = (order, oldStatus, newStatus) => {
    const newNotification = {
      id: Date.now(),
      orderId: order.id,
      message: `Pedido #${order.id} atualizado!`,
      status: `${statusLabels[oldStatus]} → ${statusLabels[newStatus]}`,
      timestamp: new Date()
    };

    setInAppNotifications(prev => [newNotification, ...prev]);

    // Remover automaticamente após 8 segundos
    setTimeout(() => {
      setInAppNotifications(prev => prev.filter(n => n.id !== newNotification.id));
    }, 8000);
  };

  // Remover notificação in-app manualmente
  const dismissInAppNotification = (id) => {
    setInAppNotifications(prev => prev.filter(n => n.id !== id));
  };

  // Verificar mudanças de status
  const checkOrderStatus = async () => {
    try {
      const currentUser = await AuthService.getCurrentUser();
      const customerId = Number(currentUser?.id);
      if (!currentUser || !Number.isInteger(customerId) || customerId <= 0) {
        return;
      }

      const orders = await OrderService.list({ customer_id: customerId });

      const savedStatus = localStorage.getItem('order_status_cache');
      const previousStatus = savedStatus ? JSON.parse(savedStatus) : {};

      orders.forEach(order => {
        const orderId = order.codigo;
        const currentStatus = order.estado;
        const previousOrderStatus = previousStatus[orderId];

        if (previousOrderStatus !== undefined &&
          previousOrderStatus !== currentStatus &&
          currentStatus !== "3") {

          // Se a página está visível, mostrar notificação in-app
          // Se não, mostrar notificação do navegador
          if (isPageVisible.current) {
            showInAppNotification(
              { id: orderId },
              previousOrderStatus,
              currentStatus
            );
          } else {
            showBrowserNotification(
              { id: orderId },
              previousOrderStatus,
              currentStatus
            );
          }
        }

        previousStatus[orderId] = currentStatus;
      });

      localStorage.setItem('order_status_cache', JSON.stringify(previousStatus));

    } catch (error) {
      // Error handling is handled by the try-catch block
    }
  };

  const startPolling = () => {
    if (intervalRef.current) return;
    checkOrderStatus();
    intervalRef.current = setInterval(checkOrderStatus, pollingInterval);
  };

  const stopPolling = () => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  };

  return {
    hasPermission,
    requestPermission,
    startPolling,
    stopPolling,
    inAppNotifications,
    dismissInAppNotification
  };
}