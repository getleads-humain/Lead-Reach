// Unit test: platform-gateway token-less gate behavior (llm.ts)
import {
  notePlatformGatewayFailure,
  isPlatformGatewayAvailable,
  invokeSDKFunction,
  SDK_PLATFORM_UNAVAILABLE_MSG,
} from '../src/lib/llm';

function assert(cond: boolean, label: string) {
  if (!cond) { console.error(`FAIL: ${label}`); process.exit(1); }
  console.log(`ok: ${label}`);
}

async function main() {
  assert(isPlatformGatewayAvailable() === true, 'gateway available initially');
  const irrelevant = new Error('some other failure');
  notePlatformGatewayFailure(irrelevant);
  assert(isPlatformGatewayAvailable() === true, 'non-token error does not disable');

  const token401 = new Error('Function invoke failed with status 401: {"error":"missing X-Token header"}');
  notePlatformGatewayFailure(token401);
  assert(isPlatformGatewayAvailable() === false, 'missing-X-Token 401 disables gateway');

  try {
    await invokeSDKFunction('web_search', { query: 'x', num: 1 });
    assert(false, 'invokeSDKFunction should have thrown');
  } catch (e) {
    assert(e instanceof Error && e.message === SDK_PLATFORM_UNAVAILABLE_MSG, 'quiet fast-throw message exact');
  }
  console.log('ALL PASS');
}

main().catch((e) => { console.error(e); process.exit(1); });
