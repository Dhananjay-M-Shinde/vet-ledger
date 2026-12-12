import { useMigrations } from 'drizzle-orm/expo-sqlite/migrator';
import { Stack } from 'expo-router';
import { Text, View } from 'react-native';
import { PaperProvider } from 'react-native-paper';
import { db } from '../db/client';
import migrations from '../db/migrations/migrations';

export default function RootLayout() {
  const { success, error } = useMigrations(db, migrations);

  if (error) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        <Text>Database migration failed: {error.message}</Text>
      </View>
    );
  }

  if (!success) {
    return null;
  }

  return (
    <PaperProvider>
      <Stack>
        <Stack.Screen name="index" options={{ title: 'Vet Ledger' }} />
      </Stack>
    </PaperProvider>
  );
}
