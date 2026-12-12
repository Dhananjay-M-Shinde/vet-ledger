import { useRouter } from 'expo-router';
import { VisitForm } from '../components/VisitForm';

export default function AddVisitScreen() {
  const router = useRouter();

  return (
    <VisitForm
      onSaved={(_result, ownerName) => {
        router.replace({
          pathname: '/',
          params: {
            savedAt: String(Date.now()),
            ownerName,
          },
        });
      }}
    />
  );
}
