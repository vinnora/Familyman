import { router, useLocalSearchParams } from 'expo-router';
import { PlansList } from '@/components/PlansList';
import { SecretGate } from '@/components/SecretGate';
import { useHiddenPlans } from '@/components/SecretSpot';
import type { HidePlace } from '@/lib/types';

/** Secret plans hidden at one place in the app (opened from that place's lock). */
export default function HiddenPlans() {
  const { place } = useLocalSearchParams<{ place?: HidePlace }>();
  const { data, refreshing, reload } = useHiddenPlans(place ?? 'calendar');
  return (
    <SecretGate>
      <PlansList rooms={data} refreshing={refreshing} onRefresh={reload} onLocked={() => router.back()} />
    </SecretGate>
  );
}
