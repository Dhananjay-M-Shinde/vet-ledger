import { StyleSheet, View } from 'react-native';
import { ActivityIndicator, Button, Modal, Portal, Surface, Text } from 'react-native-paper';
import { useSync } from '../lib/syncContext';
import { COLORS } from '../lib/theme';

export function RestoreProgressModal() {
  const { restoring, restoreProgress, restoreError, retryRestore, dismissRestoreError } =
    useSync();

  const visible = restoring || restoreError !== null;
  if (!visible) {
    return null;
  }

  const counts = restoreProgress?.counts ?? { owners: 0, visits: 0, payments: 0 };

  return (
    <Portal>
      <Modal visible={visible} dismissable={false} contentContainerStyle={styles.modalWrap}>
        <Surface style={styles.card} elevation={3}>
          {restoring ? (
            <View style={styles.center}>
              <ActivityIndicator size="large" color={COLORS.primary} style={styles.spinner} />
              <Text variant="titleLarge" style={styles.title}>
                Restoring Backup
              </Text>
              <Text variant="bodyMedium" style={styles.message}>
                {restoreProgress?.message ?? 'Downloading your records...'}
              </Text>

              <View style={styles.countsBox}>
                <View style={styles.countCol}>
                  <Text variant="titleMedium" style={styles.countNum}>
                    {counts.owners}
                  </Text>
                  <Text variant="bodySmall" style={styles.countLabel}>
                    Owners
                  </Text>
                </View>
                <View style={styles.countCol}>
                  <Text variant="titleMedium" style={styles.countNum}>
                    {counts.visits}
                  </Text>
                  <Text variant="bodySmall" style={styles.countLabel}>
                    Visits
                  </Text>
                </View>
                <View style={styles.countCol}>
                  <Text variant="titleMedium" style={styles.countNum}>
                    {counts.payments}
                  </Text>
                  <Text variant="bodySmall" style={styles.countLabel}>
                    Payments
                  </Text>
                </View>
              </View>
            </View>
          ) : (
            <View>
              <Text variant="titleLarge" style={styles.title}>
                Restore Failed
              </Text>
              <Text variant="bodyMedium" style={styles.errorText}>
                {restoreError}
              </Text>
              <Text variant="bodySmall" style={styles.hint}>
                Check your internet connection and retry, or continue offline.
              </Text>

              <View style={styles.actions}>
                <Button
                  mode="outlined"
                  onPress={dismissRestoreError}
                  style={styles.actionBtn}
                  contentStyle={styles.btnContent}
                >
                  Continue Offline
                </Button>
                <Button
                  mode="contained"
                  onPress={() => {
                    void retryRestore();
                  }}
                  style={styles.actionBtn}
                  contentStyle={styles.btnContent}
                >
                  Retry
                </Button>
              </View>
            </View>
          )}
        </Surface>
      </Modal>
    </Portal>
  );
}

const styles = StyleSheet.create({
  modalWrap: {
    padding: 20,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 24,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  center: {
    alignItems: 'center',
  },
  spinner: {
    marginBottom: 14,
  },
  title: {
    color: COLORS.text,
    fontWeight: '700',
    marginBottom: 6,
  },
  message: {
    color: COLORS.textMuted,
    textAlign: 'center',
    marginBottom: 18,
  },
  countsBox: {
    flexDirection: 'row',
    width: '100%',
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingVertical: 12,
    paddingHorizontal: 8,
  },
  countCol: {
    flex: 1,
    alignItems: 'center',
  },
  countNum: {
    color: COLORS.primary,
    fontWeight: '700',
  },
  countLabel: {
    color: COLORS.textMuted,
    marginTop: 2,
  },
  errorText: {
    color: COLORS.errorText,
    marginBottom: 8,
  },
  hint: {
    color: COLORS.textMuted,
    marginBottom: 16,
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
  },
  actionBtn: {
    flex: 1,
    borderRadius: 10,
  },
  btnContent: {
    minHeight: 48,
  },
});
