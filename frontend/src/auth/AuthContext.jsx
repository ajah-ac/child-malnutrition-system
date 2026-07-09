import { createContext, useContext, useState } from "react";
import api from "../api/client.js";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const raw = localStorage.getItem("nutricare_user");
    return raw ? JSON.parse(raw) : null;
  });

  async function login(email, password) {
    const { data } = await api.post("/auth/login", { email, password });
    localStorage.setItem("nutricare_token", data.token);
    localStorage.setItem("nutricare_user", JSON.stringify(data.user));
    setUser(data.user);
    return data.user;
  }

  function logout() {
    localStorage.removeItem("nutricare_token");
    localStorage.removeItem("nutricare_user");
    setUser(null);
  }

  // Merge fields into the stored user (e.g. after editing the profile) so the
  // sidebar and other cached bits stay in sync without a re-login.
  function updateUser(patch) {
    setUser((u) => {
      const next = { ...u, ...patch };
      localStorage.setItem("nutricare_user", JSON.stringify(next));
      return next;
    });
  }

  return (
    <AuthContext.Provider value={{ user, login, logout, updateUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export const useAuth = () => useContext(AuthContext);
