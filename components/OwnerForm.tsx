import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { Button, HelperText, Surface, Text, TextInput } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { createOwner, updateOwner } from '../db/queries';
import type { Owner } from '../db/schema';
import type { DeviceContactEntry } from '../lib/contacts';
import {
  ownerFormSchema,
  tryParseLivestockCount,
  type OwnerFormValues,
} from '../lib/ownerSchema';
import { COLORS } from '../lib/theme';
import { zodResolver } from '../lib/zodResolver';
import { ContactPickerDialog } from './ContactPickerDialog';

export interface OwnerFormProps {
  mode?: 'create' | 'edit';
  ownerId?: string;
  initialValues?: Partial<OwnerFormValues>;
  onSaved: (owner: Owner) => void;
}

export function OwnerForm({
  mode = 'create',
  ownerId,
  initialValues,
  onSaved,
}: OwnerFormProps) {
  const isEdit = mode === 'edit';
  const insets = useSafeAreaInsets();
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [contactPickerOpen, setContactPickerOpen] = useState(false);

  const {
    control,
    handleSubmit,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<OwnerFormValues>({
    resolver: zodResolver(ownerFormSchema),
    defaultValues: {
      name: initialValues?.name ?? '',
      mobile: initialValues?.mobile ?? '',
      village: initialValues?.village ?? '',
      livestockCount: initialValues?.livestockCount ?? '0',
    },
    mode: 'onBlur',
  });

  const livestockRaw = watch('livestockCount');

  const handleSelectContact = (contact: DeviceContactEntry) => {
    setValue('mobile', contact.mobile, { shouldValidate: true });
    if (contact.name !== 'Unnamed Contact') {
      setValue('name', contact.name, { shouldValidate: true });
    }
  };

  const adjustLivestockCount = (delta: number) => {
    const current = tryParseLivestockCount(livestockRaw) ?? 0;
    const next = Math.max(0, current + delta);
    setValue('livestockCount', String(next), { shouldValidate: true });
  };

  const onSubmit = (values: OwnerFormValues) => {
    setSubmitError(null);
    const livestockCount = tryParseLivestockCount(values.livestockCount);
    if (livestockCount === null) {
      setSubmitError('Total livestock must be a whole number (0 or more).');
      return;
    }

    try {
      if (isEdit) {
        if (!ownerId) {
          setSubmitError('Missing owner ID.');
          return;
        }
        const updated = updateOwner({
          ownerId,
          name: values.name,
          mobile: values.mobile,
          village: values.village || null,
          livestockCount,
        });
        onSaved(updated);
        return;
      }

      const created = createOwner({
        name: values.name,
        mobile: values.mobile,
        village: values.village || null,
        livestockCount,
      });
      onSaved(created);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Could not save owner profile');
    }
  };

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
        <Surface style={styles.card} elevation={1}>
          <Text variant="labelLarge" style={styles.sectionLabel}>
            Owner Details
          </Text>

          <Pressable
            onPress={() => setContactPickerOpen(true)}
            style={({ pressed }) => [
              styles.contactBannerBtn,
              pressed && styles.stepBtnPressed,
            ]}
            accessibilityLabel="Add owner name and mobile from contact list"
          >
            <Text style={styles.contactBannerBtnText}>+ Add from Contact List</Text>
          </Pressable>

          <Controller
            control={control}
            name="name"
            render={({ field: { onChange, onBlur, value } }) => (
              <View style={styles.fieldGap}>
                <TextInput
                  label="Owner Name *"
                  mode="outlined"
                  value={value}
                  onChangeText={onChange}
                  onBlur={onBlur}
                  autoCapitalize="words"
                  error={Boolean(errors.name)}
                />
                {errors.name ? (
                  <HelperText type="error" visible>
                    {errors.name.message}
                  </HelperText>
                ) : null}
              </View>
            )}
          />

          <Controller
            control={control}
            name="mobile"
            render={({ field: { onChange, onBlur, value } }) => (
              <View style={styles.fieldGap}>
                <TextInput
                  label="Mobile Number (10 digits) *"
                  mode="outlined"
                  value={value}
                  onChangeText={onChange}
                  onBlur={onBlur}
                  keyboardType="phone-pad"
                  maxLength={14}
                  error={Boolean(errors.mobile)}
                />
                {errors.mobile ? (
                  <HelperText type="error" visible>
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
              <View style={styles.fieldGap}>
                <TextInput
                  label="Village / Farm Location"
                  mode="outlined"
                  value={value}
                  onChangeText={onChange}
                  onBlur={onBlur}
                  autoCapitalize="words"
                />
              </View>
            )}
          />
        </Surface>

        <Surface style={styles.card} elevation={1}>
          <Text variant="labelLarge" style={styles.sectionLabel}>
            Livestock
          </Text>
          <Text variant="bodySmall" style={styles.helperSub}>
            Total cows, buffaloes, or other livestock owned
          </Text>

          <View style={styles.countRow}>
            <Pressable
              onPress={() => adjustLivestockCount(-1)}
              style={({ pressed }) => [styles.stepBtn, pressed && styles.stepBtnPressed]}
              accessibilityLabel="Decrease livestock count"
            >
              <Text style={styles.stepBtnText}>-</Text>
            </Pressable>

            <View style={styles.countInputWrap}>
              <Controller
                control={control}
                name="livestockCount"
                render={({ field: { onChange, onBlur, value } }) => (
                  <TextInput
                    label="Total Livestock"
                    mode="outlined"
                    value={value}
                    onChangeText={onChange}
                    onBlur={onBlur}
                    keyboardType="number-pad"
                    error={Boolean(errors.livestockCount)}
                  />
                )}
              />
            </View>

            <Pressable
              onPress={() => adjustLivestockCount(1)}
              style={({ pressed }) => [styles.stepBtn, pressed && styles.stepBtnPressed]}
              accessibilityLabel="Increase livestock count"
            >
              <Text style={styles.stepBtnText}>+</Text>
            </Pressable>
          </View>
          {errors.livestockCount ? (
            <HelperText type="error" visible>
              {errors.livestockCount.message}
            </HelperText>
          ) : null}
        </Surface>

        {submitError ? (
          <Surface style={styles.errorBox} elevation={0}>
            <Text style={styles.errorText}>{submitError}</Text>
          </Surface>
        ) : null}

        <Button
          mode="contained"
          onPress={() => {
            void handleSubmit(onSubmit)();
          }}
          loading={isSubmitting}
          disabled={isSubmitting}
          contentStyle={styles.saveBtnContent}
          labelStyle={styles.saveBtnLabel}
          style={styles.saveBtn}
        >
          {isEdit ? 'Save Profile Changes' : 'Save Owner Profile'}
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
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  sectionLabel: {
    color: COLORS.text,
    fontWeight: '700',
    marginBottom: 10,
  },
  helperSub: {
    color: COLORS.textMuted,
    marginBottom: 10,
  },
  fieldGap: {
    marginBottom: 8,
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
  countRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  countInputWrap: {
    flex: 1,
  },
  stepBtn: {
    minWidth: 52,
    minHeight: 52,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: COLORS.primary,
    backgroundColor: COLORS.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBtnPressed: {
    opacity: 0.75,
  },
  stepBtnText: {
    fontSize: 22,
    fontWeight: '700',
    color: COLORS.primary,
  },
  errorBox: {
    backgroundColor: COLORS.errorBg,
    borderColor: COLORS.errorBorder,
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    marginBottom: 14,
  },
  errorText: {
    color: COLORS.errorText,
    fontWeight: '600',
  },
  saveBtn: {
    borderRadius: 12,
  },
  saveBtnContent: {
    minHeight: 54,
  },
  saveBtnLabel: {
    fontSize: 16,
    fontWeight: '700',
  },
});
