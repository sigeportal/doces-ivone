import { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { 
  ShoppingBag, 
  Clock, 
  UtensilsCrossed, 
  Settings, 
  LogOut, 
  Volume2, 
  VolumeX, 
  RefreshCw, 
  Power,
  ChevronRight,
  Menu as MenuIcon,
  X,
  Store
} from 'lucide-react';
import { AdminAuthService } from '@/services/adminAuth';
import { useTheme } from '@/hooks/useTheme';
import ThemeToggle from '@/components/ThemeToggle';

export default function AdminLayout({ 
  children, 
  isMuted = false, 
  onToggleMute, 
  onRefresh, 
  isRefreshing = false,
  lastUpdated
}) {
  const navigate = useNavigate();
  const { currentLogo } = useTheme();
  const session = AdminAuthService.getSession();
  const [storeOpen, setStoreOpen] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleLogout = () => {
    AdminAuthService.logout();
    navigate('/admin/login', { replace: true });
  };

  const navItems = [
    { to: '/admin/pdv', label: 'PDV', icon: Store },
    { to: '/admin/pedidos', label: 'Pedidos ao Vivo', icon: ShoppingBag, badge: 'Live' },
    { to: '/admin/historico', label: 'Histórico', icon: Clock },
    { to: '/admin/cardapio', label: 'Cardápio', icon: UtensilsCrossed },
    { to: '/admin/configuracoes', label: 'Configurações', icon: Settings },
  ];

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col w-full overflow-x-hidden">
      {/* Topbar Superior */}
      <header className="sticky top-0 z-40 border-b border-border bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/75">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2 sm:gap-4">
          
          {/* Logo e Nome */}
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              aria-label={mobileMenuOpen ? 'Fechar menu' : 'Abrir menu'}
              aria-expanded={mobileMenuOpen}
              className="md:hidden h-9 w-9 inline-flex items-center justify-center rounded-lg border border-border/60 text-muted-foreground hover:bg-muted shrink-0 transition-colors"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <MenuIcon className="w-5 h-5" />}
            </button>

            <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
              <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl overflow-hidden border border-border shadow-sm flex items-center justify-center bg-card shrink-0">
                <img src={currentLogo} alt="Doces Ivone" className="w-full h-full object-contain" />
              </div>
              <div className="min-w-0">
                <h1 className="font-extrabold text-[13px] sm:text-base tracking-tight leading-none truncate">
                  DOCES IVONE
                </h1>
                <p className="text-[9px] sm:text-[10px] text-muted-foreground uppercase font-semibold tracking-wider truncate mt-0.5">
                  Painel de Gestão
                </p>
              </div>
            </div>
          </div>

          {/* Centro: Switch de Loja Aberta/Pausada */}
          <div className="hidden sm:flex items-center shrink-0">
            <button
              type="button"
              onClick={() => setStoreOpen(!storeOpen)}
              className={`h-9 flex items-center gap-2 px-3.5 rounded-full text-xs font-bold border transition-all whitespace-nowrap ${
                storeOpen
                  ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/30 hover:bg-emerald-500/20'
                  : 'bg-rose-500/10 text-rose-500 border-rose-500/30 hover:bg-rose-500/20'
              }`}
            >
              <span className={`w-2 h-2 rounded-full shrink-0 ${storeOpen ? 'bg-emerald-500 animate-pulse' : 'bg-rose-500'}`} />
              <span>{storeOpen ? 'LOJA ABERTA' : 'LOJA PAUSADA'}</span>
              <Power className="w-3.5 h-3.5 ml-0.5 opacity-80 shrink-0" />
            </button>
          </div>

          {/* Lado Direito: Ações rápidas */}
          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            {/* Indicador de última atualização */}
            {lastUpdated && (
              <span className="hidden xl:inline text-[11px] text-muted-foreground whitespace-nowrap mr-1">
                Atualizado: {lastUpdated.toLocaleTimeString('pt-BR')}
              </span>
            )}

            {/* Botão de Som Mudo / Ativo */}
            {onToggleMute && (
              <button
                type="button"
                onClick={onToggleMute}
                title={isMuted ? 'Ativar alerta sonoro' : 'Silenciar alerta'}
                aria-label={isMuted ? 'Ativar alerta sonoro' : 'Silenciar alerta'}
                className={`h-9 w-9 inline-flex items-center justify-center rounded-lg border text-xs font-medium transition-colors shrink-0 ${
                  isMuted 
                    ? 'border-rose-500/30 bg-rose-500/10 text-rose-500 hover:bg-rose-500/20' 
                    : 'border-border hover:bg-muted text-muted-foreground'
                }`}
              >
                {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4 text-emerald-500" />}
              </button>
            )}

            {/* Botão de Recarregar Manual */}
            {onRefresh && (
              <button
                type="button"
                onClick={onRefresh}
                disabled={isRefreshing}
                title="Recarregar dados agora"
                aria-label="Recarregar dados agora"
                className="h-9 w-9 inline-flex items-center justify-center rounded-lg border border-border hover:bg-muted text-muted-foreground transition-colors disabled:opacity-50 shrink-0"
              >
                <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin text-primary' : ''}`} />
              </button>
            )}

            {/* Botão de Alternar Tema (Light / Dark) */}
            <ThemeToggle className="h-9 w-9 px-0 sm:w-auto sm:px-3 justify-center shrink-0" />

            {/* Logout */}
            <button
              type="button"
              onClick={handleLogout}
              title={`Sair (${session?.username || 'Admin'})`}
              aria-label={`Sair (${session?.username || 'Admin'})`}
              className="h-9 w-9 inline-flex items-center justify-center rounded-lg border border-border hover:bg-rose-500/10 hover:text-rose-500 hover:border-rose-500/30 text-muted-foreground transition-colors shrink-0"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Faixa Compacta de Status no Mobile (< 640px) */}
        <div className="sm:hidden border-t border-border/60 bg-muted/20 px-4 py-1.5 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setStoreOpen(!storeOpen)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border transition-all ${
              storeOpen
                ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
                : 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/30'
            }`}
          >
            <span className={`w-1.5 h-1.5 rounded-full ${storeOpen ? 'bg-emerald-500 animate-pulse' : 'bg-rose-500'}`} />
            <span>{storeOpen ? 'LOJA ABERTA' : 'LOJA PAUSADA'}</span>
          </button>
          <span className="text-[11px] text-muted-foreground truncate">
            {lastUpdated ? `Atualizado: ${lastUpdated.toLocaleTimeString('pt-BR')}` : session?.username || 'Admin'}
          </span>
        </div>

        {/* Menu de Navegação Horizontal */}
        <nav className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 hidden md:flex items-center gap-1 -mb-px overflow-x-auto hide-scrollbar">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'border-primary text-primary bg-primary/5'
                    : 'border-transparent text-muted-foreground hover:text-foreground hover:border-muted-foreground/30'
                }`
              }
            >
              <item.icon className="w-4 h-4 shrink-0" />
              <span>{item.label}</span>
              {item.badge && (
                <span className="px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-primary/20 text-primary uppercase leading-none">
                  {item.badge}
                </span>
              )}
            </NavLink>
          ))}
        </nav>
      </header>

      {/* Menu Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden border-b border-border bg-card px-4 py-3 space-y-1.5 shadow-sm">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setMobileMenuOpen(false)}
              className={({ isActive }) =>
                `flex items-center justify-between px-3 py-2.5 min-h-[44px] rounded-xl text-sm font-semibold transition-colors ${
                  isActive
                    ? 'bg-primary/10 text-primary'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                }`
              }
            >
              <div className="flex items-center gap-2.5">
                <item.icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
                {item.badge && (
                  <span className="px-1.5 py-0.5 rounded-full text-[9px] font-bold bg-primary/20 text-primary uppercase leading-none">
                    {item.badge}
                  </span>
                )}
              </div>
              <ChevronRight className="w-4 h-4 opacity-50 shrink-0" />
            </NavLink>
          ))}
          <div className="pt-2.5 mt-2 border-t border-border flex justify-between items-center gap-2">
            <span className="text-xs text-muted-foreground">
              Operador: <strong className="text-foreground">{session?.username || 'Admin'}</strong>
            </span>
            <button
              type="button"
              onClick={() => setStoreOpen(!storeOpen)}
              className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-colors ${
                storeOpen
                  ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
                  : 'bg-rose-500/10 text-rose-600 dark:text-rose-400 border-rose-500/30'
              }`}
            >
              {storeOpen ? 'ABERTA' : 'PAUSADA'}
            </button>
          </div>
        </div>
      )}

      {/* Conteúdo Principal */}
      <main className="flex-1 max-w-7xl w-full min-w-0 mx-auto px-4 py-4 sm:p-6 lg:p-8">
        {children}
      </main>
    </div>
  );
}
