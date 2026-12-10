import { useState } from 'react';
import { Alert, Share, Text } from 'react-native';
import { Button, Card, Muted, Screen, SectionTitle } from '@/components/ui';
import { useFamily } from '@/context/AppContext';
import { colors } from '@/lib/constants';
import { supabase } from '@/lib/supabase';

export default function Invite() {
  const { family, members, isAdmin, refresh } = useFamily();
  const [busy, setBusy] = useState(false);
  const pending = members.filter((m) => !m.user_id);

  const message =
    `Join our family "${family.name}" on FamilyMan to share bills, expenses and chat.\n\n` +
    `1. Install the FamilyMan app\n2. Create an account\n3. Choose "Join with code" and enter: ${family.invite_code}`;

  async function share() {
    await Share.share({ message });
  }

  function regenerate() {
    Alert.alert('Create a new code?', 'The old code will stop working. People who already joined are not affected.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'New code',
        onPress: async () => {
          setBusy(true);
          const { error } = await supabase.rpc('regenerate_invite_code', { p_family: family.id });
          setBusy(false);
          if (error) return Alert.alert('Could not change code', error.message);
          await refresh();
        },
      },
    ]);
  }

  return (
    <Screen>
      <Card style={{ alignItems: 'center' }}>
        <Muted>Family invite code</Muted>
        <Text selectable style={{ fontSize: 36, fontWeight: '800', letterSpacing: 4, color: colors.primary, marginVertical: 8 }}>
          {family.invite_code}
        </Text>
        <Muted style={{ textAlign: 'center' }}>
          Anyone with this code can join {family.name} and see the family’s bills, family expenses, budgets, savings and chat. Personal expenses stay
          private.
        </Muted>
      </Card>
      {isAdmin ? (
        <>
          <Button title="Share invite" icon="share-social" onPress={share} />
          <Button title="Generate a new code" variant="ghost" onPress={regenerate} loading={busy} />
        </>
      ) : (
        <Muted>Only the head of the family or an admin can send invites. Ask them to share the code.</Muted>
      )}

      {pending.length > 0 && (
        <>
          <SectionTitle>Not on the app yet</SectionTitle>
          <Card>
            {pending.map((m) => (
              <Text key={m.id} style={{ paddingVertical: 4, fontSize: 15 }}>
                • {m.name}
                {m.relation ? ` (${m.relation})` : ''}
              </Text>
            ))}
            <Muted style={{ marginTop: 6 }}>When they join with the code, they can pick their name to link to this profile.</Muted>
          </Card>
        </>
      )}
    </Screen>
  );
}
