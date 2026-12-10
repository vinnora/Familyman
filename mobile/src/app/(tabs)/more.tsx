import { SecretSpot } from '@/components/SecretSpot';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router, type Href } from 'expo-router';
import { Alert, Text, View } from 'react-native';
import { Avatar, Card, ListRow, Muted, Screen, SectionTitle, styles, type IconName } from '@/components/ui';
import { useFamily } from '@/context/AppContext';
import { colors } from '@/lib/constants';
import { demo, isDemo, supabase } from '@/lib/supabase';

export default function More() {
  const { family, me, members, pets, signOut, refresh, session } = useFamily();

  const item = (icon: IconName, title: string, subtitle: string, href: Href) => (
    <ListRow
      title={title}
      subtitle={subtitle}
      onPress={() => router.push(href)}
      left={
        <View style={{ backgroundColor: colors.primarySoft, width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name={icon} size={20} color={colors.primary} />
        </View>
      }
    />
  );

  function leave() {
    Alert.alert('Leave this family?', 'You will lose access to its bills, expenses and chat. Your past entries stay with the family.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Leave',
        style: 'destructive',
        onPress: async () => {
          const { error } = await supabase.rpc('leave_family');
          if (error) return Alert.alert('Could not leave', error.message);
          await refresh();
        },
      },
    ]);
  }

  return (
    <Screen>
      <Card onPress={() => router.push('/profile')}>
        <View style={styles.row}>
          <Avatar uri={me.avatar_url} name={me.name} size={56} />
          <View style={{ marginLeft: 12, flex: 1 }}>
            <Text style={{ fontSize: 18, fontWeight: '700' }}>{me.name}</Text>
            <Muted>
              {me.role === 'head' ? 'Head of family · Admin' : me.role === 'admin' ? 'Admin' : 'Member'} · {family.name}
            </Muted>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.muted} />
        </View>
      </Card>

      <SectionTitle>Family</SectionTitle>
      <Card style={{ paddingVertical: 4 }}>
        {item('people', 'Members & pets', `${members.length} members · ${pets.length} pets`, '/family')}
        {item('person-add', 'Invite to the app', 'Share the invite code', '/family/invite')}
        {item('sparkles', 'Plan a surprise', 'Secret, PIN-locked chat for a birthday or anniversary', '/planning/new')}
        {item('car-sport', 'Vehicles', 'Bikes & cars, fuel and service costs', '/vehicles')}
      </Card>

      <SectionTitle>Money</SectionTitle>
      <Card style={{ paddingVertical: 4 }}>
        {item('receipt', 'Bills', 'Recharges, EB, credit cards, EMIs', '/bills')}
        {item('pie-chart', 'Budget planner', 'Monthly & yearly budgets by category', '/budget')}
        {item('cash', 'Savings & wallet', 'Goals and the family wallet', '/savings')}
      </Card>

      {isDemo && demo && (
        <>
          <SectionTitle>Demo mode</SectionTitle>
          <Card>
            <Muted style={{ marginBottom: 8 }}>
              You are using sample data stored on this phone. Switch person to see the app as them (try Priya: her surprise chat is hidden from her).
            </Muted>
            {demo.users().map((u) => (
              <ListRow
                key={u.id}
                title={u.name}
                subtitle={u.role}
                left={<Avatar name={u.name} size={36} />}
                onPress={() => demo?.switchTo(u.id)}
                right={u.id === session?.user.id ? <Ionicons name="checkmark-circle" size={22} color={colors.primary} /> : <View />}
              />
            ))}
            <ListRow
              title="Reset sample data"
              subtitle="Restore the original demo family"
              onPress={() =>
                Alert.alert('Reset demo data?', 'Everything you changed in the demo will be lost.', [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Reset', style: 'destructive', onPress: () => demo?.reset() },
                ])
              }
              right={<Ionicons name="refresh" size={20} color={colors.danger} />}
            />
          </Card>
        </>
      )}

      <SectionTitle>Account</SectionTitle>
      <Card style={{ paddingVertical: 4 }}>
        <ListRow title="Leave family" onPress={leave} right={<Ionicons name="exit-outline" size={20} color={colors.danger} />} />
        <ListRow title="Sign out" onPress={signOut} right={<Ionicons name="log-out-outline" size={20} color={colors.danger} />} />
      </Card>
      <SecretSpot place="more" />
    </Screen>
  );
}
