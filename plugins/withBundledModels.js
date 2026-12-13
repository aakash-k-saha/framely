/**
 * Expo config plugin: ships the on-device model with the iOS app (PRD section 7).
 *
 * Copies every .gguf file in ./models into the Xcode project as a "models" folder
 * reference, so it ends up at <App>.app/models/ and src/ai/device.ts finds it.
 * With no .gguf files in ./models the plugin does nothing, and every AI feature in that build
 * shows the AI_MODEL_MISSING error. There is no other place the app looks and no built-in rules.
 *
 * The model files are large (about 2 GB) and are not in git: run scripts/get-models.sh.
 */
const fs = require('fs');
const path = require('path');
const { withDangerousMod, withXcodeProject, IOSConfig } = require('expo/config-plugins');

const SRC = 'models';

function ggufFiles(root) {
  const dir = path.join(root, SRC);
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((f) => f.toLowerCase().endsWith('.gguf'));
}

module.exports = function withBundledModels(config) {
  // 1. Copy the files next to the Xcode project (hard links where possible, so 2 GB is not duplicated).
  config = withDangerousMod(config, [
    'ios',
    (cfg) => {
      const root = cfg.modRequest.projectRoot;
      const files = ggufFiles(root);
      if (!files.length) return cfg;
      const dest = path.join(cfg.modRequest.platformProjectRoot, SRC);
      fs.mkdirSync(dest, { recursive: true });
      for (const f of files) {
        const from = path.join(root, SRC, f);
        const to = path.join(dest, f);
        if (fs.existsSync(to) && fs.statSync(to).size === fs.statSync(from).size) continue;
        try {
          fs.rmSync(to, { force: true });
          fs.linkSync(from, to);
        } catch {
          fs.copyFileSync(from, to);
        }
      }
      return cfg;
    },
  ]);
  // 2. Add the folder to the app target's resources as a folder reference.
  config = withXcodeProject(config, (cfg) => {
    if (!ggufFiles(cfg.modRequest.projectRoot).length) return cfg;
    const project = cfg.modResults;
    const name = IOSConfig.XcodeUtils.getProjectName(cfg.modRequest.projectRoot);
    const unquote = (v) => (typeof v === 'string' ? v.replace(/^"|"$/g, '') : v);
    const isModels = (r) => r && typeof r === 'object' && unquote(r.path) === SRC;
    const already = Object.values(project.pbxFileReferenceSection()).some(isModels);
    if (!already) {
      IOSConfig.XcodeUtils.addResourceFileToGroup({
        filepath: SRC,
        groupName: name,
        project,
        isBuildFile: true,
        verbose: true,
      });
      // A folder reference keeps the "models/" directory inside the app bundle.
      for (const ref of Object.values(project.pbxFileReferenceSection())) {
        if (isModels(ref)) ref.lastKnownFileType = 'folder';
      }
    }
    return cfg;
  });
  return config;
};
