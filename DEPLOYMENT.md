# Deploying TraceX with Firebase on Vercel

The frontend Firebase settings in `frontend/src/firebase.js` are public web
configuration. They let the browser use Firebase Authentication, but they do
not give the Vercel backend permission to write Firestore. The backend needs a
Firebase **Admin service-account** credential.

## One-time Firebase setup

1. In the Firebase project `crypto-fraud-investigation`, enable **Email/Password**
   under Authentication → Sign-in method.
2. Create a Firestore database in **Native mode** if one does not already
   exist.
3. Open Project settings → Service accounts → Generate new private key. Keep
   the downloaded JSON file private.

## Vercel environment variables

In the linked Vercel project, open Settings → Environment Variables and add
these variables for **Production** (and Preview too if previews need Firebase):

| Name | Value |
| --- | --- |
| `FIREBASE_SERVICE_ACCOUNT_KEY_BASE64` | Base64 of the entire downloaded Firebase service-account JSON file, encoded as one line. |
| `PUBLIC_APP_URL` | The exact public application origin, for example `https://your-app.vercel.app`. |
| `WEBAUTHN_RP_ID` | The hostname only from that URL, for example `your-app.vercel.app`. |

The backend also accepts raw JSON in `FIREBASE_SERVICE_ACCOUNT_KEY` or the
legacy `FIREBASE_ADMIN_KEY` name. Do not set more than one credential format.
`backend/.env.example` lists the optional three-field alternative for systems
where a base64 value is inconvenient.

In PowerShell, create the recommended value without printing the key:

```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes('C:\path\to\service-account.json')) | Set-Clipboard
```

Paste the clipboard value into Vercel. Never put the JSON file, private key, or
base64 value in Git, frontend code, or a `VITE_*` variable.

## Deploy and verify

The project is already linked to Vercel and uses its Services framework. After
saving the variables, redeploy the current commit from Vercel (or run `vercel
--prod` while signed in). Then verify:

```text
https://your-app.vercel.app/api/health
https://your-app.vercel.app/api/webauthn/firebase-status
```

The health response must report `"firebase": "connected"`. The status route
must report `"firestoreAvailable": true` and `"firebaseAuthAvailable": true`.
It intentionally never returns credentials.

Finally, create a new account or enter the correct password for an existing
account on the signup screen. An existing account is now signed in instead of
being treated as a fatal signup failure, so it can complete Windows Hello
enrollment. Test on the same production URL used in `PUBLIC_APP_URL`; passkeys
are tied to that origin.

## Firebase data and investigator permissions

With Firebase Admin configured, server-side data is persisted in Firestore:

| Collection | Content |
| --- | --- |
| `cases` | Investigation cases |
| `tracked_wallets` | Saved wallet-analysis results |
| `vasps` | Virtual-asset service providers |
| `forensicReports` | Generated forensic reports |
| `webauthn_users` | Passkey public keys and registration sessions |
| `transactions` | Any transaction documents edited through the transaction API |

Firebase Authentication stores account identities separately from Firestore.
Face descriptors intentionally remain only in the user's browser; they are not
sent to Firebase. Passkeys store only public-key credentials in Firestore, not
fingerprint data.

`investigator@gmail.com` is the default server-enforced investigator account.
It is the only account allowed to update or delete VASPs and transactions, and
to delete forensic reports. The API verifies a Firebase ID token on every such
request, so hiding a button in the UI cannot bypass it. Set the optional
server-only `INVESTIGATOR_EMAIL` Vercel variable only if this email must change.
