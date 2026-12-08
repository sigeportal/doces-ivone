import React, { useState, useEffect } from "react";
import { AuthService } from "@/components/api/services";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { User as UserIcon, Phone, MapPin, Mail, LogOut, Sparkles, Smartphone, Download } from "lucide-react";
import { createPageUrl } from "@/utils";
import AuthModal from "../components/auth/AuthModal";

export default function Perfil() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [userData, setUserData] = useState({
    name: "",
    email: "",
    phone: "",
    address: "",
  });

  useEffect(() => {
    loadUserData();

    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      window.navigator.standalone === true;
    setIsInstalled(isStandalone);

    const handleBeforeInstall = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    return () => window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
  }, []);

  const handleInstallApp = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === "accepted") {
        setIsInstalled(true);
      }
      setDeferredPrompt(null);
    } else {
      alert(
        "Para instalar no seu celular:\n\n• No Android/Chrome: Toque nos três pontinhos no topo e selecione 'Instalar aplicativo' ou 'Adicionar à tela inicial'.\n• No iPhone/Safari: Toque no ícone de Compartilhar (quadrado com seta para cima) e escolha 'Adicionar à Tela de Início'."
      );
    }
  };

  const loadUserData = async () => {
    try {
      const currentUser = await AuthService.getCurrentUser();
      if (!currentUser?.id) {
        setUser(null);
      } else {
        setUser(currentUser);
        setUserData({
          name: currentUser.name || "",
          email: currentUser.email || "",
          phone: currentUser.phone || "",
          address: currentUser.address || "",
        });
      }
    } catch (error) {
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await AuthService.updateProfile({
        phone: userData.phone,
        address: userData.address,
      });
      alert("Dados atualizados com sucesso!");
      await loadUserData();
    } catch (error) {
      alert("Erro ao salvar dados. Tente novamente.");
    }
    setSaving(false);
  };

  const handleLogout = async () => {
    try {
      await AuthService.logout();
    } catch (error) {
      localStorage.removeItem("user_session");
    } finally {
      setUser(null);
      window.location.href = createPageUrl("Menu");
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center min-h-96">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary" />
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto px-4 py-8 sm:py-10">
      <div className="mb-8">
        <h1 className="font-serif-title text-2xl sm:text-3xl font-bold text-foreground mb-1">
          Meu Perfil
        </h1>
        <p className="text-muted-foreground text-xs sm:text-sm">
          Mantenha seu endereço e telefone atualizados para entregas rápidas
        </p>
      </div>

      {!user ? (
        <Card className="rounded-3xl bg-card border border-border shadow-sm text-center py-12 px-6 max-w-lg mx-auto">
          <CardContent className="space-y-4">
            <div className="w-16 h-16 rounded-full bg-secondary border border-border flex items-center justify-center mx-auto text-primary">
              <UserIcon className="w-8 h-8" />
            </div>
            <h2 className="font-serif-title text-xl sm:text-2xl font-bold text-foreground">
              Acesse sua Conta
            </h2>
            <p className="text-muted-foreground text-xs sm:text-sm leading-relaxed max-w-md mx-auto">
              Faça login para salvar seus dados de entrega, endereço e agilizar seus próximos pedidos de bolos e doces.
            </p>
            <div className="pt-2">
              <Button
                onClick={() => setShowAuthModal(true)}
                className="rounded-full px-8 py-5 bg-primary hover:bg-primary/90 text-primary-foreground font-bold shadow-md shadow-primary/25 text-sm"
              >
                Entrar com Google / E-mail
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card className="rounded-3xl bg-card border border-border shadow-sm overflow-hidden">
          <CardHeader className="bg-secondary/60 border-b border-border p-5 sm:p-6">
            <CardTitle className="flex items-center gap-3.5">
              <div className="w-12 h-12 bg-primary text-primary-foreground rounded-2xl flex items-center justify-center shadow-sm flex-shrink-0">
                <UserIcon className="w-6 h-6" />
              </div>
              <div>
                <span className="font-serif-title text-lg text-foreground block">
                  Informações Pessoais
                </span>
                <p className="text-xs font-normal text-muted-foreground mt-0.5">
                  Cliente Doces Ivone — Confeitaria & Afeto
                </p>
              </div>
            </CardTitle>
          </CardHeader>

          <CardContent className="p-5 sm:p-6 space-y-6">
            {/* Dados Básicos */}
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <Label className="flex items-center gap-2 text-xs font-semibold mb-1">
                  <UserIcon className="w-3.5 h-3.5 text-primary" />
                  Nome Completo
                </Label>
                <Input
                  value={userData.name}
                  disabled
                  className="bg-muted/60 border-border rounded-xl text-sm"
                />
              </div>
              <div>
                <Label className="flex items-center gap-2 text-xs font-semibold mb-1">
                  <Mail className="w-3.5 h-3.5 text-primary" />
                  E-mail
                </Label>
                <Input
                  value={userData.email}
                  disabled
                  className="bg-muted/60 border-border rounded-xl text-sm"
                />
              </div>
            </div>

            {/* Dados Editáveis */}
            <div className="space-y-4 pt-4 border-t border-border">
              <h3 className="font-serif-title font-bold text-foreground text-base">
                Dados para Entrega
              </h3>

              <div>
                <Label htmlFor="phone" className="flex items-center gap-2 text-xs font-semibold mb-1">
                  <Phone className="w-3.5 h-3.5 text-primary" />
                  Telefone / WhatsApp
                </Label>
                <Input
                  id="phone"
                  value={userData.phone}
                  onChange={(e) => setUserData({ ...userData, phone: e.target.value })}
                  placeholder="(67) 99999-9999"
                  className="rounded-xl bg-background border-border text-sm"
                />
              </div>

              <div>
                <Label htmlFor="address" className="flex items-center gap-2 text-xs font-semibold mb-1">
                  <MapPin className="w-3.5 h-3.5 text-primary" />
                  Endereço Principal
                </Label>
                <Input
                  id="address"
                  value={userData.address}
                  onChange={(e) => setUserData({ ...userData, address: e.target.value })}
                  placeholder="Rua, número, complemento e bairro"
                  className="rounded-xl bg-background border-border text-sm"
                />
              </div>
            </div>

            {/* Botões de Ação */}
            <div className="flex flex-col sm:flex-row gap-3 pt-4 border-t border-border">
              <Button
                className="flex-1 rounded-2xl bg-primary hover:bg-primary/90 text-primary-foreground py-5 font-bold shadow-md shadow-primary/20"
                onClick={handleSave}
                disabled={saving}
              >
                {saving ? "Salvando..." : "Salvar Alterações"}
              </Button>

              <Button
                variant="outline"
                className="rounded-2xl flex items-center justify-center gap-2 border-border text-destructive hover:bg-destructive/10 py-5"
                onClick={handleLogout}
              >
                <LogOut className="w-4 h-4" />
                Sair da Conta
              </Button>
            </div>

            {/* Atalho para Instalação no Celular */}
            {!isInstalled && (
              <div className="rounded-2xl bg-primary/10 border border-primary/25 p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-primary text-primary-foreground flex items-center justify-center flex-shrink-0">
                    <Smartphone className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="font-serif-title font-bold text-sm text-foreground">
                      Instalar o Aplicativo Doces Ivone
                    </h4>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Abra mais rápido direto da sua tela inicial como um app
                    </p>
                  </div>
                </div>
                <Button
                  type="button"
                  onClick={handleInstallApp}
                  className="w-full sm:w-auto rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground font-bold text-xs h-9 px-4 flex items-center justify-center gap-1.5 shadow-sm"
                >
                  <Download className="w-3.5 h-3.5" />
                  Instalar App
                </Button>
              </div>
            )}

            <div className="bg-secondary/60 border border-border p-4 rounded-2xl flex items-start gap-2.5">
              <Sparkles className="w-4 h-4 text-primary mt-0.5 flex-shrink-0" />
              <p className="text-xs text-muted-foreground leading-relaxed">
                <strong className="text-foreground">Dica:</strong> Deixe seu endereço completo salvo para finalizar suas próximas encomendas de bolos e doces em poucos segundos!
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Modal de Login */}
      <AuthModal
        isOpen={showAuthModal}
        onClose={() => setShowAuthModal(false)}
        onSuccess={() => loadUserData()}
        title="Entre para ver seu perfil"
      />
    </div>
  );
}
