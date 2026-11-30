export const PERSONAL_SIGN = 'personal_sign';
export const SEND_TRANSACTION = 'eth_sendTransaction';
export const SIGN = 'eth_sign';
export const SIGN_TRANSACTION = 'eth_signTransaction';
export const SIGN_TYPED_DATA = 'eth_signTypedData';
export const SIGN_TYPED_DATA_V4 = 'eth_signTypedData_v4';

const DISPLAY_TYPES = {
  message: [SIGN, PERSONAL_SIGN, SIGN_TYPED_DATA, SIGN_TYPED_DATA_V4],
  transaction: [SEND_TRANSACTION, SIGN_TRANSACTION],
};

const ALL_TYPES = DISPLAY_TYPES.message.concat(DISPLAY_TYPES.transaction);

export function isSigningMethod(method: string): boolean {
  return ALL_TYPES.includes(method);
}

export function isMessageDisplayType(method: string): boolean {
  return DISPLAY_TYPES.message.includes(method);
}

export function isTransactionDisplayType(method: string): boolean {
  return DISPLAY_TYPES.transaction.includes(method);
}

export function isSignTypedData(method: string): boolean {
  return method.startsWith(SIGN_TYPED_DATA);
}

export function isPersonalSign(method: string): boolean {
  return method === PERSONAL_SIGN;
}
