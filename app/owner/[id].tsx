import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Button, Snackbar, Surface, Text } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AddPaymentDialog } from '../../components/AddPaymentDialog';
import { getOwnerLedger, type OwnerLedger, type VisitSearchRow } from '../../db/queries';
import { formatINR } from '../../lib/money';
import { openPhoneDialer } from '../../lib/phone';
import { COLORS } from '../../lib/theme';

export default function OwnerLedgerScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();

  const [ledger, setLedger] = useState<OwnerLedger | null>(() =>
    id ? getOwnerLedger(id) : null
  );
  const [selectedVisitForPayment, setSelectedVisitForPayment] =
    useState<VisitSearchRow | null>(null);
  const [dialError, setDialError] = useState<string | null>(null);

  const reload = useCallback(() => {
    if (!id) {
      setLedger(null);
      return;
    }
    setLedger(getOwnerLedger(id));
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload])
  );

  if (!ledger) {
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

  const { owner, visits, totalVisits, totalLivestock, totalBilled, totalPaid, totalPending } =
    ledger;
  const hasPending = totalPending > 0;

  const handleCall = async () => {
    const launched = await openPhoneDialer(owner.mobile);
    if (!launched) {
      setDialError(`Could not open phone dialer for ${owner.mobile}`);
    }
  };

  return (
    <View style={styles.root}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom, 16) + 28 },
        ]}
      >
        {/* Owner Profile & Totals Card */}
        <Surface style={styles.card} elevation={1}>
          <View style={styles.ownerHeader}>
            <View style={styles.ownerHeaderInfo}>
              <Text variant="headlineSmall" style={styles.ownerName}>
                {owner.name}
              </Text>
              <Text variant="bodyMedium" style={styles.ownerMeta}>
                {owner.mobile}
                {owner.village ? ` • ${owner.village}` : ''}
              </Text>
            </View>

            <View style={styles.headerActions}>
              <Pressable
                onPress={() =>
                  router.push({
                    pathname: '/owner/edit/[id]',
                    params: { id: owner.id },
                  })
                }
                style={({ pressed }) => [
                  styles.editButton,
                  pressed && styles.pressed,
                ]}
                accessibilityLabel={`Edit ${owner.name}`}
              >
                <Text style={styles.editButtonText}>Edit</Text>
              </Pressable>

              <Pressable
                onPress={() => {
                  void handleCall();
                }}
                style={({ pressed }) => [
                  styles.callButton,
                  pressed && styles.pressed,
                ]}
                accessibilityLabel={`Call ${owner.name}`}
              >
                <Text style={styles.callButtonText}>Call</Text>
              </Pressable>
            </View>
          </View>

          <View
            style={[
              styles.pendingBanner,
              hasPending ? styles.pendingWarn : styles.pendingClear,
            ]}
          >
            <View>
              <Text variant="labelLarge" style={styles.pendingLabel}>
                Total Pending
              </Text>
              <Text variant="bodySmall" style={styles.pendingSub}>
                {hasPending ? 'Across all visits' : 'All dues settled'}
              </Text>
            </View>
            <Text
              variant="headlineSmall"
              style={[
                styles.pendingValue,
                hasPending ? styles.pendingText : styles.paidText,
              ]}
            >
              {formatINR(totalPending)}
            </Text>
          </View>

          <View style={styles.totalsRow}>
            <View style={styles.totalBox}>
              <Text variant="bodySmall" style={styles.totalLabel}>
                Total Visits
              </Text>
              <Text variant="titleMedium" style={styles.totalValue}>
                {totalVisits}
              </Text>
            </View>
            <View style={styles.totalBox}>
              <Text variant="bodySmall" style={styles.totalLabel}>
                Total Livestock
              </Text>
              <Text variant="titleMedium" style={styles.totalValue}>
                {totalLivestock}
              </Text>
            </View>
          </View>

          <View style={[styles.totalsRow, styles.totalsRowSecond]}>
            <View style={styles.totalBox}>
              <Text variant="bodySmall" style={styles.totalLabel}>
                Total Money
              </Text>
              <Text variant="titleMedium" style={styles.totalValue}>
                {formatINR(totalBilled)}
              </Text>
            </View>
            <View style={styles.totalBox}>
              <Text variant="bodySmall" style={styles.totalLabel}>
                Total Received
              </Text>
              <Text variant="titleMedium" style={[styles.totalValue, styles.paidText]}>
                {formatINR(totalPaid)}
              </Text>
            </View>
          </View>

          <Button
            mode="contained"
            onPress={() =>
              router.push({
                pathname: '/add-visit',
                params: {
                  ownerName: owner.name,
                  mobile: owner.mobile,
                  village: owner.village ?? '',
                },
              })
            }
            contentStyle={styles.addVisitBtnContent}
            labelStyle={styles.addVisitBtnLabel}
            style={styles.addVisitBtn}
          >
            + Add Visit
          </Button>
        </Surface>

        {/* All Visits */}
        <Text variant="titleSmall" style={styles.sectionHeading}>
          Visits ({visits.length})
        </Text>

        {visits.length === 0 ? (
          <Surface style={styles.card} elevation={1}>
            <Text variant="bodyMedium" style={styles.noVisitsText}>
              No visits recorded for this owner.
            </Text>
          </Surface>
        ) : (
          visits.map((visit) => {
            const isPaid = visit.pending === 0;
            return (
              <Surface key={visit.visitId} style={styles.visitCard} elevation={1}>
                <Pressable
                  onPress={() =>
                    router.push({
                      pathname: '/visit/[id]',
                      params: { id: visit.visitId },
                    })
                  }
                  style={({ pressed }) => [
                    styles.visitBody,
                    pressed && styles.visitBodyPressed,
                  ]}
                >
                  <View style={styles.visitTopRow}>
                    <Text variant="titleMedium" style={styles.visitDisease}>
                      {visit.disease}
                    </Text>
                    <Text variant="bodySmall" style={styles.visitDate}>
                      {visit.visitDate}
                    </Text>
                  </View>

                  {visit.location || visit.animalType ? (
                    <Text variant="bodySmall" style={styles.visitSub}>
                      {[
                        visit.animalType
                          ? `${visit.animalType} (${visit.animalCount})`
                          : `${visit.animalCount} animal${visit.animalCount === 1 ? '' : 's'}`,
                        visit.location,
                      ]
                        .filter(Boolean)
                        .join(' • ')}
                    </Text>
                  ) : null}

                  <View style={styles.visitMoneyRow}>
                    <View style={styles.moneyCol}>
                      <Text variant="bodySmall" style={styles.moneyLabel}>
                        Total
                      </Text>
                      <Text variant="titleSmall" style={styles.moneyValue}>
                        {formatINR(visit.totalFee)}
                      </Text>
                    </View>
                    <View style={styles.moneyCol}>
                      <Text variant="bodySmall" style={styles.moneyLabel}>
                        Paid
                      </Text>
                      <Text variant="titleSmall" style={[styles.moneyValue, styles.paidText]}>
                        {formatINR(visit.paid)}
                      </Text>
                    </View>
                    <View style={styles.moneyColRight}>
                      <Text variant="bodySmall" style={styles.moneyLabel}>
                        Pending
                      </Text>
                      <Text
                        variant="titleSmall"
                        style={[
                          styles.moneyValue,
                          isPaid ? styles.paidText : styles.pendingText,
                        ]}
                      >
                        {formatINR(visit.pending)}
                      </Text>
                    </View>
                  </View>
                </Pressable>

                {!isPaid ? (
                  <View style={styles.visitFooter}>
                    <Button
                      mode="contained-tonal"
                      onPress={() => setSelectedVisitForPayment(visit)}
                      contentStyle={styles.addPayBtnContent}
                      labelStyle={styles.addPayBtnLabel}
                      style={styles.addPayBtn}
                    >
                      + Add payment
                    </Button>
                  </View>
                ) : null}
              </Surface>
            );
          })
        )}
      </ScrollView>

      {selectedVisitForPayment ? (
        <AddPaymentDialog
          visible={true}
          visitId={selectedVisitForPayment.visitId}
          pendingRupees={selectedVisitForPayment.pending}
          onDismiss={() => setSelectedVisitForPayment(null)}
          onAdded={() => {
            setSelectedVisitForPayment(null);
            reload();
          }}
        />
      ) : null}

      <Snackbar
        visible={dialError !== null}
        onDismiss={() => setDialError(null)}
        duration={4000}
        wrapperStyle={{ bottom: Math.max(insets.bottom, 12) }}
      >
        {dialError ?? ''}
      </Snackbar>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  scroll: {
    flex: 1,
  },
  content: {
    padding: 16,
  },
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
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  ownerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 14,
  },
  ownerHeaderInfo: {
    flex: 1,
  },
  ownerName: {
    color: COLORS.text,
    fontWeight: '700',
  },
  ownerMeta: {
    color: COLORS.textMuted,
    marginTop: 2,
  },
  headerActions: {
    flexDirection: 'row',
    gap: 8,
  },
  editButton: {
    minHeight: 48,
    minWidth: 64,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  editButtonText: {
    color: COLORS.text,
    fontWeight: '700',
    fontSize: 15,
  },
  callButton: {
    minHeight: 48,
    minWidth: 68,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: COLORS.primary,
    backgroundColor: COLORS.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.75,
  },
  callButtonText: {
    color: '#134E4A',
    fontWeight: '700',
    fontSize: 15,
  },
  pendingBanner: {
    borderRadius: 12,
    borderWidth: 1.5,
    padding: 14,
    marginBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  pendingWarn: {
    backgroundColor: COLORS.warningBg,
    borderColor: COLORS.warningBorder,
  },
  pendingClear: {
    backgroundColor: COLORS.successBg,
    borderColor: COLORS.successBorder,
  },
  pendingLabel: {
    color: COLORS.text,
    fontWeight: '700',
  },
  pendingSub: {
    color: COLORS.textMuted,
  },
  pendingValue: {
    fontWeight: '700',
  },
  pendingText: {
    color: COLORS.warningText,
  },
  paidText: {
    color: COLORS.successText,
  },
  totalsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  totalsRowSecond: {
    marginTop: 10,
  },
  addVisitBtn: {
    marginTop: 14,
    borderRadius: 12,
  },
  addVisitBtnContent: {
    minHeight: 48,
  },
  addVisitBtnLabel: {
    fontSize: 16,
    fontWeight: '700',
  },
  totalBox: {
    flex: 1,
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 12,
  },
  totalLabel: {
    color: COLORS.textMuted,
    marginBottom: 4,
  },
  totalValue: {
    color: COLORS.text,
    fontWeight: '700',
  },
  sectionHeading: {
    color: COLORS.text,
    fontWeight: '700',
    fontSize: 15,
    marginBottom: 10,
  },
  noVisitsText: {
    color: COLORS.textMuted,
  },
  visitCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 12,
    overflow: 'hidden',
  },
  visitBody: {
    padding: 14,
  },
  visitBodyPressed: {
    backgroundColor: COLORS.surfaceMuted,
  },
  visitTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  visitDisease: {
    color: COLORS.text,
    fontWeight: '700',
    flex: 1,
  },
  visitDate: {
    color: COLORS.textMuted,
    fontWeight: '600',
  },
  visitSub: {
    color: COLORS.textMuted,
    marginTop: 4,
  },
  visitMoneyRow: {
    flexDirection: 'row',
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  moneyCol: {
    flex: 1,
  },
  moneyColRight: {
    flex: 1,
    alignItems: 'flex-end',
  },
  moneyLabel: {
    color: COLORS.textMuted,
  },
  moneyValue: {
    color: COLORS.text,
    fontWeight: '700',
    marginTop: 2,
  },
  visitFooter: {
    paddingHorizontal: 14,
    paddingBottom: 14,
  },
  addPayBtn: {
    borderRadius: 10,
  },
  addPayBtnContent: {
    minHeight: 48,
  },
  addPayBtnLabel: {
    fontWeight: '700',
    fontSize: 15,
  },
});
