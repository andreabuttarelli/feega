# Release build for the iPhone

## Public values

The app reads these at bundling time. They are public client values, never secrets, and never committed.

| Variable | Where it comes from |
|---|---|
| `EXPO_PUBLIC_SUPABASE_URL` | Supabase project, API settings |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | Supabase project, API settings (the anon key) |
| `EXPO_PUBLIC_REVENUECAT_IOS_KEY` | RevenueCat project "Feega", iOS app, public SDK key (`appl_`) |

Put them in `mobile/.env.local` (ignored by git). `EXPO_PUBLIC_API_URL` is optional and defaults to `https://oh.feega.app`.

A Release bundle (`expo export:embed --dev false`) fails with the name of the missing variable. The dev server, development bundles and the web export keep their fallbacks.

## Command

```bash
cd mobile
npm ci
npx expo prebuild --platform ios --clean
BUILD_NUMBER="$(node scripts/build-number.mjs)"
test -n "$BUILD_NUMBER" || { echo "empty build number"; exit 1; }
/usr/libexec/PlistBuddy -c "Set :CFBundleVersion $BUILD_NUMBER" ios/Feega/Info.plist
cd ios
xcodebuild -workspace Feega.xcworkspace -scheme Feega -configuration Release \
  -destination generic/platform=iOS -archivePath <out>.xcarchive -derivedDataPath <dd> \
  -allowProvisioningUpdates -allowProvisioningDeviceRegistration \
  DEVELOPMENT_TEAM=MYXSR852F6 CODE_SIGN_STYLE=Automatic archive
```

Check the bundle after archiving: `Products/Applications/Feega.app/main.jsbundle` holds the Supabase host and `https://oh.feega.app`.
