import { useMemo, useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { Button, Surface, Text } from 'react-native-paper';
import {
  buildCalendarMonthCells,
  getMarathiWeekday,
  isValidDateString,
  offsetISTDateString,
  shiftDateString,
  todayIST,
} from '../lib/dates';
import { COLORS } from '../lib/theme';

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

export interface DateStepperFieldProps {
  label?: string;
  value: string;
  onChange: (nextDate: string) => void;
  showTodayYesterday?: boolean;
  showSteppers?: boolean;
}

function parseYearMonth(dateStr: string, fallback: string): { year: number; monthIndex: number } {
  const source = isValidDateString(dateStr) ? dateStr : fallback;
  const [y, m] = source.split('-').map(Number);
  return { year: y, monthIndex: m - 1 };
}

export function DateStepperField({
  label,
  value,
  onChange,
  showTodayYesterday = true,
  showSteppers = false,
}: DateStepperFieldProps) {
  const today = todayIST();
  const yesterday = offsetISTDateString(-1);
  const effectiveDate = isValidDateString(value) ? value : today;
  const marathiDay = getMarathiWeekday(effectiveDate);

  const [calendarOpen, setCalendarOpen] = useState(false);
  const [viewMonth, setViewMonth] = useState(() => parseYearMonth(value, today));

  const openCalendar = () => {
    setViewMonth(parseYearMonth(value, today));
    setCalendarOpen(true);
  };

  const shiftMonth = (delta: number) => {
    setViewMonth((prev) => {
      const probe = new Date(Date.UTC(prev.year, prev.monthIndex + delta, 1));
      return {
        year: probe.getUTCFullYear(),
        monthIndex: probe.getUTCMonth(),
      };
    });
  };

  const cells = useMemo(
    () => buildCalendarMonthCells(viewMonth.year, viewMonth.monthIndex),
    [viewMonth.year, viewMonth.monthIndex]
  );

  return (
    <View>
      {label ? (
        <Text variant="labelMedium" style={styles.label}>
          {label}
        </Text>
      ) : null}

      {showTodayYesterday ? (
        <View style={styles.pillRow}>
          {[
            { label: 'Today', date: today },
            { label: 'Yesterday', date: yesterday },
          ].map((item) => {
            const active = effectiveDate === item.date;
            return (
              <Pressable
                key={item.label}
                onPress={() => onChange(item.date)}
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
      ) : null}

      <View style={styles.stepperRow}>
        {showSteppers ? (
          <Pressable
            onPress={() => onChange(shiftDateString(effectiveDate, -1))}
            style={({ pressed }) => [styles.stepBtn, pressed && styles.pressed]}
            accessibilityLabel="Previous day"
          >
            <Text style={styles.stepBtnText}>-1d</Text>
          </Pressable>
        ) : null}

        <Pressable
          onPress={openCalendar}
          style={({ pressed }) => [styles.dateButton, pressed && styles.pressed]}
          accessibilityLabel="Open calendar date picker"
        >
          <View style={styles.dateButtonMainRow}>
            <Text variant="titleMedium" style={styles.dateButtonText}>
              {effectiveDate}
            </Text>
            {marathiDay ? (
              <View style={styles.marathiDayBadge}>
                <Text style={styles.marathiDayText}>{marathiDay}</Text>
              </View>
            ) : null}
          </View>
          <Text variant="bodySmall" style={styles.dateHintText}>
            Tap to pick from calendar
          </Text>
        </Pressable>

        {showSteppers ? (
          <Pressable
            onPress={() => onChange(shiftDateString(effectiveDate, 1))}
            style={({ pressed }) => [styles.stepBtn, pressed && styles.pressed]}
            accessibilityLabel="Next day"
          >
            <Text style={styles.stepBtnText}>+1d</Text>
          </Pressable>
        ) : null}
      </View>

      <Modal
        visible={calendarOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setCalendarOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <Surface style={styles.modalCard} elevation={4}>
            <View style={styles.monthHeader}>
              <Pressable
                onPress={() => shiftMonth(-1)}
                style={({ pressed }) => [styles.monthNavBtn, pressed && styles.pressed]}
                accessibilityLabel="Previous month"
              >
                <Text style={styles.monthNavText}>{'<'}</Text>
              </Pressable>

              <Text variant="titleMedium" style={styles.monthTitle}>
                {MONTH_NAMES[viewMonth.monthIndex]} {viewMonth.year}
              </Text>

              <Pressable
                onPress={() => shiftMonth(1)}
                style={({ pressed }) => [styles.monthNavBtn, pressed && styles.pressed]}
                accessibilityLabel="Next month"
              >
                <Text style={styles.monthNavText}>{'>'}</Text>
              </Pressable>
            </View>

            <View style={styles.weekRow}>
              {WEEKDAYS.map((day) => (
                <Text key={day} style={styles.weekDayLabel}>
                  {day}
                </Text>
              ))}
            </View>

            <View style={styles.daysGrid}>
              {cells.map((cell, idx) => {
                if (!cell.dateStr || cell.dayNumber === null) {
                  return <View key={`empty-${idx}`} style={styles.dayCellPlaceholder} />;
                }
                const isSelected = cell.dateStr === effectiveDate;
                const isToday = cell.dateStr === today;
                return (
                  <Pressable
                    key={cell.dateStr}
                    onPress={() => {
                      onChange(cell.dateStr!);
                      setCalendarOpen(false);
                    }}
                    style={({ pressed }) => [
                      styles.dayCell,
                      isToday && !isSelected && styles.dayCellToday,
                      isSelected && styles.dayCellSelected,
                      pressed && styles.pressed,
                    ]}
                  >
                    <Text
                      style={[
                        styles.dayCellText,
                        isToday && !isSelected && styles.dayCellTextToday,
                        isSelected && styles.dayCellTextSelected,
                      ]}
                    >
                      {cell.dayNumber}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.modalFooter}>
              <Button
                mode="text"
                onPress={() => {
                  onChange(today);
                  setCalendarOpen(false);
                }}
              >
                Jump to Today
              </Button>
              <Button mode="contained-tonal" onPress={() => setCalendarOpen(false)}>
                Close
              </Button>
            </View>
          </Surface>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  label: {
    color: COLORS.textMuted,
    fontWeight: '700',
    marginBottom: 6,
  },
  pillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 10,
  },
  pillButton: {
    minHeight: 44,
    paddingHorizontal: 16,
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
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.text,
  },
  pillTextActive: {
    color: '#134E4A',
    fontWeight: '700',
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  stepBtn: {
    minWidth: 54,
    minHeight: 48,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  stepBtnText: {
    color: COLORS.text,
    fontWeight: '700',
    fontSize: 14,
  },
  dateButton: {
    flex: 1,
    minHeight: 50,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: COLORS.primary,
    backgroundColor: COLORS.surface,
    paddingHorizontal: 14,
    paddingVertical: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateButtonMainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  dateButtonText: {
    color: COLORS.text,
    fontWeight: '700',
  },
  marathiDayBadge: {
    backgroundColor: COLORS.primaryLight,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 2,
  },
  marathiDayText: {
    color: '#134E4A',
    fontSize: 12,
    fontWeight: '700',
  },
  dateHintText: {
    color: COLORS.primary,
    fontSize: 11,
    fontWeight: '600',
    marginTop: 2,
  },
  pressed: {
    opacity: 0.75,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  monthHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  monthNavBtn: {
    width: 44,
    height: 44,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthNavText: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.text,
  },
  monthTitle: {
    color: COLORS.text,
    fontWeight: '700',
  },
  weekRow: {
    flexDirection: 'row',
    marginBottom: 6,
  },
  weekDayLabel: {
    flex: 1,
    textAlign: 'center',
    color: COLORS.textMuted,
    fontSize: 12,
    fontWeight: '700',
  },
  daysGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayCellPlaceholder: {
    width: '14.285%',
    height: 42,
  },
  dayCell: {
    width: '14.285%',
    height: 42,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayCellToday: {
    borderWidth: 1.5,
    borderColor: COLORS.primary,
  },
  dayCellSelected: {
    backgroundColor: COLORS.primary,
  },
  dayCellText: {
    color: COLORS.text,
    fontWeight: '600',
    fontSize: 14,
  },
  dayCellTextToday: {
    color: COLORS.primary,
    fontWeight: '800',
  },
  dayCellTextSelected: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  modalFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 12,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
});
