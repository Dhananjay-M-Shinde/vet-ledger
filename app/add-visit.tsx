import { useLocalSearchParams, useRouter } from 'expo-router';
import { VisitForm } from '../components/VisitForm';

export default function AddVisitScreen() {
  const router = useRouter();
  const { ownerName, mobile, village } = useLocalSearchParams<{
    ownerName?: string;
    mobile?: string;
    village?: string;
  }>();

  return (
    <VisitForm
      initialValues={{
        ownerName: ownerName ?? '',
        mobile: mobile ?? '',
        village: village ?? '',
      }}
      onSaved={(_result, savedOwnerName) => {
        router.replace({
          pathname: '/',
          params: {
            savedAt: String(Date.now()),
            ownerName: savedOwnerName,
          },
        });
      }}
    />
  );
}
