import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Button, Divider, Snackbar, Surface, Text } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AnimalAvatar, PersonAvatar } from '../components/Avatars';
import {
  getReport,
  listRecentVisits,
  type ReportSummary,
  type VisitSearchRow,
} from '../db/queries';
import { useAuth } from '../lib/auth';
import { formatDateWithMarathiDay, todayIST } from '../lib/dates';
import { formatINR } from '../lib/money';
import { getDisplayUsername } from '../lib/supabase';
import { useSync } from '../lib/syncContext';
import { COLORS } from '../lib/theme';

interface HomeSnapshot {
  today: string;
  report: ReportSummary;
  recentVisits: VisitSearchRow[];
}

function loadHomeSnapshot(): HomeSnapshot {
  const today = todayIST();
  return {
    today,
    report: getReport(today, today),
    recentVisits: listRecentVisits(15),
  };
}

export default function HomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { loading: authLoading, user } = useAuth();
  const { pendingCount, syncing, restoreRevision, backupNow } = useSync();
  const { savedAt, deletedAt, ownerName } = useLocalSearchParams<{
    savedAt?: string;
    deletedAt?: string;
    ownerName?: string;
  }>();

  const [snapshot, setSnapshot] = useState<HomeSnapshot>(() => loadHomeSnapshot());
  const [recentFilter, setRecentFilter] = useState<'all' | 'unpaid'>('all');
  const [snackbarMessage, setSnackbarMessage] = useState<string | null>(null);
  const [showAddAnother, setShowAddAnother] = useState(false);

  const refresh = useCallback(() => {
    setSnapshot(loadHomeSnapshot());
  }, []);

  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh])
  );

  useEffect(() => {
    if (restoreRevision > 0) {
      refresh();
    }
  }, [restoreRevision, refresh]);

  useEffect(() => {
    if (savedAt) {
      setSnackbarMessage(ownerName ? `Visit saved for ${ownerName}` : 'Visit saved');
      setShowAddAnother(true);
    }
  }, [savedAt, ownerName]);

  useEffect(() => {
    if (deletedAt) {
      setSnackbarMessage('Visit deleted');
      setShowAddAnother(false);
    }
  }, [deletedAt]);

  const { report, recentVisits } = snapshot;
  const hasPending = report.pending > 0;
  const displayedRecentVisits = useMemo(
    () =>
      recentFilter === 'unpaid'
        ? recentVisits.filter((visit) => visit.pending > 0)
        : recentVisits,
    [recentVisits, recentFilter]
  );

  return (
    <View style={styles.root}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom, 16) + 28 },
        ]}
      >
        {/* Auth / Backup Status Banner */}
        {!authLoading && !user ? (
          <Surface style={styles.authWarnBanner} elevation={1}>
            <Pressable
              onPress={() => router.push('/settings')}
              style={({ pressed }) => [styles.authBannerPress, pressed && styles.pressed]}
            >
              <View style={styles.authBannerTextWrap}>
                <Text variant="labelLarge" style={styles.authWarnTitle}>
                  Not signed in
                </Text>
                <Text variant="bodySmall" style={styles.authBannerSub}>
                  {pendingCount > 0
                    ? `${pendingCount} ${pendingCount === 1 ? 'entry' : 'entries'} waiting to back up • Tap to sign in`
                    : 'Tap to sign in for automatic cloud backup'}
                </Text>
              </View>
              <Text style={styles.authActionText}>Sign In</Text>
            </Pressable>
          </Surface>
        ) : !authLoading && user ? (
          <Surface
            style={
              pendingCount > 0 && !syncing
                ? styles.authWarnBanner
                : styles.backupClearBanner
            }
            elevation={1}
          >
            <View style={styles.backupChipRow}>
              <Pressable
                onPress={() => router.push('/settings')}
                style={({ pressed }) => [styles.backupChipMain, pressed && styles.pressed]}
              >
                <View style={styles.vetBannerRow}>
                  <PersonAvatar variant="vet" size={38} />
                  <View style={styles.vetBannerText}>
                    <Text
                      variant="labelLarge"
                      style={
                        pendingCount > 0 && !syncing
                          ? styles.authWarnTitle
                          : styles.authOkTitle
                      }
                    >
                      {syncing
                        ? 'Backing up...'
                        : pendingCount === 0
                          ? 'All data backed up'
                          : `${pendingCount} ${pendingCount === 1 ? 'entry' : 'entries'} waiting to back up`}
                    </Text>
                    <Text variant="bodySmall" style={styles.authBannerSub}>
                      Signed in as {getDisplayUsername(user.email)}
                    </Text>
                  </View>
                </View>
              </Pressable>

              {pendingCount > 0 && !syncing ? (
                <Pressable
                  onPress={() => {
                    void backupNow();
                  }}
                  style={({ pressed }) => [styles.backupNowChip, pressed && styles.pressed]}
                >
                  <Text style={styles.authActionText}>Back up</Text>
                </Pressable>
              ) : (
                <Pressable
                  onPress={() => router.push('/settings')}
                  style={({ pressed }) => [styles.backupNowChip, pressed && styles.pressed]}
                >
                  <Text style={styles.authActionText}>Settings</Text>
                </Pressable>
              )}
            </View>
          </Surface>
        ) : null}

        {/* Total Pending Card */}
        <Surface
          style={[
            styles.pendingCard,
            hasPending ? styles.pendingCardWarn : styles.pendingCardClear,
          ]}
          elevation={1}
        >
          <Pressable onPress={() => router.push('/pending')}>
            <Text variant="labelLarge" style={styles.pendingCardLabel}>
              Total Pending (All Owners)
            </Text>
            <Text
              variant="displaySmall"
              style={[
                styles.pendingCardAmount,
                hasPending ? styles.pendingText : styles.paidText,
              ]}
            >
              {formatINR(report.pending)}
            </Text>
            <Text variant="bodySmall" style={styles.pendingCardHint}>
              {hasPending ? 'Tap to view pending owners' : 'All dues settled'}
            </Text>
          </Pressable>
        </Surface>

        {/* Today's Summary Card */}
        <Surface style={styles.card} elevation={1}>
          <View style={styles.todayHeader}>
            <Text variant="titleSmall" style={styles.sectionTitleInline}>
              Today
            </Text>
            <Text variant="bodySmall" style={styles.todayDate}>
              {formatDateWithMarathiDay(snapshot.today)}
            </Text>
          </View>

          <View style={styles.statsRow}>
            <View style={styles.statBox}>
              <Text variant="bodySmall" style={styles.statLabel}>
                Visits
              </Text>
              <Text variant="titleLarge" style={styles.statValue}>
                {report.visitCount}
              </Text>
            </View>
            <View style={styles.statBox}>
              <Text variant="bodySmall" style={styles.statLabel}>
                Billed
              </Text>
              <Text variant="titleMedium" style={styles.statValue}>
                {formatINR(report.billed)}
              </Text>
            </View>
            <View style={styles.statBox}>
              <Text variant="bodySmall" style={styles.statLabel}>
                Collected
              </Text>
              <Text variant="titleMedium" style={[styles.statValue, styles.paidText]}>
                {formatINR(report.collected)}
              </Text>
            </View>
          </View>
        </Surface>

        {/* Primary CTA */}
        <Button
          mode="contained"
          onPress={() => router.push('/add-visit')}
          contentStyle={styles.primaryButtonContent}
          labelStyle={styles.primaryButtonLabel}
          style={styles.primaryButton}
        >
          + Add Visit
        </Button>

        {/* Quick Links */}
        <View style={styles.quickLinksGrid}>
          {(
            [
              { label: 'Owners', route: '/owners' },
              { label: 'Pending', route: '/pending' },
              { label: 'Reports', route: '/reports' },
              { label: 'Search', route: '/search' },
            ] as const
          ).map((link) => (
            <Pressable
              key={link.label}
              onPress={() => router.push(link.route)}
              style={({ pressed }) => [
                styles.quickLinkButton,
                pressed && styles.quickLinkPressed,
              ]}
            >
              <Text style={styles.quickLinkText}>{link.label}</Text>
            </Pressable>
          ))}
        </View>

        {/* Recent Visits */}
        <Surface style={styles.card} elevation={1}>
          <View style={styles.recentHeaderRow}>
            <Text variant="titleSmall" style={styles.sectionTitleInline}>
              Recent Visits
            </Text>
            <View style={styles.filterPillsRow}>
              {(
                [
                  { key: 'all', label: 'All' },
                  { key: 'unpaid', label: 'Unpaid' },
                ] as const
              ).map((item) => {
                const active = recentFilter === item.key;
                return (
                  <Pressable
                    key={item.key}
                    onPress={() => setRecentFilter(item.key)}
                    style={({ pressed }) => [
                      styles.filterPill,
                      active && styles.filterPillActive,
                      pressed && styles.pressed,
                    ]}
                  >
                    <Text
                      style={[
                        styles.filterPillText,
                        active && styles.filterPillTextActive,
                      ]}
                    >
                      {item.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {displayedRecentVisits.length === 0 ? (
            <Text variant="bodyMedium" style={styles.emptyText}>
              {recentFilter === 'unpaid' && recentVisits.length > 0
                ? 'All recent visits are paid in full.'
                : 'No visits recorded yet. Tap + Add Visit to record your first visit.'}
            </Text>
          ) : (
            <View>
              {displayedRecentVisits.map((visit, index) => {
                const isVisitPaid = visit.pending === 0;
                return (
                  <View key={visit.visitId}>
                    {index > 0 ? <Divider /> : null}
                    <Pressable
                      onPress={() =>
                        router.push({
                          pathname: '/visit/[id]',
                          params: { id: visit.visitId },
                        })
                      }
                      style={({ pressed }) => [
                        styles.visitRow,
                        pressed && styles.visitRowPressed,
                      ]}
                    >
                      <AnimalAvatar animalType={visit.animalType} size={38} />
                      <View style={styles.visitInfo}>
                        <Text variant="titleSmall" style={styles.visitOwner}>
                          {visit.ownerName}
                        </Text>
                        <Text variant="bodySmall" style={styles.visitMeta}>
                          {formatDateWithMarathiDay(visit.visitDate)} • {visit.disease}
                          {visit.location || visit.ownerVillage
                            ? ` • ${visit.location ?? visit.ownerVillage}`
                            : ''}
                        </Text>
                      </View>
                      <View style={styles.visitAmounts}>
                        <Text variant="titleSmall" style={styles.visitTotal}>
                          {formatINR(visit.totalFee)}
                        </Text>
                        <Text
                          variant="bodySmall"
                          style={[
                            styles.visitStatus,
                            isVisitPaid ? styles.paidText : styles.pendingText,
                          ]}
                        >
                          {isVisitPaid ? 'Paid' : `Due ${formatINR(visit.pending)}`}
                        </Text>
                      </View>
                    </Pressable>
                  </View>
                );
              })}
            </View>
          )}
        </Surface>
      </ScrollView>

      <Snackbar
        visible={snackbarMessage !== null}
        onDismiss={() => setSnackbarMessage(null)}
        duration={5000}
        wrapperStyle={{ bottom: Math.max(insets.bottom, 12) }}
        action={
          showAddAnother
            ? {
                label: 'Add another',
                onPress: () => {
                  setSnackbarMessage(null);
                  router.push('/add-visit');
                },
              }
            : undefined
        }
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
  authWarnBanner: {
    backgroundColor: COLORS.warningBg,
    borderColor: COLORS.warningBorder,
    borderWidth: 1.5,
    borderRadius: 12,
    marginBottom: 14,
  },
  backupClearBanner: {
    backgroundColor: COLORS.successBg,
    borderColor: COLORS.successBorder,
    borderWidth: 1.5,
    borderRadius: 12,
    marginBottom: 14,
  },
  backupChipRow: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  backupChipMain: {
    flex: 1,
    paddingLeft: 14,
    paddingVertical: 10,
  },
  vetBannerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  vetBannerText: {
    flex: 1,
  },
  backupNowChip: {
    minHeight: 48,
    paddingHorizontal: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  authBannerPress: {
    minHeight: 54,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  authBannerTextWrap: {
    flex: 1,
  },
  authWarnTitle: {
    color: COLORS.warningText,
    fontWeight: '700',
  },
  authOkTitle: {
    color: COLORS.successText,
    fontWeight: '700',
  },
  authBannerSub: {
    color: COLORS.textMuted,
    marginTop: 2,
  },
  authActionText: {
    color: COLORS.primary,
    fontWeight: '700',
    fontSize: 14,
  },
  pressed: {
    opacity: 0.75,
  },
  pendingCard: {
    borderRadius: 14,
    padding: 20,
    marginBottom: 14,
    borderWidth: 1.5,
  },
  pendingCardWarn: {
    backgroundColor: COLORS.warningBg,
    borderColor: COLORS.warningBorder,
  },
  pendingCardClear: {
    backgroundColor: COLORS.successBg,
    borderColor: COLORS.successBorder,
  },
  pendingCardLabel: {
    color: COLORS.text,
    fontWeight: '700',
  },
  pendingCardAmount: {
    fontWeight: '700',
    marginTop: 6,
    marginBottom: 4,
  },
  pendingCardHint: {
    color: COLORS.textMuted,
  },
  pendingText: {
    color: COLORS.warningText,
  },
  paidText: {
    color: COLORS.successText,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  todayHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  sectionTitle: {
    color: COLORS.text,
    fontWeight: '700',
    fontSize: 15,
    marginBottom: 10,
  },
  sectionTitleInline: {
    color: COLORS.text,
    fontWeight: '700',
    fontSize: 15,
  },
  recentHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  filterPillsRow: {
    flexDirection: 'row',
    gap: 6,
  },
  filterPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surfaceMuted,
  },
  filterPillActive: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.primaryLight,
  },
  filterPillText: {
    color: COLORS.textMuted,
    fontSize: 12,
    fontWeight: '700',
  },
  filterPillTextActive: {
    color: '#134E4A',
  },
  todayDate: {
    color: COLORS.textMuted,
    fontWeight: '600',
  },
  statsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  statBox: {
    flex: 1,
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 10,
  },
  statLabel: {
    color: COLORS.textMuted,
    marginBottom: 4,
  },
  statValue: {
    color: COLORS.text,
    fontWeight: '700',
  },
  primaryButton: {
    borderRadius: 12,
    marginBottom: 14,
  },
  primaryButtonContent: {
    minHeight: 54,
  },
  primaryButtonLabel: {
    fontSize: 17,
    fontWeight: '700',
  },
  quickLinksGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 14,
  },
  quickLinkButton: {
    flexBasis: '45%',
    flexGrow: 1,
    minHeight: 48,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  quickLinkPressed: {
    backgroundColor: COLORS.primaryLight,
    borderColor: COLORS.primary,
  },
  quickLinkText: {
    color: COLORS.text,
    fontWeight: '700',
    fontSize: 14,
  },
  emptyText: {
    color: COLORS.textMuted,
    paddingVertical: 8,
  },
  visitRow: {
    minHeight: 60,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  visitRowPressed: {
    backgroundColor: COLORS.surfaceMuted,
  },
  visitInfo: {
    flex: 1,
  },
  visitOwner: {
    color: COLORS.text,
    fontWeight: '700',
  },
  visitMeta: {
    color: COLORS.textMuted,
    marginTop: 3,
  },
  visitAmounts: {
    alignItems: 'flex-end',
  },
  visitTotal: {
    color: COLORS.text,
    fontWeight: '700',
  },
  visitStatus: {
    fontWeight: '700',
    marginTop: 2,
  },
});
