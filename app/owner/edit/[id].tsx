import { useLocalSearchParams, useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { Button, Text } from 'react-native-paper';
import { OwnerForm } from '../../../components/OwnerForm';
import { getOwnerById } from '../../../db/queries';
import { COLORS } from '../../../lib/theme';

export default function EditOwnerScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const owner = id ? getOwnerById(id) : null;

  if (!owner) {
    return (
      <View style={styles.empty}>
        <Text variant="titleMedium" style={styles.emptyText}>
          Owner not found
        </Text>
        <Button mode="contained" onPress={() => router.back()}>
          Go back
        </Button>
      </View>
    );
  }

  return (
    <OwnerForm
      mode="edit"
      ownerId={owner.id}
      initialValues={{
        name: owner.name,
        mobile: owner.mobile,
        village: owner.village ?? '',
        livestockCount: String(owner.livestock_count),
      }}
      onSaved={() => {
        router.back();
      }}
    />
  );
}

const styles = StyleSheet.create({
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: COLORS.background,
    gap: 16,
  },
  emptyText: {
    color: COLORS.text,
  },
});
