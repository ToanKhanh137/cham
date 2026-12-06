import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { setAccessToken, setSessionLostHandler, refreshSession } from '../api/http.js';
import { base64ToBytes } from '../lib/protocol.js';

const AuthContext = createContext(null);
const GUEST_KEY = 'cham_guest';
const REFRESH_EVERY = 12 * 60 * 1000; // token sống 15 phút, refresh sớm hơn chút

// khách không có refresh token nên để localStorage cho đỡ phải nhập lại tên (chỉ có biệt danh, lộ cũng không sao)
function readGuest() {
  try {
    const token = localStorage.getItem(GUEST_KEY);
    if (!token) return null;
    const body = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    // tên có dấu, chỉ atob thôi là lỗi font
    const payload = JSON.parse(new TextDecoder().decode(base64ToBytes(body)));
    if (payload.exp * 1000 < Date.now() + 60_000) throw new Error('hết hạn');
    return { token, user: { id: payload.sub, displayName: payload.name, guest: true, role: 'guest' } };
  } catch {
    localStorage.removeItem(GUEST_KEY);
    return null;
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadGuest = useCallback(() => {
    const guest = readGuest();
    setAccessToken(guest ? guest.token : null);
    setUser(guest ? guest.user : null);
  }, []);

  useEffect(() => {
    let cancelled = false;
    refreshSession()
      .then((data) => {
        if (!cancelled) setUser(data.user);
      })
      .catch(() => {
        if (!cancelled) loadGuest();
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    setSessionLostHandler(() => {
      localStorage.removeItem(GUEST_KEY);
      setUser(null);
    });
    return () => {
      cancelled = true;
    };
  }, [loadGuest]);

  const isMember = Boolean(user && !user.guest);
  useEffect(() => {
    if (!isMember) return;
    const timer = setInterval(() => {
      refreshSession().catch(() => {});
    }, REFRESH_EVERY);
    return () => clearInterval(timer);
  }, [isMember]);

  const value = useMemo(() => {
    async function signIn(path, body) {
      const { data } = await axios.post('/api/auth/' + path, body);
      localStorage.removeItem(GUEST_KEY);
      setAccessToken(data.accessToken);
      setUser(data.user);
    }

    return {
      user,
      loading,
      login: (username, password) => signIn('login', { username, password }),
      register: (form) => signIn('register', form),
      async logout() {
        await axios.post('/api/auth/logout').catch(() => {});
        setAccessToken(null);
        setUser(null);
      },
      async playAsGuest(name) {
        const { data } = await axios.post('/api/auth/guest', { name });
        localStorage.setItem(GUEST_KEY, data.accessToken);
        loadGuest();
      },
    };
  }, [user, loading, loadGuest]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  return useContext(AuthContext);
}
