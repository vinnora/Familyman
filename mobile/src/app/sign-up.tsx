import { router } from 'expo-router';
import { useState } from 'react';
import { Alert } from 'react-native';
import { Button, Field, Muted, Screen } from '@/components/ui';
import { supabase } from '@/lib/supabase';

export default function SignUp() {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!name.trim()) return Alert.alert('Please enter your name');
    if (!email.trim()) return Alert.alert('Please enter your email');
    if (password.length < 6) return Alert.alert('Password must be at least 6 characters');
    setBusy(true);
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: { data: { full_name: name.trim(), phone: phone.trim() || null } },
    });
    setBusy(false);
    if (error) return Alert.alert('Sign up failed', error.message);
    if (!data.session) {
      Alert.alert('Confirm your email', 'We sent you a confirmation link. Open it, then sign in.');
      router.back();
    }
    // With a session, the root layout moves on to onboarding automatically.
  }

  return (
    <Screen>
      <Muted style={{ marginBottom: 16 }}>
        After signing up you can create your family (you become its head) or join one with an invite code.
      </Muted>
      <Field label="Full name" value={name} onChangeText={setName} autoComplete="name" />
      <Field label="Mobile number (optional)" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
      <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" />
      <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry />
      <Button title="Create account" onPress={submit} loading={busy} />
    </Screen>
  );
}
