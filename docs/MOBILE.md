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
.\gradlew.bat assembleDebug
adb install -r app/build/outputs/apk/debug/app-debug.apk
```

On macOS or Linux use `./gradlew assembleDebug` in the same folder.

## iOS

On macOS with Xcode 26 or newer, run `npx cap open ios` from the repository
root. Open `ios/App/App.xcodeproj` directly if preferred. Let Swift Package
Manager resolve packages. Choose the App scheme and an iOS 15+ simulator
or device. Select a signing team for a physical device, then run the app.

### Preview from Windows

After the workflow reaches the default branch, open GitHub Actions,
choose **iPhone simulator**, then **Run workflow**. A push to a branch
matching `feat/ios-preview-*` also starts a preview. Each run uses a
macOS runner for up to 15 minutes and can consume billable minutes.

Download the **iphone-preview** artifact within seven days. Inspect
`iphone.png` for the game menu, readable controls and safe area spacing.
The process check alone cannot detect an empty WebView.
This workflow uses bundled game files and needs no Apple credentials.
It produces a screenshot only. Installation on a physical iPhone via
TestFlight requires Apple Developer Program membership, a registered
bundle ID matching the project, an App Store Connect app record and
a signed device build.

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
