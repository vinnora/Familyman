import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Loading } from '@/components/ui';
import { AppProvider, useApp } from '@/context/AppContext';
import { colors } from '@/lib/constants';

function RootNavigator() {
  const { loading, session, family } = useApp();
  if (loading) return <Loading />;

  const signedIn = !!session;
  const hasFamily = signedIn && !!family;

  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.bg },
        headerShadowVisible: false,
        headerTitleStyle: { fontWeight: '700' },
        headerTintColor: colors.text,
        contentStyle: { backgroundColor: colors.bg },
        headerBackButtonDisplayMode: 'minimal',
      }}
    >
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="sign-in" options={{ headerShown: false }} />
        <Stack.Screen name="sign-up" options={{ title: 'Create account' }} />
      </Stack.Protected>

      <Stack.Protected guard={signedIn && !hasFamily}>
        <Stack.Screen name="onboarding" options={{ headerShown: false }} />
      </Stack.Protected>

      <Stack.Protected guard={hasFamily}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="family/index" options={{ title: 'Family' }} />
        <Stack.Screen name="family/member" options={{ title: 'Member', presentation: 'modal' }} />
        <Stack.Screen name="family/pet" options={{ title: 'Pet', presentation: 'modal' }} />
        <Stack.Screen name="family/invite" options={{ title: 'Invite family' }} />
        <Stack.Screen name="expense" options={{ title: 'Expense', presentation: 'modal' }} />
        <Stack.Screen name="bill" options={{ title: 'Bill', presentation: 'modal' }} />
        <Stack.Screen name="vehicles/index" options={{ title: 'Vehicles' }} />
        <Stack.Screen name="vehicles/[id]" options={{ title: 'Vehicle' }} />
        <Stack.Screen name="vehicles/edit" options={{ title: 'Vehicle', presentation: 'modal' }} />
        <Stack.Screen name="budget" options={{ title: 'Budget planner' }} />
        <Stack.Screen name="savings/index" options={{ title: 'Savings & Wallet' }} />
        <Stack.Screen name="savings/goal" options={{ title: 'Savings goal', presentation: 'modal' }} />
        <Stack.Screen name="savings/txn" options={{ title: 'Add money', presentation: 'modal' }} />
        <Stack.Screen name="profile" options={{ title: 'My profile' }} />
        <Stack.Screen name="event" options={{ title: 'Event', presentation: 'modal' }} />
        <Stack.Screen name="note" options={{ title: 'Sticky note', presentation: 'modal' }} />
        <Stack.Screen name="bills" options={{ title: 'Bills' }} />
        <Stack.Screen name="planning/index" options={{ title: 'Secret plans' }} />
        <Stack.Screen name="planning/new" options={{ title: 'Plan a surprise', presentation: 'modal' }} />
        <Stack.Screen name="planning/[id]" options={{ title: 'Secret plan' }} />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <>
      <StatusBar style="dark" />
      <AppProvider>
        <RootNavigator />
      </AppProvider>
    </>
  );
}
