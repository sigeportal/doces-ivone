import React from "react";
import { Link, useLocation } from "react-router-dom";
import { createPageUrl } from "@/utils";
import { CakeSlice, ShoppingBag, ClipboardList, User } from "lucide-react";
import { useOrderNotifications } from "@/components/notifications/useOrderNotifications";
import InAppNotifications from "@/components/notifications/InAppNotifications";
import { useCartCount } from "@/components/cart/useCartCount";
import { Badge } from "@/components/ui/badge";
import { useTheme } from "@/hooks/useTheme";
import ThemeToggle from "@/components/ThemeToggle";
import InstallPwaPrompt from "@/components/pwa/InstallPwaPrompt";

export default function Layout({ children }) {
  const location = useLocation();
  const { currentLogo, logo1, isDark } = useTheme();

  // Hook de notificações global
  const { inAppNotifications, dismissInAppNotification } = useOrderNotifications(30000);

  // Hook de contagem do carrinho
  const cartCount = useCartCount();

  // Contagem de notificações não lidas
  const unreadNotifications = inAppNotifications.length;

  const desktopNavItems = [
    { name: "Vitrine & Cardápio", url: createPageUrl("Menu") },
    { name: "Meus Pedidos", url: createPageUrl("Pedidos"), badge: unreadNotifications },
    { name: "Meu Perfil", url: createPageUrl("Perfil") },
  ];

  const mobileNavItems = [
    { name: "Vitrine", url: createPageUrl("Menu"), icon: CakeSlice },
    { name: "Sacola", url: createPageUrl("Carrinho"), icon: ShoppingBag, badge: cartCount },
    { name: "Pedidos", url: createPageUrl("Pedidos"), icon: ClipboardList, badge: unreadNotifications },
    { name: "Perfil", url: createPageUrl("Perfil"), icon: User },
  ];

  const isGoogleLoginPage = location.pathname.toLowerCase() === createPageUrl("GoogleLogin").toLowerCase();
  const hideNavigation = isGoogleLoginPage;

  const isRouteActive = (url) => location.pathname.toLowerCase() === url.toLowerCase();

  return (
    <div className="min-h-screen bg-background text-foreground transition-colors duration-300 flex flex-col w-full max-w-full overflow-x-hidden">
      {/* Notificações In-App */}
      <InAppNotifications
        notifications={inAppNotifications}
        onDismiss={dismissInAppNotification}
      />

      {!hideNavigation && (
        <>
          {/* Faixa Superior de Confeitaria */}
          <div
            className={`py-1.5 px-3 sm:px-4 text-center text-[10px] sm:text-xs font-semibold tracking-wide transition-colors w-full break-words leading-tight ${
              isDark
                ? "bg-[#260C0E] text-[#D4AF37] border-b border-[#3D181C]"
                : "bg-[#6B7666] text-white"
            }`}
          >
            {isDark ? "✨" : "🌿"} Doces e Bolos Artesanais sob encomenda & pronta entrega • Entrega estimada: 30-45 min
          </div>

          {/* Header Principal */}
          <header
            className={`sticky top-0 z-40 backdrop-blur-md border-b transition-colors w-full ${
              isDark
                ? "bg-[#260C0E]/95 border-[#3D181C] shadow-xl"
                : "bg-white/95 border-[#E2E7E0] shadow-sm"
            }`}
          >
            <div className="max-w-6xl mx-auto px-3 sm:px-4 h-20 flex items-center justify-between gap-2 sm:gap-4 w-full">
              <Link
                to={createPageUrl("Menu")}
                className="flex items-center gap-3 hover:opacity-95 transition-opacity min-w-0"
              >
                <div
                  className={`w-12 h-12 sm:w-14 sm:h-14 rounded-2xl overflow-hidden border shadow-sm p-1 flex items-center justify-center shrink-0 ${
                    isDark
                      ? "bg-[#1A0809] border-[#D4AF37]/35"
                      : "bg-white border-[#D8DFD6]"
                  }`}
                >
                  <img
                    src={currentLogo}
                    alt="Doces Ivone"
                    className="w-full h-full object-contain rounded-xl"
                  />
                </div>
                <div className="min-w-0">
                  <span
                    className={`font-serif-title text-xl sm:text-2xl font-bold tracking-tight block leading-none truncate ${
                      isDark ? "text-[#F5EDE4]" : "text-[#4F5A4A]"
                    }`}
                  >
                    DOCES IVONE
                  </span>
                  <span className="text-[10px] sm:text-[11px] uppercase tracking-widest text-primary font-bold mt-1 block truncate">
                    Confeitaria & Afeto
                  </span>
                </div>
              </Link>

              {/* Navegação Central Desktop */}
              <nav className="hidden md:flex items-center gap-8 text-sm font-semibold">
                {desktopNavItems.map((item) => {
                  const active = isRouteActive(item.url);
                  return (
                    <Link
                      key={item.name}
                      to={item.url}
                      className={`relative py-1 transition-colors flex items-center gap-1.5 ${
                        active
                          ? isDark
                            ? "text-[#D4AF37] border-b-2 border-[#D4AF37] font-bold"
                            : "text-[#4F5A4A] border-b-2 border-[#6B7666] font-bold"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      <span>{item.name}</span>
                      {item.badge > 0 && (
                        <span className="bg-primary text-primary-foreground text-[10px] font-black px-1.5 py-0.5 rounded-full">
                          {item.badge > 9 ? "9+" : item.badge}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </nav>

              {/* Ações à Direita */}
              <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
                <ThemeToggle />

                <Link
                  to={createPageUrl("Carrinho")}
                  className={`relative px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-full border flex items-center gap-2 transition-all shadow-sm ${
                    isDark
                      ? "bg-[#351316] hover:bg-[#42181C] border-[#D4AF37]/30 text-[#F5EDE4]"
                      : "bg-[#F4F6F3] hover:bg-[#EBF0EA] border-[#D8DFD6] text-[#4F5A4A]"
                  }`}
                >
                  <span className="text-sm" aria-hidden="true">🛍️</span>
                  <span className="hidden sm:inline text-xs font-bold">Sacola</span>
                  <span className="bg-primary text-primary-foreground font-black text-[11px] px-2 py-0.5 rounded-full shadow-sm min-w-[1.35rem] text-center">
                    {cartCount}
                  </span>
                </Link>
              </div>
            </div>
          </header>
        </>
      )}

      {/* Conteúdo Principal */}
      <main className="flex-1 w-full max-w-full overflow-x-hidden">
        {children}
      </main>

      {/* Rodapé Confeitaria */}
      {!hideNavigation && (
        <footer
          className={`bg-[#260C0E] text-[#F5EDE4] py-10 sm:py-12 px-4 pb-28 md:pb-12 border-t-4 transition-colors mt-12 ${
            isDark ? "border-[#D4AF37]/60" : "border-[#6B7666]"
          }`}
        >
          <div className="max-w-6xl mx-auto flex flex-col md:flex-row items-center justify-between gap-6">
            <div className="flex items-center gap-4 text-center sm:text-left flex-col sm:flex-row">
              <div className="h-16 w-16 rounded-2xl overflow-hidden border border-[#D4AF37]/30 bg-[#1A0809] p-1 flex items-center justify-center shrink-0 shadow-md">
                <img
                  src={logo1}
                  alt="Doces Ivone"
                  className="w-full h-full object-contain rounded-xl"
                />
              </div>
              <div>
                <h3 className="font-serif-title text-xl font-bold tracking-wide text-[#F5EDE4]">
                  DOCES IVONE
                </h3>
                <p className="text-xs sm:text-sm text-[#C5B7A8] mt-0.5">
                  Doces, bolos e sobremesas artesanais com sabor inesquecível
                </p>
              </div>
            </div>

            <div className="text-center md:text-right text-xs text-[#C5B7A8] space-y-1">
              <p>Atendimento & Pedidos Online</p>
              <p className="text-[#D4AF37] font-bold">
                Feito à mão todos os dias com carinho
              </p>
            </div>
          </div>
        </footer>
      )}

      {/* Barra de Navegação Inferior (Mobile) */}
      {!hideNavigation && (
        <nav className="fixed bottom-0 left-0 right-0 bg-card/95 backdrop-blur-md border-t border-border md:hidden z-50 safe-area-pb shadow-lg">
          <div className="flex justify-around py-2 px-2">
            {mobileNavItems.map((item) => {
              const active = isRouteActive(item.url);
              return (
                <Link
                  key={item.name}
                  to={item.url}
                  className={`flex flex-col items-center py-1.5 px-3.5 rounded-2xl transition-all relative ${
                    active
                      ? "text-primary bg-primary/10 font-bold"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  <div className="relative">
                    <item.icon className="w-5 h-5 mb-0.5" />
                    {item.badge > 0 && (
                      <Badge className="absolute -top-2 -right-2.5 h-4 min-w-4 px-1 flex items-center justify-center text-[10px] bg-primary text-primary-foreground border-2 border-card">
                        {item.badge > 9 ? "9+" : item.badge}
                      </Badge>
                    )}
                  </div>
                  <span className="text-[11px]">{item.name}</span>
                </Link>
              );
            })}
          </div>
        </nav>
      )}

      {/* Aviso / Instalação do PWA */}
      <InstallPwaPrompt />
    </div>
  );
}
