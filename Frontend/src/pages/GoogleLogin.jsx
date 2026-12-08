import React, { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { motion } from "framer-motion";
import { createPageUrl } from "@/utils";
import { AlertCircle, Eye, EyeOff, Mail, Lock, User } from "lucide-react";
import { useTheme } from "@/hooks/useTheme";
import ThemeToggle from "@/components/ThemeToggle";
import { AuthService, getStoredUserSession } from "@/components/api/services";

// Configuração do Firebase
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

export default function GoogleLogin() {
  const { currentLogo, isDark } = useTheme();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [firebaseAuth, setFirebaseAuth] = useState(null);
  const [showConfigHelp, setShowConfigHelp] = useState(false);
  const [activeTab, setActiveTab] = useState("login");
  const [showPassword, setShowPassword] = useState(false);

  // Estados dos formulários de E-mail
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");

  const [registerName, setRegisterName] = useState("");
  const [registerEmail, setRegisterEmail] = useState("");
  const [registerPassword, setRegisterPassword] = useState("");
  const [registerConfirmPassword, setRegisterConfirmPassword] = useState("");

  useEffect(() => {
    const session = getStoredUserSession();
    if (session) {
      const params = new URLSearchParams(window.location.search);
      const redirectTarget = params.get("redirect") || "Menu";
      window.location.href = createPageUrl(redirectTarget);
      return;
    }

    const loadFirebase = async () => {
      try {
        const script1 = document.createElement("script");
        script1.src = "https://www.gstatic.com/firebasejs/10.7.1/firebase-app-compat.js";
        script1.async = true;
        document.head.appendChild(script1);

        const script2 = document.createElement("script");
        script2.src = "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth-compat.js";
        script2.async = true;
        document.head.appendChild(script2);

        await new Promise((resolve) => {
          script2.onload = resolve;
        });

        if (window.firebase && !window.firebase.apps.length) {
          window.firebase.initializeApp(firebaseConfig);
        }

        const auth = window.firebase.auth();
        await auth.setPersistence(window.firebase.auth.Auth.Persistence.LOCAL);
        setFirebaseAuth(auth);
      } catch (err) {
        setError("Erro ao inicializar sistema de login. Tente recarregar a página.");
      }
    };

    loadFirebase();
  }, []);

  // Salva a sessão na aplicação e redireciona
  const processSuccessfulAuth = async (user, displayName) => {
    const finalName =
      displayName ||
      user.displayName ||
      user.email?.split("@")[0] ||
      "Cliente";

    const apiUser = await AuthService.criaUsuario({
      displayName: finalName,
      email: user.email,
      phoneNumber: user.phoneNumber || "",
      address: "",
    });

    const numericId = Number(apiUser?.codigo ?? apiUser?.id);
    if (!Number.isInteger(numericId) || numericId <= 0) {
      throw new Error("Não foi possível vincular sua conta ao servidor. Tente novamente.");
    }

    AuthService.setSession({
      id: numericId,
      name: apiUser?.nome || finalName,
      email: apiUser?.email || user.email,
      phone: apiUser?.telefone || "",
      address: apiUser?.endereco || "",
      firebaseUid: user.uid,
    });

    const params = new URLSearchParams(window.location.search);
    const redirectTarget = params.get("redirect") || "Menu";
    window.location.href = createPageUrl(redirectTarget);
  };

  const mapAuthError = (err) => {
    setShowConfigHelp(false);
    switch (err.code) {
      case "auth/user-not-found":
      case "auth/wrong-password":
      case "auth/invalid-credential":
        return "E-mail ou senha incorretos.";
      case "auth/email-already-in-use":
        return "Este e-mail já está em uso. Tente fazer login.";
      case "auth/weak-password":
        return "A senha deve ter pelo menos 6 caracteres.";
      case "auth/invalid-email":
        return "Formato de e-mail inválido.";
      case "auth/configuration-not-found":
        setShowConfigHelp(true);
        return "Configuração do Firebase incompleta. Verifique se o provedor está habilitado no Console.";
      case "auth/unauthorized-domain":
        setShowConfigHelp(true);
        return "Domínio atual não autorizado nas configurações de autenticação do Firebase.";
      case "auth/popup-closed-by-user":
        return "Login com Google cancelado.";
      case "auth/popup-blocked":
        return "Pop-up bloqueado. Permita janelas pop-up para continuar.";
      default:
        return err.message || "Ocorreu um erro na autenticação.";
    }
  };

  // Login com E-mail e Senha
  const handleEmailLogin = async (e) => {
    e.preventDefault();
    if (!firebaseAuth) return;

    if (!loginEmail || !loginPassword) {
      setError("Preencha todos os campos.");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const userCredential = await firebaseAuth.signInWithEmailAndPassword(
        loginEmail.trim(),
        loginPassword
      );
      if (userCredential?.user) {
        await processSuccessfulAuth(userCredential.user);
      }
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  // Cadastro com E-mail e Senha
  const handleEmailRegister = async (e) => {
    e.preventDefault();
    if (!firebaseAuth) return;

    if (!registerName.trim() || !registerEmail.trim() || !registerPassword) {
      setError("Preencha todos os campos obrigatórios.");
      return;
    }

    if (registerPassword.length < 6) {
      setError("A senha deve conter no mínimo 6 caracteres.");
      return;
    }

    if (registerPassword !== registerConfirmPassword) {
      setError("As senhas não coincidem.");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const userCredential = await firebaseAuth.createUserWithEmailAndPassword(
        registerEmail.trim(),
        registerPassword
      );

      if (userCredential?.user) {
        const user = userCredential.user;
        try {
          if (user.updateProfile) {
            await user.updateProfile({ displayName: registerName.trim() });
          }
        } catch {
          // Ignora falha silenciosa de updateProfile
        }
        await processSuccessfulAuth(user, registerName.trim());
      }
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  // Login com Google
  const handleGoogleLogin = async () => {
    if (!firebaseAuth) {
      setError("Sistema de autenticação ainda carregando. Aguarde um instante...");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const provider = new window.firebase.auth.GoogleAuthProvider();
      provider.addScope("profile");
      provider.addScope("email");
      provider.setCustomParameters({
        prompt: "select_account",
      });

      const result = await firebaseAuth.signInWithPopup(provider);

      if (result && result.user) {
        await processSuccessfulAuth(result.user);
      } else {
        throw new Error("Login cancelado ou falhou.");
      }
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground flex items-center justify-center p-4 relative transition-colors duration-300">
      <div className="absolute top-6 right-6">
        <ThemeToggle />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45 }}
        className="w-full max-w-md my-8"
      >
        <Card className="rounded-3xl bg-card border border-border shadow-2xl">
          <CardHeader className="text-center pb-2 pt-8">
            <div className="flex justify-center mb-4">
              <div
                className={`h-24 w-24 rounded-3xl p-3 shadow-md border border-border flex items-center justify-center ${
                  isDark ? "bg-[#1A0809]" : "bg-white"
                }`}
              >
                <img
                  src={currentLogo}
                  alt="Doces Ivone"
                  className="h-full w-full object-contain"
                />
              </div>
            </div>
            <span className="text-[10px] font-bold uppercase tracking-[0.22em] text-primary">
              Confeitaria & Afeto
            </span>
            <CardTitle className="font-serif-title text-2xl sm:text-3xl font-bold text-foreground mt-1">
              Doces Ivone
            </CardTitle>
            <p className="text-xs sm:text-sm text-muted-foreground mt-1">
              Entre ou cadastre-se para fazer seu pedido
            </p>
          </CardHeader>

          <CardContent className="space-y-4 px-6 pb-8 pt-2">
            {error && (
              <Alert variant="destructive" className="rounded-2xl">
                <AlertCircle className="h-4 w-4" />
                <AlertDescription className="text-xs">{error}</AlertDescription>
              </Alert>
            )}

            {showConfigHelp && (
              <Alert className="rounded-2xl bg-secondary border-border">
                <AlertDescription className="text-xs text-foreground">
                  <strong>Configuração necessária no Firebase:</strong>
                  <ol className="mt-2 ml-4 list-decimal space-y-1 text-muted-foreground">
                    <li>
                      Acesse o{" "}
                      <a
                        href="https://console.firebase.google.com/project/doces-ivone/authentication/providers"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-primary underline font-medium"
                      >
                        Firebase Console
                      </a>
                    </li>
                    <li>
                      Vá em <strong>Authentication → Sign-in method</strong> e certifique-se de que os provedores estão habilitados
                    </li>
                    <li>
                      Em <strong>Settings → Authorized domains</strong>, verifique se o domínio do site está listado
                    </li>
                  </ol>
                </AlertDescription>
              </Alert>
            )}

            <Tabs value={activeTab} onValueChange={(val) => { setActiveTab(val); setError(""); }} className="w-full">
              <TabsList className="grid w-full grid-cols-2 rounded-2xl p-1 bg-muted">
                <TabsTrigger value="login" className="rounded-xl text-xs font-semibold py-2">
                  Entrar
                </TabsTrigger>
                <TabsTrigger value="register" className="rounded-xl text-xs font-semibold py-2">
                  Cadastrar
                </TabsTrigger>
              </TabsList>

              {/* Aba de Login por E-mail */}
              <TabsContent value="login" className="space-y-3 pt-3">
                <form onSubmit={handleEmailLogin} className="space-y-3">
                  <div className="space-y-1 text-left">
                    <Label htmlFor="login-email" className="text-xs font-medium text-muted-foreground">
                      E-mail
                    </Label>
                    <div className="relative">
                      <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                      <Input
                        id="login-email"
                        type="email"
                        placeholder="seu@email.com"
                        value={loginEmail}
                        onChange={(e) => setLoginEmail(e.target.value)}
                        required
                        className="pl-9 rounded-xl text-sm"
                      />
                    </div>
                  </div>

                  <div className="space-y-1 text-left">
                    <Label htmlFor="login-password" className="text-xs font-medium text-muted-foreground">
                      Senha
                    </Label>
                    <div className="relative">
                      <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                      <Input
                        id="login-password"
                        type={showPassword ? "text" : "password"}
                        placeholder="••••••••"
                        value={loginPassword}
                        onChange={(e) => setLoginPassword(e.target.value)}
                        required
                        className="pl-9 pr-10 rounded-xl text-sm"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  <Button
                    type="submit"
                    disabled={loading || !firebaseAuth}
                    className="w-full rounded-2xl py-5 text-sm font-bold shadow-md transition-all mt-2"
                  >
                    {loading ? (
                      <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white" />
                    ) : (
                      "Entrar com E-mail"
                    )}
                  </Button>
                </form>
              </TabsContent>

              {/* Aba de Cadastro por E-mail */}
              <TabsContent value="register" className="space-y-3 pt-3">
                <form onSubmit={handleEmailRegister} className="space-y-3">
                  <div className="space-y-1 text-left">
                    <Label htmlFor="register-name" className="text-xs font-medium text-muted-foreground">
                      Nome completo
                    </Label>
                    <div className="relative">
                      <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                      <Input
                        id="register-name"
                        type="text"
                        placeholder="Seu nome"
                        value={registerName}
                        onChange={(e) => setRegisterName(e.target.value)}
                        required
                        className="pl-9 rounded-xl text-sm"
                      />
                    </div>
                  </div>

                  <div className="space-y-1 text-left">
                    <Label htmlFor="register-email" className="text-xs font-medium text-muted-foreground">
                      E-mail
                    </Label>
                    <div className="relative">
                      <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                      <Input
                        id="register-email"
                        type="email"
                        placeholder="seu@email.com"
                        value={registerEmail}
                        onChange={(e) => setRegisterEmail(e.target.value)}
                        required
                        className="pl-9 rounded-xl text-sm"
                      />
                    </div>
                  </div>

                  <div className="space-y-1 text-left">
                    <Label htmlFor="register-password" className="text-xs font-medium text-muted-foreground">
                      Senha (mínimo 6 caracteres)
                    </Label>
                    <div className="relative">
                      <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                      <Input
                        id="register-password"
                        type={showPassword ? "text" : "password"}
                        placeholder="••••••••"
                        value={registerPassword}
                        onChange={(e) => setRegisterPassword(e.target.value)}
                        required
                        minLength={6}
                        className="pl-9 pr-10 rounded-xl text-sm"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                      >
                        {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1 text-left">
                    <Label htmlFor="register-confirm" className="text-xs font-medium text-muted-foreground">
                      Confirmar Senha
                    </Label>
                    <div className="relative">
                      <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                      <Input
                        id="register-confirm"
                        type={showPassword ? "text" : "password"}
                        placeholder="••••••••"
                        value={registerConfirmPassword}
                        onChange={(e) => setRegisterConfirmPassword(e.target.value)}
                        required
                        minLength={6}
                        className="pl-9 pr-10 rounded-xl text-sm"
                      />
                    </div>
                  </div>

                  <Button
                    type="submit"
                    disabled={loading || !firebaseAuth}
                    className="w-full rounded-2xl py-5 text-sm font-bold shadow-md transition-all mt-2"
                  >
                    {loading ? (
                      <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white" />
                    ) : (
                      "Criar Conta"
                    )}
                  </Button>
                </form>
              </TabsContent>
            </Tabs>

            {/* Divisor */}
            <div className="relative my-4">
              <div className="absolute inset-0 flex items-center">
                <span className="w-full border-t border-border" />
              </div>
              <div className="relative flex justify-center text-[11px] uppercase">
                <span className="bg-card px-3 text-muted-foreground font-semibold">
                  ou
                </span>
              </div>
            </div>

            {/* Botão Google */}
            <Button
              type="button"
              onClick={handleGoogleLogin}
              disabled={loading || !firebaseAuth}
              className="w-full rounded-2xl bg-white hover:bg-gray-50 text-gray-900 border border-border py-5 text-sm font-semibold flex items-center justify-center gap-3 shadow-sm transition-all"
            >
              {loading ? (
                <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-primary" />
              ) : (
                <>
                  <svg className="w-5 h-5" viewBox="0 0 24 24">
                    <path
                      fill="#4285F4"
                      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                    />
                  </svg>
                  Continuar com Google
                </>
              )}
            </Button>

            {!firebaseAuth && (
              <p className="text-center text-xs text-muted-foreground">
                Conectando ao sistema de autenticação...
              </p>
            )}

            <p className="text-center text-xs text-muted-foreground pt-2">
              Bolos, tortas e doces artesanais feitos com carinho 🌸
            </p>
          </CardContent>
        </Card>
      </motion.div>
    </div>
  );
}
