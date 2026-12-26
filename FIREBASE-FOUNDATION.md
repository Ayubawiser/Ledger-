# Firebase foundation

This stage replaces Supabase Auth with Firebase Authentication and Firestore business metadata.

Implemented:
- Firebase email/password sign-up and sign-in.
- Password reset email.
- Persisted Firebase Auth session.
- Firestore owner business profile create/list.
- Firestore rules restricting business profile access to members and owner writes.
- Existing app ID and debug signing key retained.

Not implemented:
- Guest demo isolation.
- Staff account creation/invitations and role enforcement.
- Cloud synchronization of ledger records.
- Live Firebase project/device verification (requires the user's Firebase project configuration).

Do not describe this stage as full multi-user cloud sync. Local ledger storage remains the source of truth.

- Existing Android signing key is restored from a GitHub Actions secret; it is not tracked in the repository.
