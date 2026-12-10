/**
 * Lock for secret planning chats, so someone holding the phone can't peek.
 * - A 4–6 digit PIN, stored only as a salted SHA-256 hash in the device keystore (SecureStore).
 * - Optional fingerprint / Face ID unlock.
 * - Unlock lasts 3 minutes (extended while in use) and ends as soon as the app leaves the foreground.
 * - 5 wrong PINs pause entry with a growing delay.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';
import { useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';

const UNLOCK_MS = 3 * 60 * 1000;

const store = {
  get: (k: string) => (Platform.OS === 'web' ? AsyncStorage.getItem(k) : SecureStore.getItemAsync(k)),
  set: (k: string, v: string) => (Platform.OS === 'web' ? AsyncStorage.setItem(k, v) : SecureStore.setItemAsync(k, v)),
  del: (k: string) => (Platform.OS === 'web' ? AsyncStorage.removeItem(k) : SecureStore.deleteItemAsync(k)),
};
// SecureStore keys allow only [A-Za-z0-9._-].
const key = (uid: string, what: string) => `secretlock.${what}.${uid.replace(/[^A-Za-z0-9._-]/g, '_')}`;

// ---- unlocked state shared across screens ----
let unlockedFor: string | null = null;
let unlockedUntil = 0;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

export function isUnlocked(uid: string) {
  return unlockedFor === uid && Date.now() < unlockedUntil;
}
function unlock(uid: string) {
  unlockedFor = uid;
  unlockedUntil = Date.now() + UNLOCK_MS;
  notify();
}
/** Keep the session unlocked while the user is actively using secret screens. */
export function touch(uid: string) {
  if (isUnlocked(uid)) unlockedUntil = Date.now() + UNLOCK_MS;
}
export function lockNow() {
  unlockedFor = null;
  unlockedUntil = 0;
  notify();
}

AppState.addEventListener('change', (s) => {
  if (s !== 'active') lockNow();
});

export function useUnlocked(uid: string): boolean {
  const [, force] = useState(0);
  useEffect(() => {
    const l = () => force((n) => n + 1);
    listeners.add(l);
    // Re-check periodically so the timeout locks an open screen.
    const t = setInterval(() => {
      if (unlockedFor === uid && Date.now() >= unlockedUntil) lockNow();
    }, 5000);
    return () => {
      listeners.delete(l);
      clearInterval(t);
    };
  }, [uid]);
  return isUnlocked(uid);
}

// ---- PIN ----
async function hash(pin: string, salt: string) {
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, `${salt}:${pin}`);
}

export async function hasPin(uid: string) {
  return !!(await store.get(key(uid, 'hash')));
}

export async function setPin(uid: string, pin: string) {
  const salt = Array.from(Crypto.getRandomBytes(16), (b) => b.toString(16).padStart(2, '0')).join('');
  await store.set(key(uid, 'salt'), salt);
  await store.set(key(uid, 'hash'), await hash(pin, salt));
  await store.del(key(uid, 'fails'));
  unlock(uid);
}

export async function clearPin(uid: string) {
  await Promise.all(['hash', 'salt', 'fails', 'bio'].map((w) => store.del(key(uid, w))));
  lockNow();
}

type Fails = { count: number; until: number };
async function getFails(uid: string): Promise<Fails> {
  try {
    return JSON.parse((await store.get(key(uid, 'fails'))) ?? '') as Fails;
  } catch {
    return { count: 0, until: 0 };
  }
}

/** Milliseconds the user must still wait before trying again (0 = can try). */
export async function lockoutRemaining(uid: string) {
  return Math.max(0, (await getFails(uid)).until - Date.now());
}

export async function verifyPin(uid: string, pin: string): Promise<{ ok: boolean; waitMs?: number; triesLeft?: number }> {
  const fails = await getFails(uid);
  if (fails.until > Date.now()) return { ok: false, waitMs: fails.until - Date.now() };
  const [salt, stored] = await Promise.all([store.get(key(uid, 'salt')), store.get(key(uid, 'hash'))]);
  if (salt && stored && (await hash(pin, salt)) === stored) {
    await store.del(key(uid, 'fails'));
    unlock(uid);
    return { ok: true };
  }
  const count = fails.count + 1;
  // After 5 wrong tries: 30s, then 1, 2, 4… minutes.
  const until = count >= 5 ? Date.now() + 30_000 * 2 ** (count - 5) : 0;
  await store.set(key(uid, 'fails'), JSON.stringify({ count, until }));
  return { ok: false, waitMs: until ? until - Date.now() : undefined, triesLeft: Math.max(0, 5 - count) };
}

// ---- Biometrics ----
export async function biometricKind(): Promise<'face' | 'fingerprint' | null> {
  if (Platform.OS === 'web') return null;
  try {
    if (!(await LocalAuthentication.hasHardwareAsync()) || !(await LocalAuthentication.isEnrolledAsync())) return null;
    const types = await LocalAuthentication.supportedAuthenticationTypesAsync();
    if (types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION)) return 'face';
    if (types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT)) return 'fingerprint';
    return null;
  } catch {
    return null;
  }
}

export async function biometricEnabled(uid: string) {
  return (await store.get(key(uid, 'bio'))) === '1';
}
export async function setBiometricEnabled(uid: string, on: boolean) {
  if (on) await store.set(key(uid, 'bio'), '1');
  else await store.del(key(uid, 'bio'));
}

export async function unlockWithBiometric(uid: string): Promise<boolean> {
  const res = await LocalAuthentication.authenticateAsync({
    promptMessage: 'Unlock secret plans',
    cancelLabel: 'Use PIN',
    disableDeviceFallback: true, // the phone's own passcode may be known to family; require biometrics or the app PIN
  });
  if (res.success) unlock(uid);
  return res.success;
}
