# Inventory Application

## Purpose

This application was designed to fit the need of a youth organization that was managing tents.
Tents were being brought home to dry and never returned or being returned damaged without ever being
logged anywhere. We needed some way to keep the youth accountable when using group gear. When
writing this application, I made it generic so the organization can be any type of organization
and the items can be any type of shared gear that gets loaned out to individuals within the
organization. Basic branding was also added to allow other groups to make it there own.

To make this application fit the budget of a youth organization though, it really need to be able to
be hosted completely for free. This meant no custom back end services and/or database.
With those goals I built a React based client that uses the V4 API of Google Sheets as its backend.
This means that with limited use you can no pay for the backend for this application.

This is not meant to service millions of items owned with in many locations used by 1000s of people.
Its meant for a smaller organization to manage a smaller set of items, less than 100.

To host free you are allowed a large number of API calls prior to having to pay. The use of the
Google Sheets API paired with Google Authentication also allows you to use the Google Sheets security
to grant access to certain users to be able to modify the sheets.

Signed-in users are automatically logged out after one hour without activity.
Google access tokens also expire; users must sign in again when a token expires. OAuth credentials
are kept in memory, so reloading the application requires signing in again.
Activity in another open, signed-in tab keeps the shared inactivity deadline active.

# Setting Up, Customizing, Building and Deploying

## Google User to Manage Everything

You need a Google user This user should belong to the organization you are setting this up for. This
user will own the Google Sheets, Google Cloud Setup and the Google Firebase Hosting.

## Setup Google Sheets

Configure the datastore for your inventory application by creating a couple Google Sheets.
See: [Google Sheet Setup](docs/googlesheetssetup.md).

## Setup Google Cloud Client ID.

Configure the Google Cloude Authentication Client ID for your inventory application. This allows Google's
authentication to describe to the user what they are logging into.
See: [Google Cloud Authentication Setup](docs/googlecloudsetup.md).

## Setup Google Firebase Application Hosting

Google Firebase is a web application hosting that you can use to host the files for the application.
Please see [Setting Up Google Firebase](docs/googlefirebase.md)

## Customize the Application For Your Organization

Refer to [Customization Guide](docs/customization.md)

## Build And Deploy Your Application

You will want to first build your application:

### `npm run build`

Then to deploy you will run

### `firebase deploy`

---

## Local Development

- `npm start` starts the Vite development server and copies the organization config into its public directory.
- `npm test` runs the Vitest suite once; `npm run test:watch` runs it in watch mode.
- `npm run build` creates the production site in `build/`, ready for Firebase Hosting.
- `npm run preview` serves the production build locally for verification.

## Testing and Code Quality

Run these checks before submitting changes:

```sh
npm test
npm run lint
npm run format:check
npm run build
```

Use `npm run format` to apply the repository's Prettier formatting. Continuous integration runs
the formatting check, lint, test suite, and production build for pull requests and pushes to `main`.
