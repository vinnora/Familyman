import Ionicons from '@expo/vector-icons/Ionicons';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { usePreventScreenCapture } from 'expo-screen-capture';
import { ActivityIndicator, Alert, Pressable, Switch, Text, TextInput, View } from 'react-native';
import { useApp } from '@/context/AppContext';
import { colors } from '@/lib/constants';
import {
  biometricEnabled,
  biometricKind,
  hasPin,
  lockoutRemaining,
  setBiometricEnabled,
  setPin,
  touch,
  unlockWithBiometric,
  useUnlocked,
  verifyPin,
  clearPin,
} from '@/lib/secretLock';
import { isDemo, supabase } from '@/lib/supabase';
import { Button, type IconName } from './ui';

const PINK = '#DB2777';

type Mode = 'loading' | 'setup' | 'confirm' | 'locked' | 'forgot';

/** Shows children only after the user unlocks with their secret-plans PIN or biometrics. */
export function SecretGate({ children }: { children: ReactNode }) {
  // No screenshots, screen recording or app-switcher previews while secret plans are on screen.
  usePreventScreenCapture('secret-plans');
  const { session } = useApp();
  const uid = session?.user.id ?? 'none';
  const unlocked = useUnlocked(uid);
  const [mode, setMode] = useState<Mode>('loading');
  const [pin, setPinText] = useState('');
  const [first, setFirst] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [bio, setBio] = useState<'face' | 'fingerprint' | null>(null);
  const [bioOn, setBioOn] = useState(false);
  const [busy, setBusy] = useState(false);
  const [password, setPassword] = useState('');

  const tryBiometric = useCallback(async () => {
    if ((await lockoutRemaining(uid)) > 0) return;
    await unlockWithBiometric(uid);
  }, [uid]);

  useEffect(() => {
    if (unlocked) {
      touch(uid);
      return;
    }
    let alive = true;
    (async () => {
      const [has, kind, on] = await Promise.all([hasPin(uid), biometricKind(), biometricEnabled(uid)]);
      if (!alive) return;
      setBio(kind);
      setBioOn(on && !!kind);
      setPinText('');
      setMode(has ? 'locked' : 'setup');
      if (has && on && kind) tryBiometric();
    })();
    return () => {
      alive = false;
    };
  }, [uid, unlocked, tryBiometric]);

  if (unlocked) return <>{children}</>;

  async function submit() {
    if (pin.length < 4) return setMessage('Use at least 4 digits');
    setMessage(null);
    if (mode === 'setup') {
      setFirst(pin);
      setPinText('');
      setMode('confirm');
      return;
    }
    if (mode === 'confirm') {
      if (pin !== first) {
        setMode('setup');
        setPinText('');
        return setMessage("PINs didn't match. Try again.");
      }
      setBusy(true);
      if (bio && bioOn) await setBiometricEnabled(uid, true);
      await setPin(uid, pin);
      setBusy(false);
      return;
    }
    setBusy(true);
    const r = await verifyPin(uid, pin);
    setBusy(false);
    setPinText('');
    if (r.ok) return;
    if (r.waitMs) setMessage(`Too many wrong tries. Try again in ${Math.ceil(r.waitMs / 1000)}s.`);
    else setMessage(`Wrong PIN. ${r.triesLeft} ${r.triesLeft === 1 ? 'try' : 'tries'} left before a pause.`);
  }

  async function resetWithPassword() {
    const email = session?.user.email;
    if (!email) return;
    setBusy(true);
    const { error } = isDemo ? { error: null } : await supabase.auth.signInWithPassword({ email, password });
    setBusy(false);
    if (error) return Alert.alert('Wrong password', 'Enter the password you use to sign in to FamilyMan.');
    await clearPin(uid);
    setPassword('');
    setMode('setup');
    setMessage('Choose a new PIN');
  }

  const press = (d: string) => {
    setMessage(null);
    setPinText((p) => (p.length < 6 ? p + d : p));
  };

  if (mode === 'loading') {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color={PINK} />
      </View>
    );
  }

  if (mode === 'forgot') {
    return (
      <View style={{ flex: 1, padding: 24, justifyContent: 'center' }}>
        <Text style={{ fontSize: 20, fontWeight: '800', textAlign: 'center' }}>Reset your secret PIN</Text>
        <Text style={{ color: colors.muted, textAlign: 'center', marginVertical: 10 }}>
          {isDemo ? 'Demo mode: any password works.' : `Enter the password for ${session?.user.email}.`}
        </Text>
        <TextInput
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          placeholder="Account password"
          placeholderTextColor="#9CA3AF"
          style={{ backgroundColor: '#fff', borderWidth: 1, borderColor: colors.border, borderRadius: 12, padding: 14, fontSize: 16, marginBottom: 12 }}
        />
        <Button title="Reset PIN" onPress={resetWithPassword} loading={busy} />
        <Button title="Back" variant="ghost" onPress={() => setMode('locked')} />
      </View>
    );
  }

  const title = mode === 'setup' ? 'Protect your secret plans' : mode === 'confirm' ? 'Confirm your PIN' : 'Secret plans are locked';
  const subtitle =
    mode === 'setup'
      ? 'Choose a 4–6 digit PIN that only you know. You will need it every time you open secret plans, so nobody can peek if they pick up your phone.'
      : mode === 'confirm'
        ? 'Enter the same PIN again.'
        : 'Enter your PIN to continue.';

  return (
    <View style={{ flex: 1, alignItems: 'center', paddingTop: 36, paddingHorizontal: 24 }}>
      <View style={{ backgroundColor: '#FCE7F3', width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name="lock-closed" size={30} color={PINK} />
      </View>
      <Text style={{ fontSize: 20, fontWeight: '800', marginTop: 14 }}>{title}</Text>
      <Text style={{ color: colors.muted, textAlign: 'center', marginTop: 6 }}>{subtitle}</Text>

      <View style={{ flexDirection: 'row', gap: 14, marginVertical: 22 }}>
        {Array.from({ length: Math.max(4, pin.length) }).map((_, i) => (
          <View key={i} style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: i < pin.length ? PINK : 'transparent', borderWidth: 2, borderColor: PINK }} />
        ))}
      </View>
      {!!message && <Text style={{ color: colors.danger, marginTop: -10, marginBottom: 10, textAlign: 'center' }}>{message}</Text>}

      <View style={{ width: 260, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 }}>
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
          <Key key={d} label={d} onPress={() => press(d)} />
        ))}
        {mode === 'locked' && bioOn ? (
          <Key icon={bio === 'face' ? 'happy-outline' : 'finger-print'} onPress={tryBiometric} />
        ) : (
          <Key icon="backspace-outline" onPress={() => setPinText((p) => p.slice(0, -1))} />
        )}
        <Key label="0" onPress={() => press('0')} />
        <Key icon={busy ? undefined : 'checkmark'} busy={busy} primary onPress={submit} />
      </View>
      {mode === 'locked' && bioOn && (
        <Pressable onPress={() => setPinText((p) => p.slice(0, -1))} style={{ marginTop: 10 }}>
          <Text style={{ color: colors.muted }}>⌫ Delete</Text>
        </Pressable>
      )}

      {mode === 'setup' && bio && (
        <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 20, width: '100%' }}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontWeight: '600' }}>Also unlock with {bio === 'face' ? 'Face ID' : 'fingerprint'}</Text>
            <Text style={{ color: colors.muted, fontSize: 12 }}>Only if no one else&apos;s face or fingerprint is saved on this phone.</Text>
          </View>
          <Switch value={bioOn} onValueChange={setBioOn} trackColor={{ true: PINK }} />
        </View>
      )}
      {mode === 'locked' && (
        <Pressable onPress={() => setMode('forgot')} style={{ marginTop: 18 }}>
          <Text style={{ color: PINK, fontWeight: '600' }}>Forgot PIN?</Text>
        </Pressable>
      )}
    </View>
  );
}

function Key({ label, icon, onPress, primary, busy }: { label?: string; icon?: IconName; onPress: () => void; primary?: boolean; busy?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => ({
        width: 76,
        height: 60,
        borderRadius: 16,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: primary ? PINK : '#fff',
        opacity: pressed ? 0.7 : 1,
        borderWidth: primary ? 0 : 1,
        borderColor: colors.border,
      })}
    >
      {busy ? (
        <ActivityIndicator color="#fff" />
      ) : label ? (
        <Text style={{ fontSize: 24, fontWeight: '600' }}>{label}</Text>
      ) : icon ? (
        <Ionicons name={icon} size={24} color={primary ? '#fff' : colors.text} />
      ) : null}
    </Pressable>
  );
}
