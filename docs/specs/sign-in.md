# Sign-in and who did what

Signing in, and the names on records. Part of the product spec: [summary and index](../spec.md).

## 1.12 Sign-in

A small team shares one Accountable. People sign in with an email and password, through Supabase Auth. There is no sign-up page: people are added in Supabase's dashboard, which is also where their full name is set. Everyone can do everything; there are no roles.

- **R-AUTH-1** Every API route needs a signed-in user, apart from `GET /api/health` and `GET /api/config`. Without one it answers 401 ("not signed in").
- **R-AUTH-2** The server checks each request's token: its signature against Supabase's public key, its expiry and its audience. Anonymous users are refused.
- **R-AUTH-3** The user is taken from the token only. A user named anywhere in the request is ignored.
- **R-AUTH-4** `GET /api/me` gives the signed-in person's name and email. The name is their full name, or the email when they have none.
- **R-AUTH-5** In Postgres every table is locked against Supabase's own web access (row level security with no rules), so the data can only be read through Accountable.
- **R-AUTH-6** The API's own description pages (`/docs`) are off.
- **R-AUTH-7** Signed out, every address shows the sign-in screen. A wrong password, or Supabase being unreachable, is explained there.
- **R-AUTH-8** A person stays signed in after a reload. If the server refuses their token, they are back at the sign-in screen. Signing out clears everything that was loaded.

A removed person keeps access until their token expires, up to an hour.

## 1.13 Who added it

- **R-WHO-1** Each organization, contact, deal and activity records who added it.
- **R-WHO-2** Editing or dragging a record records who last changed it. Who added it stays.
- **R-WHO-3** An activity, including the automatic entry for a stage change, records who made it. Marking a follow-up done records who did.
- **R-WHO-4** Sample records, and records from before there was sign-in, say "Sample data". No real person is credited.
- **R-WHO-5** A person is shown by their full name, or their email without one. A name changed in Supabase shows on their old records too, from their next visit.
- **R-WHO-6** The organization, contact and deal pages show "Added by" and "Last changed by". Every activity shows "Added by", on timelines and in the dashboard's lists. Tables and pipeline cards don't show names.
