import * as Updates from 'expo-updates';

// 'unsupported' = Expo Go or a development build (updates are disabled there)
export async function checkForUpdate(): Promise<'none' | 'downloaded' | 'unsupported'> {
  if (!Updates.isEnabled) return 'unsupported';
  const result = await Updates.checkForUpdateAsync();
  if (!result.isAvailable) return 'none';
  await Updates.fetchUpdateAsync();
  await Updates.reloadAsync();
  return 'downloaded';
}