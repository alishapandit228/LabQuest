import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { api } from "../api/client";
import { Page, Card, Button, ActionStatus } from "../components/live/Common";
import { useAction } from "../components/live/hooks";
export default function AcceptInvitation() {
  const [params] = useSearchParams(),
    action = useAction(),
    navigate = useNavigate();
  return (
    <Page title="Classroom invitation">
      <Card title="Accept your email-bound invitation">
        <p className="text-sm leading-6 text-slate-300">
          Sign in with the invited college email. This single-use invitation
          expires after 48 hours.
        </p>
        <Button
          disabled={action.busy}
          onClick={() =>
            action.run(async () => {
              const result = await api("/invitations/accept", {
                method: "POST",
                body: { token: params.get("token") || "" },
              });
              navigate(`/classrooms/${result.classroom_id}`, { replace: true });
            }, "Invitation accepted")
          }
        >
          Accept classroom invitation
        </Button>
        <ActionStatus action={action} />
        <Link to="/classrooms" className="text-violet-300 underline">
          Back to classrooms
        </Link>
      </Card>
    </Page>
  );
}
