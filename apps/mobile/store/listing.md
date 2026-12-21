# Tuis: store listing

Copy each field into App Store Connect and the Google Play Console. The limits of each store are in brackets. The screenshots are in `screenshots/`.

## Both stores

| Field | Value |
| --- | --- |
| App name (30) | Tuis: Home & Chores |
| Bundle ID and package | `com.lukeboyle.tuis` |
| Support URL | https://github.com/heuwels/tuis/issues |
| Marketing URL | https://github.com/heuwels/tuis |
| Privacy policy URL | https://github.com/heuwels/tuis/blob/master/PRIVACY.md |
| Copyright | 2026 Luke Boyle |
| Price | Free |

The name on the home screen of the phone is "Tuis".

## App Store

| Field | Value |
| --- | --- |
| Subtitle (30) | Meals, shopping and house jobs |
| Primary category | Productivity |
| Secondary category | Lifestyle |
| Age rating | 4+. Answer "None" to each question. |
| Devices | iPhone and iPad |

**Keywords (100):**

```
household,family,planner,grocery,list,recipe,self-hosted,car,fuel,warranty,renovation,budget,server
```

**Promotional text (170):**

```
Share the chores, plan the meals and shop from one list. Tuis keeps the records of your home on your own server. Tap "Try the demo" to see it with no server.
```

**Description (4000):**

```
Tuis helps a household share the work of a home. It is the app for your own Tuis server, so your records stay with you.

You need a Tuis server to use the app with your own data. The server is free and open source, and it runs on a computer in your home. To see the app first, tap "Try the demo".

EVERY DAY
• See the chores that are late, the chores for today and the chores for this week
• Swipe a chore to mark it as done, or snooze it
• Get reminders on your phone, with no push service
• Share shopping lists, and check off items as you shop
• Plan the meals for the week, and add the ingredients to a shopping list
• Keep your recipes, change the number of servings, and cook one step at a time with the screen on
• Keep a shared list of things to do together

THE HOUSE
• Plan a project with its costs, its materials and its steps
• See your home on a site plan with real sizes
• Record your appliances, their warranties and the vendors that service them
• Compare quotes with your budget
• Know where you keep each item in the house
• Log fuel and services for each car, and see the registration and insurance dates
• Follow the equity of a property and the household expenses

PRIVATE
• The app has no advertisements, no analytics and no account with us
• The app sends your records only to the server that you choose

Tuis works on a phone and on a tablet. "Tuis" is the Afrikaans word for "at home".
```

**What's new (version 1):**

```
The first release of Tuis.
```

**App Privacy:** select "Data Not Collected". The app sends data only to the server of the household. We get no data.

**Notes for the reviewer:**

```
Tuis is the app for a server that the household runs on its own computer. We run no server and there is no account with us, so there is no sign-in to give you.

To review the app with no server:
1. Open the app.
2. On the first screen, tap "Try the demo".
3. Tap "Sam" to choose the person.

The demo has sample data for each area of the app. It sends no data to a server, and it keeps changes only until the app closes. The import of a recipe from a web page needs a server, so the demo shows a message for it.

The camera reads only the pairing QR code of a server. The photo library is only for a photo of a recipe or of the site plan. The app asks for the local network because most of these servers are in the home of the user.
```

## Google Play

| Field | Value |
| --- | --- |
| Short description (80) | Share chores, meals and shopping at home. Your data stays on your own server. |
| Category | House & Home |
| Content rating | Complete the IARC questionnaire. Answer "No" to each question. |
| Target audience | 18 and over |
| Ads | No ads |
| Developer details | Google Play shows the company name, the address, the email address and the phone number on the store page. |
| App access | Select the option for restricted access. Give the three demo steps from the notes for the reviewer. |
| Financial features | The app offers no financial features. It only keeps a record of expenses and of the equity of a property. |

**Full description:** use the App Store description.

**Data safety:** answer "No" to the question about the collection and sharing of data. The app sends data only to the server that the user runs. Read the definition of "collect" in the form before you send it. Google can change that definition.

## Images

| Image | Size | Location |
| --- | --- | --- |
| iPhone screenshots, 6.9-inch display | 1320 × 2868 | `store/screenshots/ios/` |
| iPhone screenshots, 6.3-inch display | 1206 × 2622 | `store/screenshots/ios-6.3/` |
| iPad screenshots, 13-inch display | 2752 × 2064 | `store/screenshots/ipad/` |
| Play phone screenshots | 1080 × 1920 | `store/screenshots/play/` |
| Play tablet screenshots | 2752 × 2064 | `store/screenshots/ipad/` |
| Play feature graphic | 1024 × 500 | `store/feature-graphic.png` |
| Play icon | 512 × 512 | `store/play-icon.png` |

`store/make-graphics.cjs` draws the feature graphic and the Play icon from the app icon.

The screenshots show these screens of the demo:

1. Home
2. Chores
3. Meals
4. Shopping
5. A project with its site plan
6. A vehicle
