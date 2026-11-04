# Local First Release

Status: implementation and development verification only. Not uploaded or submitted.
Repository: `/Users/litao/Developer/wandernote-watch`
Branch: `feature/watch-companion-v1-integration`

## Agreed Scope

- Free, no account or login, no plan-based trip or checklist count limit.
- Trips, daily notes, checklists, profile preferences and selected media stay in local app storage.
- User-controlled local archive export/import is now implemented; archives are unencrypted, media is capped at 48 MiB, and there is no cloud sync.
- No ads, ad SDKs, subscriptions, purchases or paywalls.
- Existing local draft, planning and packing templates remain. Online AI is not called and the interface no longer promises AI output.
- Weather and maps still use network services. Place lookup/geocoding use the device's system service (Apple on iOS), not the public Nominatim endpoint. Typed input filters the local destination list; a system lookup only starts when the user submits a place query. Custom destinations remain available when lookup fails. Local-only records do not mean all network features work offline.
- Watch Companion supports travel snapshots and daily outdoor information only. WatchConnectivity remains device-to-device, not backend sync.
- Ads and account/cloud backup are not implemented or promised. The archive is a manual file transfer, not cloud sync or an encrypted backup service.

## Data Preservation

The existing `@wandernote_trips` and `@wandernote_memos` keys are reused. Removing the login gate does not clear data or sign out/delete historical accounts. Former Supabase/auth/sync/Claude files remain in the repository but are unreachable from the application import graph.

Historical cloud records are NOT automatically downloaded, migrated or deleted. A user with cloud-only history would need a separately reviewed migration process before switching. Do not delete the old backend or remote records as part of this release.

Collection writes are serialized. Read errors show a retry screen instead of replacing stored records with an empty list. Failed saves display a warning and retry action; changes are not guaranteed durable until a save succeeds.

New selected photos and videos are copied from picker cache into the app's Documents directory. Existing readable local media is preserved there on startup; old iOS sandbox paths are rebased when possible. Missing files cannot be recovered, and legacy remote references are retained rather than silently dropped. Users can export a versioned archive containing trips, daily records, lists, profile name/avatar and referenced media. Import previews counts and replaces the current local records after confirmation; merge is not supported. The archive is plain, unencrypted JSON with per-media size and MD5 integrity checks, limited to 48 MiB of media and 80 MiB total. Users must save it somewhere private. This manual archive does not migrate historical cloud-only data. OS-level device backup remains outside the app's control.

`expo-file-system` 19.0.22 was already bundled through Expo and included in Pods. It is now an explicit dependency at the same version; no new third-party SDK was introduced. `pod install --no-repo-update` updated only its local source path in `Podfile.lock`.

## User Notice

First entry after onboarding displays a one-time notice, also permanently visible in Profile:

> Travel records stay on this device. Use Local Archive to transfer a copy manually; there is no cloud sync. The archive is not encrypted, so keep the exported file somewhere private.

The seven supported locales include the notice, storage error states, local template labels and corrected onboarding copy. Unused historical auth/paywall translations remain; no reachable UI references the paywall keys.

Local diary, summary, social, itinerary-outline and generated packing templates follow the selected UI language in all seven locales. The older preset packing catalog still uses its existing Chinese/English datasets. These are templates, not AI composition or destination-specific recommendations.

## Hardening Verification, 2026-10-28

- Removed Photo Filters completely: profile entry, navigation route, screen, obsolete translations, old `App.js.bak`, and the app's add-to-photo-library usage description. Existing travel photos are not removed by this feature deletion.
- Trip detail/day/checklist/expense routes are now shared across tab roots. Changing tabs resets the detail stack to the selected root.
- Native geocoder requests are serialized, shared for duplicate queries, cached in memory, and bounded to a five-second UI wait. No public Nominatim endpoint remains in runtime source. Search failure still permits a custom destination.
- Expense validation rejects values that round to zero, non-decimal input, unsafe amounts, invalid categories and invalid calendar dates. The editor scrolls with the keyboard/date picker, stays open on save failure, and retries the same record ID rather than duplicating it.
- Trip media is only reclaimed after records are successfully saved, with shared references, pending edits and the profile avatar retained. Data reset clears in-memory records before retryable media cleanup; retries only target the original file list, not new media.
- `npm run test:local`: 33/33 passed, including direct tests of the production persistence, expense-save and clear-data handlers, plus late background writes during a reset. These handler tests do not render native UI or substitute for tap-through verification.
- `npm run check` and `git diff --check`: passed. `npm run check:watch`: all four test suites passed, static audit 0 blockers and the intentionally disabled YearReport warning.
- `npx expo export --platform ios --output-dir /tmp/wandernote-hardening-export`: passed.
- Full `WanderNote` Debug iOS Simulator workspace build succeeded with its embedded Watch app at `/tmp/wandernote-hardening-build`. No dependency upgrades, signing changes or version/build-number changes were made.
- Installed over the existing iPhone 17 Pro simulator app without uninstalling; process launched successfully and the actual onboarding screen rendered. Evidence: `/tmp/wandernote-hardening-launch.png`. No temporary preview bypass or injected save callback was used.
- The local Xcode installation has no Simulator GUI app, and the computer-use inventory exposes no simulator UI surface. Thus normal tap-through navigation, keyboard layout and system-dialog verification were not completed in this pass. The screenshot is development evidence, not an App Store screenshot.
- Paired physical iPhone/Watch testing, a Release/archive built from the final revision, hosted privacy-page publication and App Store Connect checks remain release gates. This pass does not claim the app has been uploaded or submitted.

## Verification, 2026-10-14

- `npm run test:local`: 13 tests passed. Includes legacy data, empty offline install, 100 trips/lists, ordered writes, disk-full retry, corrupt data, linked packing deletion, media copying/rebasing, local draft modes, runtime import audit and localization keys.
- `npm run check`: passed.
- `npm run check:watch`: snapshot, glance, parking and sun tests passed; audit reports zero blockers and the existing hidden yearly report warning.
- `npx expo export --platform ios --output-dir /tmp/wandernote-local-export`: passed.
- Debug iPhone simulator scheme, physical iPhone destination scheme and standalone Watch simulator target: compiled successfully.
- iPhone 17 Pro simulator, iOS 26.5: replacing the development app without deleting its data opens the local home screen, not login. Existing 3 trips / 7 photos remain. Local-data warning is visible. Evidence: `/tmp/wandernote-local-qa/first-launch-ready.png`.
- Initial workspace build with a globally forced `-sdk iphonesimulator` failed because it forced the Watch dependency to the iPhone SDK. Selecting the iPhone simulator destination without the global SDK override builds both targets successfully. No source change was needed.
- Physical-device verification of this local edition and Watch sensor data are NOT claimed by these compile/unit/startup checks.

## Follow-up, 2026-10-30

- Removed dormant Supabase login/sync/AI proxy, purchase, and account-deletion source from this repository, along with the unused Supabase client dependency and linked project metadata. No remote Supabase project, data, credentials, or deployment was changed.
- Opened the existing Year in Travel screen after localizing its visible copy across all seven supported languages and hardening incomplete legacy records. The screen remains unverified by tap-through UI testing.
- `npm run test:local`: 39/39 passed, including guards against bringing backend modules into the runtime graph and checks for every annual-report translation.
- `npm run check`, `npm run check:watch`, and `git diff --check`: passed; static audit reports 0 blockers and 0 warnings.
- iOS bundle export passed. No simulator UI or physical-device interaction was performed in this follow-up.

## Simulator Acceptance, 2026-10-31

- `WanderNote.xcworkspace` Debug build for iPhone 17 Pro / iOS Simulator 26.5 succeeded with the embedded Watch app. After starting Metro, the installed app launched and rendered the latest onboarding page; screenshot: `/tmp/wandernote-qa-final.png`.
- Simulator.app GUI is absent from this Xcode installation and CUA cannot access a simulator surface. Photo gallery, CSV share sheet, Files archive import/export, and Year in Travel taps remain unverified.
- The simulator app data container changed during install and its previous simulator-only directory is no longer present. No physical iPhone or Watch was installed, reset, or otherwise operated.
- Expo reported compatibility recommendations for three already-installed package versions. They were not upgraded. This was a Debug simulator build only; no Archive, TestFlight, upload, or store submission was made.

## Before Any Store Submission

- Review and approve this local-only product scope and confirm how any historical cloud-only users will be handled.
- Install the local edition on the real iPhone without uninstalling the previous app; verify existing records/media, create/edit/delete in airplane mode, cold start, packing templates and Watch pairing. Check low-storage save errors where possible.
- Manually check onboarding, all tabs, storage notice, archive share/import flow and draft result visibility on supported device sizes. No login, online-AI, cloud-sync, encrypted-backup, paid-plan or ad promises in screenshots or metadata.
- Publish the updated `privacy-policy.html` to the actual hosted policy URL and verify it. Pushing this feature branch does not publish the GitHub Pages policy automatically.
- Review App Store privacy declarations for this edition and its remaining network/Health/location services. Do not automatically claim no data collection without reviewing provider behavior.
- Current App Store release materials target Expo/Xcode `1.1.2 (12)` across the iPhone and Watch targets. See `app-store-1.1.2-release-pack.md`; a fresh archive is still required after the latest source changes.
- No version, build number, bundle ID or signing team was changed here. No EAS, TestFlight, App Store archive, upload or submission was performed.

## Review Notes Draft

WanderNote is a free, account-free app in this edition. Travel records and selected media are stored locally. Users may export an unencrypted local archive for manual transfer; it is not cloud-synced, and import replaces rather than merges data. There are no subscriptions, In-App Purchases, external purchase mechanisms or advertisements. Travel drafts and packing lists use local templates, not an online AI service. Weather, city search and maps require their existing external services. Optional Apple Watch functions require a paired Watch and the relevant permissions.
