import * as SecureStore from 'expo-secure-store';

/**
 * The refresh token and the device id live in the iOS Keychain. Readable after the first unlock,
 * so a sync can run while the phone is locked; never copied to a backup or another phone.
 */
const options: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };

export const secureGet = (key: string) => SecureStore.getItemAsync(key, options);
export const secureSet = (key: string, value: string) => SecureStore.setItemAsync(key, value, options);
export const secureDelete = (key: string) => SecureStore.deleteItemAsync(key, options);
