import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, View, Pressable } from 'react-native';
import { Button, Dialog, Divider, Portal, Snackbar, Surface, Text } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AddPaymentDialog } from '../../components/AddPaymentDialog';
import { AnimalAvatar, PersonAvatar } from '../../components/Avatars';
import {
  getVisitWithTotals,
  softDeletePayment,
  softDeleteVisit,
  type VisitWithTotals,
} from '../../db/queries';
import { formatDateWithMarathiDay } from '../../lib/dates';
import { formatINR } from '../../lib/money';
import { formatIndianMobile } from '../../lib/ownerDisplay';
import { openPhoneDialer } from '../../lib/phone';
import { COLORS } from '../../lib/theme';

export default function VisitDetailScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();

  const [data, setData] = useState<VisitWithTotals | null>(() =>
    id ? getVisitWithTotals(id) : null
  );
  const [addPaymentOpen, setAddPaymentOpen] = useState(false);
  const [deleteVisitOpen, setDeleteVisitOpen] = useState(false);
  const [deletePaymentId, setDeletePaymentId] = useState<string | null>(null);
  const [dialError, setDialError] = useState<string | null>(null);

  const reload = useCallback(() => {
    if (!id) {
      setData(null);
      return;
    }
    setData(getVisitWithTotals(id));
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload])
  );

  if (!data) {
    return (
      <View style={styles.empty}>
        <Text variant="titleMedium" style={styles.emptyText}>
          Visit not found
        </Text>
        <Button mode="contained" onPress={() => router.replace('/')}>
          Back to Home
        </Button>
      </View>
    );
  }

  const { visit, owner, payments, total, paid, pending } = data;
  const isPaid = pending === 0;

  const handleConfirmDeleteVisit = () => {
    setDeleteVisitOpen(false);
    softDeleteVisit(visit.id);
    router.replace({
      pathname: '/',
      params: { deletedAt: String(Date.now()), ownerName: owner.name },
    });
  };

  const handleConfirmDeletePayment = () => {
    if (!deletePaymentId) {
      return;
    }
    softDeletePayment(deletePaymentId);
    setDeletePaymentId(null);
    reload();
  };

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={[
        styles.content,
        { paddingBottom: Math.max(insets.bottom, 16) + 28 },
      ]}
    >
      {/* Money Summary Card */}
      <Surface style={styles.card} elevation={1}>
        <View style={styles.totalsGrid}>
          <View style={styles.totalBox}>
            <Text variant="bodySmall" style={styles.totalLabel}>
              Total Fee
            </Text>
            <Text variant="titleMedium" style={styles.totalAmount}>
              {formatINR(total)}
            </Text>
          </View>
          <View style={styles.totalBox}>
            <Text variant="bodySmall" style={styles.totalLabel}>
              Received
            </Text>
            <Text variant="titleMedium" style={[styles.totalAmount, styles.paidText]}>
              {formatINR(paid)}
            </Text>
          </View>
        </View>

        <View
          style={[
            styles.remainingBanner,
            isPaid ? styles.remainingPaid : styles.remainingPending,
          ]}
        >
          <View>
            <Text variant="labelLarge" style={styles.remainingLabel}>
              Remaining
            </Text>
            <Text variant="bodySmall" style={styles.remainingSub}>
              {isPaid ? 'Paid in full' : 'Balance due'}
            </Text>
          </View>
          <Text
            variant="headlineSmall"
            style={[
              styles.remainingValue,
              isPaid ? styles.paidText : styles.pendingText,
            ]}
          >
            {formatINR(pending)}
          </Text>
        </View>
      </Surface>

      {/* Visit Details Card */}
      <Surface style={styles.card} elevation={1}>
        <View style={styles.paymentsHeader}>
          <Text variant="titleSmall" style={styles.sectionTitleInline}>
            Visit Details
          </Text>
          <Button
            mode="text"
            compact
            onPress={() =>
              router.push({
                pathname: '/owner/[id]',
                params: { id: owner.id },
              })
            }
          >
            Owner Profile ›
          </Button>
        </View>

        <View style={styles.ownerCompactRow}>
          <PersonAvatar variant="owner" size={40} />
          <View style={styles.ownerCompactInfo}>
            <Text variant="titleSmall" style={styles.detailValue}>
              {owner.name}
            </Text>
            <Text variant="bodySmall" style={styles.detailLabel}>
              {formatIndianMobile(owner.mobile)}
            </Text>
          </View>
          <Pressable
            onPress={() => {
              void openPhoneDialer(owner.mobile).then((launched) => {
                if (!launched) {
                  setDialError(`Could not open phone dialer for ${owner.mobile}`);
                }
              });
            }}
            style={({ pressed }) => [styles.callBtn, pressed && styles.callBtnPressed]}
            accessibilityLabel={`Call ${owner.name}`}
          >
            <Text style={styles.callBtnText}>Call</Text>
          </Pressable>
        </View>

        <View style={styles.metaGrid}>
          <View style={styles.metaCell}>
            <Text variant="bodySmall" style={styles.metaCellLabel}>
              Visit Date
            </Text>
            <Text variant="bodyMedium" style={styles.metaCellValue}>
              {formatDateWithMarathiDay(visit.visit_date)}
            </Text>
          </View>

          <View style={styles.metaCell}>
            <Text variant="bodySmall" style={styles.metaCellLabel}>
              Village
            </Text>
            <Text variant="bodyMedium" style={styles.metaCellValue}>
              {visit.location ?? owner.village ?? '—'}
            </Text>
          </View>

          <View style={styles.metaCell}>
            <Text variant="bodySmall" style={styles.metaCellLabel}>
              Animal
            </Text>
            <View style={styles.animalCellRow}>
              <AnimalAvatar animalType={visit.animal_type} size={24} />
              <Text variant="bodyMedium" style={[styles.metaCellValue, styles.animalCellText]}>
                {visit.animal_type
                  ? `${visit.animal_type} (${visit.animal_count})`
                  : `${visit.animal_count} animal${visit.animal_count === 1 ? '' : 's'}`}
              </Text>
            </View>
          </View>

          <View style={styles.metaCell}>
            <Text variant="bodySmall" style={styles.metaCellLabel}>
              Disease
            </Text>
            <Text variant="bodyMedium" style={styles.metaCellValue}>
              {visit.disease}
            </Text>
          </View>
        </View>

        {visit.treatment ? (
          <View style={styles.treatmentBox}>
            <Text variant="bodySmall" style={styles.metaCellLabel}>
              Treatment / Notes
            </Text>
            <Text variant="bodyMedium" style={styles.treatmentText}>
              {visit.treatment}
            </Text>
          </View>
        ) : null}
      </Surface>

      {/* Payments Card */}
      <Surface style={styles.card} elevation={1}>
        <View style={styles.paymentsHeader}>
          <Text variant="titleSmall" style={styles.sectionTitleInline}>
            Payments ({payments.length})
          </Text>
          {!isPaid ? (
            <Button
              mode="contained"
              onPress={() => setAddPaymentOpen(true)}
              contentStyle={styles.addPayBtnContent}
              labelStyle={styles.addPayBtnLabel}
            >
              + Add payment
            </Button>
          ) : (
            <Text variant="labelLarge" style={styles.paidBadge}>
              Paid in full
            </Text>
          )}
        </View>

        {payments.length === 0 ? (
          <Text variant="bodyMedium" style={styles.noPaymentsText}>
            No payments recorded yet.
          </Text>
        ) : (
          <View style={styles.paymentsList}>
            {payments.map((payment, index) => (
              <View key={payment.id}>
                {index > 0 ? <Divider /> : null}
                <View style={styles.paymentRow}>
                  <View style={styles.paymentInfo}>
                    <Text variant="titleMedium" style={styles.paymentAmount}>
                      {formatINR(payment.amount)}
                    </Text>
                    <Text variant="bodySmall" style={styles.paymentMeta}>
                      {payment.payment_date}
                      {payment.note ? ` • ${payment.note}` : ''}
                    </Text>
                  </View>
                  <Button
                    mode="text"
                    textColor={COLORS.errorText}
                    onPress={() => setDeletePaymentId(payment.id)}
                    contentStyle={styles.removePayBtn}
                  >
                    Remove
                  </Button>
                </View>
              </View>
            ))}
          </View>
        )}
      </Surface>

      {/* Edit & Delete Visit */}
      <View style={styles.actionsRow}>
        <Button
          mode="outlined"
          onPress={() =>
            router.push({
              pathname: '/visit/edit/[id]',
              params: { id: visit.id },
            })
          }
          style={styles.actionHalf}
          contentStyle={styles.actionBtnContent}
          labelStyle={styles.actionBtnLabel}
        >
          Edit Visit
        </Button>

        <Button
          mode="outlined"
          textColor={COLORS.errorText}
          onPress={() => setDeleteVisitOpen(true)}
          style={[styles.actionHalf, styles.deleteBtn]}
          contentStyle={styles.actionBtnContent}
          labelStyle={styles.actionBtnLabel}
        >
          Delete Visit
        </Button>
      </View>

      <AddPaymentDialog
        visible={addPaymentOpen}
        visitId={visit.id}
        pendingRupees={pending}
        onDismiss={() => setAddPaymentOpen(false)}
        onAdded={() => {
          setAddPaymentOpen(false);
          reload();
        }}
      />

      <Portal>
        <Dialog
          visible={deleteVisitOpen}
          onDismiss={() => setDeleteVisitOpen(false)}
          style={styles.dialog}
        >
          <Dialog.Title style={styles.dialogTitle}>Delete Visit?</Dialog.Title>
          <Dialog.Content>
            <Text variant="bodyMedium" style={styles.dialogBody}>
              This removes the visit for {owner.name} and its payments from pending dues and reports.
            </Text>
          </Dialog.Content>
          <Dialog.Actions style={styles.dialogActions}>
            <Button onPress={() => setDeleteVisitOpen(false)} contentStyle={styles.dialogBtn}>
              Cancel
            </Button>
            <Button
              mode="contained"
              buttonColor={COLORS.errorBorder}
              onPress={handleConfirmDeleteVisit}
              contentStyle={styles.dialogBtn}
            >
              Delete
            </Button>
          </Dialog.Actions>
        </Dialog>

        <Dialog
          visible={deletePaymentId !== null}
          onDismiss={() => setDeletePaymentId(null)}
          style={styles.dialog}
        >
          <Dialog.Title style={styles.dialogTitle}>Remove Payment?</Dialog.Title>
          <Dialog.Content>
            <Text variant="bodyMedium" style={styles.dialogBody}>
              Removing this payment will add its amount back to the visit&apos;s remaining balance.
            </Text>
          </Dialog.Content>
          <Dialog.Actions style={styles.dialogActions}>
            <Button onPress={() => setDeletePaymentId(null)} contentStyle={styles.dialogBtn}>
              Cancel
            </Button>
            <Button
              mode="contained"
              buttonColor={COLORS.errorBorder}
              onPress={handleConfirmDeletePayment}
              contentStyle={styles.dialogBtn}
            >
              Remove
            </Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>

      <Snackbar
        visible={dialError !== null}
        onDismiss={() => setDialError(null)}
        duration={4000}
        wrapperStyle={{ bottom: Math.max(insets.bottom, 12) }}
      >
        {dialError ?? ''}
      </Snackbar>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flex: 1,
    backgroundColor: COLORS.background,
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
    marginBottom: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  totalsGrid: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 12,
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
  totalAmount: {
    color: COLORS.text,
    fontWeight: '700',
  },
  remainingBanner: {
    borderRadius: 12,
    borderWidth: 1.5,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  remainingPending: {
    backgroundColor: COLORS.warningBg,
    borderColor: COLORS.warningBorder,
  },
  remainingPaid: {
    backgroundColor: COLORS.successBg,
    borderColor: COLORS.successBorder,
  },
  remainingLabel: {
    color: COLORS.text,
    fontWeight: '700',
  },
  remainingSub: {
    color: COLORS.textMuted,
  },
  remainingValue: {
    fontWeight: '700',
  },
  pendingText: {
    color: COLORS.warningText,
  },
  paidText: {
    color: COLORS.successText,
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
  detailLabel: {
    color: COLORS.textMuted,
  },
  detailValue: {
    color: COLORS.text,
    fontWeight: '700',
  },
  ownerCompactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingBottom: 12,
    marginBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  ownerCompactInfo: {
    flex: 1,
  },
  metaGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  metaCell: {
    flexBasis: '48%',
    flexGrow: 1,
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 10,
  },
  metaCellLabel: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontWeight: '600',
    marginBottom: 3,
  },
  metaCellValue: {
    color: COLORS.text,
    fontWeight: '700',
  },
  animalCellRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  animalCellText: {
    flex: 1,
  },
  treatmentBox: {
    marginTop: 8,
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 10,
  },
  treatmentText: {
    color: COLORS.text,
  },
  callBtn: {
    minHeight: 44,
    minWidth: 74,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: COLORS.primary,
    backgroundColor: COLORS.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  callBtnPressed: {
    opacity: 0.75,
  },
  callBtnText: {
    color: '#134E4A',
    fontWeight: '700',
    fontSize: 14,
  },
  paymentsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
    minHeight: 48,
  },
  addPayBtnContent: {
    minHeight: 44,
    paddingHorizontal: 6,
  },
  addPayBtnLabel: {
    fontWeight: '700',
  },
  paidBadge: {
    color: COLORS.successText,
    fontWeight: '700',
  },
  noPaymentsText: {
    color: COLORS.textMuted,
    paddingVertical: 8,
  },
  paymentsList: {
    marginTop: 4,
  },
  paymentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    minHeight: 54,
  },
  paymentInfo: {
    flex: 1,
    paddingRight: 8,
  },
  paymentAmount: {
    color: COLORS.text,
    fontWeight: '700',
  },
  paymentMeta: {
    color: COLORS.textMuted,
    marginTop: 2,
  },
  removePayBtn: {
    minHeight: 44,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 2,
  },
  actionHalf: {
    flex: 1,
    borderRadius: 10,
  },
  deleteBtn: {
    borderColor: COLORS.errorBorder,
  },
  actionBtnContent: {
    minHeight: 50,
  },
  actionBtnLabel: {
    fontWeight: '700',
    fontSize: 15,
  },
  dialog: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
  },
  dialogTitle: {
    color: COLORS.text,
    fontWeight: '700',
  },
  dialogBody: {
    color: COLORS.textMuted,
  },
  dialogActions: {
    paddingHorizontal: 16,
    paddingBottom: 16,
    gap: 8,
  },
  dialogBtn: {
    minHeight: 44,
  },
});
