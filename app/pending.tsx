import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { Snackbar, Surface, Text } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PersonAvatar } from '../components/Avatars';
import { getOwnerLedger, listPendingByOwner, type OwnerPendingSummary } from '../db/queries';
import { formatINR } from '../lib/money';
import { formatIndianMobile } from '../lib/ownerDisplay';
import { openPhoneDialer } from '../lib/phone';
import { sendDueReminder } from '../lib/reminders';
import { COLORS } from '../lib/theme';

export default function PendingScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [ownersList, setOwnersList] = useState<OwnerPendingSummary[]>(() => listPendingByOwner());
  const [dialError, setDialError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      setOwnersList(listPendingByOwner());
    }, [])
  );

  const totalPendingAll = useMemo(
    () => ownersList.reduce((sum, item) => sum + item.totalPending, 0),
    [ownersList]
  );

  const handleCall = async (mobile: string) => {
    const launched = await openPhoneDialer(mobile);
    if (!launched) {
      setDialError(`Could not open phone dialer for ${mobile}`);
    }
  };

  const handleRemind = async (item: OwnerPendingSummary) => {
    const ledger = getOwnerLedger(item.ownerId);
    const unpaidVisits = ledger ? ledger.visits.filter((v) => v.pending > 0) : [];
    const res = await sendDueReminder(item.mobile, {
      ownerName: item.name,
      totalPending: item.totalPending,
      unpaidVisits,
    });
    if (res === 'failed') {
      setDialError('Could not open WhatsApp or share menu');
    }
  };

  return (
    <View style={styles.root}>
      <FlatList
        data={ownersList}
        keyExtractor={(item) => item.ownerId}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom, 16) + 24 },
        ]}
        ListHeaderComponent={
          ownersList.length > 0 ? (
            <Surface style={styles.summaryBanner} elevation={1}>
              <Text variant="labelLarge" style={styles.summaryLabel}>
                Total Pending ({ownersList.length}{' '}
                {ownersList.length === 1 ? 'owner' : 'owners'})
              </Text>
              <Text variant="headlineMedium" style={styles.summaryAmount}>
                {formatINR(totalPendingAll)}
              </Text>
              <Text variant="bodySmall" style={styles.summaryHint}>
                Sorted highest dues first • Tap an owner to open ledger
              </Text>
            </Surface>
          ) : undefined
        }
        ListEmptyComponent={
          <Surface style={styles.emptyCard} elevation={1}>
            <Text variant="titleMedium" style={styles.emptyTitle}>
              All dues are settled
            </Text>
            <Text variant="bodyMedium" style={styles.emptySubtitle}>
              No owners have pending payments right now.
            </Text>
          </Surface>
        }
        renderItem={({ item }) => (
          <Surface style={styles.ownerCard} elevation={1}>
            <Pressable
              onPress={() =>
                router.push({
                  pathname: '/owner/[id]',
                  params: { id: item.ownerId },
                })
              }
              style={({ pressed }) => [
                styles.ownerTopPress,
                pressed && styles.ownerPressed,
              ]}
            >
              <View style={styles.ownerTopRow}>
                <PersonAvatar variant="owner" size={42} />
                <Text variant="titleMedium" style={styles.ownerName} numberOfLines={2}>
                  {item.name}
                </Text>
                <Text variant="titleLarge" style={styles.pendingAmount}>
                  {formatINR(item.totalPending)}
                </Text>
              </View>
            </Pressable>

            <View style={styles.ownerBottomRow}>
              <Pressable
                onPress={() =>
                  router.push({
                    pathname: '/owner/[id]',
                    params: { id: item.ownerId },
                  })
                }
                style={({ pressed }) => [
                  styles.ownerMetaPress,
                  pressed && styles.ownerPressed,
                ]}
              >
                <Text variant="bodySmall" style={styles.ownerMeta}>
                  {item.village ? `${item.village} • ` : ''}
                  {item.pendingVisitCount}{' '}
                  {item.pendingVisitCount === 1 ? 'visit with dues' : 'visits with dues'}
                </Text>
                <Text variant="bodySmall" style={styles.ownerMobile}>
                  {formatIndianMobile(item.mobile)}
                </Text>
              </Pressable>

              <View style={styles.ownerActions}>
                <Pressable
                  onPress={() => {
                    void handleRemind(item);
                  }}
                  style={({ pressed }) => [
                    styles.remindButton,
                    pressed && styles.callButtonPressed,
                  ]}
                  accessibilityLabel={`Remind ${item.name}`}
                >
                  <Text style={styles.remindButtonText}>Remind</Text>
                </Pressable>

                <Pressable
                  onPress={() => {
                    void handleCall(item.mobile);
                  }}
                  style={({ pressed }) => [
                    styles.callButton,
                    pressed && styles.callButtonPressed,
                  ]}
                  accessibilityLabel={`Call ${item.name}`}
                >
                  <Text style={styles.callButtonText}>Call</Text>
                </Pressable>
              </View>
            </View>
          </Surface>
        )}
      />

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
  content: {
    padding: 16,
  },
  summaryBanner: {
    backgroundColor: COLORS.warningBg,
    borderColor: COLORS.warningBorder,
    borderWidth: 1.5,
    borderRadius: 14,
    padding: 16,
    marginBottom: 14,
  },
  summaryLabel: {
    color: COLORS.text,
    fontWeight: '700',
  },
  summaryAmount: {
    color: COLORS.warningText,
    fontWeight: '700',
    marginTop: 4,
    marginBottom: 4,
  },
  summaryHint: {
    color: COLORS.textMuted,
  },
  emptyCard: {
    backgroundColor: COLORS.successBg,
    borderColor: COLORS.successBorder,
    borderWidth: 1.5,
    borderRadius: 14,
    padding: 20,
  },
  emptyTitle: {
    color: COLORS.successText,
    fontWeight: '700',
    marginBottom: 4,
  },
  emptySubtitle: {
    color: COLORS.textMuted,
  },
  ownerCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 12,
  },
  ownerTopPress: {
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 8,
    borderTopLeftRadius: 14,
    borderTopRightRadius: 14,
  },
  ownerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  ownerName: {
    flex: 1,
    color: COLORS.text,
    fontWeight: '700',
  },
  pendingAmount: {
    color: COLORS.warningText,
    fontWeight: '700',
  },
  ownerBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: 14,
    paddingRight: 12,
    paddingBottom: 12,
    gap: 12,
  },
  ownerMetaPress: {
    flex: 1,
    minHeight: 48,
    justifyContent: 'center',
  },
  ownerPressed: {
    backgroundColor: COLORS.surfaceMuted,
  },
  ownerMeta: {
    color: COLORS.textMuted,
  },
  ownerMobile: {
    color: COLORS.textMuted,
    marginTop: 2,
  },
  ownerActions: {
    flexDirection: 'row',
    gap: 8,
  },
  remindButton: {
    minHeight: 48,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: COLORS.warningBorder,
    backgroundColor: COLORS.warningBg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  remindButtonText: {
    color: COLORS.warningText,
    fontWeight: '700',
    fontSize: 14,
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
  callButtonPressed: {
    opacity: 0.75,
  },
  callButtonText: {
    color: '#134E4A',
    fontWeight: '700',
    fontSize: 15,
  },
});
