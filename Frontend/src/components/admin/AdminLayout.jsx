import React, { useState, useEffect } from 'react';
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
  X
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
    { to: '/admin/pedidos', label: 'Pedidos ao Vivo', icon: ShoppingBag, badge: 'Live' },
    { to: '/admin/historico', label: 'Histórico', icon: Clock },
    { to: '/admin/cardapio', label: 'Cardápio', icon: UtensilsCrossed },
    { to: '/admin/configuracoes', label: 'Configurações', icon: Settings },
  ];

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      {/* Topbar Superior */}
      <header className="sticky top-0 z-40 border-b border-border bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/75">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          
          {/* Logo e Nome */}
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="md:hidden p-2 rounded-lg text-muted-foreground hover:bg-muted"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <MenuIcon className="w-5 h-5" />}
            </button>

            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl overflow-hidden border border-border shadow-sm flex items-center justify-center bg-card shrink-0">
                <img src={currentLogo} alt="Doces Ivone" className="w-full h-full object-contain" />
              </div>
              <div>
                <h1 className="font-extrabold text-sm sm:text-base tracking-tight leading-none">
                  DOCES IVONE
                </h1>
                <p className="text-[10px] text-muted-foreground uppercase font-semibold tracking-wider">
                  Painel de Gestão
                </p>
              </div>
            </div>
          </div>

          {/* Centro: Switch de Loja Aberta/Pausada */}
          <div className="hidden sm:flex items-center">
            <button
              onClick={() => setStoreOpen(!storeOpen)}
              className={`flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-bold border transition-all ${
                storeOpen
                  ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/30 hover:bg-emerald-500/20'
                  : 'bg-rose-500/10 text-rose-500 border-rose-500/30 hover:bg-rose-500/20'
              }`}
            >
              <span className={`w-2 h-2 rounded-full ${storeOpen ? 'bg-emerald-500 animate-pulse' : 'bg-rose-500'}`} />
              <span>{storeOpen ? 'LOJA ABERTA' : 'LOJA PAUSADA'}</span>
              <Power className="w-3.5 h-3.5 ml-0.5 opacity-80" />
            </button>
          </div>

          {/* Lado Direito: Ações rápidas */}
          <div className="flex items-center gap-2">
            {/* Indicador de última atualização */}
            {lastUpdated && (
              <span className="hidden lg:inline text-[11px] text-muted-foreground">
                Atualizado: {lastUpdated.toLocaleTimeString('pt-BR')}
              </span>
            )}

            {/* Botão de Som Mudo / Ativo */}
            {onToggleMute && (
              <button
                onClick={onToggleMute}
                title={isMuted ? 'Ativar alerta sonoro' : 'Silenciar alerta'}
                className={`p-2 rounded-lg border text-xs font-medium transition-colors ${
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
                onClick={onRefresh}
                disabled={isRefreshing}
                title="Recarregar pedidos agora"
                className="p-2 rounded-lg border border-border hover:bg-muted text-muted-foreground transition-colors disabled:opacity-50"
              >
                <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin text-primary' : ''}`} />
              </button>
            )}

            {/* Botão de Alternar Tema (Light / Dark) */}
            <ThemeToggle />

            {/* Logout */}
            <button
              onClick={handleLogout}
              title={`Sair (${session?.username || 'Admin'})`}
              className="p-2 rounded-lg border border-border hover:bg-rose-500/10 hover:text-rose-500 hover:border-rose-500/30 text-muted-foreground transition-colors"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Menu de Navegação Horizontal */}
        <nav className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 hidden md:flex items-center gap-1 -mb-px">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors ${
                  isActive
                    ? 'border-primary text-primary bg-primary/5'
                    : 'border-transparent text-muted-foreground hover:text-foreground hover:border-muted-foreground/30'
                }`
              }
            >
              <item.icon className="w-4 h-4" />
              <span>{item.label}</span>
              {item.badge && (
                <span className="px-1.5 py-0.2 rounded-full text-[9px] font-bold bg-primary/20 text-primary uppercase">
                  {item.badge}
                </span>
              )}
            </NavLink>
          ))}
        </nav>
      </header>

      {/* Menu Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden border-b border-border bg-card p-4 space-y-2">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setMobileMenuOpen(false)}
              className={({ isActive }) =>
                `flex items-center justify-between p-2.5 rounded-lg text-sm font-semibold transition-colors ${
                  isActive
                    ? 'bg-primary/10 text-primary'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                }`
              }
            >
              <div className="flex items-center gap-2.5">
                <item.icon className="w-4 h-4" />
                <span>{item.label}</span>
              </div>
              <ChevronRight className="w-4 h-4 opacity-50" />
            </NavLink>
          ))}
          <div className="pt-2 border-t border-border flex justify-between items-center">
            <span className="text-xs text-muted-foreground">Status da Loja:</span>
            <button
              onClick={() => setStoreOpen(!storeOpen)}
              className={`px-3 py-1 rounded-full text-xs font-bold border ${
                storeOpen
                  ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/30'
                  : 'bg-rose-500/10 text-rose-500 border-rose-500/30'
              }`}
            >
              {storeOpen ? 'ABERTA' : 'FECHADA'}
            </button>
          </div>
        </div>
      )}

      {/* Conteúdo Principal */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-4 sm:p-6 lg:p-8">
        {children}
      </main>
    </div>
  );
}
