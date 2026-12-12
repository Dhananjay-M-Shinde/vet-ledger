import { useMigrations } from 'drizzle-orm/expo-sqlite/migrator';
import { Stack, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Pressable, Text, View } from 'react-native';
import { PaperProvider } from 'react-native-paper';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { RestoreProgressModal } from '../components/RestoreProgressModal';
import { db } from '../db/client';
import migrations from '../db/migrations/migrations';
import { AuthProvider } from '../lib/auth';
import { SyncProvider } from '../lib/syncContext';
import { COLORS, appTheme } from '../lib/theme';

function RootStack() {
  const router = useRouter();

  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: COLORS.primary },
        headerTintColor: '#FFFFFF',
        headerTitleStyle: { fontWeight: '700' },
        contentStyle: { backgroundColor: COLORS.background },
      }}
    >
      <Stack.Screen
        name="index"
        options={{
          title: 'Vet Ledger',
          headerRight: () => (
            <Pressable
              onPress={() => router.push('/settings')}
              style={({ pressed }) => ({
                minHeight: 40,
                paddingHorizontal: 10,
                justifyContent: 'center',
                opacity: pressed ? 0.7 : 1,
              })}
            >
              <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 15 }}>
                Settings
              </Text>
            </Pressable>
          ),
        }}
      />
      <Stack.Screen name="add-visit" options={{ title: 'Add Visit' }} />
      <Stack.Screen name="owners" options={{ title: 'Cow Owners' }} />
      <Stack.Screen name="owner/new" options={{ title: 'Add Owner' }} />
      <Stack.Screen name="owner/edit/[id]" options={{ title: 'Edit Owner' }} />
      <Stack.Screen name="pending" options={{ title: 'Pending Dues' }} />
      <Stack.Screen name="reports" options={{ title: 'Reports' }} />
      <Stack.Screen name="search" options={{ title: 'Search' }} />
      <Stack.Screen name="settings" options={{ title: 'Settings' }} />
      <Stack.Screen name="owner/[id]" options={{ title: 'Owner Profile' }} />
      <Stack.Screen name="visit/[id]" options={{ title: 'Visit Detail' }} />
      <Stack.Screen name="visit/edit/[id]" options={{ title: 'Edit Visit' }} />
    </Stack>
  );
}

export default function RootLayout() {
  const { success, error } = useMigrations(db, migrations);

  if (error) {
    return (
      <View
        style={{
          flex: 1,
          alignItems: 'center',
          justifyContent: 'center',
          padding: 24,
          backgroundColor: COLORS.background,
        }}
      >
        <Text style={{ color: COLORS.errorText, fontSize: 16 }}>
          Database migration failed: {error.message}
        </Text>
      </View>
    );
  }

  if (!success) {
    return null;
  }

  return (
    <SafeAreaProvider>
      <PaperProvider theme={appTheme}>
        <AuthProvider>
          <SyncProvider>
            <StatusBar style="light" />
            <RootStack />
            <RestoreProgressModal />
          </SyncProvider>
        </AuthProvider>
      </PaperProvider>
    </SafeAreaProvider>
  );
}
