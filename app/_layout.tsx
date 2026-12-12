import { useMigrations } from 'drizzle-orm/expo-sqlite/migrator';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Text, View } from 'react-native';
import { PaperProvider } from 'react-native-paper';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { db } from '../db/client';
import migrations from '../db/migrations/migrations';
import { COLORS, appTheme } from '../lib/theme';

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
        <StatusBar style="light" />
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: COLORS.primary },
            headerTintColor: '#FFFFFF',
            headerTitleStyle: { fontWeight: '700' },
            contentStyle: { backgroundColor: COLORS.background },
          }}
        >
          <Stack.Screen name="index" options={{ title: 'Vet Ledger' }} />
          <Stack.Screen name="add-visit" options={{ title: 'Add Visit' }} />
          <Stack.Screen name="pending" options={{ title: 'Pending Dues' }} />
          <Stack.Screen name="reports" options={{ title: 'Reports' }} />
          <Stack.Screen name="search" options={{ title: 'Search' }} />
          <Stack.Screen name="owner/[id]" options={{ title: 'Owner Ledger' }} />
          <Stack.Screen name="visit/[id]" options={{ title: 'Visit Detail' }} />
          <Stack.Screen name="visit/edit/[id]" options={{ title: 'Edit Visit' }} />
        </Stack>
      </PaperProvider>
    </SafeAreaProvider>
  );
}
