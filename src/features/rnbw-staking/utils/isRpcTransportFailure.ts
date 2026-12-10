import { Logger } from '@ethersproject/logger';

type EthersErrorFields = { code?: unknown; reason?: unknown; error?: unknown };

/**
 * ethers v5 reports every failed `eth_call` without revert data as a CALL_EXCEPTION
 * ("missing revert data"), even when the request never reached a node. The underlying
 * transport error is kept in `error`: a dropped connection is a SERVER_ERROR with reason
 * "missing response", and a request that outlived the provider timeout is a TIMEOUT.
 */
export function isRpcTransportFailure(error: unknown): boolean {
  if (!hasErrorFields(error) || error.code !== Logger.errors.CALL_EXCEPTION || !hasErrorFields(error.error)) return false;
  const { code, reason } = error.error;
  return code === Logger.errors.TIMEOUT || (code === Logger.errors.SERVER_ERROR && reason === 'missing response');
}

function hasErrorFields(value: unknown): value is EthersErrorFields {
  return typeof value === 'object' && value !== null;
}
