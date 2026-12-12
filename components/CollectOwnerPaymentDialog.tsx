import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Button, Dialog, HelperText, Portal, Text, TextInput } from 'react-native-paper';
import { collectOwnerPayment } from '../db/queries';
import { isValidDateString, todayIST } from '../lib/dates';
import { formatINR, parseRupees } from '../lib/money';
import { COLORS } from '../lib/theme';
import { DateStepperField } from './DateStepperField';

export interface CollectOwnerPaymentDialogProps {
  visible: boolean;
  ownerId: string;
  ownerName: string;
  totalPendingRupees: number;
  unpaidVisitCount: number;
  onDismiss: () => void;
  onCollected: () => void;
}

export function CollectOwnerPaymentDialog({
  visible,
  ownerId,
  ownerName,
  totalPendingRupees,
  unpaidVisitCount,
  onDismiss,
  onCollected,
}: CollectOwnerPaymentDialogProps) {
  const [paymentDate, setPaymentDate] = useState(todayIST);
  const [amountRaw, setAmountRaw] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (visible) {
      setPaymentDate(todayIST());
      setAmountRaw('');
      setNote('');
      setError(null);
    }
  }, [visible]);

  const handleSave = () => {
    setError(null);
    const trimmedDate = paymentDate.trim();
    if (!isValidDateString(trimmedDate)) {
      setError('Enter a valid date (YYYY-MM-DD)');
      return;
    }

    let amountRupees: number;
    try {
      amountRupees = parseRupees(amountRaw);
    } catch {
      setError('Enter a whole rupee amount (no decimals)');
      return;
    }

    if (amountRupees <= 0) {
      setError('Payment amount must be greater than Rs 0');
      return;
    }

    if (amountRupees > totalPendingRupees) {
      setError(`Amount cannot exceed total pending (${formatINR(totalPendingRupees)})`);
      return;
    }

    try {
      collectOwnerPayment({
        ownerId,
        amount: amountRupees,
        paymentDate: trimmedDate,
        note: note.trim() || null,
      });
      onCollected();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save payment');
    }
  };

  return (
    <Portal>
      <Dialog visible={visible} onDismiss={onDismiss} style={styles.dialog}>
        <Dialog.Title style={styles.title}>Collect Payment</Dialog.Title>
        <Dialog.Content>
          <View style={styles.pendingBanner}>
            <View style={styles.pendingTextGroup}>
              <Text variant="bodySmall" style={styles.pendingLabel}>
                {ownerName} • {unpaidVisitCount}{' '}
                {unpaidVisitCount === 1 ? 'unpaid visit' : 'unpaid visits'}
              </Text>
              <Text variant="bodySmall" style={styles.pendingHint}>
                Applied automatically to oldest unpaid visits first
              </Text>
            </View>
            <Text variant="titleMedium" style={styles.pendingValue}>
              {formatINR(totalPendingRupees)}
            </Text>
          </View>

          <View style={styles.dateWrap}>
            <DateStepperField
              label="Payment Date"
              value={paymentDate}
              onChange={setPaymentDate}
            />
          </View>

          <View style={styles.amountRow}>
            <View style={styles.amountInputWrap}>
              <TextInput
                label="Amount Received (Rs) *"
                value={amountRaw}
                onChangeText={(text) => {
                  setAmountRaw(text);
                  if (error) {
                    setError(null);
                  }
                }}
                mode="outlined"
                keyboardType="number-pad"
                placeholder="0"
                outlineStyle={styles.inputOutline}
              />
            </View>
            <Pressable
              onPress={() => {
                setAmountRaw(String(totalPendingRupees));
                setError(null);
              }}
              style={({ pressed }) => [styles.fillButton, pressed && styles.pressed]}
            >
              <Text style={styles.fillButtonText}>Pay full</Text>
            </Pressable>
          </View>

          <TextInput
            label="Note (optional, e.g. Cash / UPI)"
            value={note}
            onChangeText={setNote}
            mode="outlined"
            style={styles.noteInput}
            outlineStyle={styles.inputOutline}
          />

          {error ? (
            <HelperText type="error" style={styles.errorText}>
              {error}
            </HelperText>
          ) : null}
        </Dialog.Content>

        <Dialog.Actions style={styles.actions}>
          <Button onPress={onDismiss} contentStyle={styles.btnContent}>
            Cancel
          </Button>
          <Button mode="contained" onPress={handleSave} contentStyle={styles.btnContent}>
            Save Payment
          </Button>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}

const styles = StyleSheet.create({
  dialog: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
  },
  title: {
    color: COLORS.text,
    fontWeight: '700',
  },
  pendingBanner: {
    backgroundColor: COLORS.warningBg,
    borderColor: COLORS.warningBorder,
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    marginBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  pendingTextGroup: {
    flex: 1,
  },
  pendingLabel: {
    color: COLORS.text,
    fontWeight: '700',
  },
  pendingHint: {
    color: COLORS.textMuted,
    marginTop: 2,
  },
  pendingValue: {
    color: COLORS.warningText,
    fontWeight: '700',
  },
  dateWrap: {
    marginBottom: 12,
  },
  amountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },
  amountInputWrap: {
    flex: 1,
  },
  fillButton: {
    minHeight: 50,
    marginTop: 6,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: COLORS.primary,
    backgroundColor: COLORS.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fillButtonText: {
    color: '#134E4A',
    fontWeight: '700',
    fontSize: 14,
  },
  pressed: {
    opacity: 0.75,
  },
  noteInput: {
    marginBottom: 4,
  },
  inputOutline: {
    borderRadius: 10,
  },
  errorText: {
    fontSize: 13,
  },
  actions: {
    paddingHorizontal: 16,
    paddingBottom: 14,
    gap: 8,
  },
  btnContent: {
    minHeight: 44,
  },
});
