import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Button, Dialog, HelperText, Portal, Text, TextInput } from 'react-native-paper';
import { addPayment } from '../db/queries';
import { isValidDateString, todayIST } from '../lib/dates';
import { formatINR, parseRupees } from '../lib/money';
import { COLORS } from '../lib/theme';
import { DateStepperField } from './DateStepperField';

export interface AddPaymentDialogProps {
  visible: boolean;
  visitId: string;
  pendingRupees: number;
  onDismiss: () => void;
  onAdded: () => void;
}

export function AddPaymentDialog({
  visible,
  visitId,
  pendingRupees,
  onDismiss,
  onAdded,
}: AddPaymentDialogProps) {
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

  const handlePayRemaining = () => {
    setAmountRaw(String(pendingRupees));
    setError(null);
  };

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

    if (amountRupees > pendingRupees) {
      setError(`Amount cannot exceed remaining (${formatINR(pendingRupees)})`);
      return;
    }

    try {
      addPayment({
        visitId,
        amount: amountRupees,
        paymentDate: trimmedDate,
        note: note.trim() || null,
      });
      onAdded();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save payment');
    }
  };

  return (
    <Portal>
      <Dialog visible={visible} onDismiss={onDismiss} style={styles.dialog}>
        <Dialog.Title style={styles.title}>Add Payment</Dialog.Title>
        <Dialog.Content>
          <View style={styles.pendingBanner}>
            <Text variant="bodySmall" style={styles.pendingLabel}>
              Remaining due
            </Text>
            <Text variant="titleMedium" style={styles.pendingValue}>
              {formatINR(pendingRupees)}
            </Text>
          </View>

          <View style={styles.dateFieldWrap}>
            <DateStepperField
              label="Payment Date"
              value={paymentDate}
              onChange={setPaymentDate}
            />
          </View>

          <View style={styles.amountRow}>
            <View style={styles.amountInputWrap}>
              <TextInput
                label="Amount (Rs) *"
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
              onPress={handlePayRemaining}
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
          <Button onPress={onDismiss} contentStyle={styles.actionBtn}>
            Cancel
          </Button>
          <Button
            mode="contained"
            onPress={handleSave}
            contentStyle={styles.actionBtn}
          >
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
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.warningBg,
    borderColor: COLORS.warningBorder,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 12,
  },
  pendingLabel: {
    color: COLORS.text,
    fontWeight: '600',
  },
  pendingValue: {
    color: COLORS.warningText,
    fontWeight: '700',
  },
  dateFieldWrap: {
    marginBottom: 12,
  },
  pressed: {
    opacity: 0.75,
  },
  inputOutline: {
    borderRadius: 10,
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
  },
  noteInput: {
    marginBottom: 4,
  },
  errorText: {
    fontSize: 13,
  },
  actions: {
    paddingHorizontal: 16,
    paddingBottom: 16,
    gap: 8,
  },
  actionBtn: {
    minHeight: 44,
    paddingHorizontal: 6,
  },
});
