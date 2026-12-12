import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Button, Dialog, HelperText, Portal, Text, TextInput } from 'react-native-paper';
import { addPayment } from '../db/queries';
import { isValidDateString, offsetISTDateString, todayIST } from '../lib/dates';
import { formatINR, paiseToRupees, rupeesToPaise } from '../lib/money';
import { COLORS } from '../lib/theme';

export interface AddPaymentDialogProps {
  visible: boolean;
  visitId: string;
  pendingPaise: number;
  onDismiss: () => void;
  onAdded: () => void;
}

export function AddPaymentDialog({
  visible,
  visitId,
  pendingPaise,
  onDismiss,
  onAdded,
}: AddPaymentDialogProps) {
  const today = todayIST();
  const yesterday = offsetISTDateString(-1);

  const [paymentDate, setPaymentDate] = useState(today);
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
    setAmountRaw(String(paiseToRupees(pendingPaise)));
    setError(null);
  };

  const handleSave = () => {
    setError(null);

    const trimmedDate = paymentDate.trim();
    if (!isValidDateString(trimmedDate)) {
      setError('Enter a valid date (YYYY-MM-DD)');
      return;
    }

    let amountPaise: number;
    try {
      amountPaise = rupeesToPaise(amountRaw);
    } catch {
      setError('Enter a valid payment amount');
      return;
    }

    if (amountPaise <= 0) {
      setError('Payment amount must be greater than Rs 0');
      return;
    }

    if (amountPaise > pendingPaise) {
      setError(`Amount cannot exceed remaining (${formatINR(pendingPaise)})`);
      return;
    }

    try {
      addPayment({
        visitId,
        amount: amountPaise,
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
              {formatINR(pendingPaise)}
            </Text>
          </View>

          <View style={styles.pillRow}>
            {[
              { label: 'Today', value: today },
              { label: 'Yesterday', value: yesterday },
            ].map((item) => {
              const active = paymentDate.trim() === item.value;
              return (
                <Pressable
                  key={item.label}
                  onPress={() => setPaymentDate(item.value)}
                  style={({ pressed }) => [
                    styles.pillButton,
                    active && styles.pillButtonActive,
                    pressed && styles.pressed,
                  ]}
                >
                  <Text style={[styles.pillText, active && styles.pillTextActive]}>
                    {item.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <TextInput
            label="Payment date (YYYY-MM-DD)"
            value={paymentDate}
            onChangeText={setPaymentDate}
            mode="outlined"
            autoCapitalize="none"
            style={styles.input}
            outlineStyle={styles.inputOutline}
          />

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
                keyboardType="decimal-pad"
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
  pillRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10,
  },
  pillButton: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillButtonActive: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.primaryLight,
  },
  pillText: {
    fontWeight: '600',
    color: COLORS.text,
  },
  pillTextActive: {
    color: '#134E4A',
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.75,
  },
  input: {
    marginBottom: 10,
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
