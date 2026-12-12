import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { Button, Surface, Text, TextInput } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { listOwners, type OwnerDirectoryRow } from '../db/queries';
import { formatINR } from '../lib/money';
import { formatIndianMobile, getOwnerInitials } from '../lib/ownerDisplay';
import { COLORS } from '../lib/theme';

export default function OwnersScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState('');
  const [ownersList, setOwnersList] = useState<OwnerDirectoryRow[]>(() => listOwners(''));

  const reload = useCallback((searchText: string) => {
    setOwnersList(listOwners(searchText));
  }, []);

  useFocusEffect(
    useCallback(() => {
      reload(query);
    }, [query, reload])
  );

  const handleQueryChange = (text: string) => {
    setQuery(text);
    reload(text);
  };

  return (
    <View style={styles.root}>
      <View style={styles.topBar}>
        <View style={styles.searchRow}>
          <View style={styles.searchInputWrap}>
            <TextInput
              label="Search owners"
              placeholder="Name, mobile, or village"
              value={query}
              onChangeText={handleQueryChange}
              mode="outlined"
              autoCapitalize="none"
              outlineStyle={styles.searchOutline}
            />
          </View>
          {query.length > 0 ? (
            <Pressable
              onPress={() => handleQueryChange('')}
              style={({ pressed }) => [styles.clearBtn, pressed && styles.pressed]}
            >
              <Text style={styles.clearBtnText}>Clear</Text>
            </Pressable>
          ) : null}
        </View>

        <Button
          mode="contained"
          onPress={() => router.push('/owner/new')}
          contentStyle={styles.addBtnContent}
          labelStyle={styles.addBtnLabel}
          style={styles.addBtn}
        >
          + Add Owner
        </Button>
      </View>

      <FlatList
        data={ownersList}
        keyExtractor={(item) => item.ownerId}
        contentContainerStyle={[
          styles.listContent,
          { paddingBottom: Math.max(insets.bottom, 16) + 24 },
        ]}
        ListEmptyComponent={
          <Surface style={styles.emptyCard} elevation={1}>
            <Text variant="titleMedium" style={styles.emptyTitle}>
              {query.trim() ? 'No matching owners' : 'No owners yet'}
            </Text>
            <Text variant="bodyMedium" style={styles.emptyText}>
              {query.trim()
                ? 'Try searching a different name, mobile number, or village.'
                : 'Tap + Add Owner above to create your first cow owner profile.'}
            </Text>
          </Surface>
        }
        renderItem={({ item }) => {
          const hasPending = item.totalPending > 0;
          return (
            <Surface style={styles.ownerCard} elevation={1}>
              <Pressable
                onPress={() =>
                  router.push({
                    pathname: '/owner/[id]',
                    params: { id: item.ownerId },
                  })
                }
                style={({ pressed }) => [styles.ownerPress, pressed && styles.pressed]}
              >
                <View style={styles.avatar}>
                  <Text style={styles.avatarText}>{getOwnerInitials(item.name)}</Text>
                </View>

                <View style={styles.ownerMain}>
                  <Text variant="titleMedium" style={styles.ownerName}>
                    {item.name}
                  </Text>
                  <Text variant="bodyMedium" style={styles.ownerMeta}>
                    {formatIndianMobile(item.mobile)}
                    {item.village ? ` • ${item.village}` : ''}
                  </Text>
                  <Text variant="bodySmall" style={styles.ownerStatsLine}>
                    {item.livestockCount} livestock • {item.totalVisits}{' '}
                    {item.totalVisits === 1 ? 'visit' : 'visits'}
                  </Text>
                </View>

                <View style={styles.ownerRight}>
                  <Text
                    variant="titleSmall"
                    style={hasPending ? styles.pendingText : styles.paidText}
                  >
                    {hasPending
                      ? formatINR(item.totalPending)
                      : item.totalVisits > 0
                        ? 'Paid'
                        : 'No visits'}
                  </Text>
                  <Text variant="bodySmall" style={styles.dueLabel}>
                    {hasPending ? 'Pending' : 'View profile ›'}
                  </Text>
                </View>
              </Pressable>
            </Surface>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  topBar: {
    padding: 16,
    paddingBottom: 8,
    gap: 10,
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
  addBtn: {
    borderRadius: 12,
  },
  addBtnContent: {
    minHeight: 48,
  },
  addBtnLabel: {
    fontSize: 15,
    fontWeight: '700',
  },
  listContent: {
    padding: 16,
    paddingTop: 8,
  },
  emptyCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  emptyTitle: {
    color: COLORS.text,
    fontWeight: '700',
    marginBottom: 6,
  },
  emptyText: {
    color: COLORS.textMuted,
  },
  ownerCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 10,
    overflow: 'hidden',
  },
  ownerPress: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 14,
    gap: 12,
    minHeight: 72,
  },
  pressed: {
    backgroundColor: COLORS.surfaceMuted,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.primaryLight,
    borderWidth: 1,
    borderColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: '#134E4A',
    fontSize: 15,
    fontWeight: '800',
  },
  ownerMain: {
    flex: 1,
  },
  ownerName: {
    color: COLORS.text,
    fontWeight: '700',
  },
  ownerMeta: {
    color: COLORS.textMuted,
    marginTop: 2,
  },
  ownerStatsLine: {
    color: COLORS.primary,
    fontWeight: '600',
    marginTop: 4,
  },
  ownerRight: {
    alignItems: 'flex-end',
  },
  pendingText: {
    color: COLORS.warningText,
    fontWeight: '700',
  },
  paidText: {
    color: COLORS.successText,
    fontWeight: '700',
  },
  dueLabel: {
    color: COLORS.textMuted,
    marginTop: 2,
  },
});
