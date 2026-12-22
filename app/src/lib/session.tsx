import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import { ApiError, createApi, normalizeServerUrl, type Api } from './api';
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
  // After a reconnect (or when the app wakes up) screens get a 'resync' event and reload,
  // so nothing that was checked off while the connection was gone gets lost.
  useEffect(() => {
    if (!serverUrl || !token) return;
    let socket: WebSocket | null = null;
    let stopped = false;
    let attempt = 0;
    let everConnected = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let pongTimer: ReturnType<typeof setTimeout> | undefined;
    // Servers from before Dec 2026 only accept the token in the address; switch to that if needed.
    let legacyAuth = false;
    const emit = (event: ServerEvent) => listeners.current.forEach((l) => l(event));

    const connect = () => {
      clearTimeout(timer);
      // The login token goes in the first message, not in the address, so it never ends up in server logs.
      const base = `${serverUrl.replace(/^http/i, 'ws')}/api/ws`;
      const ws = new WebSocket(legacyAuth ? `${base}?token=${encodeURIComponent(token)}` : base);
      socket = ws;
      ws.onopen = () => {
        if (!legacyAuth) ws.send(JSON.stringify({ type: 'auth', token }));
        attempt = 0;
        setConnected(true);
        if (everConnected) emit({ type: 'resync' });
        everConnected = true;
      };
      ws.onmessage = (e) => {
        try {
          const event = JSON.parse(String(e.data)) as ServerEvent;
          if (event.type === 'pong') {
            clearTimeout(pongTimer);
            return;
          }
          emit(event);
        } catch {
          // ignore malformed messages
        }
      };
      ws.onclose = (e) => {
        if (socket !== ws) return; // an older socket we already replaced
        clearTimeout(pongTimer);
        setConnected(false);
        if (stopped) return;
        if (e.code === 4401) {
          // Only log out if the server really rejects the login; an older server just wants the token in the address.
          void createApi(serverUrl, token)
            .me()
            .then(() => {
              if (stopped) return;
              if (!legacyAuth) {
                legacyAuth = true;
                connect();
                return;
              }
              attempt += 1;
              timer = setTimeout(connect, Math.min(30_000, 1000 * 2 ** attempt));
            })
            .catch((err) => {
              if (stopped) return;
              if (err instanceof ApiError && err.status === 401) {
                void Promise.all([setItem('token', null), setItem('user', null)]);
                setToken(null);
                setUser(null);
              } else {
                attempt += 1;
                timer = setTimeout(connect, Math.min(30_000, 1000 * 2 ** attempt));
              }
            });
          return;
        }
        attempt += 1;
        timer = setTimeout(connect, Math.min(30_000, 1000 * 2 ** attempt));
      };
    };

    // Drop a connection that silently died (phone slept, network switched) and connect again right away.
    const reconnectNow = () => {
      const old = socket;
      socket = null;
      old?.close();
      setConnected(false);
      attempt = 0;
      connect();
    };

    // Ask the server for a 'pong'. No answer within 5 s means the connection is dead.
    const checkAlive = () => {
      if (!socket || socket.readyState !== WebSocket.OPEN) {
        if (!socket || socket.readyState !== WebSocket.CONNECTING) reconnectNow();
        return;
      }
      clearTimeout(pongTimer);
      try {
        socket.send('ping');
      } catch {
        reconnectNow();
        return;
      }
      pongTimer = setTimeout(reconnectNow, 5000);
    };

    connect();
    const heartbeat = setInterval(() => AppState.currentState === 'active' && checkAlive(), 25_000);
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      checkAlive();
      // Whatever happened while the app was in the background: fetch the current state.
      emit({ type: 'resync' });
    });
    return () => {
      stopped = true;
      clearTimeout(timer);
      clearTimeout(pongTimer);
      clearInterval(heartbeat);
      sub.remove();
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
