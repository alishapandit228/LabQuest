# API reference

All paths below start with `/api/v1`. In native development, interactive OpenAPI is available at `http://localhost:8000/docs`; production disables it. The frontend proxy serves `/api`, not the documentation routes. The generated schema is authoritative for fields and response types. Use `Authorization: Bearer <access_token>` for authenticated endpoints; never put tokens in URLs. Refresh/logout also require cookies and X-CSRF-Token matching the CSRF cookie; a supplied Origin must be allowlisted.

| Area | Endpoints |
| --- | --- |
| Authentication | POST /auth/register, /auth/login, /auth/refresh, /auth/logout; GET /auth/me |
| Recovery | POST /auth/forgot-password, /auth/reset-password |
| Classrooms | GET/POST /classrooms; GET/PATCH/DELETE /classrooms/{id}; POST /classrooms/join; membership endpoints in OpenAPI |
| Invitations | GET/POST /classrooms/{id}/invitations; POST /invitations/accept |
| Weekly assignments | GET/POST /classrooms/{id}/assignments; GET/PATCH/DELETE /assignments/{id}; POST /assignments/{id}/publish, /unpublish |
| Programs | POST /assignments/{id}/programs; PUT/DELETE /assignments/{id}/programs/{program_id}; POST /assignments/{id}/reorder; GET /programs/{id} |
| Lab/attendance | GET/POST /classrooms/{id}/sessions; POST /sessions/{id}/attend, /end; GET /classrooms/{id}/attendance |
| Workspace | GET/PUT /programs/{id}/drafts; POST /programs/{id}/jobs; GET /jobs/{id}; GET /programs/{id}/submissions |
| Progress/review | GET /classrooms/{id}/progress, /report.csv, /integrity, /recent-results; PATCH /jobs/{id}/review |
| Notifications | GET /notifications; POST /notifications/{id}/read |
| Admin | GET/POST /admin/users; PATCH /admin/users/{id}; GET /admin/overview, /admin/classrooms, /admin/audit; GET/PUT /admin/settings |
| Availability | GET /health, /ready; authenticated GET /service-status |

Faculty can mutate only their own classrooms and assignments. Students can read only published material in enrolled classrooms, and only their own drafts/results. Admin account operations require the admin role. References/private tests are faculty-only; student question responses contain only public cases.

## Request examples

Student registration (faculty accounts use POST /admin/users):

```json
{"full_name":"Example Student","email":"student@example.edu","password":"use-a-unique-long-password","role":"student"}
```

Create weekly assignment:

```json
{"week_number":1,"title":"Integer arithmetic","description":"Practice input and output","deadline":"2026-12-01T12:00:00Z"}
```

Add program (reference solutions and tests are replaced through the program update API as well):

```json
{
  "title":"Add two integers",
  "problem_statement":"Read two integers and print their sum.",
  "input_format":"Two space-separated integers",
  "output_format":"Their sum on one line",
  "constraints":"-1000 <= a,b <= 1000",
  "hints":"Parse input before adding.",
  "allowed_languages":["Python"],
  "marks":10,
  "reference_solutions":[{"language":"Python","code":"a,b=map(int,input().split());print(a+b)"}],
  "test_cases":[
    {"input":"2 3","expected_output":"5","visibility":"public","marks":4},
    {"input":"-3 2","expected_output":"-1","visibility":"private","marks":6}
  ]
}
```

Publish uses an empty POST body. Publication requires at least one program, valid reference solutions for every allowed language and positive weighted cases consistent with marks. Drafts remain invisible to students.

Start session:

```json
{"duration_minutes":90,"carry_forward":true}
```

Student draft autosave:

```json
{"language":"Python","code":"print(5)","snapshots":[],"paste_events":[]}
```

Queue a job (202 response contains ID/status; poll GET /jobs/{id}):

```json
{"kind":"submit","language":"Python","code":"a,b=map(int,input().split());print(a+b)","stdin":"","explanation":"Read two integers and add them in constant time."}
```

Use kind=run and stdin for a non-grading execution. Both run and submit require backend-verified attendance in an active session and a permitted language; submit requires a nonempty explanation. At most two queued/running jobs per student are accepted. No caller-supplied grade is accepted.

Faculty review:

```json
{"status":"Reviewed","notes":"Reviewed the solution explanation and snapshots.","alerts_examined":true}
```

Reset completion:

```json
{"token":"token-from-private-email-link","password":"a-new-unique-long-password"}
```

Error responses use appropriate 401/403/404/409/422/429 statuses with safe messages. Missing/inactive Docker execution is an infrastructure error with no score; it does not fabricate a submission success or award zero marks. Inspect OpenAPI for exact schemas and bounds before writing another client.
