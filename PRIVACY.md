# Privacy policy of the Tuis app

Last change: 1 January 2027.

This policy covers the Tuis app for iOS, Android and the web. Luke Boyle publishes the app.

## Summary

The app sends the records of your household only to the Tuis server that you choose. You, or a person that you know, run that server. We do not run it, and we cannot see the data on it.

We collect no data. The app has no advertisements and no tracking.

On Android, one part of the app comes from Google and sends technical data to Google. See "Google ML Kit" below.

If your server has film data, the app loads film pictures from TMDB. See "Film pictures" below.

## Data on your device

The app keeps these items on your device:

- the address of your Tuis server
- the access token of the device, in the secure storage of iOS or Android
- the name of the person who uses the device
- the settings of the app and the reminders
- the names and the odometers of your vehicles
- each fill-up and its photos, until your server has them

To remove the token and the server address, open **Settings** and tap **Disconnect**.

## Data on your Tuis server

The app shows and changes the records of your household. Examples are chores, meals, recipes, contacts, vehicles and expenses. The records are on your Tuis server. The person who runs the server controls them, and can copy or delete them.

That person can connect the server to other services, such as Google Calendar, TMDB for film data, or an error tracker. The server then sends data to those services. The privacy policy of each service applies.

## Contacts

Tuis has an address book for your household. It is on your Tuis server. The app does not read the contacts of your phone.

When you export contacts, your server makes a contact file and the browser of your phone opens it. The link to the file works for 5 minutes. You choose whether your phone adds the contacts. If your phone syncs its contacts, for example with iCloud or Google, that service then gets them.

## Permissions

- **Camera:** the app reads the pairing QR code from your server, and keeps no picture of it. You can also take photos of the odometer and the pump at a fill-up. Your phone reads the numbers in the photos. You can take a photo of a recipe or of a document too. The app sends the photos only to your server.
- **Photos:** you can choose a photo for a recipe, for a document of an appliance, or for the site plan. The app sends only that photo to your server.
- **Files:** you can choose a file, for example the manual of an appliance. The app sends only that file to your server.
- **Notifications:** the app makes the reminders on your device. It uses no push service.
- **Local network:** the app uses it to connect to a server in your home.

## Google ML Kit

On Android, the app uses Google ML Kit to read QR codes and the numbers in your fill-up photos. This work happens on your phone. Google says that ML Kit does not send the photos or the text to Google.

ML Kit does send technical data to Google. Examples are the phone model, the app version, an ID of the installation, the speed and the errors. Google uses this data for diagnostics and to measure how apps use ML Kit. See https://developers.google.com/ml-kit/terms.

On iPhone and iPad, Apple's own software on the device does this work.

## Film pictures

The person who runs the server can turn on film data from TMDB (The Movie Database). When you search for a film or a show, the app sends the title to your server, and your server sends it to TMDB.

The app then loads the pictures of the films directly from TMDB. TMDB can see the internet address of your device and the pictures that it loads. The app sends no name and no account to TMDB. See https://www.themoviedb.org/privacy-policy.

With no film data on the server, the app sends nothing to TMDB.

## The demo

The demo uses sample data on your device. It sends no data to a server. The changes go away when the app closes.

## Children

The app is for the people of a household. We collect no data from children or from adults, and the section about Google ML Kit applies to all.

## Changes and questions

We publish each change to this policy on this page. For a question, open an issue at https://github.com/heuwels/tuis/issues. Issues are public, so do not put private data in them.
