# Night Meadow mobile builds

Both apps use Capacitor 8 and the identifier `com.sholomka.nightmeadow`.
Use Node.js 22 or newer. From the repository root run

```sh
npm ci
npm run mobile:sync
```

Repeat `npm run mobile:sync` after web or plugin changes. It builds `dist/`
and runs `cap sync` for both platforms. Keep the native projects in Git.
Their local ignore files exclude the copied web bundles and runtime config.

## Android

Use JDK 21, Android SDK Platform 36, Build Tools 35.0.0 and platform-tools.
Set `JAVA_HOME` and `ANDROID_HOME` to the corresponding installations.
The project uses Android Gradle Plugin 8.13.0 and Gradle wrapper 8.14.3.
It targets API 36 and supports API 24 and later.

Open with `npx cap open android` or build a debug APK from PowerShell.

```powershell
cd android
.\gradlew.bat :app:assembleDebug
adb install -r app/build/outputs/apk/debug/app-debug.apk
```

On macOS or Linux use `./gradlew :app:assembleDebug` in the same folder.

## iOS

On macOS with Xcode 26 or newer, run `npx cap open ios` from the repository
root. Open `ios/App/App.xcodeproj` directly if preferred. Let Swift Package
Manager resolve packages. Choose the App scheme and an iOS 15+ simulator
or device. Select a signing team for a physical device, then run the app.

The standalone iOS archive includes App/App.xcodeproj, CapApp-SPM and the synced
App/public resources. Extract it first, open App/App.xcodeproj and allow Xcode to
resolve the Swift package. The project is unsigned. For distribution, select
the personal development team for the game, confirm the bundle identifier and
set a new build number before archiving for TestFlight.

## Manual check

Check the wizard icon on the home screen. Launch offline, start a run,
move using touch, pause and resume, then background and reopen the app.

## Regenerate icons and launch images

From the repository root in PowerShell, stage the source in the ignored
Android build directory and run the asset tool independently of sync.

```powershell
New-Item -ItemType Directory -Force android/build/assets
Copy-Item public/icon-512.png android/build/assets/logo.png
npx @capacitor/assets@4.0.0 generate --assetPath android/build/assets --android --ios --iconBackgroundColor '#101824' --splashBackgroundColor '#101824'
```
