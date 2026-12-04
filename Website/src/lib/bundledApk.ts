export interface BundledApkMetadata {
  productName: string;
  platform: 'android';
  applicationId: string;
  versionName: string;
  versionCode: number;
  minSdkVersion: number;
  targetSdkVersion: number;
  signed: true;
  downloadUrl: string;
  fileSizeBytes: number;
  sha256: string;
}

function isValidDownloadUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' &&
      Boolean(url.hostname) &&
      !url.username &&
      !url.password &&
      url.pathname.toLowerCase().endsWith('.apk');
  } catch {
    return false;
  }
}

export function isBundledApkMetadata(value: unknown): value is BundledApkMetadata {
  if (!value || typeof value !== 'object') return false;
  const metadata = value as Partial<BundledApkMetadata>;
  return typeof metadata.productName === 'string' &&
    metadata.productName.trim().length > 0 &&
    metadata.platform === 'android' &&
    typeof metadata.applicationId === 'string' &&
    metadata.applicationId.trim().length > 0 &&
    typeof metadata.versionName === 'string' &&
    metadata.versionName.trim().length > 0 &&
    Number.isSafeInteger(metadata.versionCode) &&
    Number(metadata.versionCode) > 0 &&
    Number.isSafeInteger(metadata.minSdkVersion) &&
    Number(metadata.minSdkVersion) > 0 &&
    Number.isSafeInteger(metadata.targetSdkVersion) &&
    Number(metadata.targetSdkVersion) >= Number(metadata.minSdkVersion) &&
    metadata.signed === true &&
    isValidDownloadUrl(metadata.downloadUrl) &&
    Number.isSafeInteger(metadata.fileSizeBytes) &&
    Number(metadata.fileSizeBytes) > 0 &&
    typeof metadata.sha256 === 'string' &&
    /^[a-f0-9]{64}$/i.test(metadata.sha256);
}

export async function fetchBundledApkMetadata(): Promise<BundledApkMetadata> {
  const response = await fetch('/apk/release-manifest.json', { cache: 'no-store' });
  if (!response.ok) throw new Error('Bundled APK metadata is unavailable.');
  const metadata: unknown = await response.json();
  if (!isBundledApkMetadata(metadata)) {
    throw new Error('Bundled APK metadata failed validation.');
  }
  return metadata;
}
