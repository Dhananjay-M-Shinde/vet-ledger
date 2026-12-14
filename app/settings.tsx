import Constants from 'expo-constants';
import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import {
  Button,
  Dialog,
  Portal,
  Snackbar,
  Surface,
  Text,
  TextInput,
} from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PersonAvatar } from '../components/Avatars';
import { getPendingSyncCount } from '../db/queries';
import { useAuth } from '../lib/auth';
import { formatISTDateTime } from '../lib/dates';
import { getDisplayUsername, PROVISIONED_USERNAMES } from '../lib/supabase';
import { useSync } from '../lib/syncContext';
import { COLORS } from '../lib/theme';

export default function SettingsScreen() {
  const insets = useSafeAreaInsets();
  const { configured, loading, user, signIn, signOut } = useAuth();
  const { pendingCount, syncing, lastBackupAt, lastError, backupNow } = useSync();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [signOutDialogOpen, setSignOutDialogOpen] = useState(false);
  const [unsyncedDialogOpen, setUnsyncedDialogOpen] = useState(false);
  const [unsyncedSyncError, setUnsyncedSyncError] = useState<string | null>(null);
  const [backupMessage, setBackupMessage] = useState<string | null>(null);

  const appVersion = Constants.expoConfig?.version ?? '1.0.0';

  const handleSignIn = async () => {
    setAuthError(null);
    setSubmitting(true);
    try {
      const result = await signIn(username, password);
      if (result.error) {
        setAuthError(result.error);
      } else {
        setPassword('');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleRequestSignOut = () => {
    const unsynced = getPendingSyncCount();
    if (unsynced > 0 || syncing) {
      setUnsyncedSyncError(null);
      setUnsyncedDialogOpen(true);
      return;
    }
    setSignOutDialogOpen(true);
  };

  const handleSyncBeforeSignOut = async () => {
    setUnsyncedSyncError(null);
    const result = await backupNow();
    if (result.remainingCount === 0 && result.status !== 'error' && result.status !== 'skipped') {
      setUnsyncedDialogOpen(false);
      setSignOutDialogOpen(true);
    } else if (result.status === 'error') {
      setUnsyncedSyncError(
        result.error ?? 'Could not reach the server. Please connect to the internet and try again.'
      );
    } else if (result.remainingCount > 0) {
      setUnsyncedSyncError('Connect to the internet to finish backing up all entries first.');
    }
  };

  const handleConfirmSignOut = async () => {
    setSignOutDialogOpen(false);
    const res = await signOut();
    if (!res.ok) {
      setBackupMessage(res.error ?? 'Back up your data before signing out.');
    } else {
      setBackupMessage('Signed out and local data cleared');
    }
  };

  const handleBackupNow = async () => {
    const result = await backupNow();
    if (result.status === 'synced') {
      setBackupMessage(`Backed up ${result.uploadedCount} ${result.uploadedCount === 1 ? 'entry' : 'entries'}`);
    } else if (result.status === 'noop') {
      setBackupMessage('All data is already backed up');
    } else if (result.status === 'error') {
      setBackupMessage(result.error ?? 'Backup failed — will retry automatically');
    } else {
      setBackupMessage('Sign in first to back up to the cloud');
    }
  };

  const backupStatusText = !user
    ? pendingCount > 0
      ? `Not signed in (${pendingCount} ${pendingCount === 1 ? 'entry' : 'entries'} waiting)`
      : 'Not signed in'
    : syncing
      ? 'Backing up...'
      : pendingCount === 0
        ? 'All data backed up'
        : `${pendingCount} ${pendingCount === 1 ? 'entry' : 'entries'} waiting to back up`;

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
        {/* Account Section */}
        <Surface style={styles.card} elevation={1}>
          <Text variant="titleSmall" style={styles.sectionTitle}>
            Vet Account
          </Text>

          {!configured ? (
            <View style={styles.warnBox}>
              <Text variant="bodyMedium" style={styles.warnTitle}>
                Cloud backup not configured
              </Text>
              <Text variant="bodySmall" style={styles.warnSub}>
                Add EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY to .env.local and
                restart Metro. The app still works fully offline.
              </Text>
            </View>
          ) : loading ? (
            <Text variant="bodyMedium" style={styles.mutedText}>
              Checking session...
            </Text>
          ) : user ? (
            <View>
              <View style={styles.signedInBox}>
                <View style={styles.signedInRow}>
                  <PersonAvatar variant="vet" size={50} />
                  <View style={styles.signedInTextWrap}>
                    <Text variant="labelLarge" style={styles.signedInLabel}>
                      Signed in
                    </Text>
                    <Text variant="headlineSmall" style={styles.signedInName}>
                      {getDisplayUsername(user.email)}
                    </Text>
                    {user.email ? (
                      <Text variant="bodySmall" style={styles.signedInEmail}>
                        {user.email}
                      </Text>
                    ) : null}
                  </View>
                </View>
              </View>

              <Button
                mode="outlined"
                textColor={COLORS.errorText}
                onPress={handleRequestSignOut}
                style={styles.signOutBtn}
                contentStyle={styles.btnContent}
                labelStyle={styles.btnLabel}
              >
                Sign Out
              </Button>
            </View>
          ) : (
            <View>
              <Text variant="bodySmall" style={styles.helperText}>
                Select your name or enter your username and password. Offline visits work even while
                signed out.
              </Text>

              <View style={styles.pillRow}>
                {PROVISIONED_USERNAMES.map((name) => {
                  const active = username.trim().toLowerCase() === name;
                  const label = name.charAt(0).toUpperCase() + name.slice(1);
                  return (
                    <Pressable
                      key={name}
                      onPress={() => {
                        setUsername(name);
                        setAuthError(null);
                      }}
                      style={({ pressed }) => [
                        styles.pillButton,
                        active && styles.pillButtonActive,
                        pressed && styles.pressed,
                      ]}
                    >
                      <Text style={[styles.pillText, active && styles.pillTextActive]}>
                        {label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <TextInput
                label="Username or Email"
                value={username}
                onChangeText={(text) => {
                  setUsername(text);
                  if (authError) {
                    setAuthError(null);
                  }
                }}
                mode="outlined"
                autoCapitalize="none"
                autoCorrect={false}
                placeholder="e.g. satyajeet"
                style={styles.input}
                outlineStyle={styles.inputOutline}
              />

              <View style={styles.passwordRow}>
                <View style={styles.passwordInputWrap}>
                  <TextInput
                    label="Password"
                    value={password}
                    onChangeText={(text) => {
                      setPassword(text);
                      if (authError) {
                        setAuthError(null);
                      }
                    }}
                    mode="outlined"
                    secureTextEntry={!showPassword}
                    autoCapitalize="none"
                    autoCorrect={false}
                    outlineStyle={styles.inputOutline}
                  />
                </View>

                <Pressable
                  onPress={() => setShowPassword((prev) => !prev)}
                  style={({ pressed }) => [styles.toggleBtn, pressed && styles.pressed]}
                >
                  <Text style={styles.toggleBtnText}>{showPassword ? 'Hide' : 'Show'}</Text>
                </Pressable>
              </View>

              {authError ? (
                <View style={styles.errorBox}>
                  <Text variant="bodySmall" style={styles.errorText}>
                    {authError}
                  </Text>
                </View>
              ) : null}

              <Button
                mode="contained"
                onPress={() => {
                  void handleSignIn();
                }}
                loading={submitting}
                disabled={submitting}
                style={styles.signInBtn}
                contentStyle={styles.signInBtnContent}
                labelStyle={styles.btnLabel}
              >
                Sign In
              </Button>
            </View>
          )}
        </Surface>

        {/* Cloud Backup Card */}
        <Surface style={styles.card} elevation={1}>
          <Text variant="titleSmall" style={styles.sectionTitle}>
            Cloud Backup
          </Text>
          <View style={styles.infoRow}>
            <Text variant="bodySmall" style={styles.infoLabel}>
              Status
            </Text>
            <Text
              variant="bodyMedium"
              style={[
                styles.infoValue,
                user && pendingCount === 0 && !syncing ? styles.statusClear : undefined,
              ]}
            >
              {backupStatusText}
            </Text>
          </View>
          <View style={styles.infoRow}>
            <Text variant="bodySmall" style={styles.infoLabel}>
              Last backed up
            </Text>
            <Text variant="bodyMedium" style={styles.infoValue}>
              {lastBackupAt ? formatISTDateTime(lastBackupAt) : 'Never'}
            </Text>
          </View>
          {lastError ? (
            <View style={styles.errorBox}>
              <Text variant="bodySmall" style={styles.errorText}>
                Last sync error: {lastError} (retrying automatically)
              </Text>
            </View>
          ) : null}
          <Button
            mode="contained-tonal"
            disabled={!user || syncing}
            loading={syncing}
            onPress={() => {
              void handleBackupNow();
            }}
            style={styles.backupBtn}
            contentStyle={styles.btnContent}
            labelStyle={styles.btnLabel}
          >
            Back up now
          </Button>
        </Surface>

        {/* App Version Card */}
        <Surface style={styles.card} elevation={1}>
          <Text variant="titleSmall" style={styles.sectionTitle}>
            About
          </Text>
          <View style={styles.versionRow}>
            <Text variant="bodyMedium" style={styles.infoLabel}>
              App
            </Text>
            <Text variant="titleSmall" style={styles.infoValue}>
              PashuMitra • v{appVersion}
            </Text>
          </View>
        </Surface>
      </ScrollView>

      <Portal>
        <Dialog
          visible={unsyncedDialogOpen}
          onDismiss={() => setUnsyncedDialogOpen(false)}
          style={styles.dialog}
        >
          <Dialog.Title style={styles.dialogTitle}>Back Up Before Signing Out</Dialog.Title>
          <Dialog.Content>
            <Text variant="bodyMedium" style={styles.mutedText}>
              You have {pendingCount} {pendingCount === 1 ? 'entry' : 'entries'} waiting to back
              up. Connect to the internet to sync your data to the cloud first before logging out.
            </Text>
            {unsyncedSyncError ? (
              <View style={[styles.errorBox, { marginTop: 12, marginBottom: 0 }]}>
                <Text variant="bodySmall" style={styles.errorText}>
                  {unsyncedSyncError}
                </Text>
              </View>
            ) : null}
          </Dialog.Content>
          <Dialog.Actions style={styles.dialogActions}>
            <Button onPress={() => setUnsyncedDialogOpen(false)} contentStyle={styles.dialogBtn}>
              Close
            </Button>
            <Button
              mode="contained"
              loading={syncing}
              disabled={syncing}
              onPress={() => {
                void handleSyncBeforeSignOut();
              }}
              contentStyle={styles.dialogBtn}
            >
              Back up now
            </Button>
          </Dialog.Actions>
        </Dialog>

        <Dialog
          visible={signOutDialogOpen}
          onDismiss={() => setSignOutDialogOpen(false)}
          style={styles.dialog}
        >
          <Dialog.Title style={styles.dialogTitle}>Sign Out?</Dialog.Title>
          <Dialog.Content>
            <Text variant="bodyMedium" style={styles.mutedText}>
              All data is backed up. Signing out will clear local data from this phone (you can
              restore it anytime by signing back in).
            </Text>
          </Dialog.Content>
          <Dialog.Actions style={styles.dialogActions}>
            <Button onPress={() => setSignOutDialogOpen(false)} contentStyle={styles.dialogBtn}>
              Cancel
            </Button>
            <Button
              mode="contained"
              buttonColor={COLORS.errorBorder}
              onPress={() => {
                void handleConfirmSignOut();
              }}
              contentStyle={styles.dialogBtn}
            >
              Sign Out
            </Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>
      <Snackbar
        visible={backupMessage !== null}
        onDismiss={() => setBackupMessage(null)}
        duration={4000}
        wrapperStyle={{ bottom: Math.max(insets.bottom, 12) }}
      >
        {backupMessage ?? ''}
      </Snackbar>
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
  sectionTitle: {
    color: COLORS.text,
    fontWeight: '700',
    fontSize: 15,
    marginBottom: 10,
  },
  helperText: {
    color: COLORS.textMuted,
    marginBottom: 12,
  },
  mutedText: {
    color: COLORS.textMuted,
  },
  warnBox: {
    backgroundColor: COLORS.warningBg,
    borderColor: COLORS.warningBorder,
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
  },
  warnTitle: {
    color: COLORS.warningText,
    fontWeight: '700',
    marginBottom: 4,
  },
  warnSub: {
    color: COLORS.textMuted,
  },
  signedInBox: {
    backgroundColor: COLORS.successBg,
    borderColor: COLORS.successBorder,
    borderWidth: 1.5,
    borderRadius: 12,
    padding: 14,
    marginBottom: 14,
  },
  signedInRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  signedInTextWrap: {
    flex: 1,
  },
  signedInLabel: {
    color: COLORS.successText,
    fontWeight: '700',
  },
  signedInName: {
    color: COLORS.text,
    fontWeight: '700',
    marginTop: 2,
  },
  signedInEmail: {
    color: COLORS.textMuted,
    marginTop: 2,
  },
  signOutBtn: {
    borderColor: COLORS.errorBorder,
    borderRadius: 10,
  },
  pillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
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
  input: {
    marginBottom: 12,
  },
  inputOutline: {
    borderRadius: 10,
  },
  passwordRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  passwordInputWrap: {
    flex: 1,
  },
  toggleBtn: {
    minHeight: 50,
    minWidth: 68,
    marginTop: 6,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toggleBtnText: {
    color: COLORS.text,
    fontWeight: '700',
  },
  errorBox: {
    backgroundColor: COLORS.errorBg,
    borderColor: COLORS.errorBorder,
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    marginBottom: 12,
  },
  errorText: {
    color: COLORS.errorText,
    fontWeight: '600',
  },
  signInBtn: {
    borderRadius: 10,
  },
  signInBtnContent: {
    minHeight: 52,
  },
  btnContent: {
    minHeight: 48,
  },
  btnLabel: {
    fontWeight: '700',
    fontSize: 15,
  },
  infoRow: {
    marginBottom: 10,
  },
  infoLabel: {
    color: COLORS.textMuted,
    marginBottom: 2,
  },
  infoValue: {
    color: COLORS.text,
    fontWeight: '600',
  },
  statusClear: {
    color: COLORS.successText,
    fontWeight: '700',
  },
  backupBtn: {
    marginTop: 4,
    borderRadius: 10,
  },
  versionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  dialog: {
    backgroundColor: COLORS.surface,
    borderRadius: 14,
  },
  dialogTitle: {
    color: COLORS.text,
    fontWeight: '700',
  },
  dialogActions: {
    paddingHorizontal: 16,
    paddingBottom: 16,
    gap: 8,
  },
  dialogBtn: {
    minHeight: 44,
  },
});
