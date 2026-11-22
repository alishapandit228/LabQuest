import { useState } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { api, authApi } from "../../api/client";
import { usePreviewRole } from "../../context/PreviewContext";
import FormField from "./FormField";

export default function AuthForm({ mode }) {
  const register = mode === "register";
  const reset = mode === "reset";
  const navigate = useNavigate();
  const location = useLocation();
  const { login } = usePreviewRole();
  const [errors, setErrors] = useState({});
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const values = new FormData(form);
    const email = String(values.get("email") || "").trim();
    const password = String(values.get("password") || "");
    const next = {};
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      next.email = "Enter a valid email address.";
    if (!reset && !password) next.password = "Enter your password.";
    if (register) {
      if (!String(values.get("fullName") || "").trim())
        next.fullName = "Enter your full name.";
      if (password.length < 12 || password.length > 128)
        next.password = "Use a password of 12–128 characters.";
      if (values.get("confirmPassword") !== password)
        next.confirmPassword = "Passwords must match.";
    }
    setErrors(next);
    if (Object.keys(next).length) {
      setNotice("Please correct the highlighted fields.");
      form.elements.namedItem(Object.keys(next)[0])?.focus();
      return;
    }
    setPending(true);
    setNotice("");
    try {
      if (reset) {
        const result = await api("/auth/forgot-password", {
          method: "POST",
          body: { email },
          skipRefresh: true,
        });
        setNotice(result.detail);
      } else if (register) {
        await authApi.register({
          full_name: String(values.get("fullName")).trim(),
          email,
          password,
          role: "student",
        });
        navigate("/login", {
          replace: true,
          state: { notice: "Account created. Sign in to continue." },
        });
      } else {
        await login(email, password);
        navigate(
          location.state?.from?.startsWith("/") &&
            !location.state.from.startsWith("//")
            ? location.state.from
            : "/dashboard",
          { replace: true },
        );
      }
    } catch (error) {
      setNotice(error.message || "Something went wrong. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form
      noValidate
      onSubmit={handleSubmit}
      aria-describedby="backend-notice"
      className="space-y-5"
    >
      {register && (
        <FormField
          id="fullName"
          label="Full name"
          autoComplete="name"
          maxLength={120}
          error={errors.fullName}
        />
      )}
      <FormField
        id="email"
        label="Email"
        type="email"
        autoComplete="email"
        spellCheck={false}
        error={errors.email}
      />
      {!reset && (
        <FormField
          id="password"
          label="Password"
          type="password"
          autoComplete={register ? "new-password" : "current-password"}
          error={errors.password}
          hint={register ? "Use 12–128 characters." : undefined}
        />
      )}
      {register && (
        <>
          <FormField
            id="confirmPassword"
            label="Confirm password"
            type="password"
            autoComplete="new-password"
            error={errors.confirmPassword}
          />
        </>
      )}
      {reset && (
        <p className="rounded-lg border border-white/10 bg-card p-4 text-sm text-slate-300">
          If your account is eligible and SMTP is configured, you will receive a
          recovery link. No account existence information is disclosed.
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="w-full rounded-lg bg-primary px-4 py-3 text-sm font-semibold text-white disabled:opacity-50"
      >
        {pending
          ? "Please wait…"
          : reset
            ? "Request recovery instructions"
            : register
              ? "Create account"
              : "Sign in"}
      </button>
      <p
        id="backend-notice"
        role="status"
        aria-live="polite"
        className="text-sm leading-6 text-violet-200"
      >
        {notice}
      </p>
      <p className="text-center text-sm text-slate-400">
        {register || reset ? (
          <Link to="/login" className="text-violet-300 underline">
            Back to login
          </Link>
        ) : (
          <>
            New to LabQuest?{" "}
            <Link to="/register" className="text-violet-300 underline">
              Register
            </Link>
          </>
        )}
      </p>
    </form>
  );
}
