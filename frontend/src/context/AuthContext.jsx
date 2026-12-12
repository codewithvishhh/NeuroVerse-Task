import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { authApi } from "../api/authApi.js";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let mounted = true;
    const handleExpired = () => {
      if (!mounted) return;
      setUser(null);
      setNotice("Your session ended. Sign in again to continue.");
      navigate("/login", { replace: true });
    };
    const handleBlocked = (event) => {
      if (!mounted) return;
      setUser(null);
      setNotice(event.detail?.code === "ACCOUNT_SUSPENDED" ? "This account is suspended. Contact your administrator." : "This account is inactive. Contact your administrator.");
      navigate("/login", { replace: true });
    };
    const handleForbidden = () => { if (mounted) navigate("/403", { replace: true }); };

    window.addEventListener("auth:expired", handleExpired);
    window.addEventListener("auth:blocked", handleBlocked);
    window.addEventListener("auth:forbidden", handleForbidden);
    authApi.session().then((sessionUser) => { if (mounted) setUser(sessionUser); })
      .catch(() => { if (mounted) setUser(null); })
      .finally(() => { if (mounted) setLoading(false); });
    return () => {
      mounted = false;
      window.removeEventListener("auth:expired", handleExpired);
      window.removeEventListener("auth:blocked", handleBlocked);
      window.removeEventListener("auth:forbidden", handleForbidden);
    };
  }, [navigate]);

  const login = useCallback(async (credentials) => {
    const signedInUser = await authApi.login(credentials);
    setUser(signedInUser);
    setNotice("");
    return signedInUser;
  }, []);

  const logout = useCallback(async () => {
    try { await authApi.logout(); } finally { setUser(null); setNotice(""); navigate("/login", { replace: true }); }
  }, [navigate]);

  const hasPermission = useCallback((key) => Boolean(user?.permissions?.includes(key)), [user]);
  const value = useMemo(() => ({ user, roles: user?.roles ?? [], permissions: user?.permissions ?? [], loading, notice, setNotice, clearNotice: () => setNotice(""), login, logout, hasPermission, setUser }), [user, loading, notice, login, logout, hasPermission]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside AuthProvider.");
  return value;
}
