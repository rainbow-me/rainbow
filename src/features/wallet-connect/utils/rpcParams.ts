import { buildApprovedNamespaces } from '@walletconnect/utils';
import { getAddress, type Address } from 'viem';

import { isHexAddress } from '@/features/dapp-request/utils/requestPayload';
import * as i18n from '@/languages';
import { logger, RainbowError } from '@/logger';
import { isRecordLike } from '@/types/guards';

import { RPCMethod } from '../types';

const T = i18n.l.walletconnect;

export const SUPPORTED_SESSION_EVENTS = ['chainChanged', 'accountsChanged'];

export const SUPPORTED_SIGNING_METHODS = [
  RPCMethod.Sign,
  RPCMethod.PersonalSign,
  RPCMethod.SignTypedData,
  RPCMethod.SignTypedDataV1,
  RPCMethod.SignTypedDataV3,
  RPCMethod.SignTypedDataV4,
];

export const SUPPORTED_TRANSACTION_METHODS = [RPCMethod.SendTransaction];

/**
 * Returns the account a request names when the session approved it on the request's chain (CAIP-10
 * `eip155:<chainId>:<address>`). Messages name it next to the message, in either order; transactions in `from`.
 * The account must be a 0x address. Anything else returns undefined so the caller can reject the request.
 */
export function getSessionRequestAccount(
  method: string,
  params: unknown,
  chainId: string,
  sessionAccounts: readonly string[]
): Address | undefined {
  if (!Array.isArray(params)) return undefined;

  const [first, second] = params;
  const candidates = method === RPCMethod.SendTransaction ? [isRecordLike(first) ? first.from : undefined] : [second, first];
  const approved = new Set(sessionAccounts.map(account => account.toLowerCase()));
  const account = candidates.find(candidate => isHexAddress(candidate) && approved.has(`${chainId}:${candidate}`.toLowerCase()));

  return isHexAddress(account) ? getAddress(account) : undefined;
}

/**
 * Better signature for this type of function
 *
 * @see https://docs.walletconnect.com/2.0/web/walletKit/wallet-usage#-namespaces-builder-util
 */
export function getApprovedNamespaces(props: Parameters<typeof buildApprovedNamespaces>[0]):
  | {
      success: true;
      result: ReturnType<typeof buildApprovedNamespaces>;
      error: undefined;
    }
  | {
      success: false;
      result: undefined;
      error: Error;
    } {
  try {
    const namespaces = buildApprovedNamespaces(props);

    if (!namespaces.eip155.accounts.length) {
      return {
        success: false,
        result: undefined,
        error: new Error(i18n.t(T.errors.no_accounts_found)),
      };
    }

    return {
      success: true,
      result: namespaces,
      error: undefined,
    };
  } catch (e: any) {
    logger.error(new RainbowError(`[walletConnect]: buildApprovedNamespaces threw an error`), {
      message: e.toString(),
    });

    return {
      success: false,
      result: undefined,
      error: e,
    };
  }
}

export function isSupportedSigningMethod(method: RPCMethod) {
  return SUPPORTED_SIGNING_METHODS.includes(method);
}

export function isSupportedTransactionMethod(method: RPCMethod) {
  return SUPPORTED_TRANSACTION_METHODS.includes(method);
}

export function isSupportedMethod(method: RPCMethod) {
  return isSupportedSigningMethod(method) || isSupportedTransactionMethod(method);
}
