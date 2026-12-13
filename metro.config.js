// Sentry's Metro config: Expo's defaults plus debug ids, so crash reports map back to the source (PRD 8).
const { getSentryExpoConfig } = require('@sentry/react-native/metro');

module.exports = getSentryExpoConfig(__dirname);
