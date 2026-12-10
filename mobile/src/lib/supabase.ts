import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';
import { DemoClient } from './demo/client';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

export const isConfigured = !!url && !!key && !url.includes('YOUR-PROJECT');

/** Without Supabase keys the app runs on built-in sample data stored on the device. */
export const isDemo = !isConfigured;

const demoClient = isDemo ? new DemoClient() : null;
export const demo = demoClient?.demo ?? null;

export const supabase: SupabaseClient = demoClient
  ? (demoClient as unknown as SupabaseClient)
  : createClient(url!, key!, {
      auth: {
        storage: Platform.OS === 'web' && typeof window === 'undefined' ? undefined : AsyncStorage,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
      },
    });

// Only refresh the session while the app is in the foreground.
if (!isDemo && Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}
