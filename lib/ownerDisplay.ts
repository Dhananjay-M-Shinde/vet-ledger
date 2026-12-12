/**
 * Returns 1-2 uppercase initials from an owner's display name for avatar badges.
 */
export function getOwnerInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return '?';
  }
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

/**
 * Formats a 10-digit Indian mobile number as "98765 43210" for easier reading.
 */
export function formatIndianMobile(mobile: string): string {
  const digits = mobile.replace(/\D/g, '');
  if (digits.length === 10) {
    return `${digits.slice(0, 5)} ${digits.slice(5)}`;
  }
  return mobile;
}

export type AnimalAvatarKind = 'cow' | 'buffalo' | 'goat';

/**
 * Maps a free-text animal type string (English or Marathi transliteration)
 * to one of the bundled livestock avatar icons.
 */
export function resolveAnimalAvatarKind(animalType?: string | null): AnimalAvatarKind {
  const value = (animalType ?? '').trim().toLowerCase();
  if (value.includes('buffalo') || value.includes('mhais') || value.includes('bhains')) {
    return 'buffalo';
  }
  if (
    value.includes('goat') ||
    value.includes('sheli') ||
    value.includes('bakri') ||
    value.includes('sheep')
  ) {
    return 'goat';
  }
  return 'cow';
}
