import type { SessionView, UserView } from '@carona/shared';
import { create } from 'zustand';
import { api, authTokens } from '../api/client';
import { storage } from '../lib/storage';

interface SessionState {
  ready: boolean;
  user: UserView | null;
  restore: (key: string) => Promise<void>;
  signIn: (session: SessionView) => void;
  signOut: () => Promise<void>;
  setUser: (user: UserView) => void;
}
let storageKey = 'carona.session';

export const useSession = create<SessionState>((set, get) => ({
  ready: false,
  user: null,
  /** Cada app guarda a própria sessão: no navegador os dois podem dividir o mesmo endereço. */
  restore: async (key) => {
    storageKey = key;
    authTokens.subscribe((session) => {
      if (session) get().signIn(session);
      else {
        void storage.set(storageKey, null);
        set({ user: null });
      }
    });
    const raw = await storage.get(storageKey);
    if (raw) {
      const saved = JSON.parse(raw) as SessionView;
      authTokens.set(saved);
      set({ user: saved.user });
      // Atualiza em segundo plano: o app abre mesmo sem internet.
      api<UserView>('GET', '/me').then(get().setUser, () => undefined);
    }
    set({ ready: true });
  },
  signIn: (session) => {
    authTokens.set(session);
    void storage.set(storageKey, JSON.stringify(session));
    set({ user: session.user });
  },
  signOut: async () => {
    await api('POST', '/auth/logout').catch(() => undefined);
    authTokens.set(null);
    await storage.set(storageKey, null);
    set({ user: null });
  },
  setUser: (user) => {
    const t = authTokens.get();
    if (!t || !get().user) return;
    void storage.set(storageKey, JSON.stringify({ accessToken: t.accessToken, refreshToken: t.refreshToken, user } satisfies SessionView));
    set({ user });
  },
}));
