import { useLocalSearchParams, useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { Button, Text } from 'react-native-paper';
import { VisitForm } from '../../../components/VisitForm';
import { getVisitWithTotals } from '../../../db/queries';
import { paiseToRupees } from '../../../lib/money';
import { COLORS } from '../../../lib/theme';

export default function EditVisitScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const data = id ? getVisitWithTotals(id) : null;

  if (!data) {
    return (
      <View style={styles.empty}>
        <Text variant="titleMedium" style={styles.emptyText}>
          Visit not found
        </Text>
        <Button mode="contained" onPress={() => router.back()}>
          Go back
        </Button>
      </View>
    );
  }

  return (
    <VisitForm
      mode="edit"
      visitId={data.visit.id}
      alreadyPaidPaise={data.paid}
      initialValues={{
        visitDate: data.visit.visit_date,
        ownerName: data.owner.name,
        mobile: data.owner.mobile,
        village: data.visit.location ?? data.owner.village ?? '',
        animalType: data.visit.animal_type ?? '',
        animalCount: String(data.visit.animal_count),
        disease: data.visit.disease,
        treatment: data.visit.treatment ?? '',
        totalFee: String(paiseToRupees(data.visit.total_fee)),
        received: '0',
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
