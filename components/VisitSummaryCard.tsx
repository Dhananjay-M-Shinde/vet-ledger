import { Pressable, StyleSheet, View } from 'react-native';
import { Surface, Text } from 'react-native-paper';
import type { VisitSearchRow } from '../db/queries';
import { formatDateWithMarathiDay } from '../lib/dates';
import { formatINR } from '../lib/money';
import { COLORS } from '../lib/theme';
import { AnimalAvatar } from './Avatars';

export interface VisitSummaryCardProps {
  visit: VisitSearchRow;
  onPress: (visitId: string) => void;
}

export function VisitSummaryCard({ visit, onPress }: VisitSummaryCardProps) {
  const isPaid = visit.pending === 0;
  const place = visit.location || visit.ownerVillage;

  return (
    <Surface style={styles.card} elevation={1}>
      <Pressable
        onPress={() => onPress(visit.visitId)}
        style={({ pressed }) => [styles.pressable, pressed && styles.pressed]}
      >
        <View style={styles.topRow}>
          <AnimalAvatar animalType={visit.animalType} size={40} />
          <View style={styles.headerMid}>
            <Text variant="titleMedium" style={styles.ownerName} numberOfLines={2}>
              {visit.ownerName}
            </Text>
            <Text variant="bodySmall" style={styles.meta}>
              {formatDateWithMarathiDay(visit.visitDate)} • {visit.disease}
              {place ? ` • ${place}` : ''}
            </Text>
          </View>
          <Text variant="titleMedium" style={styles.totalFee}>
            {formatINR(visit.totalFee)}
          </Text>
        </View>

        <View style={styles.bottomRow}>
          <Text variant="bodySmall" style={styles.paidLabel}>
            Paid: {formatINR(visit.paid)}
          </Text>
          <Text
            variant="labelLarge"
            style={[styles.statusText, isPaid ? styles.paidText : styles.pendingText]}
          >
            {isPaid ? 'Paid in full' : `Due ${formatINR(visit.pending)}`}
          </Text>
        </View>
      </Pressable>
    </Surface>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 12,
  },
  pressable: {
    padding: 14,
    borderRadius: 14,
    minHeight: 72,
  },
  pressed: {
    backgroundColor: COLORS.surfaceMuted,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  headerMid: {
    flex: 1,
  },
  ownerName: {
    color: COLORS.text,
    fontWeight: '700',
  },
  totalFee: {
    color: COLORS.text,
    fontWeight: '700',
  },
  meta: {
    color: COLORS.textMuted,
    marginTop: 4,
  },
  bottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    gap: 12,
  },
  paidLabel: {
    color: COLORS.textMuted,
    fontWeight: '600',
  },
  statusText: {
    fontWeight: '700',
  },
  paidText: {
    color: COLORS.successText,
  },
  pendingText: {
    color: COLORS.warningText,
  },
});
