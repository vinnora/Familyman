import type { Session } from '@supabase/supabase-js';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { supabase } from '@/lib/supabase';
import type { Family, Member, Pet, Profile } from '@/lib/types';

interface AppState {
  loading: boolean;
  session: Session | null;
  profile: Profile | null;
  family: Family | null;
  me: Member | null;
  members: Member[];
  pets: Pet[];
  isAdmin: boolean;
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
}

const Ctx = createContext<AppState | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(false);
  // Which signed-in user the loaded data belongs to (so a user switch shows a loader, not stale data).
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [family, setFamily] = useState<Family | null>(null);
  const [me, setMe] = useState<Member | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [pets, setPets] = useState<Pet[]>([]);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setAuthReady(true);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  const userId = session?.user.id ?? null;

  const refresh = useCallback(async () => {
    if (!userId) return;
    const load = async (userId: string) => {
      const [{ data: prof }, { data: mine }] = await Promise.all([
        supabase.from('profiles').select('*').eq('id', userId).maybeSingle(),
        supabase.from('family_members').select('*').eq('user_id', userId).maybeSingle(),
      ]);
      setProfile(prof ?? null);
      setMe(mine ?? null);
      if (mine) {
        const [{ data: fam }, { data: mem }, { data: pt }] = await Promise.all([
          supabase.from('families').select('*').eq('id', mine.family_id).single(),
          supabase.from('family_members').select('*').eq('family_id', mine.family_id).order('created_at'),
          supabase.from('pets').select('*').eq('family_id', mine.family_id).order('created_at'),
        ]);
        setFamily(fam ?? null);
        setMembers(mem ?? []);
        setPets(pt ?? []);
      } else {
        setFamily(null);
        setMembers([]);
        setPets([]);
      }
    };
    try {
      await load(userId);
    } finally {
      setLoadedFor(userId);
    }
  }, [userId]);


  useEffect(() => {
    if (authReady && userId) refresh().catch((e) => console.warn('Could not load family', e));
  }, [authReady, userId, refresh]);

  const ready = authReady && (!userId || loadedFor === userId);
  const value = useMemo<AppState>(
    () => ({
      loading: !ready,
      session,
      profile: userId ? profile : null,
      family: userId ? family : null,
      me: userId ? me : null,
      members: userId ? members : [],
      pets: userId ? pets : [],
      isAdmin: !!userId && (me?.role === 'head' || me?.role === 'admin'),
      refresh,
      signOut: async () => {
        await supabase.auth.signOut();
      },
    }),
    [ready, userId, session, profile, family, me, members, pets, refresh],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp(): AppState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useApp must be used inside AppProvider');
  return v;
}

/** Same as useApp, but for screens that only render once a family exists. */
export function useFamily() {
  const app = useApp();
  if (!app.family || !app.me) throw new Error('No family loaded');
  return { ...app, family: app.family, me: app.me };
}
