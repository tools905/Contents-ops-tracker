# AAFM India Social Content Operations

One operating system for social content planning, production, approval and publishing accountability. The detailed departmental workflow remains grouped under the six familiar headings: Idea → Script → Shoot → Production → Upload → Post-Upload. Performance reporting stays in Zoho Social/Zoho Analytics and is not a tracker section or a manual data-entry task.

The workflow inside those headings is:

- Idea: topic research, HOD input and calendar placement
- Script: drafting, subject-matter validation and financial compliance
- Shoot: shoot brief and recording
- Production: editing/design, Harshit quality control and final approval
- Upload: platform scheduling and publishing (no separate approval)
- Post-Upload: publish confirmation, live-link capture and learning notes. Every platform needs its post link and a "Post is live and looks right" tick before the card can finish

Every stage except Upload needs one approval, from the Accountable person or any Content Approver. A Content Approver never approves a stage they submitted; in Script and Production, neither does the Accountable person. Cards waiting for approval show who asked and who can approve.

The dashboard tracks the 60% Knowledge / 20% Promotional / 20% AAFM India Insider content mix. Financial compliance, brand judgement, final video approval, sensitive comments and crisis communication remain human-controlled.

## RACI and operating cadence

- **RACI matrix** compares all six stages of each item with Responsible, Accountable, Consulted and Informed assignments. It highlights missing assignments. Owners/Admins can edit any stage; Responsible and Accountable assignments are required, and changes are recorded in the item history.
- **Operating cadence** generates weekly/monthly checkpoints in Asia/Kolkata. Owners/Admins can create, edit, pause and reactivate recurrence rules, select an owner and participants, link a pipeline stage, and define a deliverable and reminder lead time (24 hours by default). Owners, participants and administrators can mark occurrences complete.
- The dashboard and calendar surface relevant upcoming checkpoints. The demonstration includes monthly editorial reviews and weekly planning, compliance, shoot, production and publishing checkpoints. These schedules are editable starting points, not confirmed meeting times from the team brief.
- Engagement and lead handling stay in Zoho Social or the team's other systems; they are not duplicated in this tracker.

Demo edits are held in memory and reset on reload. Live persistence, email delivery and scheduled reminder processing require the Supabase setup below; they are not activated just by publishing this code.

## Production

- **Production URL:** https://contents-ops-tracker.vercel.app (Vercel, deployed automatically from `main`).
- The older `aafm-content-ops-tracker.akhil208997.chatgpt.site` build is retired. It predates the archive and access-removal changes but still points at the live database, so the team should not use it.
- Live database: Supabase project "Content Tracker".
- Access is invitation-only. There is no self-service sign-up or request-access form; Owners/Admins invite people from **People & access**.
- Reminder and notification emails are intentionally not used. Reminders and checkpoints appear inside the app (Today, Pipeline, Calendar) only. The `send-notifications` Edge Function is not scheduled and has no email key. Email is used only for invitations and password resets, sent by Supabase Auth.

## Current modes

- Without Supabase environment values, the app opens a fully interactive demonstration workspace with role presets, realistic AAFM India content and department requests. Demonstration changes reset on reload.
- With `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`, it uses invite-only Supabase email/password authentication and the database policies in `supabase/migrations`. Vercel may use the equivalent `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` names.

## Connect a new Supabase project

1. Create a Supabase project and keep public sign-ups disabled; users should be invited or created by an administrator.
2. Link this local folder with the Supabase CLI and apply all migrations in `supabase/migrations` in timestamp order.
3. Add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (or `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`) to the hosting environment, for example Vercel Project Settings → Environment Variables.
4. Invite `aditi@buildablelabs.com` in Supabase Auth. Her profile is automatically activated as the single protected Owner account.
5. Sign in as Aditi. The Owner can invite and activate teammates from **People & access**; Admin invitations remain pending until the Owner assigns access. Only Aditi can change existing roles. Content, stage-level discussion and interdepartment requests are protected with role-aware RLS.
6. Deploy the `invite-user` Edge Function. (`send-notifications` exists for optional reminder emails, but AAFM has chosen not to use email reminders, so it is not scheduled.) Keep all service credentials in Supabase, never in browser code.
7. Configure Supabase Auth custom SMTP with the Resend SMTP credentials for the verified `updates.buildablelabs.com` domain. Disable public sign-ups so only Owner/Admin invitations can create logins.

## Run locally and deploy on Vercel

This is a standard Next.js (App Router) app.

```bash
npm install
npm run dev     # local development
npm run build   # production build
npm run start   # serve the production build
```

To host on Vercel, import the repository, keep the detected **Next.js** framework preset and add the two Supabase environment variables above. After the first deployment, add the Vercel URL to Supabase Auth → URL Configuration (Site URL and Redirect URLs) so login and invitation links work. Never add a service-role key to Vercel.

## Stage discussion and feedback

Every comment records its pipeline stage and type: Update, Feedback or Decision. Replies remain linked to their parent comment, open feedback appears in the assigned team member’s action list, and resolving or reopening feedback creates an audit-history entry. This keeps handoffs simple while preserving who said what, where, and when.

No service-role or secret key belongs in the browser or Site environment. The email function receives Supabase's service-role key only in its server-side Edge Function environment.
