const fs = require('fs');
const path = require('path');
const { withAndroidManifest, withDangerousMod } = require('expo/config-plugins');

/**
 * Trust ISRG Root X2 alongside the system roots. The nodes serve an
 * ECDSA-only chain (Let's Encrypt YE1/YE2, Root YE, ISRG Root X2), and
 * Android 11 sets such as the Fire TV carry ISRG Root X1 but not X2: without
 * this every handshake fails and the cluster looks unreachable.
 *
 * A network security configuration replaces the manifest's
 * `usesCleartextTraffic`, so plain HTTP, which LAN node addresses use, is
 * permitted here again.
 */
const CERT_SOURCE = path.join('assets', 'certs', 'isrg-root-x2.pem');
const CERT_RESOURCE = 'isrg_root_x2';
const CONFIG_RESOURCE = 'network_security_config';

const CONFIG_XML = `<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
  <base-config cleartextTrafficPermitted="true">
    <trust-anchors>
      <certificates src="system" />
      <certificates src="@raw/${CERT_RESOURCE}" />
    </trust-anchors>
  </base-config>
</network-security-config>
`;

const withServerTrustFiles = (config) =>
  withDangerousMod(config, [
    'android',
    async (config) => {
      const res = path.join(config.modRequest.platformProjectRoot, 'app', 'src', 'main', 'res');
      fs.mkdirSync(path.join(res, 'raw'), { recursive: true });
      fs.mkdirSync(path.join(res, 'xml'), { recursive: true });
      fs.copyFileSync(
        path.join(config.modRequest.projectRoot, CERT_SOURCE),
        path.join(res, 'raw', `${CERT_RESOURCE}.pem`),
      );
      fs.writeFileSync(path.join(res, 'xml', `${CONFIG_RESOURCE}.xml`), CONFIG_XML);
      return config;
    },
  ]);

const withServerTrustManifest = (config) =>
  withAndroidManifest(config, (config) => {
    const application = config.modResults.manifest.application?.[0];
    if (!application) throw new Error('withServerTrust: the manifest has no <application>');
    application.$['android:networkSecurityConfig'] = `@xml/${CONFIG_RESOURCE}`;
    return config;
  });

const withServerTrust = (config) => withServerTrustManifest(withServerTrustFiles(config));

module.exports = withServerTrust;
