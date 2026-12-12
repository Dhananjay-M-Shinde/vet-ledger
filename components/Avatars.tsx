import { Image, StyleSheet, View } from 'react-native';
import { resolveAnimalAvatarKind } from '../lib/ownerDisplay';
import { COLORS } from '../lib/theme';

const PERSON_SOURCES = {
  owner: require('../assets/images/avatars/owner.png'),
  vet: require('../assets/images/avatars/vet.png'),
} as const;

const ANIMAL_SOURCES = {
  cow: require('../assets/images/avatars/cow.png'),
  buffalo: require('../assets/images/avatars/buffalo.png'),
  goat: require('../assets/images/avatars/goat.png'),
} as const;

export interface PersonAvatarProps {
  variant?: 'owner' | 'vet';
  size?: number;
}

export function PersonAvatar({ variant = 'owner', size = 44 }: PersonAvatarProps) {
  return (
    <View
      style={[
        styles.frame,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
        },
      ]}
    >
      <Image
        source={PERSON_SOURCES[variant]}
        style={{ width: size - 2, height: size - 2, borderRadius: (size - 2) / 2 }}
        resizeMode="cover"
      />
    </View>
  );
}

export interface AnimalAvatarProps {
  animalType?: string | null;
  size?: number;
}

export function AnimalAvatar({ animalType, size = 40 }: AnimalAvatarProps) {
  const kind = resolveAnimalAvatarKind(animalType);
  return (
    <View
      style={[
        styles.animalFrame,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
        },
      ]}
    >
      <Image
        source={ANIMAL_SOURCES[kind]}
        style={{ width: size - 2, height: size - 2, borderRadius: (size - 2) / 2 }}
        resizeMode="cover"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    borderWidth: 1.5,
    borderColor: COLORS.primary,
    backgroundColor: COLORS.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  animalFrame: {
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
});
