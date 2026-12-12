import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import { Button, Divider, Surface, Text, TextInput } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  filterContactEntries,
  loadDeviceContacts,
  type DeviceContactEntry,
} from '../lib/contacts';
import { formatIndianMobile, getOwnerInitials } from '../lib/ownerDisplay';
import { COLORS } from '../lib/theme';

export interface ContactPickerDialogProps {
  visible: boolean;
  onDismiss: () => void;
  onSelect: (contact: DeviceContactEntry) => void;
}

export function ContactPickerDialog({
  visible,
  onDismiss,
  onSelect,
}: ContactPickerDialogProps) {
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [permissionDenied, setPermissionDenied] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [entries, setEntries] = useState<DeviceContactEntry[]>([]);

  const fetchContacts = useCallback(async (forceRefresh = false) => {
    setLoading(true);
    setErrorMessage(null);
    setPermissionDenied(false);
    try {
      const result = await loadDeviceContacts(forceRefresh);
      if (!result.permissionGranted) {
        setPermissionDenied(true);
        setEntries([]);
      } else {
        setEntries(result.entries);
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Could not read device contacts'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (visible) {
      setQuery('');
      void fetchContacts(false);
    }
  }, [visible, fetchContacts]);

  const filtered = useMemo(
    () => filterContactEntries(entries, query),
    [entries, query]
  );

  return (
    <Modal
      visible={visible}
      animationType="slide"
      onRequestClose={onDismiss}
      presentationStyle="pageSheet"
    >
      <View
        style={[
          styles.root,
          {
            paddingTop: Math.max(insets.top, 12),
            paddingBottom: Math.max(insets.bottom, 12),
          },
        ]}
      >
        <View style={styles.header}>
          <View style={styles.headerTextWrap}>
            <Text variant="titleLarge" style={styles.headerTitle}>
              Select Contact
            </Text>
            <Text variant="bodySmall" style={styles.headerSub}>
              {entries.length > 0
                ? `${filtered.length} of ${entries.length} contacts`
                : 'Search by name or mobile number'}
            </Text>
          </View>

          <Button mode="text" onPress={onDismiss} contentStyle={styles.closeBtn}>
            Close
          </Button>
        </View>

        <View style={styles.searchWrap}>
          <View style={styles.searchRow}>
            <View style={styles.searchInputWrap}>
              <TextInput
                label="Search contacts"
                placeholder="Type name or mobile number..."
                value={query}
                onChangeText={setQuery}
                mode="outlined"
                autoFocus
                autoCapitalize="none"
                outlineStyle={styles.searchOutline}
              />
            </View>
            {query.length > 0 ? (
              <Pressable
                onPress={() => setQuery('')}
                style={({ pressed }) => [styles.clearBtn, pressed && styles.rowPressed]}
              >
                <Text style={styles.clearBtnText}>Clear</Text>
              </Pressable>
            ) : null}
          </View>
        </View>

        {loading ? (
          <View style={styles.centerState}>
            <ActivityIndicator size="large" color={COLORS.primary} />
            <Text variant="bodyMedium" style={styles.stateText}>
              Loading phone contacts...
            </Text>
          </View>
        ) : permissionDenied ? (
          <View style={styles.centerState}>
            <Surface style={styles.stateCard} elevation={1}>
              <Text variant="titleMedium" style={styles.stateTitle}>
                Contacts Permission Needed
              </Text>
              <Text variant="bodyMedium" style={styles.stateText}>
                Allow Contacts access in Android permissions to pick a farmer's mobile
                number directly, or close this window and type the number manually.
              </Text>
              <Button
                mode="contained"
                onPress={() => {
                  void fetchContacts(true);
                }}
                style={styles.retryBtn}
              >
                Try Again
              </Button>
            </Surface>
          </View>
        ) : errorMessage ? (
          <View style={styles.centerState}>
            <Surface style={styles.stateCard} elevation={1}>
              <Text variant="titleMedium" style={styles.stateTitle}>
                Could not load contacts
              </Text>
              <Text variant="bodyMedium" style={styles.stateText}>
                {errorMessage}
              </Text>
              <Button
                mode="contained"
                onPress={() => {
                  void fetchContacts(true);
                }}
                style={styles.retryBtn}
              >
                Retry
              </Button>
            </Surface>
          </View>
        ) : (
          <FlatList
            data={filtered}
            keyExtractor={(item) => item.key}
            keyboardShouldPersistTaps="handled"
            initialNumToRender={20}
            maxToRenderPerBatch={25}
            windowSize={7}
            ItemSeparatorComponent={() => <Divider />}
            contentContainerStyle={styles.listContent}
            ListEmptyComponent={
              <View style={styles.emptyWrap}>
                <Text variant="titleSmall" style={styles.stateTitle}>
                  {query.trim()
                    ? 'No matching contacts'
                    : 'No 10-digit mobile numbers found'}
                </Text>
                <Text variant="bodyMedium" style={styles.stateText}>
                  {query.trim()
                    ? 'Try a different name or number, or enter the number manually.'
                    : 'Only contacts with valid 10-digit Indian mobile numbers are listed.'}
                </Text>
              </View>
            }
            renderItem={({ item }) => (
              <Pressable
                onPress={() => {
                  onSelect(item);
                  onDismiss();
                }}
                style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
              >
                <View style={styles.avatar}>
                  <Text style={styles.avatarText}>{getOwnerInitials(item.name)}</Text>
                </View>

                <View style={styles.rowInfo}>
                  <Text variant="titleSmall" style={styles.rowName}>
                    {item.name}
                  </Text>
                  <Text variant="bodyMedium" style={styles.rowMobile}>
                    {formatIndianMobile(item.mobile)}
                    {item.label ? ` • ${item.label}` : ''}
                  </Text>
                </View>

                <Text style={styles.selectText}>Select</Text>
              </Pressable>
            )}
          />
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 10,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  headerTextWrap: {
    flex: 1,
  },
  headerTitle: {
    color: COLORS.text,
    fontWeight: '700',
  },
  headerSub: {
    color: COLORS.textMuted,
    marginTop: 2,
  },
  closeBtn: {
    minHeight: 44,
  },
  searchWrap: {
    padding: 16,
    paddingBottom: 10,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchInputWrap: {
    flex: 1,
  },
  searchOutline: {
    borderRadius: 10,
  },
  clearBtn: {
    minHeight: 48,
    marginTop: 6,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  clearBtnText: {
    color: COLORS.text,
    fontWeight: '700',
    fontSize: 14,
  },
  listContent: {
    backgroundColor: COLORS.surface,
    marginHorizontal: 16,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    minHeight: 64,
    backgroundColor: COLORS.surface,
  },
  rowPressed: {
    backgroundColor: COLORS.surfaceMuted,
  },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: COLORS.primaryLight,
    borderWidth: 1,
    borderColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: '#134E4A',
    fontSize: 14,
    fontWeight: '800',
  },
  rowInfo: {
    flex: 1,
  },
  rowName: {
    color: COLORS.text,
    fontWeight: '700',
  },
  rowMobile: {
    color: COLORS.textMuted,
    marginTop: 2,
  },
  selectText: {
    color: COLORS.primary,
    fontWeight: '700',
    fontSize: 14,
  },
  centerState: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 12,
  },
  stateCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
    width: '100%',
    gap: 10,
  },
  stateTitle: {
    color: COLORS.text,
    fontWeight: '700',
  },
  stateText: {
    color: COLORS.textMuted,
  },
  retryBtn: {
    marginTop: 6,
    borderRadius: 10,
  },
  emptyWrap: {
    padding: 24,
    gap: 6,
  },
});
