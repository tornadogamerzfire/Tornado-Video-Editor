// Standalone Node test for the AdMob SSV verification module.
// Compiles supabase/functions/_shared/ssv.ts to CommonJS with esbuild, then
// exercises signature verification with real ECDSA P-256 crypto (node:crypto
// signs with DER like Google's Tink; WebCrypto verifies raw r||s).
import { createSign, generateKeyPairSync, createPublicKey } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..', '..');
process.chdir(root);
const require = createRequire(import.meta.url);
const esbuild = require(join(root, 'Website', 'node_modules', 'esbuild'));
const { build: esbuildBuild } = esbuild;

const tmp = mkdtempSync(join(tmpdir(), 'tornado-ssv-test-'));
const out = join(tmp, 'ssv.cjs');
try {
  await esbuildBuild({
    entryPoints: [join(root, 'supabase/functions/_shared/ssv.ts')],
    bundle: true,
    format: 'cjs',
    platform: 'node',
    outfile: out,
    logLevel: 'silent',
  });
} catch (e) {
  console.error('esbuild compile failed:', e.message);
  process.exit(1);
}

const { verifySsvSignature, validateSsvCallbackFields, buildVerificationMessage, getVerifyingPublicKeys, clearVerifyingKeyCache } = require(out);

const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
const spkiDer = publicKey.export({ type: 'spki', format: 'der' });
const keyId = '999123';

const fakeFetch = async () => new Response(JSON.stringify({
  keys: [{ keyId: Number(keyId), base64: spkiDer.toString('base64') }],
}), { status: 200, headers: { 'content-type': 'application/json' } });

function signMessage(message) {
  return createSign('SHA256').update(message).sign({ key: privateKey, dsaEncoding: 'der' }).toString('base64');
}

let passed = 0;
let failed = 0;
function check(name, cond) {
  if (cond) { passed++; console.log(`  PASS ${name}`); }
  else { failed++; console.log(`  FAIL ${name}`); }
}

function buildCallbackQuery(overrides = {}) {
  const params = {
    ad_network: '5450213213286189855',
    ad_unit: '1303589672',
    custom_data: 'c0f8d1e2-0000-4000-8000-000000000001',
    reward_amount: '10',
    reward_item: 'credits',
    timestamp: String(Date.now()),
    transaction_id: 'ab12cd34ef56ab78cd90ef12ab34cd56',
    ...overrides,
  };
  const sortedKeys = Object.keys(params).sort();
  const sorted = sortedKeys.map((k) => `${k}=${params[k]}`);
  const message = sorted.join('&');
  const signature = signMessage(message);
  return `${sorted.join('&')}&signature=${encodeURIComponent(signature)}&key_id=${keyId}`;
}

console.log('\n== buildVerificationMessage ==');
{
  const q = 'ad_unit=1&reward_amount=10&reward_item=credits&signature=abc&key_id=5';
  check('drops signature and key_id only', buildVerificationMessage(q) === 'ad_unit=1&reward_amount=10&reward_item=credits');
  check('empty query', buildVerificationMessage('') === '');
}

console.log('\n== validateSsvCallbackFields ==');
{
  const ok = validateSsvCallbackFields(new URLSearchParams(buildCallbackQuery()), ['1303589672']);
  check('valid callback accepted', ok.ok === true);
  check('normalized ad unit', ok.adUnit === '1303589672');
  check('reward amount', ok.rewardAmount === 10);
  check('transaction id hex', ok.transactionId === 'ab12cd34ef56ab78cd90ef12ab34cd56');

  check('wrong ad unit rejected', validateSsvCallbackFields(new URLSearchParams(buildCallbackQuery({ ad_unit: '123456' })), ['1303589672']).ok === false);
  check('wrong reward amount rejected', validateSsvCallbackFields(new URLSearchParams(buildCallbackQuery({ reward_amount: '5' })), ['1303589672']).ok === false);
  check('wrong reward item rejected', validateSsvCallbackFields(new URLSearchParams(buildCallbackQuery({ reward_item: 'coins' })), ['1303589672']).ok === false);
  check('missing custom_data rejected', validateSsvCallbackFields(new URLSearchParams(buildCallbackQuery({ custom_data: '' })), ['1303589672']).ok === false);
  check('bad transaction id rejected', validateSsvCallbackFields(new URLSearchParams(buildCallbackQuery({ transaction_id: 'not-hex!' })), ['1303589672']).ok === false);
  check('stale timestamp rejected', validateSsvCallbackFields(new URLSearchParams(buildCallbackQuery({ timestamp: String(Date.now() - 30 * 60 * 1000) })), ['1303589672']).ok === false);
  check('future timestamp rejected', validateSsvCallbackFields(new URLSearchParams(buildCallbackQuery({ timestamp: String(Date.now() + 30 * 60 * 1000) })), ['1303589672']).ok === false);
  check('full ad unit id accepted', validateSsvCallbackFields(new URLSearchParams(buildCallbackQuery({ ad_unit: 'ca-app-pub-2799689918348394/1303589672' })), ['1303589672', 'ca-app-pub-2799689918348394/1303589672']).ok === true);
}

console.log('\n== verifySsvSignature ==');
{
  clearVerifyingKeyCache();
  const query = buildCallbackQuery();
  const res = await verifySsvSignature(query, fakeFetch);
  check('valid signature verifies', res.ok === true);

  clearVerifyingKeyCache();
  const tampered = query.replace('reward_amount=10', 'reward_amount=5');
  const resTampered = await verifySsvSignature(tampered, fakeFetch);
  check('tampered message rejected', resTampered.ok === false);

  clearVerifyingKeyCache();
  const sig = query.split('signature=')[1].split('&')[0];
  const badSigQuery = query.replace(`signature=${sig}`, 'signature=AAAA');
  const resBadSig = await verifySsvSignature(badSigQuery, fakeFetch);
  check('bad base64 signature rejected', resBadSig.ok === false);

  clearVerifyingKeyCache();
  const resNoSig = await verifySsvSignature('ad_unit=1&key_id=5', fakeFetch);
  check('missing signature rejected', resNoSig.ok === false);

  clearVerifyingKeyCache();
  const resBadKey = await verifySsvSignature(query.replace(`key_id=${keyId}`, 'key_id=000000'), fakeFetch);
  check('unknown key_id rejected', resBadKey.ok === false && /no verifying key/.test(resBadKey.error ?? ''));
}

console.log('\n== key cache behaviour ==');
{
  clearVerifyingKeyCache();
  const keys1 = await getVerifyingPublicKeys(fakeFetch, Date.now());
  const keys2 = await getVerifyingPublicKeys(fakeFetch, Date.now() + 1000);
  check('cache reused within TTL', keys1 === keys2);
  clearVerifyingKeyCache();
  const keys3 = await getVerifyingPublicKeys(fakeFetch, Date.now());
  check('cache cleared refetches', keys3 !== keys1);
  clearVerifyingKeyCache();
}

console.log(`\nResult: ${passed} passed, ${failed} failed`);
rmSync(tmp, { recursive: true, force: true });
process.exit(failed === 0 ? 0 : 1);
