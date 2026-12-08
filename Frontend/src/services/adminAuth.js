// Serviço de Autenticação Administrativa
const API_BASE_URL = import.meta.env.VITE_API_URL || 'https://servidor-doces-ivone-fboxwqyjfq-rj.a.run.app/v1';

const ADMIN_STORAGE_KEY = 'portal_admin_session';

export const AdminAuthService = {
  async login(login, senha) {
    try {
      const response = await fetch(`${API_BASE_URL}/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ login, senha }),
      });

      if (!response.ok) {
        if (response.status === 401) {
          throw new Error('Usuário ou senha incorretos.');
        }
        throw new Error(`Falha no login: HTTP ${response.status}`);
      }

      const data = await response.json();
      const token = data.token || data.Token;

      if (!token) {
        throw new Error('Token não retornado pelo servidor.');
      }

      const session = {
        token,
        username: login,
        loggedAt: new Date().toISOString(),
      };

      localStorage.setItem(ADMIN_STORAGE_KEY, JSON.stringify(session));
      return session;
    } catch (error) {
      console.error('Erro ao autenticar administrador:', error);
      throw error;
    }
  },

  logout() {
    localStorage.removeItem(ADMIN_STORAGE_KEY);
  },

  getSession() {
    try {
      const session = localStorage.getItem(ADMIN_STORAGE_KEY);
      return session ? JSON.parse(session) : null;
    } catch {
      return null;
    }
  },

  getToken() {
    const session = this.getSession();
    return session?.token || null;
  },

  isAuthenticated() {
    const token = this.getToken();
    return Boolean(token);
  },
};
