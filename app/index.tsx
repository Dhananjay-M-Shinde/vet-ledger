import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Snackbar, Surface, Text } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS } from '../lib/theme';

export default function HomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { savedAt, ownerName } = useLocalSearchParams<{
    savedAt?: string;
    ownerName?: string;
  }>();

  const [snackbarVisible, setSnackbarVisible] = useState(false);

  useEffect(() => {
    if (savedAt) {
      setSnackbarVisible(true);
    }
  }, [savedAt]);

  return (
    <View style={[styles.container, { paddingBottom: Math.max(insets.bottom, 16) + 16 }]}>
      <Surface style={styles.card} elevation={1}>
        <Text variant="headlineSmall" style={styles.title}>
          Vet Ledger
        </Text>
        <Text variant="bodyMedium" style={styles.subtitle}>
          Record farm visits offline and track payments.
        </Text>

        <Button
          mode="contained"
          onPress={() => router.push('/add-visit')}
          contentStyle={styles.primaryButtonContent}
          labelStyle={styles.primaryButtonLabel}
          style={styles.primaryButton}
        >
          + Add Visit
        </Button>
      </Surface>

      <Snackbar
        visible={snackbarVisible}
        onDismiss={() => setSnackbarVisible(false)}
        duration={6000}
        wrapperStyle={{ bottom: Math.max(insets.bottom, 12) }}
        action={{
          label: 'Add another',
          onPress: () => {
            setSnackbarVisible(false);
            router.push('/add-visit');
          },
        }}
      >
        {ownerName ? `Visit saved for ${ownerName}` : 'Visit saved'}
      </Snackbar>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'center',
    padding: 20,
    backgroundColor: COLORS.background,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 24,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  title: {
    fontWeight: '700',
    color: COLORS.text,
    marginBottom: 6,
  },
  subtitle: {
    color: COLORS.textMuted,
    marginBottom: 20,
  },
  primaryButton: {
    borderRadius: 10,
  },
  primaryButtonContent: {
    minHeight: 52,
  },
  primaryButtonLabel: {
    fontSize: 16,
    fontWeight: '700',
  },
});
