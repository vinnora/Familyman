import { decode } from 'base64-arraybuffer';
import * as ImagePicker from 'expo-image-picker';
import { Alert } from 'react-native';
import { isDemo, supabase } from './supabase';

/**
 * Lets the user pick a square photo and uploads it to the `photos` bucket.
 * `folder` must be a family id, or `users/<user id>` for a personal photo.
 * Returns the public URL, or null if the user cancelled.
 */
export async function pickAndUploadPhoto(folder: string): Promise<string | null> {
  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) {
    Alert.alert('Permission needed', 'Allow photo access to choose a profile picture.');
    return null;
  }
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect: [1, 1],
    quality: 0.6,
    base64: true,
  });
  if (result.canceled || !result.assets?.[0]?.base64) return null;

  const asset = result.assets[0];
  // Demo mode keeps photos on the device.
  if (isDemo) return asset.uri;
  const contentType = asset.mimeType ?? 'image/jpeg';
  const ext = contentType.split('/')[1] ?? 'jpg';
  const path = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;

  const { error } = await supabase.storage.from('photos').upload(path, decode(asset.base64!), { contentType });
  if (error) {
    Alert.alert('Upload failed', error.message);
    return null;
  }
  return supabase.storage.from('photos').getPublicUrl(path).data.publicUrl;
}
