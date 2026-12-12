import { useRouter } from 'expo-router';
import { OwnerForm } from '../../components/OwnerForm';

export default function NewOwnerScreen() {
  const router = useRouter();

  return (
    <OwnerForm
      mode="create"
      onSaved={(owner) => {
        router.replace({
          pathname: '/owner/[id]',
          params: { id: owner.id },
        });
      }}
    />
  );
}
