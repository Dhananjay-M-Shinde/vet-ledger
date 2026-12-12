import { normalizeMobile } from '../db/queries';

export interface DeviceContactEntry {
  key: string;
  name: string;
  mobile: string;
  label?: string;
}

export interface RawContactPhone {
  id?: string | null;
  number?: string | null;
  digits?: string | null;
  label?: string | null;
}

export interface RawContactLike {
  id?: string | null;
  fullName?: string | null;
  name?: string | null;
  givenName?: string | null;
  firstName?: string | null;
  familyName?: string | null;
  lastName?: string | null;
  phones?: RawContactPhone[] | null;
  phoneNumbers?: RawContactPhone[] | null;
}

function resolveDisplayName(contact: RawContactLike): string {
  const direct = (contact.fullName ?? contact.name)?.trim();
  if (direct) {
    return direct;
  }
  const combined = [contact.givenName ?? contact.firstName, contact.familyName ?? contact.lastName]
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(' ');
  return combined || 'Unnamed Contact';
}

/**
 * Flattens device contacts into deduplicated 10-digit Indian mobile entries
 * sorted alphabetically by display name. Non-10-digit numbers are skipped.
 */
export function extractValidContactEntries(
  rawContacts: RawContactLike[]
): DeviceContactEntry[] {
  const byMobile = new Map<string, DeviceContactEntry>();

  for (let i = 0; i < rawContacts.length; i += 1) {
    const contact = rawContacts[i];
    const phones = contact.phones ?? contact.phoneNumbers;
    if (!phones || phones.length === 0) {
      continue;
    }

    const displayName = resolveDisplayName(contact);

    for (let j = 0; j < phones.length; j += 1) {
      const phone = phones[j];
      const rawValue = phone.number ?? phone.digits ?? '';
      if (!rawValue.trim()) {
        continue;
      }

      let normalized: string;
      try {
        normalized = normalizeMobile(rawValue);
      } catch {
        continue;
      }

      const existing = byMobile.get(normalized);
      // Prefer an entry with a real name over an unnamed duplicate.
      if (existing && (existing.name !== 'Unnamed Contact' || displayName === 'Unnamed Contact')) {
        continue;
      }

      const baseId = contact.id ?? `row-${i}`;
      byMobile.set(normalized, {
        key: `${baseId}-${normalized}-${j}`,
        name: displayName,
        mobile: normalized,
        label: phone.label?.trim() || undefined,
      });
    }
  }

  return Array.from(byMobile.values()).sort((a, b) => {
    const nameCompare = a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
    return nameCompare !== 0 ? nameCompare : a.mobile.localeCompare(b.mobile);
  });
}

/**
 * Filters normalized contact entries by name (case-insensitive) or mobile digits.
 */
export function filterContactEntries(
  entries: DeviceContactEntry[],
  query: string
): DeviceContactEntry[] {
  const trimmed = query.trim();
  if (!trimmed) {
    return entries;
  }

  const lower = trimmed.toLowerCase();
  const digitsQuery = trimmed.replace(/[\s\-()]/g, '').replace(/^\+91/, '');

  return entries.filter((entry) => {
    if (entry.name.toLowerCase().includes(lower)) {
      return true;
    }
    if (digitsQuery && entry.mobile.includes(digitsQuery)) {
      return true;
    }
    return false;
  });
}

export interface LoadContactsResult {
  permissionGranted: boolean;
  entries: DeviceContactEntry[];
}

let cachedEntries: DeviceContactEntry[] | null = null;

export function clearContactsCache(): void {
  cachedEntries = null;
}

/**
 * Requests device contacts permission (if needed) and loads valid 10-digit Indian mobile numbers.
 * Caches loaded contacts for the current app session unless forceRefresh is true.
 */
export async function loadDeviceContacts(forceRefresh = false): Promise<LoadContactsResult> {
  // Lazy require keeps unit tests decoupled from native expo-contacts initialization
  // and lets older dev APKs show a clean message instead of a native module crash.
  let Contacts: typeof import('expo-contacts');
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    Contacts = require('expo-contacts') as typeof import('expo-contacts');
  } catch (err) {
    const message = err instanceof Error ? err.message : '';
    if (message.includes('ExpoContactsNext') || message.includes('Cannot find native module')) {
      throw new Error(
        'Phone contacts require an updated Android APK/dev build with expo-contacts. Close this dialog and enter the mobile number manually until you install the new build.'
      );
    }
    throw err;
  }

  const { status } = await Contacts.requestPermissionsAsync();
  if (status !== 'granted') {
    return { permissionGranted: false, entries: [] };
  }

  if (cachedEntries && !forceRefresh) {
    return { permissionGranted: true, entries: cachedEntries };
  }

  const details = await Contacts.Contact.getAllDetails([
    Contacts.ContactField.FULL_NAME,
    Contacts.ContactField.GIVEN_NAME,
    Contacts.ContactField.FAMILY_NAME,
    Contacts.ContactField.PHONES,
  ]);

  const entries = extractValidContactEntries(details);
  cachedEntries = entries;
  return { permissionGranted: true, entries };
}
