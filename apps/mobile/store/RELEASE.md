# Release Tuis to the stores

Do these steps on the Mac, in `apps/mobile`. The app is already linked to its EAS project.

## Before the first release

1. Install the packages, and log in to Expo:

   ```bash
   npm ci
   npx eas-cli@latest login
   ```

2. Build the app on the Mac, and install it on a phone and on an iPad. The tests run only in a browser, so check these items by hand:
   - Pair the app with your server through the QR code.
   - Allow the reminders, and wait for one.
   - Choose a photo for a recipe.
   - Move the photo of the site plan with two fingers.
   - Hold the app icon, and tap **Quick refuel**. Take a photo of the odometer and of a pump. Check the numbers.
   - Add the **Quick refuel** widget to the home screen, and tap it. On an iPhone, also add it to the Lock Screen. Each one must open the camera of Quick refuel.
   - Turn on flight mode, and save a fill-up. Turn it off, and open the app. The server must have the fill-up.
   - Close the server. The app must show that the server does not answer.

## iOS

3. Build the app. At the first build, EAS asks for your Apple ID. Let EAS make the certificate and the profile. The widget is a second target, `com.lukeboyle.tuis.widgets`. It needs its own profile and the app group `group.com.lukeboyle.tuis`. Let EAS make these too.

   ```bash
   npx eas-cli@latest build -p ios --profile production --local --output tuis.ipa
   ```

4. Send the build to App Store Connect. If the app has no record yet, EAS makes one. Use the SKU `tuis` and the primary language "English (Australia)".

   ```bash
   npx eas-cli@latest submit -p ios --path tuis.ipa
   ```

5. Wait for Apple to process the build. Then install it from TestFlight and test it.

6. In App Store Connect, complete the version page:
   - Copy each field from `store/listing.md`.
   - Add the screenshots from `store/screenshots/ios/` and `store/screenshots/ipad/`.
   - Complete "App Privacy" and the age rating.
   - Copy the notes for the reviewer. They tell App Review how to start the demo.
   - Select the build. Then send the version for review.

## Android

7. Build the app bundle:

   ```bash
   npx eas-cli@latest build -p android --profile production --local --output tuis.aab
   ```

8. In the Google Play Console, make the app. Then complete each item of "Set up your app". `store/listing.md` gives each answer.

9. Upload the first bundle by hand to the internal test. Google Play accepts uploads through the API only after this first upload.

10. Install the app from the internal test, and test it.

11. In "Production", add the countries. Make a release with the same bundle, and send it for review.

The package name is permanent after the first upload.

## Each later release

1. Change `version` in `app.json`. EAS increases the build number.
2. Wait for a green CI run on `master`.
3. Build both apps with the commands in steps 3 and 7.
4. Send both apps to the stores:

   ```bash
   npx eas-cli@latest submit -p ios --path tuis.ipa
   npx eas-cli@latest submit -p android --path tuis.aab
   ```

The Android command needs the key of a service account with access to the Play Console. Save the key as `google-service-account.json` in `apps/mobile`. Git ignores this file. The build goes to the internal test as a draft. Move it to production in the Play Console.

## Screenshots

`store/screenshots/README.md` tells how to make the screenshots again. Make them again when a screen changes.
