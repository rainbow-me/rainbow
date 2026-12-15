import { arrayify, isHexString } from '@ethersproject/bytes';

/**
 * Personal signatures accept text or bytes. A hex string denotes bytes with or without a 0x prefix.
 */
export function getPersonalSignPayload(message: string | Uint8Array): string | Uint8Array {
  if (typeof message !== 'string') return message;

  const hex = message.startsWith('0x') ? message : `0x${message}`;
  return isHexString(hex) ? arrayify(hex) : message;
}
