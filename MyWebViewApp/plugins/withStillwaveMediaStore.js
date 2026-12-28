const fs = require('fs');
const path = require('path');
const { withDangerousMod } = require('@expo/config-plugins');

module.exports = function withStillwaveMediaStore(config) {
  return withDangerousMod(config, [
    'android',
    async (config) => {
      const packageName = config.android && config.android.package;
      if (!packageName) {
        throw new Error('Set expo.android.package before configuring the Stillwave MediaStore bridge.');
      }

      const projectRoot = config.modRequest.platformProjectRoot;
      const packagePath = path.join(projectRoot, 'app', 'src', 'main', 'java', ...packageName.split('.'));
      await fs.promises.mkdir(packagePath, { recursive: true });

      ['StillwaveMediaStoreModule.kt', 'StillwaveMediaStorePackage.kt'].forEach((filename) => {
        const source = fs.readFileSync(path.join(config.modRequest.projectRoot, 'plugins', 'android', filename), 'utf8')
          .replace('__PACKAGE__', packageName);
        fs.writeFileSync(path.join(packagePath, filename), source);
      });

      const mainApplicationPath = path.join(packagePath, 'MainApplication.kt');
      let mainApplication = fs.readFileSync(mainApplicationPath, 'utf8');
      const registration = 'add(StillwaveMediaStorePackage())';
      if (!mainApplication.includes(registration)) {
        const packageList = 'PackageList(this).packages.apply {';
        if (!mainApplication.includes(packageList)) {
          throw new Error('Could not register the Stillwave MediaStore package in MainApplication.kt.');
        }
        mainApplication = mainApplication.replace(packageList, `${packageList}\n          ${registration}`);
        fs.writeFileSync(mainApplicationPath, mainApplication);
      }

      return config;
    },
  ]);
};
