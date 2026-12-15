import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createApi, normalizeServerUrl, type Api } from './api';
import { getItem, setItem } from './storage';
import type { ServerEvent, User } from './types';

type Listener = (event: ServerEvent) => void;

type SessionState = {
  ready: boolean;
  serverUrl: string | null;
  user: User | null;
  api: Api;
  connected: boolean;
  signIn: (serverUrl: string, token: string, user: User) => Promise<void>;
  signOut: () => Promise<void>;
  subscribe: (listener: Listener) => () => void;
};

const SessionContext = createContext<SessionState | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [serverUrl, setServerUrl] = useState<string | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [connected, setConnected] = useState(false);
  const listeners = useRef(new Set<Listener>());

  const api = useMemo(() => createApi(serverUrl ?? '', token), [serverUrl, token]);

  // Restore the saved login on start.
  useEffect(() => {
    (async () => {
      const [url, tok, rawUser] = await Promise.all([getItem('serverUrl'), getItem('token'), getItem('user')]);
      setServerUrl(url);
      if (url && tok && rawUser) {
        setToken(tok);
        setUser(JSON.parse(rawUser));
      }
      setReady(true);
    })();
  }, []);

  // Live updates: one WebSocket per login, reconnects with growing delay.
  useEffect(() => {
    if (!serverUrl || !token) return;
    let socket: WebSocket | null = null;
    let stopped = false;
    let attempt = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const connect = () => {
      const wsUrl = `${serverUrl.replace(/^http/i, 'ws')}/api/ws?token=${encodeURIComponent(token)}`;
      socket = new WebSocket(wsUrl);
      socket.onopen = () => {
        attempt = 0;
        setConnected(true);
      };
      socket.onmessage = (e) => {
        try {
          const event = JSON.parse(String(e.data)) as ServerEvent;
          listeners.current.forEach((l) => l(event));
        } catch {
          // ignore malformed messages
        }
      };
      socket.onclose = (e) => {
        setConnected(false);
        if (stopped) return;
        if (e.code === 4401) {
          // The server no longer accepts this login (e.g. after a reset): log out locally.
          void Promise.all([setItem('token', null), setItem('user', null)]);
          setToken(null);
          setUser(null);
          return;
        }
        attempt += 1;
        timer = setTimeout(connect, Math.min(30_000, 1000 * 2 ** attempt));
      };
    };
    connect();
    return () => {
      stopped = true;
      clearTimeout(timer);
      socket?.close();
    };
  }, [serverUrl, token]);

  const signIn = useCallback(async (url: string, tok: string, u: User) => {
    const normalized = normalizeServerUrl(url);
    await Promise.all([setItem('serverUrl', normalized), setItem('token', tok), setItem('user', JSON.stringify(u))]);
    setServerUrl(normalized);
    setToken(tok);
    setUser(u);
  }, []);

  const signOut = useCallback(async () => {
    try {
      await api.logout();
    } catch {
      // offline logout is fine, the local token is removed anyway
    }
    await Promise.all([setItem('token', null), setItem('user', null)]);
    setToken(null);
    setUser(null);
  }, [api]);

  const subscribe = useCallback((listener: Listener) => {
    listeners.current.add(listener);
    return () => {
      listeners.current.delete(listener);
    };
  }, []);

  const value = useMemo(
    () => ({ ready, serverUrl, user, api, connected, signIn, signOut, subscribe }),
    [ready, serverUrl, user, api, connected, signIn, signOut, subscribe],
  );
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useSession must be used inside SessionProvider');
  return ctx;
}

/** Calls the handler for every live update from the server. */
export function useServerEvents(handler: Listener) {
  const { subscribe } = useSession();
  const ref = useRef(handler);
  useEffect(() => {
    ref.current = handler;
  });
  useEffect(() => subscribe((e) => ref.current(e)), [subscribe]);
}
