# Mobile fork decisions

This file records mobile behavior that intentionally differs from upstream. Update it when a fork
constraint changes. During a rebase, preserve the intent below, not necessarily the current
implementation. If upstream ships an equivalent feature, prefer upstream and remove the fork code.

## Rebase policy

- Keep the fork diff as small as possible.
- Take upstream implementations when they cover the same requirement.
- Do not restore a dropped customization just because an old commit conflicts.
- Keep fork bundle IDs, signing, EAS ownership, and public T3 Connect configuration intact.
- Verify both existing-thread and new-task composers when changing shared composer behavior.

## Temporary fix for thread scrolling

On iOS, swiping to the end could briefly reveal the last row before it bounced back behind the
composer. During mount or reattachment, the native editor can already occupy space while its
animated height is still zero. The fork keeps the full measured overlay in that case and reserves
at least the collapsed height for a visible standard composer. To reproduce the race in a simulator,
hold the animated row height at zero while the native editor is visible.

On rebase, test upstream alone even if the patch applies cleanly. Reopen a long thread while a
reply is streaming, scroll to the end and release. Repeat after sending a multiline message and
dismissing the keyboard. The last row and its actions should stay fully visible above the composer
after scrolling settles. If upstream keeps the row reachable through that layout change, drop
both guards and this note, even if upstream solves it elsewhere.

## App identity and hosted services

| Setting            | Fork decision                          |
| ------------------ | -------------------------------------- |
| Expo owner         | `samjandris`                           |
| EAS project        | `2dad1739-3d64-4f1a-b209-eb37c106b598` |
| Apple team         | `582X6VKHT4`                           |
| Development bundle | `com.samjandris.t3code.dev`            |
| Preview bundle     | `com.samjandris.t3code.preview`        |
| Production bundle  | `com.samjandris.t3code`                |

T3 Connect uses public Clerk and relay configuration. Cloud builds read it from EAS. Local and
tailnet builds must pull the matching EAS environment into the ignored root `.env.local`; do not
replace it with `.env.example` or commit its values.

Mobile passkeys remain disabled. The production Clerk relying-party domain is not configured for
the fork bundle IDs. Changing only the Apple team or copying upstream entitlements does not make the
relying-party association valid. Enable passkeys only after Clerk and the associated-domain files
explicitly authorize the fork identifiers.

The hosted `app.t3.codes` association files authorize upstream app IDs only. HTTPS thread links open
in a browser until those files authorize the fork's iOS and Android IDs.

Live Activities can start locally with the fork's widget and entitlements. Remote start and update
pushes are a separate APNs path. They require an APNs provider key from Apple team `582X6VKHT4` and
the fork's app topic. An upstream-team key cannot update a Live Activity signed by the fork team,
even if its value is copied into the fork's service configuration.

An opt-in [private push helper](../operations/mobile-activity-bridge.md) can send updates and notification alerts with
Sam's key while retaining upstream T3 Connect and Clerk. It discovers the account's environments
and combines read-only subscriptions, receiving device and activity tokens through Tailscale. It reuses
upstream notification policy and payloads, observes all threads before the card's display limit, and
seeds reconnect snapshots without replaying alerts. Helper-enabled builds disable both upstream push
types to avoid duplicate delivery. Each environment
needs its own read-only pairing until upstream deploys OAuth support for the relay token exchange,
as proposed in [PR #7483](https://github.com/pingdotgg/t3code/pull/7483). Prefer the upstream
account activity feed once it also exposes all thread transitions; its current five-row aggregate
cannot replace notifications for hidden threads. Then remove our per-environment subscriptions.
Keep this transport separate from upstream connection/authentication logic. Remove the helper entirely if upstream supports the
fork's signing identity. The helper requires V2 servers and reports each
connected environment's protocol in its health response.

Paid-team local builds pin `ios.appleTeamId` so the app, widget, share extension, App Group, and push
entitlements use one team. The Personal Team mode is only a reduced-capability fallback. It strips
the widget, share extension, push, App Group, and native Apple sign-in capabilities rather than
pretending they can be signed.

## Widget runtime

Use the Expo Widgets version pinned by upstream, which includes the missing React helpers fixed by
[Expo PR #50834](https://github.com/expo/expo/pull/50834). Do not restore the fork's `React.memo`
backport or add the full React runtime to the extension.

For widget runtime changes, verify the embedded bundle in bare JavaScriptCore and the compact
Island and lock-screen card on a physical iPhone after leaving the app, including activity updates.

## Image attachments

Keep upstream's bounded native photo conversion in `composerImages.ts`. Do not restore the old
picker `base64: true` option or fork compression stages; full-resolution camera exports stalled
the composer before those stages could run.

Use upstream's file-backed image storage for new drafts and keep the readers for older inline
drafts. Keep the existing fingerprint storage-baseline salt so updates are delivered only to
compatible builds. Files and videos still use owned files, and the shared 10 MB image limit still
applies.

## Video attachments

Oversized videos use native compression before file-backed persistence, including Photos, Files,
and incoming shares. Keep originals untouched and keep temporary encoder output out of draft state.
Show compressing videos as attachment tiles in existing-thread, new-task, and question composers.
For videos requiring compression, the tile uses 0 to 50% for compression and 50 to 100% for upload;
other attachments keep upstream upload progress. Removing a compressing tile cancels it.
Disable submission for the affected draft during compression, including keyboard submission. Do not restore a separate
compression status row, modal, or full-window overlay.
The compressor is a native dependency, so this change needs a new binary, not an OTA-only update.

Compression starts from a duration-based file-size budget. On every attempt, including the first,
choose the largest resolution supported by the bitrate, source frame rate, and a codec-specific
quality floor. A long 4K clip can start at 1080p rather than starving its original resolution of bits.
The floor is a heuristic, not a content-aware quality measurement. Native metadata supplies the
codec and frame rate; missing or invalid frame rates use 30 fps. Retries halve bitrate and reconsider
resolution, with five attempts at most. Every attempt reads the original. Reserve space for audio
and container overhead and validate the actual output size; encoder bitrate is only a target.
Metadata failures use a bounded fixed-quality ladder. Keep progress increasing across retries.

The version-pinned `react-native-compressor@2.0.3` patch selects HEVC for manual iOS compression when
AVFoundation advertises a compatible HEVC export preset, otherwise H.264. Do not apply an H.264
profile setting to HEVC. It also preserves source frame rate in the video composition instead of
silently falling back to 30 fps when codec frame-rate keys are absent. Keep those unsupported H.264
keys absent. Android retains H.264 encoding and reports its track frame rate for quality budgeting.
T3 stores the MP4 without a codec restriction, but other clients still need HEVC playback support.
Prefer equivalent upstream codec selection and frame-rate handling. Remove this patch and its
lockfile/workspace entries together once upstream covers them. Verify video decoding, retained
audio, source frame rate, and playback against the replacement binary.

## Voice dictation

Use upstream's global voice-input provider, composer UI, waveform, draft edits, recording lifecycle,
and on-device transcribers. The fork adds ChatGPT to upstream's Settings > Voice destination choices,
alongside This device and paired environments. Keep environment consent and unavailable-host behavior
unchanged; choosing ChatGPT must not fall back to another destination.

- Authentication uses Codex's ChatGPT device-code flow. The UI intentionally has two steps: copy
  the one-time code, then open ChatGPT. Tokens are stored with Expo SecureStore and refreshed before
  expiry.
- Preserve existing ChatGPT sign-ins only when no destination has been saved or revoked. Once a
  destination is chosen, sign-in alone must not override it. ChatGPT account management is reached
  from Voice; keep the old settings/dictation URL working.
- Audio is recorded on the phone and uploaded directly to ChatGPT's private
  `chatgpt.com/backend-api/transcribe` endpoint. There is no fork relay or T3 server in this path.
- Cleanup calls the private Codex responses endpoint with `gpt-6-luna`, low reasoning, no tools,
  and at most 2,000 characters of draft text captured when recording starts. Cleanup may correct
  transcription and formatting but must not answer the user or add content.
- A cleanup failure falls back to the raw transcript. Authentication and transcription failures
  remain visible errors.
- Keep upstream's five-minute recording limit. There is no fork-specific 30-second cap.
- The private ChatGPT endpoints are unsupported and can change without notice. Settings omits
  the service disclaimer footer and the duplicate title below the microphone by fork preference.
  Do not describe this as a stable public OpenAI API.

Do not restore the fork's old `DictationBar`, recorder hook, composer layout, or native input-lock
patches. Upstream now owns those behaviors. The fork selects ChatGPT only for its saved destination
and uses the controller's post-processing hook with its captured draft. Raw audio bypasses both
transcription and cleanup. Keep upstream's global session so navigation cannot switch the draft.

## Build and install behavior

Tailnet installs are standalone Release builds, not EAS builds and not development clients. Use the
`preview` variant, the fingerprint runtime policy, a fresh DerivedData directory, and the installed
`ios-builder` skill. The app must contain `main.jsbundle`, pass strict code-signature and
provisioning checks, include the target device, and run without Metro.

Before a tailnet build, pull the EAS preview environment as described in
[`apps/mobile/README.md`](../../apps/mobile/README.md). This keeps Clerk, OAuth, hosted app, and relay
configuration identical to EAS builds without reusing a stale hand-maintained credential file.

Release workflows use the fork's EAS project and repository credentials. Upstream workflow changes
should be adopted where possible, but must not switch ownership, bundle IDs, signing team, or hosted
configuration back to upstream values.

## Deliberately dropped changes

- Use the upstream mobile model picker. The fork's old model-property customization was removed.
- Use upstream branding and assets. The temporary mobile brand simplification was reverted.
- Do not spoof upstream bundle IDs, Apple team membership, APNs topics, or associated domains.
- Do not add `feature/tool-summarization` to `dev` unless that exclusion is explicitly reversed.

## Conflict map

| Area                       | Primary paths                                                                         | Intent to preserve                                                             |
| -------------------------- | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| App identity and signing   | `apps/mobile/app.config.ts`, `apps/mobile/eas.json`, mobile config plugins            | Fork IDs, team, owner, capabilities, public hosted config                      |
| Thread scrolling           | `apps/mobile/src/features/threads/ThreadDetailScreen.tsx`                             | [Retire the temporary fix](#temporary-fix-for-thread-scrolling) when covered   |
| Attachments                | `apps/mobile/src/lib/composerImages.ts` and its callers                               | Compatible conversion and bounded on-device compression                        |
| Dictation auth and service | `apps/mobile/src/features/dictation/`                                                 | Device-code auth, secure token storage, direct transcription, cleanup fallback |
| Dictation integration      | `apps/mobile/src/features/voice-input/VoiceInputProvider.tsx`, `voiceInputSession.ts` | Select ChatGPT through upstream Voice settings; preserve saved choices         |
| Dictation UI and lifecycle | Upstream voice-input and composer files                                               | Take upstream; do not recreate the removed fork implementation                 |
| Tailnet builds             | `apps/mobile/README.md`, `ios-builder` skill                                          | EAS-matched config, Release bundle, no Metro                                   |

After resolving a conflict, run the mobile TypeScript check, focused tests for the changed area,
native static checks when native editor code changed, and one real-device or simulator pass for any
composer behavior change.
