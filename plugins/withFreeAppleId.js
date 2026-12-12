/**
 * Expo config plugin: lets a free Apple ID (Xcode "Personal Team") sign the iPhone app.
 *
 * A Personal Team cannot sign an app that asks for capabilities only paid Apple Developer
 * Program members get. Without this plugin Xcode stops with "Personal development teams ...
 * do not support the Push Notifications capability" (and the same for Associated Domains).
 *
 * On a local build (not EAS) it removes, from the generated entitlements:
 *   - aps-environment (push). Framely only schedules local notifications, which need no entitlement.
 *   - associated-domains (applinks:framely.app). Shared layout links open the web page instead of the app.
 *   - the llama.rn memory entitlements (increased-memory-limit, extended-virtual-addressing),
 *     which llama.rn adds for production builds and which a Personal Team may not be allowed.
 *
 * Switches (environment variables, set when running `npx expo prebuild`):
 *   FRAMELY_PAID_TEAM=1   keep everything (a paid team, building locally).
 *   FRAMELY_TRY_MEMORY=1  free build, but still ask for the two memory entitlements, to test
 *                         whether your Personal Team accepts them. If Xcode refuses, prebuild again without it.
 *   FRAMELY_BUNDLE_ID=... use this bundle ID for the free build.
 * EAS cloud builds (EAS_BUILD=true) are never changed.
 *
 * Bundle ID: a bundle ID belongs to the first Personal Team that registers it, so every tester needs their own.
 * A free build therefore appends the Mac's user name (com.aakashksaha.framely.<user>) unless FRAMELY_BUNDLE_ID is set.
 */
const os = require('os');
const { withEntitlementsPlist } = require('expo/config-plugins');

function personalBundleId(base) {
  if (process.env.FRAMELY_BUNDLE_ID) return process.env.FRAMELY_BUNDLE_ID;
  let user = 'me';
  try {
    user = os.userInfo().username;
  } catch {}
  const suffix = user.toLowerCase().replace(/[^a-z0-9]/g, '') || 'me';
  return `${base}.${suffix}`;
}

const PUSH = 'aps-environment';
const DOMAINS = 'com.apple.developer.associated-domains';
const MEMORY = [
  'com.apple.developer.kernel.increased-memory-limit',
  'com.apple.developer.kernel.extended-virtual-addressing',
];

function isFreeBuild() {
  if (process.env.EAS_BUILD === 'true' || process.env.EAS_BUILD === '1') return false;
  return process.env.FRAMELY_PAID_TEAM !== '1';
}

function strip(target) {
  if (!target) return;
  delete target[PUSH];
  delete target[DOMAINS];
  if (process.env.FRAMELY_TRY_MEMORY === '1') {
    for (const key of MEMORY) target[key] = true;
  } else {
    for (const key of MEMORY) delete target[key];
  }
}

module.exports = function withFreeAppleId(config) {
  if (!isFreeBuild()) return config;
  // Settings that other plugins read before writing the entitlements file.
  if (config.ios) {
    if (config.ios.bundleIdentifier) config.ios.bundleIdentifier = personalBundleId(config.ios.bundleIdentifier);
    delete config.ios.associatedDomains;
    strip(config.ios.entitlements);
  }
  // And the final file, after expo-notifications and llama.rn have written theirs.
  return withEntitlementsPlist(config, (cfg) => {
    strip(cfg.modResults);
    return cfg;
  });
};
