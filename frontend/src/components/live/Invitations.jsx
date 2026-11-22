import { useState } from "react";
import { api } from "../../api/client";
import { Card, Field, Button, Feedback, ActionStatus } from "./Common";
import { useResource, useAction } from "./hooks";
export default function Invitations({ classroomId }) {
  const resource = useResource(`/classrooms/${classroomId}/invitations`),
    action = useAction(),
    [link, setLink] = useState("");
  return (
    <Card title="Invite a student by college email">
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          const email = new FormData(e.currentTarget).get("email");
          action.run(async () => {
            const result = await api(`/classrooms/${classroomId}/invitations`, {
              method: "POST",
              body: { email },
            });
            setLink(result.invitation_url);
            resource.reload();
          }, "Invitation created. Email is attempted only when SMTP is configured; otherwise share the private link with the invited student.");
        }}
      >
        <Field
          name="email"
          label="Invited college email"
          type="email"
          required
        />
        <Button disabled={action.busy}>Create 48-hour invitation</Button>
        <ActionStatus action={action} />
      </form>
      {link && (
        <Field
          name="invitation-link"
          label="Private invitation link · Only the invited account can accept"
          readOnly
          value={link}
        />
      )}
      <Feedback {...resource} />
      {resource.data?.map((invitation) => (
        <p key={invitation.id} className="text-sm">
          {invitation.email} · {invitation.status} · Expires{" "}
          {new Date(invitation.expires_at).toLocaleString()}
        </p>
      ))}
    </Card>
  );
}
