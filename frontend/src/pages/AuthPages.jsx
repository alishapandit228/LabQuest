import AuthLayout from '../components/auth/AuthLayout'
import AuthForm from '../components/auth/AuthForm'

export function LoginPage() {
  return <AuthLayout title="Welcome back" description="Your learning workspace is waiting. Sign in using your LabQuest account."><AuthForm mode="login" /></AuthLayout>
}

export function RegisterPage() {
  return <AuthLayout title="Begin your LabQuest journey" description="Create a student account to get started."><AuthForm mode="register" /></AuthLayout>
}

export function ForgotPasswordPage() {
  return <AuthLayout title="Forgot your password?" description="Preview the reset-request form using your college email."><AuthForm mode="reset" /></AuthLayout>
}
