import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import AuthLayout from "../components/auth/AuthLayout";
import { Field, Button, ActionStatus } from "../components/live/Common";
import { useAction } from "../components/live/hooks";
import { api } from "../api/client";
export default function ResetPassword() {
  const [params] = useSearchParams(),
    action = useAction(),
    [done, setDone] = useState(false);
  return (
    <AuthLayout
      title="Choose a new password"
      description="Recovery links expire after 30 minutes and can be used once."
    >
      {done ? (
        <Link to="/login" className="text-violet-300 underline">
          Password updated. Sign in
        </Link>
      ) : (
        <form
          className="mt-6 space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            action.run(async () => {
              if (data.get("password") !== data.get("confirm"))
                throw new Error("Passwords must match");
              await api("/auth/reset-password", {
                method: "POST",
                body: {
                  token: params.get("token") || "",
                  password: data.get("password"),
                },
                skipRefresh: true,
              });
              setDone(true);
            }, "Password updated");
          }}
        >
          <Field
            name="password"
            label="New password"
            type="password"
            required
            minLength={12}
            maxLength={128}
          />
          <Field
            name="confirm"
            label="Confirm password"
            type="password"
            required
            minLength={12}
          />
          <Button disabled={action.busy}>Reset password</Button>
          <ActionStatus action={action} />
        </form>
      )}
    </AuthLayout>
  );
}
