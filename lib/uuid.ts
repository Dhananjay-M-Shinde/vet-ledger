import { randomUUID } from 'expo-crypto';

/**
 * Generates a cryptographically secure v4 UUID on the device.
 */
export function generateUUID(): string {
  return randomUUID();
}
