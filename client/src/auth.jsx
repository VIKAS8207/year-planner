import { createContext, useCallback, useContext, useState } from 'react';

// Demo sign-in: there is no account system. Any email and password open the app; only the email is remembered
// (in this browser, never sent to the server) so the top bar can show who is "signed in".
const KEY = 'yr.user';
const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

const read = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };

export function AuthProvider({ children }) {
  const [user, setUser] = useState(read);
  const login = useCallback((email) => { const u = { email: email.trim() }; localStorage.setItem(KEY, JSON.stringify(u)); setUser(u); }, []);
  const logout = useCallback(() => { localStorage.removeItem(KEY); setUser(null); }, []);
  return <AuthContext.Provider value={{ user, login, logout }}>{children}</AuthContext.Provider>;
}
