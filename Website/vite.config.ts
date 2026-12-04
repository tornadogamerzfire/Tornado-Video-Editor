import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { createHash } from 'node:crypto';
import { readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';

const workspaceRoot = fileURLToPath(new URL('..', import.meta.url));

function bundledApkManifest(): Plugin {
  return {
    name: 'bundled-apk-release-manifest',
    apply: 'build',
    buildStart() {
      const metadataPath = join(workspaceRoot, 'Application', 'Android', 'version.json');
      const checksumPath = join(workspaceRoot, 'Application', 'Android', 'SHA256.txt');
      const gradlePath = join(workspaceRoot, 'Android Application', 'app', 'build.gradle');
      const apkPath = join(workspaceRoot, 'Website', 'public', 'apk', 'tornado-video-editor.apk');
      const buildMetadata = JSON.parse(readFileSync(metadataPath, 'utf8')) as {
        productName?: unknown;
        platform?: unknown;
        applicationId?: unknown;
        version?: unknown;
        versionCode?: unknown;
        signed?: unknown;
        signedArtifacts?: unknown;
      };
      const gradleConfig = readFileSync(gradlePath, 'utf8');
      const checksums = readFileSync(checksumPath, 'utf8');
      const checksumMatch = checksums.match(/^([a-f0-9]{64})\s+app-release\.apk\b/im);
      const gradleValue = (key: string) => gradleConfig.match(new RegExp(`\\b${key}\\s+['"]?([^\\s'"]+)`))?.[1];
      const minSdkVersion = Number(gradleValue('minSdk'));
      const targetSdkVersion = Number(gradleValue('targetSdk'));
      if (
        buildMetadata.platform !== 'android' ||
        typeof buildMetadata.productName !== 'string' ||
        typeof buildMetadata.applicationId !== 'string' ||
        typeof buildMetadata.version !== 'string' ||
        !Number.isSafeInteger(buildMetadata.versionCode) ||
        buildMetadata.signed !== true ||
        !Array.isArray(buildMetadata.signedArtifacts) ||
        !buildMetadata.signedArtifacts.includes('app-release.apk') ||
        !checksumMatch ||
        gradleValue('applicationId') !== buildMetadata.applicationId ||
        gradleValue('versionName') !== buildMetadata.version ||
        Number(gradleValue('versionCode')) !== buildMetadata.versionCode ||
        !Number.isSafeInteger(minSdkVersion) ||
        !Number.isSafeInteger(targetSdkVersion)
      ) {
        this.error('Verified Android APK metadata is incomplete or unsigned.');
      }

      const apk = readFileSync(apkPath);
      const actualChecksum = createHash('sha256').update(apk).digest('hex');
      if (actualChecksum !== checksumMatch[1]) {
        this.error('The bundled APK does not match the verified app-release.apk checksum.');
      }

      const manifest = {
        productName: buildMetadata.productName,
        platform: 'android',
        applicationId: buildMetadata.applicationId,
        versionName: buildMetadata.version,
        versionCode: buildMetadata.versionCode,
        minSdkVersion,
        targetSdkVersion,
        signed: true,
        downloadUrl: 'https://tornado-video-editor.pages.dev/apk/tornado-video-editor.apk',
        fileSizeBytes: statSync(apkPath).size,
        sha256: actualChecksum,
      };
      this.emitFile({
        type: 'asset',
        fileName: 'apk/release-manifest.json',
        source: JSON.stringify(manifest, null, 2),
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), bundledApkManifest()],
  resolve: {
    alias: {
      '@': resolve(workspaceRoot, 'Website', 'src'),
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/tests/setup.ts'],
  },
  build: {
    outDir: 'dist',
    sourcemap: true,
  },
});
