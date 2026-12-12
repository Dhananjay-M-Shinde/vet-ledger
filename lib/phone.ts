import { Linking } from 'react-native';

/**
 * Opens the phone dialer with the given mobile number pre-filled.
 * Returns true if the dialer intent was launched, false otherwise.
 */
export async function openPhoneDialer(mobile: string): Promise<boolean> {
  const cleaned = mobile.replace(/[^\d+]/g, '');
  if (!cleaned) {
    return false;
  }
  const url = `tel:${cleaned}`;
  try {
    await Linking.openURL(url);
    return true;
  } catch {
    return false;
  }
}
