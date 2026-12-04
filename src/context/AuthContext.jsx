import { createContext, useContext, useEffect, useMemo, useState, useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import api, { readAuth, writeAuth, setAuthLostHandler } from '../lib/api.js';
import { connectSocket, disconnectSocket } from '../lib/socket.js';
import { refreshPushRegistration } from '../lib/push.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState(() => readAuth()?.user ?? null);
  // Only blocks the first render when there is nothing to show yet: a token
  // but no remembered user. With both in storage the app opens on the last
  // known session and the check runs behind it, so opening the CRM no longer
  // means watching a spinner while a phone on mobile data waits for /auth/me.
  // If that check fails the interceptor signs out and the login screen takes
  // over, which is the same destination, reached without the wait.
  const [booting, setBooting] = useState(() => {
    const stored = readAuth();
    return Boolean(stored?.accessToken) && !stored?.user;
  });
  const [expired, setExpired] = useState(false);

  const signOutLocal = useCallback(() => {
    writeAuth(null);
    disconnectSocket();
    setUser(null);
    // Everything cached was fetched as the person who just left. None of the
    // query keys mention the account, so without this the next person to sign
    // in on this machine is served their predecessor's leads out of memory
    // until each screen happens to refetch.
    queryClient.clear();
  }, [queryClient]);

  // The api interceptor calls this when a refresh attempt fails for good.
  useEffect(() => {
    setAuthLostHandler(() => {
      signOutLocal();
      setExpired(true);
    });
  }, [signOutLocal]);

  // Revalidate the stored session on mount.
  useEffect(() => {
    const auth = readAuth();
    if (!auth?.accessToken) {
      setBooting(false);
      return;
    }

    let cancelled = false;
    api
      .get('/auth/me')
      .then(({ data }) => {
        if (cancelled) return;
        setUser(data.data);
        writeAuth({ ...readAuth(), user: data.data });
        connectSocket(readAuth()?.accessToken);
        // Firebase rotates push tokens on its own schedule, and a stale one
        // is not rejected — it simply stops being delivered to, with nothing
        // anywhere saying so. Re-registering on every session start costs one
        // request and prevents a phone that goes quiet for weeks.
        refreshPushRegistration();
      })
      .catch(() => {
        if (!cancelled) signOutLocal();
      })
      .finally(() => {
        if (!cancelled) setBooting(false);
      });

    return () => {
      cancelled = true;
    };
  }, [signOutLocal]);

  const login = useCallback(async (email, password) => {
    const { data } = await api.post('/auth/login', { email, password });
    // Again here, not only on sign-out: a session can end without anyone
    // pressing the button — an expired refresh token, a closed laptop — and
    // the next sign-in has to start from an empty cache either way.
    queryClient.clear();
    writeAuth(data.data);
    setUser(data.data.user);
    setExpired(false);
    connectSocket(data.data.accessToken);
    // Re-registers this browser against the account that just signed in. It
    // matters most on a shared machine: without it the device would keep
    // notifying whoever signed in on it first.
    refreshPushRegistration();
    return data.data.user;
  }, [queryClient]);

  const logout = useCallback(async () => {
    const refreshToken = readAuth()?.refreshToken;
    // Best effort: the local session goes either way.
    try {
      if (refreshToken) await api.post('/auth/logout', { refreshToken });
    } catch {
      /* ignore */
    }
    signOutLocal();
  }, [signOutLocal]);

  /** Merge a fresh copy of the signed-in user into both state and storage. */
  const patchUser = useCallback((changes) => {
    setUser((prev) => {
      const next = { ...prev, ...changes };
      const auth = readAuth();
      if (auth) writeAuth({ ...auth, user: next });
      return next;
    });
  }, []);

  const value = useMemo(
    () => ({ user, booting, expired, login, logout, patchUser, dismissExpired: () => setExpired(false) }),
    [user, booting, expired, login, logout, patchUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
