import React, { useState, useEffect } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Bell, X } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

export default function NotificationPrompt({ onAllow, onDismiss }) {
  const [show, setShow] = useState(false);

  useEffect(() => {
    const dismissed = localStorage.getItem("notification_prompt_dismissed");
    const hasPermission = Notification?.permission === "granted";

    if (!dismissed && !hasPermission && "Notification" in window) {
      const timer = setTimeout(() => setShow(true), 3000);
      return () => clearTimeout(timer);
    }
  }, []);

  const handleAllow = async () => {
    const granted = await onAllow();
    if (granted) {
      setShow(false);
    }
  };

  const handleDismiss = () => {
    localStorage.setItem("notification_prompt_dismissed", "true");
    setShow(false);
    onDismiss?.();
  };

  return (
    <AnimatePresence>
      {show && (
        <motion.div
          initial={{ opacity: 0, y: 50 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 50 }}
          className="fixed bottom-24 md:bottom-6 left-4 right-4 md:left-auto md:right-6 z-50 max-w-md"
        >
          <Card className="rounded-3xl shadow-2xl border border-border bg-card text-foreground">
            <CardContent className="p-4 sm:p-5">
              <div className="flex items-start gap-3.5">
                <div className="w-11 h-11 bg-primary text-primary-foreground rounded-2xl flex items-center justify-center flex-shrink-0">
                  <Bell className="w-5 h-5" />
                </div>

                <div className="flex-1 min-w-0">
                  <h3 className="font-serif-title font-bold text-foreground mb-1 text-base">
                    Acompanhar pedido ao vivo?
                  </h3>
                  <p className="text-muted-foreground text-xs mb-3.5 leading-relaxed">
                    Ative os avisos para saber quando seus doces entrarem em preparo e saírem para entrega.
                  </p>

                  <div className="flex gap-2.5">
                    <Button
                      size="sm"
                      className="rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground flex-1 text-xs font-bold"
                      onClick={handleAllow}
                    >
                      Ativar Avisos
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="rounded-xl border-border flex-1 text-xs"
                      onClick={handleDismiss}
                    >
                      Agora não
                    </Button>
                  </div>
                </div>

                <Button
                  variant="ghost"
                  size="icon"
                  className="flex-shrink-0 h-7 w-7 text-muted-foreground hover:text-foreground"
                  onClick={handleDismiss}
                >
                  <X className="w-4 h-4" />
                </Button>
              </div>
            </CardContent>
          </Card>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
