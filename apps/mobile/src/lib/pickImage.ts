import * as ImagePicker from 'expo-image-picker';

export type PickedImage = { uri: string; mimeType?: string | null };

/** Opens the camera or gallery. Returns null if cancelled or permission denied. */
export async function pickImage(source: 'camera' | 'library', square = false): Promise<PickedImage | null> {
  const perm = source === 'camera'
    ? await ImagePicker.requestCameraPermissionsAsync()
    : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) throw new Error('Please allow access to photos in your phone settings.');
  const opts: ImagePicker.ImagePickerOptions = {
    mediaTypes: ['images'], quality: 0.7, allowsEditing: true, ...(square ? { aspect: [1, 1] as [number, number] } : {}),
  };
  const r = source === 'camera' ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
  if (r.canceled) return null;
  return { uri: r.assets[0].uri, mimeType: r.assets[0].mimeType };
}
