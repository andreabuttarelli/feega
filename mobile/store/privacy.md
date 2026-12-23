# App Store Connect: App Privacy and age rating

Read from the code on dev. Nothing here is submitted. "Collected" is Apple's meaning: data leaves the device to us or a third party and is kept longer than the request needs.

Three settings change the answers. Own computer: the phone talks to the person's computer, directly on the network or through the relay, sealed end to end. Feega Cloud: the project runs on our servers, so messages, code and pictures are on them and go to an AI provider. Account: sign-in is optional until Cloud or purchases.

## App Privacy

Tracking: No. No advertising SDK, no IDFA, no data shared with data brokers. No ATT prompt.

| Data type | Collected | Linked | Tracking | Purposes | Where in the code |
|---|---|---|---|---|---|
| Name | Yes | Yes | No | App functionality | Apple sign-in name `src/auth/apple-name.ts`, profile read in `src/account.ts` |
| Email address | Yes | Yes | No | App functionality | `app/login.tsx`, `app/email.tsx`, `src/auth/email.ts`, Apple, Google and GitHub sign-in |
| User ID | Yes | Yes | No | App functionality, Analytics | Supabase user, RevenueCat app user ID is the team ID: `Purchases.logIn(orgId)` in `src/purchases/store.ts` |
| Purchase history | Yes | Yes | No | App functionality, Analytics | RevenueCat, `src/purchases/store.ts`, `billing.tsx` |
| Coarse location | Declared, see doubt 1 | Yes | No | App functionality, Analytics | Country RevenueCat derives from the IP address |
| Other user content (messages, code) | Cloud only | Yes | No | App functionality | `src/transport/relay.ts` to a Cloud machine, `src/start/use-cloud.ts` |
| Photos or videos | Cloud only | Yes | No | App functionality | `src/device/photos.ts`, `src/ui/use-photos.ts` |
| Crash data, performance data, other diagnostic data | No | n/a | n/a | n/a | No crash or analytics SDK in `mobile/package.json` |
| Product interaction, advertising data, search history, browsing history | No | n/a | n/a | n/a | None collected |
| Device ID | No | n/a | n/a | n/a | No IDFA, no push token (see doubt 4) |
| Precise location, contacts, health, financial info | No | n/a | n/a | n/a | Not requested. Card data stays with Apple |

Answer to "Do you or third-party partners use data for tracking": No, for every type.

What each row means in practice:

- Auth: Supabase holds the account. Apple, Google and GitHub give name and email. The session token is in the keychain (`expo-secure-store`).
- Purchases: bought in the app through Apple, validated by RevenueCat, which receives the receipt, the team ID, locale and currency. RevenueCat's own guide says purchase history and user ID must be declared for App functionality and Analytics.
- Messages and pictures, own computer: sealed with X25519 and XChaCha20-Poly1305 on the phone. The relay carries ciphertext. We do not read or store it. Pictures are shrunk to 1600 px, re-encoded and stripped of location (`docs/mobile/PRIVACY.md`). Not collected by us. The agent on the computer may send them to its own model provider, which is the computer's agent, not the app.
- Messages, code and pictures, Feega Cloud: the project, the agent and the chat run on our servers. We hold them, and the agent sends them to an AI provider to answer. Collected, linked, App functionality. Declared in the manifest by PR #4446. The in-app consent sheet (`src/ui/AiConsentSheet.tsx`) names the provider before the first message.
- Support: Report a problem and Help open a mail draft (`src/state/report-problem.ts`). Nothing is sent unless the person writes it.

## Doubts

1. Coarse location. RevenueCat's page says it collects only locale and currency, no location. PR #4363 declared coarse location for the country it derives from the IP address. The manifest says yes. Over-declaring costs nothing and under-declaring can be rejected, so it stays. The owner decides. Our own servers: `src/lib/server/telemetry/usage.ts` stores country, region and city from request headers, but only for the editor telemetry endpoint, which the app never calls.
2. Cloud and the AI provider. The provider and its retention are not visible in the mobile code. The form answer (collected, linked) holds either way. The privacy policy must name the provider. The web policy today says Feega Cloud is not offered and names no provider.
3. Cloud retention. Not read from code: how long messages, code and pictures stay on a Cloud machine after the project is deleted or the account is deleted. The account deletion call (`DELETE /api/v1/me/account`) is in `src/account.ts`. Check it removes Cloud data.
4. Push. `expo-notifications` is in `package.json` and `docs/mobile/PUSH.md` describes a push contract, but no code in `mobile/app` or `mobile/src` registers a token, and `app.json` has no notifications plugin. So no Device ID today. If push ships, add Device ID, App functionality, linked.
5. Photos on the own-computer path. `docs/mobile/PRIVACY.md` says Not collected. It becomes Collected for Cloud only. One App Store answer covers both: the form has no "sometimes", so Collected is the honest answer.
6. Sign-in with Google and GitHub. The email and name come from them. Covered by the Name and Email rows.
7. The relay is Cloudflare, per the web privacy policy. It forwards ciphertext. If it ever logs payloads the own computer rows change to Collected.

## Age rating

Questionnaire as I know it (the 2025 version with 4+, 9+, 13+, 16+ and 18+). Apple changes the wording, so read each question when you answer.

| Question | Answer | Why |
|---|---|---|
| In-app controls: parental controls, age assurance | No | None built |
| Unrestricted web access | Yes | A web view loads whatever page the project serves, and links the agent writes open in the browser (`src/ui/PageFrame.tsx`, `src/ui/Markdown.tsx`) |
| User-generated content | No | Nothing is shared between people in the app |
| Messaging and chat | Yes | The person chats with an AI agent. Apple counts AI chat here. Not between people |
| Advertising | No | None |
| Profanity or crude humor, horror, alcohol or drug references, mature or suggestive themes, sexual content or nudity, graphic violence, realistic violence, cartoon violence, guns, medical or treatment information | None | The app has no content of its own. Agent output is unfiltered and cannot be promised to be clean. Say so if asked |
| Simulated gambling, real gambling, contests, loot boxes | No | None |

Likely outcome: 16+ or higher because of unrestricted web access and AI chat. Doubt: the rating is computed by Apple from these answers, and the 18+ tier may apply to unrestricted web access. Read the result before accepting it. The web terms say 16 or older.

## Manifest check (`mobile/app.json`)

| Item | State |
|---|---|
| Email, Name, User ID, Purchase history, Coarse location | Present, linked, no tracking |
| User ID and Purchase history purposes | App functionality and Analytics, as RevenueCat requires |
| Other user content, Photos or videos | Were missing. Added in PR #4446 |
| Required-reason APIs: UserDefaults CA92.1, FileTimestamp C617.1, SystemBootTime 35F9.1, DiskSpace E174.1 | Present. Reasons are the usual ones for Expo and React Native. Not checked against the compiled binary |
| `NSPrivacyTracking` and tracking domains | Not set, so tracking is false |
| `ITSAppUsesNonExemptEncryption` | false. Doubt: the app uses X25519 and XChaCha20-Poly1305 from `@noble`. Apple treats encryption beyond the OS as needing an answer, and the standard exemption may not cover it. Ask before submitting |
