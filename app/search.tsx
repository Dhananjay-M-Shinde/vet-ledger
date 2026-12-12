import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { Surface, Text, TextInput } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { VisitSummaryCard } from '../components/VisitSummaryCard';
import { searchVisits, type VisitSearchRow } from '../db/queries';
import { COLORS } from '../lib/theme';

export default function SearchScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState('');
  const [refreshTick, setRefreshTick] = useState(0);

  useFocusEffect(
    useCallback(() => {
      setRefreshTick((t) => t + 1);
    }, [])
  );

  const results = useMemo<VisitSearchRow[]>(() => {
    void refreshTick;
    return searchVisits(query);
  }, [query, refreshTick]);

  const hasQuery = query.trim().length > 0;

  return (
    <View style={styles.root}>
      <View style={styles.searchBarWrap}>
        <View style={styles.searchRow}>
          <View style={styles.inputWrap}>
            <TextInput
              label="Search visits"
              value={query}
              onChangeText={setQuery}
              mode="outlined"
              placeholder="Owner name, mobile, village, or disease"
              autoFocus
              autoCapitalize="none"
              outlineStyle={styles.inputOutline}
            />
          </View>
          {query.length > 0 ? (
            <Pressable
              onPress={() => setQuery('')}
              style={({ pressed }) => [styles.clearBtn, pressed && styles.pressed]}
            >
              <Text style={styles.clearBtnText}>Clear</Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      <FlatList
        data={results}
        keyExtractor={(item) => item.visitId}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom, 16) + 24 },
        ]}
        ListHeaderComponent={
          hasQuery ? (
            <Text variant="bodySmall" style={styles.countText}>
              {results.length} {results.length === 1 ? 'visit' : 'visits'} found
            </Text>
          ) : undefined
        }
        ListEmptyComponent={
          <Surface style={styles.emptyCard} elevation={1}>
            <Text variant="titleMedium" style={styles.emptyTitle}>
              {hasQuery ? 'No matching visits' : 'Search all visits'}
            </Text>
            <Text variant="bodyMedium" style={styles.emptySubtitle}>
              {hasQuery
                ? 'Try a different owner name, 10-digit mobile, village, or disease.'
                : 'Type an owner name, mobile number, village/location, or disease above.'}
            </Text>
          </Surface>
        }
        renderItem={({ item }) => (
          <VisitSummaryCard
            visit={item}
            onPress={(visitId) =>
              router.push({
                pathname: '/visit/[id]',
                params: { id: visitId },
              })
            }
          />
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  searchBarWrap: {
    backgroundColor: COLORS.surface,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  inputWrap: {
    flex: 1,
  },
  inputOutline: {
    borderRadius: 10,
  },
  clearBtn: {
    minHeight: 50,
    marginTop: 6,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.75,
  },
  clearBtnText: {
    color: COLORS.text,
    fontWeight: '700',
  },
  content: {
    padding: 16,
  },
  countText: {
    color: COLORS.textMuted,
    fontWeight: '600',
    marginBottom: 10,
  },
  emptyCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  emptyTitle: {
    color: COLORS.text,
    fontWeight: '700',
    marginBottom: 4,
  },
  emptySubtitle: {
    color: COLORS.textMuted,
  },
});
