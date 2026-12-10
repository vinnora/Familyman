import Ionicons from '@expo/vector-icons/Ionicons';
import { Link } from 'expo-router';
import { useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button, Field, Muted, Screen } from '@/components/ui';
import { colors } from '@/lib/constants';
import { demo, isDemo, supabase } from '@/lib/supabase';

export default function SignIn() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!email || !password) return Alert.alert('Enter your email and password');
    setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (error) Alert.alert('Sign in failed', error.message);
  }

  async function forgot() {
    if (!email) return Alert.alert('Enter your email first');
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim());
    Alert.alert(error ? 'Could not send' : 'Check your email', error?.message ?? 'We sent you a password reset link.');
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <Screen>
        <View style={{ alignItems: 'center', marginTop: 40, marginBottom: 32 }}>
          <View style={{ backgroundColor: colors.primary, borderRadius: 24, padding: 18 }}>
            <Ionicons name="people" size={44} color="#fff" />
          </View>
          <Text style={{ fontSize: 30, fontWeight: '800', marginTop: 16, color: colors.text }}>FamilyMan</Text>
          <Muted>Your family’s money, bills and chat in one place</Muted>
        </View>
        {isDemo && demo && (
          <View style={{ backgroundColor: colors.primarySoft, borderRadius: 14, padding: 14, marginBottom: 18 }}>
            <Text style={{ fontWeight: '700', color: colors.primary, marginBottom: 4 }}>Demo mode, no backend needed</Text>
            <Muted style={{ marginBottom: 8 }}>Explore with a sample family. Pick who you want to be:</Muted>
            {demo.users().map((u) => (
              <Button key={u.id} title={`${u.name}: ${u.role}`} variant="secondary" style={{ marginTop: 6 }} onPress={() => demo?.switchTo(u.id)} />
            ))}
          </View>
        )}
        <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
        <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="password" />
        <Button title="Sign in" onPress={submit} loading={busy} />
        <Button title="Forgot password?" variant="ghost" onPress={forgot} />
        <View style={{ marginTop: 24, alignItems: 'center' }}>
          <Muted>New here, or invited by your family?</Muted>
          <Link href="/sign-up" style={{ color: colors.primary, fontWeight: '700', fontSize: 16, marginTop: 6 }}>
            Create an account
          </Link>
        </View>
      </Screen>
    </SafeAreaView>
  );
}
