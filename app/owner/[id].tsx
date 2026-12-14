import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Button, Snackbar, Surface, Text } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AddPaymentDialog } from '../../components/AddPaymentDialog';
import { AnimalAvatar, PersonAvatar } from '../../components/Avatars';
import { CollectOwnerPaymentDialog } from '../../components/CollectOwnerPaymentDialog';
import { getOwnerLedger, type OwnerLedger, type VisitSearchRow } from '../../db/queries';
import { formatDateWithMarathiDay } from '../../lib/dates';
import { formatINR } from '../../lib/money';
import { formatIndianMobile } from '../../lib/ownerDisplay';
import { openPhoneDialer } from '../../lib/phone';
import { sendDueReminder } from '../../lib/reminders';
import { COLORS } from '../../lib/theme';

const INITIAL_VISIBLE_VISITS = 5;
const LOAD_MORE_STEP = 10;

export default function OwnerLedgerScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();

  const [ledger, setLedger] = useState<OwnerLedger | null>(() =>
    id ? getOwnerLedger(id) : null
  );
  const [selectedVisitForPayment, setSelectedVisitForPayment] =
    useState<VisitSearchRow | null>(null);
  const [collectPaymentOpen, setCollectPaymentOpen] = useState(false);
  const [snackbarMessage, setSnackbarMessage] = useState<string | null>(null);
  const [visibleVisitsLimit, setVisibleVisitsLimit] = useState(INITIAL_VISIBLE_VISITS);

  useEffect(() => {
    setVisibleVisitsLimit(INITIAL_VISIBLE_VISITS);
  }, [id]);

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

  const pendingVisitsCount = useMemo(
    () => (ledger ? ledger.visits.filter((visit) => visit.pending > 0).length : 0),
    [ledger]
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

  const {
    owner,
    visits,
    totalVisits,
    totalLivestock,
    totalBilled,
    totalPaid,
    totalPending,
  } = ledger;

  const hasPending = totalPending > 0;
  const collectionPercent =
    totalBilled > 0 ? Math.min(100, Math.round((totalPaid / totalBilled) * 100)) : 0;

  const handleCall = async () => {
    const launched = await openPhoneDialer(owner.mobile);
    if (!launched) {
      setSnackbarMessage(`Could not open phone dialer for ${owner.mobile}`);
    }
  };

  const handleSendReminder = async () => {
    const res = await sendDueReminder(owner.mobile, {
      ownerName: owner.name,
      totalPending,
      unpaidVisits: visits.filter((v) => v.pending > 0),
    });
    if (res === 'failed') {
      setSnackbarMessage('Could not open WhatsApp or share menu');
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
        {/* Profile Hero Card */}
        <Surface style={styles.heroCard} elevation={1}>
          <View style={styles.profileRow}>
            <PersonAvatar variant="owner" size={64} />

            <View style={styles.profileInfo}>
              <Text variant="headlineSmall" style={styles.ownerName}>
                {owner.name}
              </Text>
              <Text variant="bodyLarge" style={styles.ownerMobile}>
                {formatIndianMobile(owner.mobile)}
              </Text>
              <View style={styles.metaChipsRow}>
                <View style={styles.metaChip}>
                  <Text style={styles.metaChipText}>
                    {owner.village ? owner.village : 'No village set'}
                  </Text>
                </View>
                <View style={[styles.metaChip, styles.livestockChip]}>
                  <Text style={styles.livestockChipText}>
                    {totalLivestock} livestock
                  </Text>
                </View>
              </View>
            </View>
          </View>

          <View style={styles.actionRow}>
            <Pressable
              onPress={() => {
                void handleCall();
              }}
              style={({ pressed }) => [styles.callButton, pressed && styles.pressed]}
              accessibilityLabel={`Call ${owner.name}`}
            >
              <Text style={styles.callButtonText}>Call Owner</Text>
            </Pressable>

            <Pressable
              onPress={() =>
                router.push({
                  pathname: '/owner/edit/[id]',
                  params: { id: owner.id },
                })
              }
              style={({ pressed }) => [styles.editButton, pressed && styles.pressed]}
              accessibilityLabel={`Edit ${owner.name}`}
            >
              <Text style={styles.editButtonText}>Edit Profile</Text>
            </Pressable>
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

        {/* Financial & Livestock Summary Card */}
        <Surface style={styles.card} elevation={1}>
          <Text variant="labelLarge" style={styles.cardSectionTitle}>
            Account Summary
          </Text>

          <View
            style={[
              styles.pendingBanner,
              hasPending ? styles.pendingWarn : styles.pendingClear,
            ]}
          >
            <View style={styles.pendingTopRow}>
              <View style={styles.pendingTextGroup}>
                <Text variant="labelLarge" style={styles.pendingLabel}>
                  Total Pending
                </Text>
                <Text variant="bodySmall" style={styles.pendingSub}>
                  {hasPending
                    ? `${pendingVisitsCount} ${pendingVisitsCount === 1 ? 'visit' : 'visits'} with dues`
                    : totalVisits > 0
                      ? 'All dues settled'
                      : 'No visits recorded yet'}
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

            {totalBilled > 0 ? (
              <View style={styles.progressSection}>
                <View style={styles.progressTrack}>
                  <View
                    style={[
                      styles.progressFill,
                      hasPending ? styles.progressFillPartial : styles.progressFillFull,
                      { width: `${collectionPercent}%` },
                    ]}
                  />
                </View>
                <Text variant="bodySmall" style={styles.progressCaption}>
                  {collectionPercent}% collected ({formatINR(totalPaid)} of {formatINR(totalBilled)})
                </Text>
              </View>
            ) : null}
          </View>

          <View style={styles.statsGrid}>
            <View style={styles.statTile}>
              <Text variant="bodySmall" style={styles.statLabel}>
                Total Visits
              </Text>
              <Text variant="titleLarge" style={styles.statValue}>
                {totalVisits}
              </Text>
            </View>

            <View style={styles.statTile}>
              <View style={styles.statHeaderRow}>
                <Text variant="bodySmall" style={styles.statLabel}>
                  Total Livestock
                </Text>
                <AnimalAvatar animalType="cow" size={24} />
              </View>
              <Text variant="titleLarge" style={[styles.statValue, styles.primaryText]}>
                {totalLivestock}
              </Text>
            </View>

            <View style={styles.statTile}>
              <Text variant="bodySmall" style={styles.statLabel}>
                Total Money
              </Text>
              <Text variant="titleMedium" style={styles.statValue}>
                {formatINR(totalBilled)}
              </Text>
            </View>

            <View style={styles.statTile}>
              <Text variant="bodySmall" style={styles.statLabel}>
                Total Received
              </Text>
              <Text variant="titleMedium" style={[styles.statValue, styles.paidText]}>
                {formatINR(totalPaid)}
              </Text>
            </View>
          </View>

          {hasPending ? (
            <View style={styles.collectionActions}>
              <Button
                mode="contained"
                onPress={() => setCollectPaymentOpen(true)}
                contentStyle={styles.collectBtnContent}
                labelStyle={styles.collectBtnLabel}
                style={styles.collectBtn}
              >
                Collect Payment
              </Button>
              <Pressable
                onPress={() => {
                  void handleSendReminder();
                }}
                style={({ pressed }) => [styles.remindBtn, pressed && styles.pressed]}
                accessibilityLabel={`Send payment reminder to ${owner.name}`}
              >
                <Text style={styles.remindBtnText}>Remind</Text>
              </Pressable>
            </View>
          ) : null}
        </Surface>

        {/* Visit History */}
        <View style={styles.sectionHeaderRow}>
          <Text variant="titleSmall" style={styles.sectionHeading}>
            Visit History
          </Text>
          <View style={styles.countBadge}>
            <Text style={styles.countBadgeText}>
              {visits.length} {visits.length === 1 ? 'visit' : 'visits'}
            </Text>
          </View>
        </View>

        {visits.length === 0 ? (
          <Surface style={styles.emptyVisitsCard} elevation={1}>
            <Text variant="titleSmall" style={styles.emptyVisitsTitle}>
              No visits recorded yet
            </Text>
            <Text variant="bodyMedium" style={styles.noVisitsText}>
              Tap + Add Visit above to record this owner's first treatment and fee.
            </Text>
          </Surface>
        ) : (
          <View>
            {visits.slice(0, visibleVisitsLimit).map((visit) => {
              const isPaid = visit.pending === 0;
              const animalSummary = visit.animalType
                ? `${visit.animalType} (${visit.animalCount})`
                : `${visit.animalCount} animal${visit.animalCount === 1 ? '' : 's'}`;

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
                      <AnimalAvatar animalType={visit.animalType} size={36} />
                      <Text variant="titleMedium" style={styles.visitDisease}>
                        {visit.disease}
                      </Text>
                      <View style={styles.datePill}>
                        <Text variant="bodySmall" style={styles.visitDate}>
                          {formatDateWithMarathiDay(visit.visitDate)}
                        </Text>
                      </View>
                    </View>

                    <Text variant="bodySmall" style={styles.visitSub}>
                      {[animalSummary, visit.location].filter(Boolean).join(' • ')}
                    </Text>

                    <View style={styles.visitMoneyRow}>
                      <View style={styles.moneyCol}>
                        <Text variant="bodySmall" style={styles.moneyLabel}>
                          Total Fee
                        </Text>
                        <Text variant="titleSmall" style={styles.moneyValue}>
                          {formatINR(visit.totalFee)}
                        </Text>
                      </View>
                      <View style={styles.moneyCol}>
                        <Text variant="bodySmall" style={styles.moneyLabel}>
                          Received
                        </Text>
                        <Text variant="titleSmall" style={[styles.moneyValue, styles.paidText]}>
                          {formatINR(visit.paid)}
                        </Text>
                      </View>
                      <View style={styles.moneyColRight}>
                        <Text variant="bodySmall" style={styles.moneyLabel}>
                          Status
                        </Text>
                        <Text
                          variant="titleSmall"
                          style={[
                            styles.moneyValue,
                            isPaid ? styles.paidText : styles.pendingText,
                          ]}
                        >
                          {isPaid ? 'Paid' : `Due ${formatINR(visit.pending)}`}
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
            })}

            {visits.length > visibleVisitsLimit ? (
              <Button
                mode="outlined"
                onPress={() => setVisibleVisitsLimit((prev) => prev + LOAD_MORE_STEP)}
                style={styles.loadMoreBtn}
                contentStyle={styles.loadMoreBtnContent}
                labelStyle={styles.loadMoreBtnLabel}
              >
                Show More Visits ({visits.length - visibleVisitsLimit} older)
              </Button>
            ) : visits.length > INITIAL_VISIBLE_VISITS ? (
              <Button
                mode="text"
                onPress={() => setVisibleVisitsLimit(INITIAL_VISIBLE_VISITS)}
                style={styles.loadMoreBtn}
              >
                Show Recent {INITIAL_VISIBLE_VISITS} Only
              </Button>
            ) : null}
          </View>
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

      <CollectOwnerPaymentDialog
        visible={collectPaymentOpen}
        ownerId={owner.id}
        ownerName={owner.name}
        totalPendingRupees={totalPending}
        unpaidVisitCount={pendingVisitsCount}
        onDismiss={() => setCollectPaymentOpen(false)}
        onCollected={() => {
          setCollectPaymentOpen(false);
          setSnackbarMessage('Payment recorded');
          reload();
        }}
      />

      <Snackbar
        visible={snackbarMessage !== null}
        onDismiss={() => setSnackbarMessage(null)}
        duration={4000}
        wrapperStyle={{ bottom: Math.max(insets.bottom, 12) }}
      >
        {snackbarMessage ?? ''}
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
  heroCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  profileRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 14,
  },
  avatar: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: COLORS.primaryLight,
    borderWidth: 1.5,
    borderColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: '#134E4A',
    fontSize: 20,
    fontWeight: '800',
  },
  profileInfo: {
    flex: 1,
  },
  ownerName: {
    color: COLORS.text,
    fontWeight: '800',
  },
  ownerMobile: {
    color: COLORS.textMuted,
    fontWeight: '600',
    marginTop: 2,
  },
  metaChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 8,
  },
  metaChip: {
    backgroundColor: COLORS.surfaceMuted,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  metaChipText: {
    color: COLORS.textMuted,
    fontSize: 12,
    fontWeight: '600',
  },
  livestockChip: {
    backgroundColor: COLORS.primaryLight,
    borderColor: COLORS.primary,
  },
  livestockChipText: {
    color: '#134E4A',
    fontSize: 12,
    fontWeight: '700',
  },
  actionRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
  },
  callButton: {
    flex: 1,
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: COLORS.primary,
    backgroundColor: COLORS.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  callButtonText: {
    color: '#134E4A',
    fontWeight: '700',
    fontSize: 15,
  },
  editButton: {
    flex: 1,
    minHeight: 48,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  editButtonText: {
    color: COLORS.text,
    fontWeight: '700',
    fontSize: 15,
  },
  pressed: {
    opacity: 0.75,
  },
  addVisitBtn: {
    marginTop: 10,
    borderRadius: 12,
  },
  addVisitBtnContent: {
    minHeight: 50,
  },
  addVisitBtnLabel: {
    fontSize: 16,
    fontWeight: '700',
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  cardSectionTitle: {
    color: COLORS.text,
    fontWeight: '700',
    marginBottom: 10,
  },
  pendingBanner: {
    borderRadius: 12,
    borderWidth: 1.5,
    padding: 14,
    marginBottom: 12,
  },
  pendingTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  pendingTextGroup: {
    flex: 1,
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
    marginTop: 2,
  },
  pendingValue: {
    fontWeight: '800',
  },
  pendingText: {
    color: COLORS.warningText,
  },
  paidText: {
    color: COLORS.successText,
  },
  primaryText: {
    color: COLORS.primary,
  },
  progressSection: {
    marginTop: 12,
  },
  progressTrack: {
    height: 7,
    borderRadius: 999,
    backgroundColor: 'rgba(15, 23, 42, 0.1)',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
  },
  progressFillPartial: {
    backgroundColor: COLORS.warningBorder,
  },
  progressFillFull: {
    backgroundColor: COLORS.successBorder,
  },
  progressCaption: {
    color: COLORS.textMuted,
    marginTop: 6,
    fontWeight: '600',
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  statTile: {
    flexBasis: '47%',
    flexGrow: 1,
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 12,
  },
  statLabel: {
    color: COLORS.textMuted,
    marginBottom: 4,
    fontWeight: '600',
  },
  statHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  statValue: {
    color: COLORS.text,
    fontWeight: '800',
  },
  collectionActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
  },
  collectBtn: {
    flex: 1,
    borderRadius: 12,
  },
  collectBtnContent: {
    minHeight: 48,
  },
  collectBtnLabel: {
    fontSize: 15,
    fontWeight: '700',
  },
  remindBtn: {
    minHeight: 48,
    minWidth: 96,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: COLORS.warningBorder,
    backgroundColor: COLORS.warningBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  remindBtnText: {
    color: COLORS.warningText,
    fontWeight: '700',
    fontSize: 15,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  sectionHeading: {
    color: COLORS.text,
    fontWeight: '700',
    fontSize: 16,
  },
  countBadge: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  countBadgeText: {
    color: COLORS.textMuted,
    fontSize: 12,
    fontWeight: '700',
  },
  emptyVisitsCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  emptyVisitsTitle: {
    color: COLORS.text,
    fontWeight: '700',
    marginBottom: 4,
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
  datePill: {
    backgroundColor: COLORS.surfaceMuted,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  visitDate: {
    color: COLORS.textMuted,
    fontWeight: '700',
    fontSize: 12,
  },
  visitSub: {
    color: COLORS.textMuted,
    marginTop: 6,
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
  loadMoreBtn: {
    marginTop: 4,
    borderRadius: 12,
  },
  loadMoreBtnContent: {
    minHeight: 48,
  },
  loadMoreBtnLabel: {
    fontWeight: '700',
    fontSize: 14,
  },
});
