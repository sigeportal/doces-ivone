import React, { useState, useEffect, useRef } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { motion } from "framer-motion";
import { Cake, Gift, Sparkles } from "lucide-react";
import { Link } from "react-router-dom";
import { createPageUrl } from "@/utils";
import { useOrderNotifications } from "../components/notifications/useOrderNotifications";
import NotificationPrompt from "../components/notifications/NotificationPrompt";
import { useTheme } from "@/hooks/useTheme";
import { getStoredUserSession } from "@/components/api/services";

const services = [
  {
    icon: Cake,
    title: "Bolos & Tortas",
    description:
      "Massas fofinhas, recheios generosos e acabamento artesanal para aniversários, cafés e celebrações.",
  },
  {
    icon: Gift,
    title: "Presentes & Afeto",
    description:
      "Caixas de docinhos finos e sobremesas com embalagem especial e cartão de dedicatória.",
  },
  {
    icon: Sparkles,
    title: "Pronta Entrega",
    description:
      "Fatias, copos da felicidade e doces fresquinhos produzidos diariamente para adoçar o seu dia.",
  },
];

export default function Home() {
  const { currentLogo, isDark } = useTheme();
  const [loading, setLoading] = useState(true);
  const [notificationsSupported, setNotificationsSupported] = useState(true);
  const { hasPermission, requestPermission } = useOrderNotifications(30000);
  const intervalRef = useRef(null);

  useEffect(() => {
    const checkAuth = () => {
      const session = getStoredUserSession();
      if (!session) {
        window.location.href = createPageUrl("GoogleLogin");
      } else {
        setLoading(false);
      }
    };
    checkAuth();

    if (!("Notification" in window) || !("serviceWorker" in navigator)) {
      setNotificationsSupported(false);
    }

    intervalRef.current = setInterval(() => {
      if (!document.hidden) {
        // Mantém sessão ativa em primeiro plano
      }
    }, 30000);

    return () => clearInterval(intervalRef.current);
  }, []);

  if (loading) {
    return (
      <div className="flex justify-center items-center min-h-screen bg-background">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      {notificationsSupported && !hasPermission && (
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

      {/* Hero Section */}
      <section className="relative min-h-[78vh] flex items-center justify-center bg-gradient-to-b from-muted/80 via-background to-background dark:from-[#1A0809] dark:via-[#260C0E] dark:to-background border-b border-border overflow-hidden px-4 py-16">
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7 }}
          className="relative z-10 text-center max-w-2xl mx-auto space-y-8"
        >
          <motion.div
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.5, delay: 0.15 }}
          >
            <div
              className={`w-48 h-48 md:w-60 md:h-60 rounded-3xl mx-auto border border-border p-4 shadow-2xl flex items-center justify-center ${
                isDark ? "bg-[#1A0809]" : "bg-white"
              }`}
            >
              <img
                src={currentLogo}
                alt="Doces Ivone"
                className="w-full h-full object-contain"
              />
            </div>
          </motion.div>

          <div className="space-y-3">
            <h1 className="font-serif-title text-3xl sm:text-5xl font-extrabold text-foreground leading-tight">
              Confeitaria Artesanal & Afeto
            </h1>
            <p className="text-sm sm:text-lg text-muted-foreground max-w-xl mx-auto">
              Bolos recheados, tortas finas e doces preparados diariamente com ingredientes selecionados.
            </p>
          </div>

          <Link to={createPageUrl("Menu")} className="inline-block">
            <Button className="bg-primary hover:bg-primary/90 text-primary-foreground px-10 py-6 text-base sm:text-lg font-bold rounded-full shadow-xl shadow-primary/25 transition-all">
              <Cake className="w-5 h-5 mr-2.5" />
              Ver Vitrine & Fazer Pedido
            </Button>
          </Link>
        </motion.div>
      </section>

      {/* Especialidades */}
      <section className="py-16 sm:py-20 px-4">
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-12">
            <h2 className="font-serif-title text-2xl sm:text-4xl font-bold text-foreground mb-3">
              Feito à Mão para Cada Ocasião
            </h2>
            <p className="text-sm sm:text-base text-muted-foreground max-w-2xl mx-auto">
              Da sobremesa de domingo às encomendas especiais para presentear quem você ama
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-6">
            {services.map((service, index) => (
              <Card
                key={index}
                className="rounded-3xl border border-border bg-card shadow-sm hover:shadow-lg transition-all"
              >
                <CardContent className="p-8 text-center space-y-4">
                  <div className="w-16 h-16 mx-auto bg-secondary border border-border rounded-2xl flex items-center justify-center text-primary">
                    <service.icon className="w-8 h-8" />
                  </div>
                  <h3 className="font-serif-title text-xl font-bold text-foreground">
                    {service.title}
                  </h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">
                    {service.description}
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
