export const PERSONAL_SIGN = 'personal_sign';
export const SEND_TRANSACTION = 'eth_sendTransaction';

/**
 * Only methods implemented by the signing sheet may reach confirmation.
 */
export function isSigningMethod(method: string): boolean {
  return method === SEND_TRANSACTION || method === 'eth_signTransaction' || isMessageMethod(method);
}

/**
 * The sheet signs personal messages and the two supported typed-data methods.
 */
export function isMessageMethod(method: string): boolean {
  return method === PERSONAL_SIGN || isSignTypedData(method);
}

/**
 * Tests for the typed-data methods the wallet accepts, not just the RPC name prefix.
 */
export function isSignTypedData(method: string): boolean {
  return method === 'eth_signTypedData' || method === 'eth_signTypedData_v4';
}
