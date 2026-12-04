import { createContext, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { fetchAdminStats, FunctionRequestError } from '@/admin/adminApi';
import { getSupabaseClient, isSupabaseConfigured } from '@/lib/supabaseClient';

export type AuthorizationState = 'unknown' | 'checking' | 'user' | 'admin' | 'suspended' | 'error';

export interface AuthContextValue {
  user: User | null;
  session: Session | null;
  loading: boolean;
  configured: boolean | null;
  initializationError: string | null;
  authorization: AuthorizationState;
  authorizationError: string | null;
  signInWithPassword(email: string, password: string): Promise<{ authorization: AuthorizationState }>;
  signUp(email: string, password: string): Promise<{ session: Session | null }>;
  resetPasswordForEmail(email: string): Promise<void>;
  signOut(): Promise<void>;
  refreshSession(): Promise<void>;
  refreshAuthorization(): Promise<AuthorizationState>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

interface AuthSnapshot {
  user: User | null;
  session: Session | null;
  loading: boolean;
  configured: boolean | null;
  initializationError: string | null;
  authorization: AuthorizationState;
  authorizationError: string | null;
}

const initialSnapshot: AuthSnapshot = {
  user: null,
  session: null,
  loading: true,
  configured: null,
  initializationError: null,
  authorization: 'unknown',
  authorizationError: null,
};

async function resolveAuthorization(session: Session): Promise<AuthorizationState> {
  const supabase = getSupabaseClient();
  if (!supabase) throw new Error('Supabase is not configured.');

  const { data: profile, error: profileError } = await supabase
    .from('profiles')
    .select('suspended')
    .eq('id', session.user.id)
    .maybeSingle();
  if (profileError) throw profileError;
  if (!profile) throw new Error('Your account profile could not be verified.');
  if (profile.suspended) return 'suspended';

  try {
    await fetchAdminStats();
    return 'admin';
  } catch (error) {
    if (error instanceof FunctionRequestError && error.status === 403 &&
      error.message === 'Administrator authorization required') {
      return 'user';
    }
    throw error;
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [snapshot, setSnapshot] = useState(initialSnapshot);
  const snapshotRef = useRef(snapshot);
  const inFlightAuthorization = useRef(new Map<string, Promise<AuthorizationState>>());

  const updateSnapshot = useCallback((update: (current: AuthSnapshot) => AuthSnapshot) => {
    const next = update(snapshotRef.current);
    snapshotRef.current = next;
    setSnapshot(next);
  }, []);

  const verifyAuthorization = useCallback(async (
    session: Session,
    force = false,
  ): Promise<AuthorizationState> => {
    const key = `${session.user.id}:${session.access_token}`;
    const existing = inFlightAuthorization.current.get(key);
    if (existing) return existing;
    const current = snapshotRef.current;
    if (!force && current.session?.access_token === session.access_token &&
      ['user', 'admin', 'suspended'].includes(current.authorization)) {
      return current.authorization;
    }

    updateSnapshot((current) => ({
      ...current,
      authorization: 'checking',
      authorizationError: null,
    }));
    const request = resolveAuthorization(session)
      .then((authorization) => {
        updateSnapshot((current) => current.session?.access_token === session.access_token
          ? { ...current, authorization, authorizationError: null }
          : current);
        return authorization;
      })
      .catch((error: unknown) => {
        const message = error instanceof Error ? error.message : 'Account authorization could not be verified.';
        updateSnapshot((current) => current.session?.access_token === session.access_token
          ? { ...current, authorization: 'error', authorizationError: message }
          : current);
        return 'error' as const;
      })
      .finally(() => inFlightAuthorization.current.delete(key));
    inFlightAuthorization.current.set(key, request);
    return request;
  }, [updateSnapshot]);

  useEffect(() => {
    const configured = isSupabaseConfigured();
    const supabase = getSupabaseClient();
    if (!configured || !supabase) {
      updateSnapshot((current) => ({
        ...current,
        configured: false,
        loading: false,
        initializationError: null,
        authorization: 'unknown',
      }));
      return;
    }

    let active = true;
    let authEvents = 0;
    const applySession = (session: Session | null) => {
      if (!active) return;
      updateSnapshot((current) => ({
        ...current,
        user: session?.user ?? null,
        session,
        loading: false,
        configured: true,
        initializationError: null,
        authorization: session?.access_token === current.session?.access_token &&
          ['user', 'admin', 'suspended'].includes(current.authorization)
          ? current.authorization
          : session ? 'checking' : 'unknown',
        authorizationError: session?.access_token === current.session?.access_token &&
          ['user', 'admin', 'suspended'].includes(current.authorization)
          ? current.authorizationError
          : null,
      }));
    };

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      authEvents += 1;
      applySession(session);
      if (session) {
        window.setTimeout(() => {
          if (active && snapshotRef.current.session?.access_token === session.access_token) {
            void verifyAuthorization(session);
          }
        }, 0);
      }
    });

    const initialEventCount = authEvents;
    void supabase.auth.getSession()
      .then(({ data, error }) => {
        if (!active || authEvents !== initialEventCount) return;
        if (error) throw error;
        applySession(data.session);
        if (data.session) void verifyAuthorization(data.session);
      })
      .catch((error: unknown) => {
        if (!active || authEvents !== initialEventCount) return;
        const message = error instanceof Error ? error.message : 'The saved session could not be restored.';
        updateSnapshot((current) => ({
          ...current,
          loading: false,
          configured: true,
          initializationError: message,
          authorization: 'error',
          authorizationError: message,
        }));
      });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [updateSnapshot, verifyAuthorization]);

  const signInWithPassword = useCallback(async (email: string, password: string) => {
    const supabase = getSupabaseClient();
    if (!supabase) throw new Error('Supabase is not configured.');
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
    if (!data.session) throw new Error('Sign-in did not establish a session.');
    updateSnapshot((current) => ({
      ...current,
      user: data.session?.user ?? null,
      session: data.session,
      loading: false,
      configured: true,
      initializationError: null,
    }));
    const authorization = await verifyAuthorization(data.session);
    return { authorization };
  }, [updateSnapshot, verifyAuthorization]);

  const signUp = useCallback(async (email: string, password: string) => {
    const supabase = getSupabaseClient();
    if (!supabase) throw new Error('Supabase is not configured.');
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { emailRedirectTo: `${window.location.origin}/auth/confirm` },
    });
    if (error) throw error;
    return data;
  }, []);

  const resetPasswordForEmail = useCallback(async (email: string) => {
    const supabase = getSupabaseClient();
    if (!supabase) throw new Error('Supabase is not configured.');
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/auth/reset-password`,
    });
    if (error) throw error;
  }, []);

  const signOut = useCallback(async () => {
    const supabase = getSupabaseClient();
    if (!supabase) throw new Error('Supabase is not configured.');
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
    updateSnapshot((current) => ({
      ...current,
      user: null,
      session: null,
      authorization: 'unknown',
      authorizationError: null,
      initializationError: null,
    }));
  }, [updateSnapshot]);

  const refreshSession = useCallback(async () => {
    const supabase = getSupabaseClient();
    if (!supabase) throw new Error('Supabase is not configured.');
    const { data, error } = await supabase.auth.getSession();
    if (error) {
      updateSnapshot((current) => ({
        ...current,
        initializationError: error.message,
        authorization: 'error',
        authorizationError: error.message,
      }));
      return;
    }
    updateSnapshot((current) => ({
      ...current,
      initializationError: null,
      ...(data.session ? {
        user: data.session.user,
        session: data.session,
      } : {
        user: null,
        session: null,
        authorization: 'unknown' as const,
        authorizationError: null,
      }),
    }));
    if (data.session) {
      await verifyAuthorization(data.session, true);
    }
  }, [updateSnapshot, verifyAuthorization]);

  const refreshAuthorization = useCallback(async () => {
    const supabase = getSupabaseClient();
    if (!supabase) return 'error' as const;
    const { data, error } = await supabase.auth.getSession();
    if (error) {
      updateSnapshot((current) => ({
        ...current,
        authorization: 'error',
        authorizationError: error.message,
      }));
      return 'error' as const;
    }
    if (!data.session) {
      updateSnapshot((current) => ({
        ...current,
        user: null,
        session: null,
        authorization: 'unknown',
        authorizationError: null,
      }));
      return 'unknown' as const;
    }
    updateSnapshot((current) => ({
      ...current,
      session: data.session,
      user: data.session?.user ?? null,
      initializationError: null,
    }));
    return verifyAuthorization(data.session, true);
  }, [updateSnapshot, verifyAuthorization]);

  const value = useMemo<AuthContextValue>(() => ({
    ...snapshot,
    signInWithPassword,
    signUp,
    resetPasswordForEmail,
    signOut,
    refreshSession,
    refreshAuthorization,
  }), [snapshot, signInWithPassword, signUp, resetPasswordForEmail, signOut, refreshSession, refreshAuthorization]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
