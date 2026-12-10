import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import { useFamily } from '@/context/AppContext';
import { placeOf } from '@/lib/constants';
import { useFocusData } from '@/lib/hooks';
import { supabase } from '@/lib/supabase';
import type { HidePlace, PlanningRoom } from '@/lib/types';

/** Open secret plans hidden at `place` (the database returns rooms only to their participants). */
export function useHiddenPlans(place: HidePlace) {
  const { family } = useFamily();
  return useFocusData<PlanningRoom[]>(
    async () => {
      await supabase.rpc('purge_expired_planning_rooms');
      const { data } = await supabase.from('planning_rooms').select('*').eq('family_id', family.id).order('ends_on');
      return ((data ?? []) as PlanningRoom[]).filter((r) => placeOf(r) === place);
    },
    [family.id, place],
    [],
  );
}

/**
 * A deliberately quiet lock icon, shown only to participants of a plan hidden here.
 * Everyone else sees nothing at all.
 */
export function SecretSpot({ place }: { place: HidePlace }) {
  const { data: rooms } = useHiddenPlans(place);
  if (!rooms.length) return null;
  return (
    <View style={{ alignItems: 'center', marginTop: 24, marginBottom: 8 }}>
      <Pressable
        onPress={() => router.push({ pathname: '/planning', params: { place } })}
        hitSlop={12}
        accessibilityLabel="Secret plans"
        style={({ pressed }) => ({ opacity: pressed ? 0.6 : 0.35, padding: 6 })}
      >
        <Ionicons name="lock-closed" size={16} color="#6B7280" />
      </Pressable>
    </View>
  );
}
