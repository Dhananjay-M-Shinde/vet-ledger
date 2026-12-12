import { useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { Button, Divider, HelperText, Surface, Text, TextInput } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  createVisit,
  listRecentDiseases,
  listRecentVillages,
  searchOwners,
  updateVisit,
  type CreateVisitResult,
} from '../db/queries';
import type { Owner } from '../db/schema';
import type { DeviceContactEntry } from '../lib/contacts';
import { todayIST } from '../lib/dates';
import { formatINR } from '../lib/money';
import { COLORS } from '../lib/theme';
import {
  computeRemainingRupees,
  createVisitFormSchema,
  tryParseRupees,
  type VisitFormValues,
} from '../lib/visitSchema';
import { zodResolver } from '../lib/zodResolver';
import { AnimalAvatar } from './Avatars';
import { ContactPickerDialog } from './ContactPickerDialog';
import { DateStepperField } from './DateStepperField';

const ANIMAL_SUGGESTIONS = ['Cow', 'Buffalo', 'Goat'] as const;
const COMMON_DISEASES = [
  'Mastitis',
  'Fever',
  'Milk Fever',
  'Bloat',
  'AI / Checkup',
  'FMD',
] as const;

export interface VisitFormProps {
  mode?: 'create' | 'edit';
  visitId?: string;
  initialValues?: Partial<VisitFormValues>;
  alreadyPaidRupees?: number;
  onSaved: (result: CreateVisitResult, ownerName: string) => void;
}

export function VisitForm({
  mode = 'create',
  visitId,
  initialValues,
  alreadyPaidRupees = 0,
  onSaved,
}: VisitFormProps) {
  const isEdit = mode === 'edit';
  const insets = useSafeAreaInsets();
  const [ownerFocused, setOwnerFocused] = useState(false);
  const [selectedOwnerId, setSelectedOwnerId] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [contactPickerOpen, setContactPickerOpen] = useState(false);

  const today = todayIST();

  const diseaseSuggestions = useMemo(() => {
    const recent = listRecentDiseases(8);
    const seen = new Set<string>();
    const combined: string[] = [];
    for (const item of [...COMMON_DISEASES, ...recent]) {
      const key = item.trim().toLowerCase();
      if (!key || seen.has(key)) {
        continue;
      }
      seen.add(key);
      combined.push(item.trim());
      if (combined.length >= 10) {
        break;
      }
    }
    return combined;
  }, []);

  const villageSuggestions = useMemo(() => listRecentVillages(8), []);

  const formSchema = useMemo(
    () => createVisitFormSchema(isEdit ? alreadyPaidRupees : 0),
    [isEdit, alreadyPaidRupees]
  );

  const {
    control,
    handleSubmit,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<VisitFormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      visitDate: initialValues?.visitDate ?? today,
      ownerName: initialValues?.ownerName ?? '',
      mobile: initialValues?.mobile ?? '',
      village: initialValues?.village ?? '',
      animalType: initialValues?.animalType ?? '',
      animalCount: initialValues?.animalCount ?? '1',
      disease: initialValues?.disease ?? '',
      treatment: initialValues?.treatment ?? '',
      totalFee: initialValues?.totalFee ?? '',
      received: initialValues?.received ?? '',
    },
    mode: 'onBlur',
  });

  const ownerQuery = watch('ownerName');
  const villageValue = watch('village');
  const animalTypeValue = watch('animalType');
  const animalCountRaw = watch('animalCount');
  const diseaseValue = watch('disease');
  const totalFeeRaw = watch('totalFee');
  const receivedRaw = watch('received');

  const ownerSuggestions = useMemo(() => {
    if (!ownerFocused) {
      return [];
    }
    return searchOwners(ownerQuery, 6);
  }, [ownerFocused, ownerQuery]);

  const remainingRupees = useMemo(() => {
    if (isEdit) {
      const totalRupees = tryParseRupees(totalFeeRaw, null);
      return totalRupees === null ? null : totalRupees - alreadyPaidRupees;
    }
    return computeRemainingRupees(totalFeeRaw, receivedRaw);
  }, [isEdit, alreadyPaidRupees, totalFeeRaw, receivedRaw]);

  const handleSelectOwner = (owner: Owner) => {
    setSelectedOwnerId(owner.id);
    setValue('ownerName', owner.name, { shouldValidate: true });
    setValue('mobile', owner.mobile, { shouldValidate: true });
    setValue('village', owner.village ?? '', { shouldValidate: true });
    setOwnerFocused(false);
  };

  const handleClearOwnerSelection = () => {
    setSelectedOwnerId(null);
    setValue('ownerName', '', { shouldValidate: false });
    setValue('mobile', '', { shouldValidate: false });
    setValue('village', '', { shouldValidate: false });
  };

  const handleSelectContact = (contact: DeviceContactEntry) => {
    const exactMatch = searchOwners(contact.mobile, 5).find(
      (owner) => owner.mobile === contact.mobile
    );
    if (exactMatch) {
      handleSelectOwner(exactMatch);
      return;
    }

    setSelectedOwnerId(null);
    setValue('mobile', contact.mobile, { shouldValidate: true });
    if (contact.name !== 'Unnamed Contact') {
      setValue('ownerName', contact.name, { shouldValidate: true });
    }
  };

  const adjustAnimalCount = (delta: number) => {
    const parsed = Number.parseInt(animalCountRaw, 10);
    const current = Number.isFinite(parsed) && parsed >= 1 ? parsed : 1;
    const next = Math.max(1, current + delta);
    setValue('animalCount', String(next), { shouldValidate: true });
  };

  const handleFillFullPaid = () => {
    const totalRupees = tryParseRupees(totalFeeRaw, null);
    if (totalRupees === null) {
      return;
    }
    setValue('received', String(totalRupees), { shouldValidate: true });
  };

  const onSubmit = (values: VisitFormValues) => {
    setSubmitError(null);
    const totalFee = tryParseRupees(values.totalFee, null);
    const received = tryParseRupees(values.received, 0);

    if (totalFee === null || (!isEdit && received === null)) {
      setSubmitError('Please check fee amounts.');
      return;
    }

    try {
      if (isEdit) {
        if (!visitId) {
          setSubmitError('Missing visit ID.');
          return;
        }
        updateVisit({
          visitId,
          ownerName: values.ownerName,
          mobile: values.mobile,
          village: values.village || null,
          visitDate: values.visitDate,
          location: values.village || null,
          animalType: values.animalType || null,
          animalCount: Number(values.animalCount),
          disease: values.disease,
          treatment: values.treatment || null,
          totalFee,
        });
        onSaved({ visitId, ownerId: '', paymentId: null }, values.ownerName.trim());
        return;
      }

      const result = createVisit({
        ownerName: values.ownerName,
        mobile: values.mobile,
        village: values.village || null,
        visitDate: values.visitDate,
        location: values.village || null,
        animalType: values.animalType || null,
        animalCount: Number(values.animalCount),
        disease: values.disease,
        treatment: values.treatment || null,
        totalFee,
        received: received ?? 0,
      });
      onSaved(result, values.ownerName.trim());
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not save visit';
      setSubmitError(message);
    }
  };

  const isExceedingFee = remainingRupees !== null && remainingRupees < 0;
  const isPaidInFull = remainingRupees === 0;
  const canFillFullPaid = tryParseRupees(totalFeeRaw, null) !== null;

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom, 16) + 28 },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        {/* Section 1: Date */}
        <Surface style={styles.sectionCard} elevation={1}>
          <Text variant="titleSmall" style={styles.sectionTitle}>
            Visit Date
          </Text>

          <Controller
            control={control}
            name="visitDate"
            render={({ field: { onChange, value } }) => (
              <View style={styles.fieldLast}>
                <DateStepperField
                  value={value}
                  onChange={(nextDate) => onChange(nextDate)}
                />
                {errors.visitDate ? (
                  <HelperText type="error" style={styles.helperText}>
                    {errors.visitDate.message}
                  </HelperText>
                ) : null}
              </View>
            )}
          />
        </Surface>

        {/* Section 2: Owner & Location */}
        <Surface style={styles.sectionCard} elevation={1}>
          <View style={styles.sectionHeaderRow}>
            <Text variant="titleSmall" style={styles.sectionTitleInline}>
              Owner & Location
            </Text>
            {selectedOwnerId ? (
              <Pressable onPress={handleClearOwnerSelection} style={styles.clearLink}>
                <Text style={styles.clearLinkText}>Clear</Text>
              </Pressable>
            ) : null}
          </View>

          <Pressable
            onPress={() => setContactPickerOpen(true)}
            style={({ pressed }) => [
              styles.contactBannerBtn,
              pressed && styles.pillButtonPressed,
            ]}
            accessibilityLabel="Add owner name and mobile from contact list"
          >
            <Text style={styles.contactBannerBtnText}>+ Add from Contact List</Text>
          </Pressable>

          <Controller
            control={control}
            name="ownerName"
            render={({ field: { onChange, onBlur, value } }) => (
              <View style={styles.fieldBlock}>
                <TextInput
                  label="Owner name *"
                  value={value}
                  onChangeText={(text) => {
                    onChange(text);
                    setSelectedOwnerId(null);
                    if (!ownerFocused) {
                      setOwnerFocused(true);
                    }
                  }}
                  onFocus={() => setOwnerFocused(true)}
                  onBlur={() => {
                    onBlur();
                    setTimeout(() => setOwnerFocused(false), 150);
                  }}
                  mode="outlined"
                  placeholder="Type name or mobile to search"
                  autoCapitalize="words"
                  outlineStyle={styles.inputOutline}
                  error={!!errors.ownerName}
                />
                {errors.ownerName ? (
                  <HelperText type="error" style={styles.helperText}>
                    {errors.ownerName.message}
                  </HelperText>
                ) : (
                  <HelperText type="info" style={styles.helperInfo}>
                    {selectedOwnerId
                      ? 'Existing owner selected (mobile & village filled)'
                      : 'Tap a matching owner below or enter a new one'}
                  </HelperText>
                )}

                {ownerFocused && ownerSuggestions.length > 0 ? (
                  <View style={styles.suggestionsBox}>
                    {ownerSuggestions.map((owner, index) => (
                      <View key={owner.id}>
                        {index > 0 ? <Divider /> : null}
                        <Pressable
                          onPress={() => handleSelectOwner(owner)}
                          style={({ pressed }) => [
                            styles.suggestionRow,
                            pressed && styles.suggestionPressed,
                          ]}
                        >
                          <Text variant="titleSmall" style={styles.suggestionName}>
                            {owner.name}
                          </Text>
                          <Text variant="bodySmall" style={styles.suggestionMeta}>
                            {owner.mobile}
                            {owner.village ? ` • ${owner.village}` : ''}
                          </Text>
                        </Pressable>
                      </View>
                    ))}
                  </View>
                ) : null}
              </View>
            )}
          />

          <Controller
            control={control}
            name="mobile"
            render={({ field: { onChange, onBlur, value } }) => (
              <View style={styles.fieldBlock}>
                <TextInput
                  label="Mobile (10 digits) *"
                  value={value}
                  onChangeText={onChange}
                  onBlur={onBlur}
                  mode="outlined"
                  keyboardType="phone-pad"
                  maxLength={14}
                  placeholder="9876543210"
                  outlineStyle={styles.inputOutline}
                  error={!!errors.mobile}
                />
                {errors.mobile ? (
                  <HelperText type="error" style={styles.helperText}>
                    {errors.mobile.message}
                  </HelperText>
                ) : null}
              </View>
            )}
          />

          <Controller
            control={control}
            name="village"
            render={({ field: { onChange, onBlur, value } }) => (
              <View style={styles.fieldLast}>
                <TextInput
                  label="Village / Location"
                  value={value}
                  onChangeText={onChange}
                  onBlur={onBlur}
                  mode="outlined"
                  autoCapitalize="words"
                  outlineStyle={styles.inputOutline}
                />
                {villageSuggestions.length > 0 ? (
                  <View style={styles.pillRow}>
                    {villageSuggestions.map((village) => {
                      const active =
                        villageValue.trim().toLowerCase() === village.toLowerCase();
                      return (
                        <Pressable
                          key={village}
                          onPress={() =>
                            setValue('village', village, { shouldValidate: true })
                          }
                          style={({ pressed }) => [
                            styles.pillButton,
                            active && styles.pillButtonActive,
                            pressed && styles.pillButtonPressed,
                          ]}
                        >
                          <Text
                            style={[
                              styles.pillText,
                              active && styles.pillTextActive,
                            ]}
                          >
                            {village}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                ) : null}
              </View>
            )}
          />
        </Surface>

        {/* Section 3: Animal & Treatment */}
        <Surface style={styles.sectionCard} elevation={1}>
          <Text variant="titleSmall" style={styles.sectionTitle}>
            Animal & Diagnosis
          </Text>

          <Controller
            control={control}
            name="animalType"
            render={({ field: { onChange, onBlur, value } }) => (
              <View style={styles.fieldBlock}>
                <TextInput
                  label="Animal type"
                  value={value}
                  onChangeText={onChange}
                  onBlur={onBlur}
                  mode="outlined"
                  placeholder="e.g. Cow, Buffalo, Goat"
                  autoCapitalize="words"
                  outlineStyle={styles.inputOutline}
                />
                <View style={styles.pillRow}>
                  {ANIMAL_SUGGESTIONS.map((animal) => {
                    const active = animalTypeValue.trim().toLowerCase() === animal.toLowerCase();
                    return (
                      <Pressable
                        key={animal}
                        onPress={() =>
                          setValue('animalType', animal, { shouldValidate: true })
                        }
                        style={({ pressed }) => [
                          styles.pillButton,
                          styles.animalChipButton,
                          active && styles.pillButtonActive,
                          pressed && styles.pillButtonPressed,
                        ]}
                      >
                        <AnimalAvatar animalType={animal} size={24} />
                        <Text
                          style={[
                            styles.pillText,
                            active && styles.pillTextActive,
                          ]}
                        >
                          {animal}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            )}
          />

          <Controller
            control={control}
            name="animalCount"
            render={({ field: { onChange, onBlur, value } }) => (
              <View style={styles.fieldBlock}>
                <View style={styles.stepperRow}>
                  <Pressable
                    onPress={() => adjustAnimalCount(-1)}
                    style={({ pressed }) => [
                      styles.stepperButton,
                      pressed && styles.pillButtonPressed,
                    ]}
                    accessibilityLabel="Decrease animal count"
                  >
                    <Text style={styles.stepperSymbol}>−</Text>
                  </Pressable>

                  <View style={styles.stepperInputWrap}>
                    <TextInput
                      label="Animal count *"
                      value={value}
                      onChangeText={onChange}
                      onBlur={onBlur}
                      mode="outlined"
                      keyboardType="number-pad"
                      outlineStyle={styles.inputOutline}
                      error={!!errors.animalCount}
                    />
                  </View>

                  <Pressable
                    onPress={() => adjustAnimalCount(1)}
                    style={({ pressed }) => [
                      styles.stepperButton,
                      pressed && styles.pillButtonPressed,
                    ]}
                    accessibilityLabel="Increase animal count"
                  >
                    <Text style={styles.stepperSymbol}>+</Text>
                  </Pressable>
                </View>
                {errors.animalCount ? (
                  <HelperText type="error" style={styles.helperText}>
                    {errors.animalCount.message}
                  </HelperText>
                ) : null}
              </View>
            )}
          />

          <Controller
            control={control}
            name="disease"
            render={({ field: { onChange, onBlur, value } }) => (
              <View style={styles.fieldBlock}>
                <TextInput
                  label="Disease *"
                  value={value}
                  onChangeText={onChange}
                  onBlur={onBlur}
                  mode="outlined"
                  autoCapitalize="sentences"
                  outlineStyle={styles.inputOutline}
                  error={!!errors.disease}
                />
                {errors.disease ? (
                  <HelperText type="error" style={styles.helperText}>
                    {errors.disease.message}
                  </HelperText>
                ) : null}
                <View style={styles.pillRow}>
                  {diseaseSuggestions.map((disease) => {
                    const active =
                      diseaseValue.trim().toLowerCase() === disease.toLowerCase();
                    return (
                      <Pressable
                        key={disease}
                        onPress={() =>
                          setValue('disease', disease, { shouldValidate: true })
                        }
                        style={({ pressed }) => [
                          styles.pillButton,
                          active && styles.pillButtonActive,
                          pressed && styles.pillButtonPressed,
                        ]}
                      >
                        <Text
                          style={[
                            styles.pillText,
                            active && styles.pillTextActive,
                          ]}
                        >
                          {disease}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            )}
          />

          <Controller
            control={control}
            name="treatment"
            render={({ field: { onChange, onBlur, value } }) => (
              <View style={styles.fieldLast}>
                <TextInput
                  label="Treatment / notes"
                  value={value}
                  onChangeText={onChange}
                  onBlur={onBlur}
                  mode="outlined"
                  multiline
                  numberOfLines={3}
                  autoCapitalize="sentences"
                  outlineStyle={styles.inputOutline}
                />
              </View>
            )}
          />
        </Surface>

        {/* Section 4: Fees & Payment */}
        <Surface style={styles.sectionCard} elevation={1}>
          <Text variant="titleSmall" style={styles.sectionTitle}>
            Fees & Payment
          </Text>

          <Controller
            control={control}
            name="totalFee"
            render={({ field: { onChange, onBlur, value } }) => (
              <View style={styles.fieldBlock}>
                <TextInput
                  label="Total fee (Rs) *"
                  value={value}
                  onChangeText={onChange}
                  onBlur={onBlur}
                  mode="outlined"
                  keyboardType="number-pad"
                  placeholder="0"
                  outlineStyle={styles.inputOutline}
                  error={!!errors.totalFee}
                />
                {errors.totalFee ? (
                  <HelperText type="error" style={styles.helperText}>
                    {errors.totalFee.message}
                  </HelperText>
                ) : null}
              </View>
            )}
          />

          {isEdit ? (
            <View style={styles.editPaidRow}>
              <View>
                <Text variant="labelLarge" style={styles.editPaidLabel}>
                  Already received
                </Text>
                <Text variant="bodySmall" style={styles.remainingSub}>
                  Edit payments from the Visit Detail screen
                </Text>
              </View>
              <Text variant="titleMedium" style={styles.editPaidValue}>
                {formatINR(alreadyPaidRupees)}
              </Text>
            </View>
          ) : (
            <Controller
              control={control}
              name="received"
              render={({ field: { onChange, onBlur, value } }) => (
                <View style={styles.fieldBlock}>
                  <View style={styles.receivedRow}>
                    <View style={styles.receivedInputWrap}>
                      <TextInput
                        label="Received now (Rs)"
                        value={value}
                        onChangeText={onChange}
                        onBlur={onBlur}
                        mode="outlined"
                        keyboardType="number-pad"
                        placeholder="0"
                        outlineStyle={styles.inputOutline}
                        error={!!errors.received}
                      />
                    </View>

                    <Pressable
                      onPress={handleFillFullPaid}
                      disabled={!canFillFullPaid}
                      style={({ pressed }) => [
                        styles.fullPaidButton,
                        !canFillFullPaid && styles.fullPaidButtonDisabled,
                        pressed && canFillFullPaid && styles.pillButtonPressed,
                      ]}
                    >
                      <Text
                        style={[
                          styles.fullPaidText,
                          !canFillFullPaid && styles.fullPaidTextDisabled,
                        ]}
                      >
                        Full paid
                      </Text>
                    </Pressable>
                  </View>
                  {errors.received ? (
                    <HelperText type="error" style={styles.helperText}>
                      {errors.received.message}
                    </HelperText>
                  ) : null}
                </View>
              )}
            />
          )}

          <View
            style={[
              styles.remainingCard,
              isExceedingFee
                ? styles.remainingError
                : isPaidInFull
                  ? styles.remainingPaid
                  : remainingRupees !== null
                    ? styles.remainingPending
                    : styles.remainingNeutral,
            ]}
          >
            <View>
              <Text variant="labelLarge" style={styles.remainingLabel}>
                Remaining
              </Text>
              <Text variant="bodySmall" style={styles.remainingSub}>
                {isExceedingFee
                  ? isEdit
                    ? 'Below already received'
                    : 'Exceeds total fee'
                  : isPaidInFull
                    ? 'Paid in full'
                    : remainingRupees !== null
                      ? 'Pending balance'
                      : 'Enter total fee'}
              </Text>
            </View>
            <Text
              variant="headlineSmall"
              style={[
                styles.remainingValue,
                isExceedingFee
                  ? styles.textError
                  : isPaidInFull
                    ? styles.textPaid
                    : remainingRupees !== null
                      ? styles.textPending
                      : styles.textNeutral,
              ]}
            >
              {remainingRupees === null ? '—' : formatINR(remainingRupees)}
            </Text>
          </View>
        </Surface>

        {submitError ? (
          <Surface style={styles.errorBanner} elevation={0}>
            <Text style={styles.errorBannerText}>{submitError}</Text>
          </Surface>
        ) : null}

        <Button
          mode="contained"
          onPress={() => {
            void handleSubmit(onSubmit)();
          }}
          loading={isSubmitting}
          disabled={isSubmitting}
          contentStyle={styles.saveButtonContent}
          labelStyle={styles.saveButtonLabel}
          style={styles.saveButton}
        >
          {isEdit ? 'Save Changes' : 'Save Visit'}
        </Button>
      </ScrollView>

      <ContactPickerDialog
        visible={contactPickerOpen}
        onDismiss={() => setContactPickerOpen(false)}
        onSelect={handleSelectContact}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  scroll: {
    flex: 1,
  },
  content: {
    padding: 16,
  },
  sectionCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
    minHeight: 48,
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
  clearLink: {
    minHeight: 48,
    minWidth: 48,
    alignItems: 'flex-end',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  clearLinkText: {
    color: COLORS.primary,
    fontWeight: '700',
    fontSize: 14,
  },
  fieldBlock: {
    marginBottom: 12,
  },
  contactBannerBtn: {
    minHeight: 48,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: COLORS.primary,
    backgroundColor: COLORS.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
    marginBottom: 12,
  },
  contactBannerBtnText: {
    color: '#134E4A',
    fontWeight: '700',
    fontSize: 15,
  },
  fieldLast: {
    marginBottom: 0,
  },
  inputOutline: {
    borderRadius: 10,
  },
  helperText: {
    fontSize: 13,
    paddingHorizontal: 2,
  },
  helperInfo: {
    color: COLORS.textMuted,
    fontSize: 12,
    paddingHorizontal: 2,
  },
  pillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 8,
    marginBottom: 10,
  },
  pillButton: {
    minHeight: 48,
    paddingHorizontal: 16,
    borderRadius: 24,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  animalChipButton: {
    flexDirection: 'row',
    gap: 8,
    paddingLeft: 10,
  },
  pillButtonActive: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.primaryLight,
  },
  pillButtonPressed: {
    opacity: 0.75,
  },
  pillText: {
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.text,
  },
  pillTextActive: {
    color: '#134E4A',
    fontWeight: '700',
  },
  suggestionsBox: {
    marginTop: 6,
    borderRadius: 10,
    backgroundColor: COLORS.surface,
    borderWidth: 1.5,
    borderColor: COLORS.primary,
    overflow: 'hidden',
  },
  suggestionRow: {
    minHeight: 52,
    paddingHorizontal: 14,
    paddingVertical: 10,
    justifyContent: 'center',
  },
  suggestionPressed: {
    backgroundColor: COLORS.primaryLight,
  },
  suggestionName: {
    color: COLORS.text,
    fontWeight: '700',
  },
  suggestionMeta: {
    color: COLORS.textMuted,
    marginTop: 2,
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  stepperButton: {
    width: 52,
    height: 52,
    marginTop: 6,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperSymbol: {
    fontSize: 22,
    fontWeight: '700',
    color: COLORS.text,
  },
  stepperInputWrap: {
    flex: 1,
  },
  receivedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  receivedInputWrap: {
    flex: 1,
  },
  fullPaidButton: {
    minHeight: 52,
    marginTop: 6,
    paddingHorizontal: 14,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: COLORS.primary,
    backgroundColor: COLORS.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fullPaidButtonDisabled: {
    borderColor: COLORS.border,
    backgroundColor: COLORS.surfaceMuted,
  },
  fullPaidText: {
    color: '#134E4A',
    fontWeight: '700',
    fontSize: 14,
  },
  fullPaidTextDisabled: {
    color: '#94A3B8',
  },
  editPaidRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.surfaceMuted,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
    marginBottom: 12,
  },
  editPaidLabel: {
    color: COLORS.text,
    fontWeight: '700',
  },
  editPaidValue: {
    color: COLORS.successText,
    fontWeight: '700',
  },
  remainingCard: {
    marginTop: 4,
    padding: 16,
    borderRadius: 12,
    borderWidth: 1.5,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  remainingNeutral: {
    backgroundColor: COLORS.surfaceMuted,
    borderColor: COLORS.border,
  },
  remainingPending: {
    backgroundColor: COLORS.warningBg,
    borderColor: COLORS.warningBorder,
  },
  remainingPaid: {
    backgroundColor: COLORS.successBg,
    borderColor: COLORS.successBorder,
  },
  remainingError: {
    backgroundColor: COLORS.errorBg,
    borderColor: COLORS.errorBorder,
  },
  remainingLabel: {
    color: COLORS.text,
    fontWeight: '700',
    fontSize: 15,
  },
  remainingSub: {
    color: COLORS.textMuted,
    marginTop: 2,
  },
  remainingValue: {
    fontWeight: '700',
  },
  textNeutral: {
    color: COLORS.textMuted,
  },
  textPending: {
    color: COLORS.warningText,
  },
  textPaid: {
    color: COLORS.successText,
  },
  textError: {
    color: COLORS.errorText,
  },
  errorBanner: {
    backgroundColor: COLORS.errorBg,
    borderWidth: 1,
    borderColor: COLORS.errorBorder,
    borderRadius: 10,
    padding: 12,
    marginBottom: 12,
  },
  errorBannerText: {
    color: COLORS.errorText,
    fontWeight: '600',
  },
  saveButton: {
    marginTop: 4,
    borderRadius: 12,
  },
  saveButtonContent: {
    minHeight: 54,
  },
  saveButtonLabel: {
    fontSize: 17,
    fontWeight: '700',
  },
});
