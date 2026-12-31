import { InteractionManager } from 'react-native';

import {
  isEthereumAction,
  isHandshakeAction,
  type AppMetadata,
  type EthereumAction,
  type RequestMessage,
  type useMobileWalletProtocolHost,
} from '@coinbase/mobile-wallet-protocol-host';
import { BigNumber } from '@ethersproject/bignumber';
import { noop } from 'lodash';
import { getAddress, toHex, type Address } from 'viem';

import { hideWalletConnectToast } from '@/components/toasts/WalletConnectToast';
import { enableActionsOnReadOnlyWallet } from '@/config/debug';
import { MobileWalletProtocolUserErrors } from '@/features/dapp-request/utils/mobileWalletProtocolErrors';
import { ChainId } from '@/features/network/types/backendNetworks';
import { getEvmMainnetChainIds, getEvmSupportedChainIds } from '@/features/network/utils/evmNetwork';
import { handleSessionRequestResponse } from '@/features/wallet-connect/handlers/handleSessionRequestResponse';
import { removeWalletConnectRequest } from '@/features/wallet-connect/stores/walletConnectRequestsStore';
import {
  type WalletconnectApprovalSheetRouteParams,
  type WalletconnectRequestData,
  type WalletconnectResultType,
} from '@/features/wallet-connect/types';
import { watchingAlert } from '@/features/wallet/utils/watchingAlert';
import { maybeSignUri } from '@/handlers/imgix';
import walletTypes from '@/helpers/walletTypes';
import { logger, RainbowError } from '@/logger';
import Navigation, { getActiveRoute } from '@/navigation/Navigation';
import Routes from '@/navigation/routesNames';
import { getAccountAddress, getIsReadOnlyWallet, getWalletWithAccount } from '@/state/wallets/walletsStore';

import { RequestSource, type RequestData } from '../types';
import { isSigningMethod, SEND_TRANSACTION } from './requestMethods';
import { isValidSigningRequest } from './requestPayload';

// Mobile Wallet Protocol

interface HandleMobileWalletProtocolRequestProps extends Omit<
  ReturnType<typeof useMobileWalletProtocolHost>,
  'message' | 'handleRequestUrl' | 'sendFailureToClient'
> {
  request: RequestMessage;
}

const constructEthereumActionPayload = (action: EthereumAction) => {
  if (action.method === 'eth_sendTransaction') {
    const { weiValue, fromAddress, toAddress, actionSource, gasPriceInWei, ...rest } = action.params;
    return [
      {
        ...rest,
        from: fromAddress,
        to: toAddress,
        value: weiValue,
      },
    ];
  }

  if (action.method === 'personal_sign') {
    const message: unknown = action.params.message;
    if (message && typeof message === 'object' && 'type' in message && message.type === 'Buffer' && 'data' in message) {
      const bytes: unknown = message.data;
      if (Array.isArray(bytes) && bytes.every(byte => Number.isInteger(byte) && byte >= 0 && byte <= 255)) {
        return [toHex(Uint8Array.from(bytes)), action.params.address];
      }
    }
    return [message, action.params.address];
  }

  if (action.method === 'eth_signTypedData_v4') return [action.params.address, action.params.typedDataJson];
  return [];
};

const supportedMobileWalletProtocolActions: string[] = [
  'eth_sendTransaction',
  'eth_signTypedData_v4',
  'personal_sign',
  'wallet_switchEthereumChain',
];

export const handleMobileWalletProtocolRequest = async ({
  request,
  fetchClientAppMetadata,
  approveHandshake,
  rejectHandshake,
  approveAction,
  rejectAction,
  session,
}: HandleMobileWalletProtocolRequestProps): Promise<boolean> => {
  logger.debug(`Handling Mobile Wallet Protocol request: ${request.uuid}`);

  const accountAddress = getAccountAddress();

  let addressToUse = accountAddress;
  let chainIdToUse = ChainId.mainnet;

  const isReadOnlyWallet = getIsReadOnlyWallet();
  if (isReadOnlyWallet && !enableActionsOnReadOnlyWallet) {
    logger.debug('Rejecting request due to read-only wallet');
    watchingAlert();
    return Promise.reject(new Error(MobileWalletProtocolUserErrors.READ_ONLY_WALLET));
  }

  // The network actions of this batch sign on: the request's, or the one an approved handshake or switch moved to.
  let batchChainId: number = request.account?.networkId ?? ChainId.mainnet;

  const handleAction = async (currentIndex: number): Promise<boolean> => {
    const action = request.actions[currentIndex];
    logger.debug(`Handling action: ${action.kind}`);

    if (isHandshakeAction(action)) {
      logger.debug(`Processing handshake action for ${action.appId}`);

      const receivedTimestamp = Date.now();

      let dappMetadata: AppMetadata | null = null;
      try {
        dappMetadata = await fetchClientAppMetadata();
      } catch (error) {
        logger.error(new RainbowError(`[handleMobileWalletProtocolRequest]: Failed to fetch client app metadata`), {
          error,
          action,
        });
      }

      return new Promise((resolve, reject) => {
        const routeParams: WalletconnectApprovalSheetRouteParams = {
          receivedTimestamp,
          meta: {
            chainIds: getEvmMainnetChainIds(),
            dappName: dappMetadata?.appName || dappMetadata?.appUrl || action.appName || action.appIconUrl || action.appId || '',
            dappUrl: dappMetadata?.appUrl || action.appId || '',
            imageUrl: maybeSignUri(dappMetadata?.iconUrl || action.appIconUrl),
            isWalletConnectV2: false,
            peerId: '',
            dappScheme: action.callback,
            proposedChainId: request.account?.networkId || chainIdToUse,
            proposedAddress: request.account?.address || addressToUse,
          },
          source: RequestSource.MOBILE_WALLET_PROTOCOL,
          timedOut: false,
          callback: async (approved, chainId, address) => {
            addressToUse = address;
            chainIdToUse = chainId;

            if (approved) {
              // Later actions of this batch sign on the network the user approved.
              batchChainId = chainId;
              logger.debug(`Handshake approved for ${action.appId}`);
              const success = await approveHandshake(dappMetadata);
              resolve(success);
            } else {
              logger.debug(`Handshake rejected for ${action.appId}`);
              await rejectHandshake(MobileWalletProtocolUserErrors.USER_REJECTED_HANDSHAKE);
              reject(new Error(MobileWalletProtocolUserErrors.USER_REJECTED_HANDSHAKE));
            }
          },
        };

        const shouldReplace = getActiveRoute()?.name === Routes.WALLET_CONNECT_APPROVAL_SHEET;
        const navigate = shouldReplace ? Navigation.replace : Navigation.handleAction;

        navigate(Routes.WALLET_CONNECT_APPROVAL_SHEET, routeParams);
      });
    } else if (isEthereumAction(action)) {
      logger.debug(`Processing ethereum action: ${action.method}`);
      const previousAction = request.actions[currentIndex - 1];
      if (action.method === 'eth_requestAccounts' && previousAction && isHandshakeAction(previousAction)) {
        logger.debug('Approving eth_requestAccounts');
        await approveAction(action, {
          value: JSON.stringify({
            chain: request.account?.chain ?? 'eth',
            networkId: chainIdToUse,
            address: addressToUse,
          }),
        });
        return true;
      }

      if (!supportedMobileWalletProtocolActions.includes(action.method)) {
        logger.error(new RainbowError(`[handleMobileWalletProtocolRequest]: Unsupported action type ${action.method}`));
        return rejectAction(action, {
          message: 'Unsupported action type',
          code: 4001,
        });
      }

      if (action.method === 'wallet_switchEthereumChain') {
        const isSupportedChain = getEvmMainnetChainIds().includes(BigNumber.from(action.params.chainId).toNumber());
        if (!isSupportedChain) {
          return rejectAction(action, {
            message: 'Unsupported chain',
            code: 4001,
          });
        }

        batchChainId = BigNumber.from(action.params.chainId).toNumber();
        await approveAction(action, { value: 'null' });
        return true;
      }

      const signingChainId = batchChainId;
      if (!getEvmSupportedChainIds().includes(signingChainId)) {
        return rejectAction(action, { message: 'Unsupported chain', code: 4001 });
      }

      const payload = {
        method: action.method,
        params: constructEthereumActionPayload(action),
      };

      const requestedAddress =
        action.method === 'eth_sendTransaction'
          ? action.params.fromAddress
          : 'address' in action.params
            ? action.params.address
            : undefined;
      let address: Address;
      try {
        // A transaction declares its chain; the sheet signs on the batch's network, so the two must agree.
        if (action.method === 'eth_sendTransaction' && !isDeclaredChain(action.params.chainId, signingChainId)) {
          throw new InvalidSigningRequestError();
        }
        address = await assertSigningRequest(
          payload.method,
          payload.params,
          requestedAddress ?? request.account?.address ?? accountAddress
        );
      } catch (error) {
        const isInvalidParams = error instanceof InvalidSigningRequestError;
        if (!isInvalidParams) logger.warn(`[handleMobileWalletProtocolRequest]: no signing wallet for ${action.method}`);
        // rejectAction decides whether the rest of the batch continues (optional actions).
        return rejectAction(
          action,
          isInvalidParams
            ? { message: 'Invalid request params', code: -32602 }
            : { message: 'No signing wallet for this address', code: 4100 }
        );
      }

      const signingRequest: RequestData = {
        dappName: session?.dappName ?? session?.dappId ?? '',
        dappUrl: session?.dappURL ?? '',
        imageUrl: session?.dappImageURL ?? '',
        address,
        chainId: signingChainId,
        payload,
      };

      return new Promise(resolve => {
        // A failed response ends the batch instead of leaving it pending.
        const settle = async (respond: () => Promise<boolean>) => {
          try {
            resolve(await respond());
          } catch (error) {
            logger.warn(`[handleMobileWalletProtocolRequest]: could not respond to ${action.method}`, { error });
            resolve(false);
          }
        };

        const onSuccess = (result: string) => {
          logger.debug(`Ethereum action approved: [${action.method}]: ${result}`);
          return settle(() => approveAction(action, { value: JSON.stringify(result) }));
        };

        // rejectAction decides whether the rest of the batch continues (optional actions).
        const onCancel = (error?: Error) => {
          logger.debug(`Ethereum action rejected: [${action.method}]: ${error?.message ?? 'User rejected request'}`);
          return settle(() =>
            rejectAction(action, {
              message: error ? error.message : MobileWalletProtocolUserErrors.USER_REJECTED_REQUEST,
              code: 4001,
            })
          );
        };

        Navigation.handleAction(Routes.CONFIRM_REQUEST, {
          transactionDetails: signingRequest,
          onSuccess,
          onCancel,
          onCloseScreen: noop,
          chainId: signingChainId,
          address,
          source: RequestSource.MOBILE_WALLET_PROTOCOL,
        });
      });
    } else {
      logger.error(new RainbowError(`[handleMobileWalletProtocolRequest]: Unsupported action type, ${action}`));
      return false;
    }
  };

  const handleActions = async (actions: typeof request.actions, currentIndex = 0): Promise<boolean> => {
    if (currentIndex >= actions.length) {
      logger.debug(`All actions completed successfully: ${actions.length}`);
      return true;
    }

    logger.debug(`Processing action ${currentIndex + 1} of ${actions.length}`);
    const success = await handleAction(currentIndex);
    if (success) {
      return handleActions(actions, currentIndex + 1);
    } else {
      // stop processing if an action fails
      return false;
    }
  };

  // start processing actions starting at index 0
  return handleActions(request.actions);
};

// Dapp Browser

export interface DappConnectionData {
  dappName?: string;
  dappUrl: string;
  imageUrl?: string;
  chainId?: number;
  address?: string;
}

export const handleDappBrowserConnectionPrompt = (
  dappData: DappConnectionData
): Promise<{ chainId: ChainId; address: Address } | Error> => {
  return new Promise((resolve, reject) => {
    const receivedTimestamp = Date.now();
    const routeParams: WalletconnectApprovalSheetRouteParams = {
      receivedTimestamp,
      meta: {
        chainIds: getEvmMainnetChainIds(),
        dappName: dappData?.dappName || dappData.dappUrl,
        dappUrl: dappData.dappUrl,
        imageUrl: maybeSignUri(dappData.imageUrl),
        isWalletConnectV2: false,
        peerId: '',
        dappScheme: null,
        proposedChainId: dappData.chainId,
        proposedAddress: dappData.address,
      },
      source: RequestSource.BROWSER,
      timedOut: false,
      callback: async (approved, approvedChainId, accountAddress) => {
        if (approved) {
          // if approved resolve with (chainId, address)
          resolve({ chainId: approvedChainId, address: accountAddress });
        } else {
          // else reject
          reject(new Error('Connection not approved'));
        }
      },
    };

    /**
     * We might see this at any point in the app, so only use `replace`
     * sometimes if the user is already looking at the approval sheet.
     */
    const shouldReplace = getActiveRoute()?.name === Routes.WALLET_CONNECT_APPROVAL_SHEET;
    const navigate = shouldReplace ? Navigation.replace : Navigation.handleAction;

    navigate(Routes.WALLET_CONNECT_APPROVAL_SHEET, routeParams);
  });
};

const findWalletForAddress = async (address: string) => {
  if (!address.trim()) {
    return Promise.reject(new Error('Invalid address'));
  }

  const selectedWallet = getWalletWithAccount(address);
  if (!selectedWallet) {
    return Promise.reject(new Error('Wallet not found'));
  }

  const isReadOnlyWallet = selectedWallet.type === walletTypes.readOnly;
  if (isReadOnlyWallet && !enableActionsOnReadOnlyWallet) {
    watchingAlert();
    return Promise.reject(new Error('This wallet is read-only.'));
  }

  return selectedWallet;
};

/**
 * Whether a declared chain ID (decimal or 0x hex) names the given chain. A missing or empty declaration is accepted.
 */
const isDeclaredChain = (declared: string | null | undefined, chainId: number) => {
  if (declared == null || declared === '') return true;
  try {
    return BigNumber.from(declared).eq(chainId);
  } catch {
    return false;
  }
};

class InvalidSigningRequestError extends Error {
  constructor() {
    super('Invalid request params');
  }
}

/**
 * Rejects a request that the signing sheet could not show as it would be signed, then one with no signing wallet.
 * Params are checked first, so an invalid request gets the same answer whatever accounts the app holds.
 * Returns the checksummed signing address.
 */
const assertSigningRequest = async (method: string, params: unknown, address: string): Promise<Address> => {
  if (!isValidSigningRequest(method, params, address)) {
    // Dapp input, not an app failure: kept out of error reporting.
    logger.warn(`[dappRequest]: rejected invalid params for ${method}`);
    throw new InvalidSigningRequestError();
  }
  await findWalletForAddress(address);
  return getAddress(address);
};

export const handleDappBrowserRequest = async (request: RequestData): Promise<string | Error> => {
  if (!isSigningMethod(request.payload.method)) throw new Error(`Unsupported signing method: ${request.payload.method}`);
  await assertSigningRequest(request.payload.method, request.payload.params, request.address);

  return new Promise((resolve, reject) => {
    const onSuccess = (result: string) => {
      resolve(result); // Resolve the promise with the result string
    };

    const onCancel = (error?: Error) => {
      if (error) {
        reject(error); // Reject the promise with the provided error
      } else {
        reject(new Error('Operation cancelled by the user.')); // Reject with a default error if none provided
      }
    };

    Navigation.handleAction(Routes.CONFIRM_REQUEST, {
      transactionDetails: request,
      onSuccess,
      onCancel,
      onCloseScreen: noop,
      chainId: request.chainId,
      address: request.address,
      source: RequestSource.BROWSER,
    });
  });
};

// Walletconnect
export const handleWalletConnectRequest = async (request: WalletconnectRequestData) => {
  const chainId = request?.walletConnectV2RequestValues?.chainId;
  if (!chainId) return;
  const address = request?.walletConnectV2RequestValues?.address;

  const onSuccess = async (result: string) => {
    if (request?.walletConnectV2RequestValues) {
      await handleSessionRequestResponse(request?.walletConnectV2RequestValues, {
        result: result,
        error: null,
      });
    }
    removeWalletConnectRequest({
      walletConnectRequestId: request.requestId,
    });
  };

  const onCancel = async (error?: Error) => {
    if (request?.requestId) {
      if (request?.walletConnectV2RequestValues) {
        await handleSessionRequestResponse(request?.walletConnectV2RequestValues, {
          result: null,
          error: error || 'User cancelled the request',
        });
      }
    }
    removeWalletConnectRequest({
      walletConnectRequestId: request.requestId,
    });
  };

  const onCloseScreen = (canceled: boolean) => {
    let type: WalletconnectResultType = request.payload?.method === SEND_TRANSACTION ? 'transaction' : 'sign';
    if (canceled) {
      type = `${type}-canceled`;
    }

    if (request?.walletConnectV2RequestValues?.onComplete) {
      InteractionManager.runAfterInteractions(() => {
        request?.walletConnectV2RequestValues?.onComplete?.(type);
      });
    }
  };

  hideWalletConnectToast();

  Navigation.handleAction(Routes.CONFIRM_REQUEST, {
    transactionDetails: request,
    onCancel,
    onSuccess,
    onCloseScreen,
    address,
    chainId,
    source: RequestSource.WALLETCONNECT,
  });
};
