import Layout from "./Layout.jsx";
import Menu from "./Menu";
import Carrinho from "./Carrinho";
import Pedidos from "./Pedidos";
import Perfil from "./Perfil";
import GoogleLogin from "./GoogleLogin";

import AdminLogin from "./admin/AdminLogin.jsx";
import AdminPdv from "./admin/AdminPdv.jsx";
import AdminPedidos from "./admin/AdminPedidos.jsx";
import AdminHistorico from "./admin/AdminHistorico.jsx";
import AdminCardapio from "./admin/AdminCardapio.jsx";
import AdminConfiguracoes from "./admin/AdminConfiguracoes.jsx";
import AdminProtectedRoute from "@/components/admin/AdminProtectedRoute";

import { BrowserRouter as Router, Route, Routes, useLocation, Navigate } from 'react-router-dom';

const PAGES = {
    Menu: Menu,
    Carrinho: Carrinho,
    Pedidos: Pedidos,
    Perfil: Perfil,
    GoogleLogin: GoogleLogin,
};

function _getCurrentPage(url) {
    if (url.endsWith('/')) {
        url = url.slice(0, -1);
    }
    let urlLastPart = url.split('/').pop();
    if (urlLastPart.includes('?')) {
        urlLastPart = urlLastPart.split('?')[0];
    }

    const pageName = Object.keys(PAGES).find(page => page.toLowerCase() === urlLastPart.toLowerCase());
    return pageName || Object.keys(PAGES)[0];
}

// Wrapper que gerencia rotas do cliente e rotas do admin
function PagesContent() {
    const location = useLocation();
    const isAdminRoute = location.pathname.toLowerCase().startsWith('/admin');
    const currentPage = _getCurrentPage(location.pathname);

    // Rotas administrativas têm seu próprio isolamento de layout e proteção
    if (isAdminRoute) {
        return (
            <Routes>
                <Route path="/admin/login" element={<AdminLogin />} />
                
                <Route path="/admin" element={
                    <AdminProtectedRoute>
                        <AdminPedidos />
                    </AdminProtectedRoute>
                } />

                <Route path="/admin/pdv" element={
                    <AdminProtectedRoute>
                        <AdminPdv />
                    </AdminProtectedRoute>
                } />

                <Route path="/admin/pedidos" element={
                    <AdminProtectedRoute>
                        <AdminPedidos />
                    </AdminProtectedRoute>
                } />

                <Route path="/admin/historico" element={
                    <AdminProtectedRoute>
                        <AdminHistorico />
                    </AdminProtectedRoute>
                } />

                <Route path="/admin/cardapio" element={
                    <AdminProtectedRoute>
                        <AdminCardapio />
                    </AdminProtectedRoute>
                } />

                <Route path="/admin/configuracoes" element={
                    <AdminProtectedRoute>
                        <AdminConfiguracoes />
                    </AdminProtectedRoute>
                } />

                {/* Redirecionamento de rotas administrativas não encontradas */}
                <Route path="/admin/*" element={<Navigate to="/admin/pedidos" replace />} />
            </Routes>
        );
    }

    // Rotas públicas e do cliente
    return (
        <Layout currentPageName={currentPage}>
            <Routes>
                <Route path="/GoogleLogin" element={<GoogleLogin />} />

                <Route path="/" element={<Menu />} />
                <Route path="/Menu" element={<Menu />} />
                <Route path="/Carrinho" element={<Carrinho />} />
                <Route path="/Pedidos" element={<Pedidos />} />
                <Route path="/Perfil" element={<Perfil />} />
            </Routes>
        </Layout>
    );
}

export default function Pages() {
    return (
        <Router>
            <PagesContent />
        </Router>
    );
}
