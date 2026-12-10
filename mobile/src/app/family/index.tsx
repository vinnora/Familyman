import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { FamilyTree } from '@/components/FamilyTree';
import { Avatar, Badge, Button, Card, Empty, ListRow, Muted, Screen, SectionTitle, Segmented } from '@/components/ui';
import { useFamily } from '@/context/AppContext';
import { colors } from '@/lib/constants';

export default function FamilyScreen() {
  const { family, me, members, pets, refresh, isAdmin } = useFamily();
  const [view, setView] = useState<'tree' | 'list'>('tree');
  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh]),
  );

  return (
    <Screen>
      <Card>
        <Muted>Family</Muted>
        <ListRow title={family.name} subtitle={`${members.length} members · ${members.filter((m) => m.user_id).length} using the app`} />
        <Button title="Invite members to the app" icon="share-social" variant="secondary" onPress={() => router.push('/family/invite')} />
      </Card>

      <SectionTitle action={{ label: '+ Add', onPress: () => router.push('/family/member') }}>Members</SectionTitle>
      <Segmented
        value={view}
        onChange={setView}
        options={[
          { value: 'tree', label: '🌳 Family tree' },
          { value: 'list', label: 'List' },
        ]}
      />
      {view === 'tree' ? (
        <Card style={{ paddingHorizontal: 0 }}>
          <FamilyTree members={members} meId={me.id} />
          <Muted style={{ textAlign: 'center', marginTop: 6, paddingHorizontal: 12 }}>👑 head · 🟢 on the app · tap anyone to edit, or to set who they’re a child or partner of</Muted>
        </Card>
      ) : (
      <Card style={{ paddingVertical: 4 }}>
        {members.map((m) => (
          <ListRow
            key={m.id}
            title={m.name}
            subtitle={[m.relation, m.user_id ? 'On the app' : 'Not on the app yet'].filter(Boolean).join(' · ')}
            left={<Avatar uri={m.avatar_url} name={m.name} />}
            onPress={() => router.push({ pathname: '/family/member', params: { id: m.id } })}
            right={
              m.role === 'head' ? (
                <Badge text="👑 Head" tone="warning" />
              ) : m.role === 'admin' ? (
                <Badge text="Admin" />
              ) : (
                <Ionicons name="chevron-forward" size={18} color={colors.muted} />
              )
            }
          />
        ))}
      </Card>
      )}
      {isAdmin && view === 'list' && <Muted>Tap a member to edit them, make them head of the family, or remove them.</Muted>}

      <SectionTitle action={{ label: '+ Add', onPress: () => router.push('/family/pet') }}>Pets</SectionTitle>
      <Card style={{ paddingVertical: 4 }}>
        {pets.length === 0 && <Empty icon="paw-outline" title="No pets yet" />}
        {pets.map((p) => (
          <ListRow
            key={p.id}
            title={p.name}
            subtitle={[p.species, p.breed].filter(Boolean).join(' · ')}
            left={<Avatar uri={p.avatar_url} name={p.name} icon="paw" />}
            onPress={() => router.push({ pathname: '/family/pet', params: { id: p.id } })}
          />
        ))}
      </Card>
    </Screen>
  );
}
