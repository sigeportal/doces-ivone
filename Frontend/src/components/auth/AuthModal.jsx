import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { AlertCircle, Eye, EyeOff, Mail, Lock, User, X } from "lucide-react";
import { useTheme } from "@/hooks/useTheme";
import { AuthService } from "@/components/api/services";

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

export default function AuthModal({ isOpen, onClose, onSuccess, title = "Identifique-se para continuar" }) {
  const { currentLogo, isDark } = useTheme();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [firebaseAuth, setFirebaseAuth] = useState(null);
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
    if (!isOpen) return;

    const loadFirebase = async () => {
      try {
        if (!window.firebase) {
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
        }

        if (window.firebase && !window.firebase.apps.length) {
          window.firebase.initializeApp(firebaseConfig);
        }

        const auth = window.firebase.auth();
        await auth.setPersistence(window.firebase.auth.Auth.Persistence.LOCAL);
        setFirebaseAuth(auth);
      } catch (err) {
        setError("Erro ao inicializar sistema de login.");
      }
    };

    loadFirebase();
  }, [isOpen]);

  const mapAuthError = (err) => {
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
      case "auth/popup-closed-by-user":
        return "Login com Google cancelado.";
      case "auth/popup-blocked":
        return "Pop-up bloqueado. Permita janelas pop-up para continuar.";
      default:
        return err.message || "Ocorreu um erro na autenticação.";
    }
  };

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

    const sessionData = AuthService.setSession({
      id: numericId,
      name: apiUser?.nome || finalName,
      email: apiUser?.email || user.email,
      phone: apiUser?.telefone || "",
      address: apiUser?.endereco || "",
      firebaseUid: user.uid,
    });

    onSuccess?.(sessionData);
    onClose();
  };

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
          // Ignora
        }
        await processSuccessfulAuth(user, registerName.trim());
      }
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
        {/* Backdrop */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="absolute inset-0 bg-black/70 backdrop-blur-sm"
          onClick={onClose}
        />

        {/* Modal Box */}
        <motion.div
          initial={{ scale: 0.95, opacity: 0, y: 20 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          exit={{ scale: 0.95, opacity: 0, y: 20 }}
          transition={{ type: "spring", stiffness: 320, damping: 28 }}
          className="relative z-10 w-full max-w-md bg-card text-foreground rounded-3xl border border-border shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
        >
          {/* Header */}
          <div className="p-5 pb-3 border-b border-border flex items-center justify-between sticky top-0 bg-card z-10">
            <div className="flex items-center gap-3">
              <div
                className={`w-10 h-10 rounded-2xl p-1.5 border border-border flex items-center justify-center flex-shrink-0 ${
                  isDark ? "bg-[#1A0809]" : "bg-white"
                }`}
              >
                <img src={currentLogo} alt="Doces Ivone" className="w-full h-full object-contain" />
              </div>
              <div>
                <h3 className="font-serif-title font-bold text-base sm:text-lg text-foreground">
                  Doces Ivone
                </h3>
                <p className="text-xs text-muted-foreground">{title}</p>
              </div>
            </div>

            <Button
              variant="ghost"
              size="icon"
              className="rounded-full h-8 w-8 text-muted-foreground hover:text-foreground"
              onClick={onClose}
            >
              <X className="w-4 h-4" />
            </Button>
          </div>

          {/* Body */}
          <div className="p-5 sm:p-6 overflow-y-auto space-y-4">
            {error && (
              <Alert variant="destructive" className="rounded-2xl py-2 px-3">
                <AlertCircle className="h-4 w-4" />
                <AlertDescription className="text-xs">{error}</AlertDescription>
              </Alert>
            )}

            {/* Google Login Principal */}
            <Button
              type="button"
              onClick={handleGoogleLogin}
              disabled={loading || !firebaseAuth}
              className="w-full rounded-2xl bg-white hover:bg-gray-50 text-gray-900 border border-border py-6 text-sm sm:text-base font-bold flex items-center justify-center gap-3 shadow-sm transition-all"
            >
              {loading ? (
                <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-primary" />
              ) : (
                <>
                  <svg className="w-5 h-5 flex-shrink-0" viewBox="0 0 24 24">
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

            <div className="relative my-3 text-center">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-border" />
              </div>
              <span className="relative bg-card px-3 text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">
                ou com e-mail
              </span>
            </div>

            {/* Tabs Login / Cadastro */}
            <Tabs value={activeTab} onValueChange={(val) => { setActiveTab(val); setError(""); }}>
              <TabsList className="grid grid-cols-2 rounded-2xl bg-muted p-1">
                <TabsTrigger value="login" className="rounded-xl text-xs font-bold">
                  Já tenho conta
                </TabsTrigger>
                <TabsTrigger value="register" className="rounded-xl text-xs font-bold">
                  Criar conta
                </TabsTrigger>
              </TabsList>

              {/* Aba Login */}
              <TabsContent value="login" className="mt-4 space-y-3">
                <form onSubmit={handleEmailLogin} className="space-y-3">
                  <div>
                    <Label className="text-xs font-semibold mb-1 block">E-mail</Label>
                    <div className="relative">
                      <Mail className="absolute left-3 top-3 w-4 h-4 text-muted-foreground" />
                      <Input
                        type="email"
                        value={loginEmail}
                        onChange={(e) => setLoginEmail(e.target.value)}
                        placeholder="seuemail@exemplo.com"
                        className="pl-9 rounded-xl bg-background border-border text-sm"
                        required
                      />
                    </div>
                  </div>

                  <div>
                    <Label className="text-xs font-semibold mb-1 block">Senha</Label>
                    <div className="relative">
                      <Lock className="absolute left-3 top-3 w-4 h-4 text-muted-foreground" />
                      <Input
                        type={showPassword ? "text" : "password"}
                        value={loginPassword}
                        onChange={(e) => setLoginPassword(e.target.value)}
                        placeholder="••••••••"
                        className="pl-9 pr-9 rounded-xl bg-background border-border text-sm"
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3 top-3 text-muted-foreground hover:text-foreground"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <Button
                    type="submit"
                    disabled={loading || !firebaseAuth}
                    className="w-full rounded-2xl bg-primary hover:bg-primary/90 text-primary-foreground py-5 font-bold text-sm shadow-md transition-all mt-2"
                  >
                    {loading ? "Entrando..." : "Entrar e Concluir"}
                  </Button>
                </form>
              </TabsContent>

              {/* Aba Cadastro */}
              <TabsContent value="register" className="mt-4 space-y-3">
                <form onSubmit={handleEmailRegister} className="space-y-3">
                  <div>
                    <Label className="text-xs font-semibold mb-1 block">Nome Completo</Label>
                    <div className="relative">
                      <User className="absolute left-3 top-3 w-4 h-4 text-muted-foreground" />
                      <Input
                        type="text"
                        value={registerName}
                        onChange={(e) => setRegisterName(e.target.value)}
                        placeholder="Seu nome"
                        className="pl-9 rounded-xl bg-background border-border text-sm"
                        required
                      />
                    </div>
                  </div>

                  <div>
                    <Label className="text-xs font-semibold mb-1 block">E-mail</Label>
                    <div className="relative">
                      <Mail className="absolute left-3 top-3 w-4 h-4 text-muted-foreground" />
                      <Input
                        type="email"
                        value={registerEmail}
                        onChange={(e) => setRegisterEmail(e.target.value)}
                        placeholder="seuemail@exemplo.com"
                        className="pl-9 rounded-xl bg-background border-border text-sm"
                        required
                      />
                    </div>
                  </div>

                  <div>
                    <Label className="text-xs font-semibold mb-1 block">Senha (mínimo 6 caracteres)</Label>
                    <div className="relative">
                      <Lock className="absolute left-3 top-3 w-4 h-4 text-muted-foreground" />
                      <Input
                        type={showPassword ? "text" : "password"}
                        value={registerPassword}
                        onChange={(e) => setRegisterPassword(e.target.value)}
                        placeholder="••••••••"
                        className="pl-9 pr-9 rounded-xl bg-background border-border text-sm"
                        required
                        minLength={6}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3 top-3 text-muted-foreground hover:text-foreground"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <Label className="text-xs font-semibold mb-1 block">Confirmar Senha</Label>
                    <div className="relative">
                      <Lock className="absolute left-3 top-3 w-4 h-4 text-muted-foreground" />
                      <Input
                        type={showPassword ? "text" : "password"}
                        value={registerConfirmPassword}
                        onChange={(e) => setRegisterConfirmPassword(e.target.value)}
                        placeholder="••••••••"
                        className="pl-9 rounded-xl bg-background border-border text-sm"
                        required
                      />
                    </div>
                  </div>

                  <Button
                    type="submit"
                    disabled={loading || !firebaseAuth}
                    className="w-full rounded-2xl bg-primary hover:bg-primary/90 text-primary-foreground py-5 font-bold text-sm shadow-md transition-all mt-2"
                  >
                    {loading ? "Criando conta..." : "Criar Conta e Concluir"}
                  </Button>
                </form>
              </TabsContent>
            </Tabs>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
