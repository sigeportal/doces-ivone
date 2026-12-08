import React, { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Download, X, Smartphone } from "lucide-react";
import logo2 from "@/assets/logo_2.jpg";

export default function InstallPwaPrompt() {
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [isVisible, setIsVisible] = useState(false);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    // Detecta se já está rodando instalado como PWA standalone
    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      window.navigator.standalone === true;

    if (isStandalone) {
      return;
    }

    // Detecta se foi dispensado recentemente
    const dismissed = sessionStorage.getItem("pwa_prompt_dismissed");
    if (dismissed) {
      return;
    }

    // Detecta iOS
    const userAgent = window.navigator.userAgent.toLowerCase();
    const isIosDevice = /iphone|ipad|ipod/.test(userAgent);
    setIsIOS(isIosDevice);

    const handleBeforeInstallPrompt = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
      setIsVisible(true);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);

    // Se for iOS Safari e não estiver em standalone, mostra a dica após alguns segundos
    if (isIosDevice && !isStandalone) {
      const timer = setTimeout(() => {
        setIsVisible(true);
      }, 3000);
      return () => clearTimeout(timer);
    }

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    };
  }, []);

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;

    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === "accepted") {
      setIsVisible(false);
    }
    setDeferredPrompt(null);
  };

  const handleDismiss = () => {
    setIsVisible(false);
    sessionStorage.setItem("pwa_prompt_dismissed", "true");
  };

  if (!isVisible) return null;

  return (
    <div className="fixed bottom-20 left-4 right-4 z-50 md:bottom-6 md:right-6 md:left-auto md:max-w-md animate-in slide-in-from-bottom duration-300">
      <div className="bg-card text-foreground border-2 border-primary/30 rounded-3xl p-4 shadow-2xl backdrop-blur-md flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-12 h-12 rounded-2xl overflow-hidden border border-border shrink-0 bg-white p-0.5">
            <img src={logo2} alt="Doces Ivone" className="w-full h-full object-contain rounded-xl" />
          </div>
          <div className="min-w-0">
            <h4 className="font-bold text-xs sm:text-sm truncate text-foreground">
              Instalar App Doces Ivone
            </h4>
            <p className="text-[11px] text-muted-foreground line-clamp-1">
              {isIOS
                ? "Toque em Compartilhar e 'Adicionar à Tela de Início'"
                : "Acesso rápido com 1 toque no seu celular"}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {!isIOS && deferredPrompt && (
            <Button
              onClick={handleInstallClick}
              size="sm"
              className="rounded-xl px-3 py-1.5 h-8 text-xs font-bold gap-1 bg-primary text-primary-foreground shadow-md"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Instalar</span>
            </Button>
          )}

          <button
            onClick={handleDismiss}
            className="p-1 rounded-full text-muted-foreground hover:text-foreground"
            aria-label="Fechar aviso"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
