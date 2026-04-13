import { createContext, useContext, useState, useMemo } from 'react';

const AuthContext = createContext(null);

function parseRole(user) {
    if (!user) return null;
    let r = user.roles;
    if (typeof r === 'string') { try { r = JSON.parse(r); } catch { r = [r]; } }
    return (Array.isArray(r) ? r[0] : r) || 'User';
}

export function AuthProvider({ children }) {
    const [user, setUser] = useState(null);

    const login = (userData) => setUser(userData);
    const logout = () => setUser(null);
    const isAuthenticated = !!user;
    const role = useMemo(() => parseRole(user), [user]);

    return (
        <AuthContext.Provider value={{ user, isAuthenticated, login, logout, role }}>
            {children}
        </AuthContext.Provider>
    );
}

export function useAuth() {
    const ctx = useContext(AuthContext);
    if (!ctx) throw new Error('useAuth must be used within AuthProvider');
    return ctx;
}
