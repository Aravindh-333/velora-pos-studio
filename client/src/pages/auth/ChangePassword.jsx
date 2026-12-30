import AuthLayout from './AuthLayout.jsx';
import PasswordForm from './PasswordForm.jsx';

export default function ChangePassword({ onDone }) {
  return (
    <AuthLayout title="Set your own password" subtitle="You signed in with a temporary one">
      <PasswordForm onDone={onDone} />
    </AuthLayout>
  );
}
