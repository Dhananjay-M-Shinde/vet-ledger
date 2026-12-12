import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { Button, HelperText, Surface, Text, TextInput } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { VisitSummaryCard } from '../components/VisitSummaryCard';
import {
  getReport,
  listVisitsInRange,
  type ReportSummary,
  type VisitSearchRow,
} from '../db/queries';
import {
  getReportPresetRange,
  isValidDateString,
  todayIST,
  type ReportPreset,
} from '../lib/dates';
import { formatINR } from '../lib/money';
import { COLORS } from '../lib/theme';

type RangeMode = ReportPreset | 'custom';

interface ReportState {
  report: ReportSummary;
  visits: VisitSearchRow[];
}

function loadReportState(from: string, to: string): ReportState {
  return {
    report: getReport(from, to),
    visits: listVisitsInRange(from, to),
  };
}

export default function ReportsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const initialRange = getReportPresetRange('today');

  const [mode, setMode] = useState<RangeMode>('today');
  const [activeRange, setActiveRange] = useState<{ from: string; to: string }>(initialRange);
  const [customFrom, setCustomFrom] = useState(initialRange.from);
  const [customTo, setCustomTo] = useState(initialRange.to);
  const [customError, setCustomError] = useState<string | null>(null);
  const [state, setState] = useState<ReportState>(() =>
    loadReportState(initialRange.from, initialRange.to)
  );

  const reload = useCallback((from: string, to: string) => {
    setState(loadReportState(from, to));
  }, []);

  useFocusEffect(
    useCallback(() => {
      if (mode !== 'custom') {
        const nextRange = getReportPresetRange(mode);
        setActiveRange(nextRange);
        reload(nextRange.from, nextRange.to);
      } else {
        reload(activeRange.from, activeRange.to);
      }
    }, [mode, activeRange.from, activeRange.to, reload])
  );

  const handleSelectPreset = (preset: ReportPreset) => {
    const nextRange = getReportPresetRange(preset);
    setMode(preset);
    setCustomError(null);
    setActiveRange(nextRange);
    setCustomFrom(nextRange.from);
    setCustomTo(nextRange.to);
    reload(nextRange.from, nextRange.to);
  };

  const handleSelectCustom = () => {
    setMode('custom');
    setCustomError(null);
    setCustomFrom(activeRange.from);
    setCustomTo(activeRange.to);
  };

  const handleApplyCustom = () => {
    const from = customFrom.trim();
    const to = customTo.trim();

    if (!isValidDateString(from) || !isValidDateString(to)) {
      setCustomError('Enter valid YYYY-MM-DD dates for both From and To.');
      return;
    }
    if (from > to) {
      setCustomError('From date must not be after To date.');
      return;
    }

    setCustomError(null);
    setActiveRange({ from, to });
    reload(from, to);
  };

  const { report, visits } = state;
  const hasPending = report.pending > 0;
  const today = todayIST();

  const headerElement = (
    <View>
      {/* Range Picker */}
      <Surface style={styles.card} elevation={1}>
        <Text variant="titleSmall" style={styles.sectionTitle}>
          Date Range
        </Text>

        <View style={styles.pillRow}>
          {(
            [
              { key: 'today', label: 'Today' },
              { key: 'week', label: 'This week' },
              { key: 'month', label: 'This month' },
              { key: 'custom', label: 'Custom' },
            ] as const
          ).map((item) => {
            const active = mode === item.key;
            return (
              <Pressable
                key={item.key}
                onPress={() => {
                  if (item.key === 'custom') {
                    handleSelectCustom();
                  } else {
                    handleSelectPreset(item.key);
                  }
                }}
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

        {mode === 'custom' ? (
          <View style={styles.customBox}>
            <View style={styles.customInputsRow}>
              <View style={styles.customInputWrap}>
                <TextInput
                  label="From (YYYY-MM-DD)"
                  value={customFrom}
                  onChangeText={setCustomFrom}
                  mode="outlined"
                  placeholder={today}
                  autoCapitalize="none"
                  outlineStyle={styles.inputOutline}
                />
              </View>
              <View style={styles.customInputWrap}>
                <TextInput
                  label="To (YYYY-MM-DD)"
                  value={customTo}
                  onChangeText={setCustomTo}
                  mode="outlined"
                  placeholder={today}
                  autoCapitalize="none"
                  outlineStyle={styles.inputOutline}
                />
              </View>
            </View>

            {customError ? (
              <HelperText type="error" style={styles.errorText}>
                {customError}
              </HelperText>
            ) : null}

            <Button
              mode="contained"
              onPress={handleApplyCustom}
              contentStyle={styles.applyBtnContent}
              labelStyle={styles.applyBtnLabel}
              style={styles.applyBtn}
            >
              Apply Range
            </Button>
          </View>
        ) : null}

        <Text variant="bodySmall" style={styles.rangeLabel}>
          Showing: {activeRange.from === activeRange.to
            ? activeRange.from
            : `${activeRange.from} to ${activeRange.to}`}
        </Text>
      </Surface>

      {/* Summary Numbers */}
      <Surface style={styles.card} elevation={1}>
        <View style={styles.summaryHeader}>
          <Text variant="titleSmall" style={styles.sectionTitleInline}>
            Summary
          </Text>
          <Text variant="bodySmall" style={styles.visitCountBadge}>
            {report.visitCount} {report.visitCount === 1 ? 'visit' : 'visits'}
          </Text>
        </View>

        <View style={styles.metricsRow}>
          <View style={styles.metricBox}>
            <Text variant="bodySmall" style={styles.metricLabel}>
              Billed
            </Text>
            <Text variant="titleLarge" style={styles.metricValue}>
              {formatINR(report.billed)}
            </Text>
          </View>

          <View style={styles.metricBox}>
            <Text variant="bodySmall" style={styles.metricLabel}>
              Collected
            </Text>
            <Text variant="titleLarge" style={[styles.metricValue, styles.paidText]}>
              {formatINR(report.collected)}
            </Text>
          </View>
        </View>

        <View
          style={[
            styles.pendingBanner,
            hasPending ? styles.pendingWarn : styles.pendingClear,
          ]}
        >
          <View style={styles.pendingLabelWrap}>
            <Text variant="labelLarge" style={styles.pendingLabel}>
              Pending (overall)
            </Text>
            <Text variant="bodySmall" style={styles.pendingSub}>
              Total unpaid across all visits as of today
            </Text>
          </View>
          <Text
            variant="titleLarge"
            style={[
              styles.pendingValue,
              hasPending ? styles.pendingText : styles.paidText,
            ]}
          >
            {formatINR(report.pending)}
          </Text>
        </View>
      </Surface>

      <Text variant="titleSmall" style={styles.listHeading}>
        Visits in Range ({visits.length})
      </Text>
    </View>
  );

  return (
    <View style={styles.root}>
      <FlatList
        data={visits}
        keyExtractor={(item) => item.visitId}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom, 16) + 24 },
        ]}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={headerElement}
        ListEmptyComponent={
          <Surface style={styles.emptyCard} elevation={1}>
            <Text variant="bodyMedium" style={styles.emptyText}>
              No visits recorded in this date range.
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
  content: {
    padding: 16,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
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
  pillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 10,
  },
  pillButton: {
    minHeight: 48,
    paddingHorizontal: 14,
    borderRadius: 24,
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
  pressed: {
    opacity: 0.75,
  },
  pillText: {
    color: COLORS.text,
    fontWeight: '600',
    fontSize: 14,
  },
  pillTextActive: {
    color: '#134E4A',
    fontWeight: '700',
  },
  customBox: {
    marginTop: 4,
    marginBottom: 8,
  },
  customInputsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  customInputWrap: {
    flex: 1,
  },
  inputOutline: {
    borderRadius: 10,
  },
  errorText: {
    fontSize: 13,
    paddingHorizontal: 2,
  },
  applyBtn: {
    marginTop: 10,
    borderRadius: 10,
  },
  applyBtnContent: {
    minHeight: 48,
  },
  applyBtnLabel: {
    fontWeight: '700',
  },
  rangeLabel: {
    color: COLORS.textMuted,
    fontWeight: '600',
    marginTop: 2,
  },
  summaryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  visitCountBadge: {
    color: COLORS.textMuted,
    fontWeight: '600',
  },
  metricsRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 12,
  },
  metricBox: {
    flex: 1,
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 12,
  },
  metricLabel: {
    color: COLORS.textMuted,
    marginBottom: 4,
  },
  metricValue: {
    color: COLORS.text,
    fontWeight: '700',
  },
  paidText: {
    color: COLORS.successText,
  },
  pendingText: {
    color: COLORS.warningText,
  },
  pendingBanner: {
    borderRadius: 12,
    borderWidth: 1.5,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  pendingWarn: {
    backgroundColor: COLORS.warningBg,
    borderColor: COLORS.warningBorder,
  },
  pendingClear: {
    backgroundColor: COLORS.successBg,
    borderColor: COLORS.successBorder,
  },
  pendingLabelWrap: {
    flex: 1,
  },
  pendingLabel: {
    color: COLORS.text,
    fontWeight: '700',
  },
  pendingSub: {
    color: COLORS.textMuted,
    marginTop: 2,
  },
  pendingValue: {
    fontWeight: '700',
  },
  listHeading: {
    color: COLORS.text,
    fontWeight: '700',
    fontSize: 15,
    marginBottom: 10,
  },
  emptyCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  emptyText: {
    color: COLORS.textMuted,
  },
});
