import { useState } from 'react';
import { Text, View } from 'react-native';
import { ChatThread } from '@/components/ChatThread';
import { PlansList } from '@/components/PlansList';
import { SecretGate } from '@/components/SecretGate';
import { useHiddenPlans } from '@/components/SecretSpot';
import { Segmented } from '@/components/ui';
import { useFamily } from '@/context/AppContext';
import { colors } from '@/lib/constants';

export default function Chats() {
  const { family, members } = useFamily();
  const [tab, setTab] = useState<'family' | 'plans'>('family');
  // A "Secret plans" switch appears here only for participants of plans hidden in Chat.
  const { data: rooms, refreshing, reload } = useHiddenPlans('chat');
  const showPlans = rooms.length > 0;
  const current = showPlans ? tab : 'family';
  const linked = members.filter((m) => m.user_id).length;

  return (
    <View style={{ flex: 1 }}>
      <View style={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: 4 }}>
        <Text style={{ fontSize: 20, fontWeight: '800', color: colors.text }}>{family.name}</Text>
        <Text style={{ color: colors.muted }}>
          Family group · {linked} member{linked === 1 ? '' : 's'} on the app
        </Text>
      </View>
      {showPlans && (
        <View style={{ paddingHorizontal: 16, paddingTop: 6 }}>
          <Segmented
            value={current}
            onChange={setTab}
            options={[
              { value: 'family', label: 'Family group' },
              { value: 'plans', label: '🔒 Secret plans' },
            ]}
          />
        </View>
      )}
      {current === 'family' ? (
        <ChatThread table="messages" column="family_id" value={family.id} keyboardOffset={0} />
      ) : (
        <SecretGate>
          <PlansList rooms={rooms} refreshing={refreshing} onRefresh={reload} onLocked={() => setTab('family')} />
        </SecretGate>
      )}
    </View>
  );
}
