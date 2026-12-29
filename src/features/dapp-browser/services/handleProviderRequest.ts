import { Alert } from 'react-native';

import { BigNumber } from '@ethersproject/bignumber';
import { debounce } from 'lodash';
import { UserRejectedRequestError } from 'viem';

import { handleDappBrowserConnectionPrompt, handleDappBrowserRequest } from '@/features/dapp-request/utils/requestNavigationHandlers';
import { getCachedDappMetadata, getDappMetadata } from '@/features/dapp/resources/dapp';
import { getDappHost } from '@/features/dapp/utils/dappUrls';
import { useBackendNetworksStore } from '@/features/network/stores/backendNetworksStore';
import { ChainId } from '@/features/network/types/backendNetworks';
import { isEvmChainId } from '@/features/network/types/supportedChainId';
import { getEvmSupportedChainIds } from '@/features/network/utils/evmNetwork';
import { time } from '@/framework/core/utils/time';
import { isValidUrl } from '@/framework/core/utils/url';
import { getProvider } from '@/handlers/web3';
import * as i18n from '@/languages';
import { logger } from '@/logger';
import Routes from '@/navigation/routesNames';
import { useNavigationStore } from '@/state/navigation/navigationStore';
import {
  handleProviderRequest,
  type AddEthereumChainProposedChain,
  type RequestArguments,
  type RequestResponse,
} from '@rainbow-me/provider';
import { type ActiveSession } from '@rainbow-me/provider/dist/references/appSession';
import { type Tab } from '@rainbow-me/provider/dist/references/messengers';

import { useAppSessionsStore } from '../stores/appSessionsStore';
import { type Messenger } from './AppMessenger';

export type ProviderRequestPayload = RequestArguments & {
  id: number;
  meta?: CallbackOptions;
};
export type ProviderResponse = RequestResponse;

export type ProviderRequestTransport = {
  send(payload: ProviderRequestPayload, { id }: { id: number }): Promise<RequestResponse>;
  reply(callback: (payload: ProviderRequestPayload, callbackOptions: CallbackOptions) => Promise<RequestResponse>): Promise<void>;
};

const skipRateLimitCheck = (method: string) =>
  [
    'eth_chainId',
    'eth_accounts',
    'eth_sendTransaction',
    'eth_signTransaction',
    'personal_sign',
    'eth_signTypedData',
    'eth_signTypedData_v3',
    'eth_signTypedData_v4',
    'wallet_watchAsset',
    'wallet_addEthereumChain',
    'wallet_switchEthereumChain',
    'eth_requestAccounts',
    'personal_ecRecover',
  ].includes(method) || method.startsWith('wallet_');

export interface IMessageSender {
  /**
   * The URL of the page or frame that opened the connection. If the sender is in an iframe, it will be iframe's URL not the URL of the page which hosts it.
   * @since Chrome 28.
   */
  url?: string | undefined;
  /** The tabs.Tab which opened the connection, if any. This property will only be present when the connection was opened from a tab (including content scripts), and only if the receiver is an extension, not an app. */
  tab?: Tab | undefined;
  /** The tabs.Tab which opened the connection, if any. This property will only be present when the connection was opened from a tab (including content scripts), and only if the receiver is an extension, not an app. */
  title?: string;
}

export type CallbackOptions = {
  /** The sender of the message. */
  sender: IMessageSender;
  /** The topic provided. */
  topic: string;
  /** An optional scoped identifier. */
  id?: number | string;
};

/**
 * Creates a generic transport that can be used to send and receive messages between extension scripts
 * under a given topic & set of types.
 *
 * @see https://www.notion.so/rainbowdotme/Cross-script-Messaging-141de5115294435f95e31b87abcf4314#3b63e155df6a4b71b0e6e74f7a2c416b
 */
export function createTransport<TPayload, TResponse>({ messenger, topic }: { messenger: Messenger; topic: string }) {
  if (!messenger.available) {
    console.error(`Messenger "${messenger.name}" is not available in this context.`);
  }
  return {
    async send(payload: TPayload, { id }: { id: number }) {
      return messenger.send<TPayload, TResponse>(topic, payload, { id });
    },
    async reply(callback: (payload: TPayload, callbackOptions: CallbackOptions) => Promise<TResponse>) {
      messenger.reply(topic, callback);
    },
  };
}

/**
 * Uses extensionMessenger to send messages to popup for the user to approve or reject
 * @param {PendingRequest} request
 * @param dappMethod The method the dapp called. The provider turns a chain switch into a connection when there is no session.
 * @returns {boolean}
 */
const messengerProviderRequestFn = async (messenger: Messenger, request: ProviderRequestPayload, dappMethod: string) => {
  const hostSessions = useAppSessionsStore.getState().getActiveSession({ host: getDappHost(request.meta?.sender.url) || '' });
  const appSession =
    hostSessions && hostSessions.sessions?.[hostSessions.activeSessionAddress]
      ? {
          address: hostSessions.activeSessionAddress,
          chainId: hostSessions.sessions[hostSessions.activeSessionAddress],
        }
      : null;

  if (request.method === 'eth_requestAccounts') {
    // eslint-disable-next-line @typescript-eslint/ban-ts-comment
    // @ts-ignore - chainId is not defined in the type
    let chainId = request.params?.[0]?.chainId ? BigNumber.from(request.params?.[0]?.chainId).toNumber() : undefined;
    if (chainId !== undefined && !isSupportedChainId(chainId)) {
      // Connecting on another chain would report a switch that did not happen.
      if (dappMethod === 'wallet_switchEthereumChain') rejectUnsupportedChain(chainId, dappMethod);

      // When connecting, the chain is only a suggestion: fall back to the default one.
      warnIgnoredUnsupportedChain({ chainId, method: dappMethod });
      chainId = undefined;
    }

    const dappData = await getDappMetadata({ url: getDappHost(request.meta?.sender.url) });
    const response = await handleDappBrowserConnectionPrompt({
      dappName: dappData?.appName || request.meta?.sender.title || '',
      dappUrl: request.meta?.sender.url || '',
      chainId,
      address: hostSessions?.activeSessionAddress || undefined,
    });

    if (!response || response instanceof Error) {
      throw new UserRejectedRequestError(Error('User rejected the request.'));
    }

    useAppSessionsStore.getState().addSession({
      host: getDappHost(request.meta?.sender.url) || '',
      address: response?.address,
      chainId: response.chainId,
      url: request.meta?.sender.url || '',
    });
    return response;
  } else {
    // Sessions can hold a chain we no longer support, or one saved before connecting checked it.
    const chainId = appSession?.chainId || ChainId.mainnet;
    if (!isSupportedChainId(chainId)) rejectUnsupportedChain(chainId, request.method);

    const origin = request.meta?.sender.url || '';
    const cached = getCachedDappMetadata(getDappHost(origin));

    const response = await handleDappBrowserRequest({
      dappName: cached?.appName || request.meta?.sender.title || origin,
      imageUrl: cached?.appLogo,
      address: appSession?.address || '',
      dappUrl: origin,
      payload: request,
      chainId,
    });

    return response as object;
  }
};

const isSupportedChainId = (chainId: number | string) => {
  const numericChainId = BigNumber.from(chainId).toNumber();
  return !!getEvmSupportedChainIds().find(chainId => chainId === numericChainId);
};
const getActiveSession = ({ host }: { host: string }): ActiveSession => {
  const hostSessions = useAppSessionsStore.getState().getActiveSession({ host });
  const appSession =
    hostSessions && hostSessions.sessions?.[hostSessions.activeSessionAddress]
      ? {
          address: hostSessions.activeSessionAddress,
          chainId: hostSessions.sessions[hostSessions.activeSessionAddress],
        }
      : null;

  if (!appSession) return null;

  return {
    address: appSession?.address || '',
    chainId: appSession.chainId,
  };
};

const checkRateLimitFn = async (host: string) => {
  // try {
  //   // Read from session
  //   let rateLimits = await SessionStorage.get('rateLimits');

  //   // Initialize if needed
  //   if (rateLimits === undefined) {
  //     rateLimits = {
  //       [host]: {
  //         perSecond: 0,
  //         perMinute: 0,
  //       },
  //     };
  //   }

  //   if (rateLimits[host] === undefined) {
  //     rateLimits[host] = {
  //       perSecond: 1,
  //       perMinute: 1,
  //     };
  //   } else {
  //     rateLimits[host] = {
  //       perSecond: rateLimits[host].perSecond + 1,
  //       perMinute: rateLimits[host].perMinute + 1,
  //     };
  //   }

  //   // Clear after 1 sec
  //   if (!secondTimer) {
  //     secondTimer = setTimeout(async () => {
  //       resetRateLimit(host, true);
  //     }, 1000);
  //   }

  //   if (!minuteTimer) {
  //     minuteTimer = // Clear after 1 min
  //       setTimeout(async () => {
  //         resetRateLimit(host, false);
  //       }, 60000);
  //   }

  //   // Write to session
  //   SessionStorage.set('rateLimits', rateLimits);

  //   // Check rate limits
  //   if (rateLimits[host].perSecond > MAX_REQUEST_PER_SECOND) {
  //     queueEventTracking(event.dappProviderRateLimit, {
  //       dappURL: host,
  //       typeOfLimitHit: 'perSecond',
  //       requests: rateLimits[host].perSecond,
  //     });
  //     return true;
  //   }

  //   if (rateLimits[host].perMinute > MAX_REQUEST_PER_MINUTE) {
  //     queueEventTracking(event.dappProviderRateLimit, {
  //       dappURL: host,
  //       typeOfLimitHit: 'perMinute',
  //       requests: rateLimits[host].perMinute,
  //     });
  //     return true;
  //   }
  //   return false;
  // } catch (error) {
  //   return false;
  // }

  return false;
};

// Debounce alert functions to guard against bad dapp implementations
const debouncedUnsupportedChainAlert = debounce(
  () => {
    const isDappBrowserFocused = useNavigationStore.getState().activeRoute === Routes.DAPP_BROWSER_SCREEN;
    if (isDappBrowserFocused) {
      Alert.alert(i18n.t(i18n.l.dapp_browser.provider_error.unsupported_chain));
    }
  },
  time.seconds(1),
  { leading: true, trailing: false }
);

// Warnings go to Sentry, and a dapp can repeat these requests without the user.
// Never log the params: they hold the message or transaction.
const debouncedUnsupportedChainWarning = (message: string) =>
  debounce((details: { chainId: number; method: string }) => logger.warn(message, details), time.seconds(1), {
    leading: true,
    trailing: false,
  });

const warnIgnoredUnsupportedChain = debouncedUnsupportedChainWarning('[dappBrowser]: ignored unsupported chain suggested by dapp');
const warnRejectedUnsupportedChain = debouncedUnsupportedChainWarning('[dappBrowser]: rejected request on unsupported chain');

/** Tells the user, and the dapp through the thrown error. */
const rejectUnsupportedChain = (chainId: number, method: string): never => {
  warnRejectedUnsupportedChain({ chainId, method });
  debouncedUnsupportedChainAlert();
  throw new Error('Chain Id not supported');
};

const debouncedNoActiveSessionAlert = debounce(
  () => {
    const isDappBrowserFocused = useNavigationStore.getState().activeRoute === Routes.DAPP_BROWSER_SCREEN;
    if (isDappBrowserFocused) {
      Alert.alert(i18n.t(i18n.l.dapp_browser.provider_error.no_active_session));
    }
  },
  time.seconds(1),
  { leading: true, trailing: false }
);

export const handleProviderRequestApp = ({ messenger, data, meta }: { messenger: Messenger; data: any; meta: any }) => {
  const providerRequestTransport = createTransport<ProviderRequestPayload, ProviderResponse>({ messenger, topic: 'providerRequest' });
  const isSupportedChain = (chainId: number) => isSupportedChainId(chainId);
  const getFeatureFlags = () => ({ custom_rpc: false });
  const messengerProviderRequest = (request: ProviderRequestPayload) => messengerProviderRequestFn(messenger, request, data.payload.method);
  const onAddEthereumChain = ({
    proposedChain,
    callbackOptions,
  }: {
    proposedChain: AddEthereumChainProposedChain;
    callbackOptions?: CallbackOptions;
  }): { chainAlreadyAdded: boolean } => {
    const { chainId } = proposedChain;
    if (isEvmChainId(Number(chainId)) && useBackendNetworksStore.getState().getDefaultChains()[Number(chainId)]) {
      // TODO - Open add / switch ethereum chain
      return { chainAlreadyAdded: true };
    } else {
      logger.debug(`[handleProviderRequestApp]: Dapp requested unsupported chain ${chainId}`);
      return { chainAlreadyAdded: false };
    }
  };

  const checkRateLimit = async ({ id, meta, method }: { id: number; meta: CallbackOptions; method: string }) => {
    const url = meta?.sender.url || '';
    const host = (isValidUrl(url) && getDappHost(url)) || '';
    if (!skipRateLimitCheck(method)) {
      const rateLimited = await checkRateLimitFn(host);
      if (rateLimited) {
        return { id, error: <Error>new Error('Rate Limit Exceeded') };
      }
    }
  };

  const onSwitchEthereumChainNotSupported = ({
    proposedChain,
  }: {
    proposedChain: AddEthereumChainProposedChain;
    callbackOptions?: CallbackOptions;
  }) => {
    const { chainId } = proposedChain;
    const supportedChain = isSupportedChainId(chainId);
    if (!supportedChain) {
      debouncedUnsupportedChainAlert();
    } else {
      debouncedNoActiveSessionAlert();
    }
    // console.warn('PROVIDER TODO: TODO SEND NOTIFICATION');
    // TODO SEND NOTIFICATION
    // inpageMessenger?.send('rainbow_ethereumChainEvent', {
    //     chainId: proposedChainId,
    //     chainName: chain?.name || 'NO NAME',
    //     status: !supportedChainId
    //       ? IN_DAPP_NOTIFICATION_STATUS.unsupported_network
    //       : IN_DAPP_NOTIFICATION_STATUS.no_active_session,
    //     extensionUrl,
    //     host,
    //   });
  };

  const onSwitchEthereumChainSupported = ({
    proposedChain,
    callbackOptions,
  }: {
    proposedChain: AddEthereumChainProposedChain;
    callbackOptions?: CallbackOptions;
  }) => {
    const { chainId } = proposedChain;
    const supportedChainId = getEvmSupportedChainIds().includes(Number(chainId));
    if (supportedChainId) {
      const host = getDappHost(callbackOptions?.sender.url) || '';
      const activeSession = getActiveSession({ host });
      if (activeSession) {
        useAppSessionsStore.getState().updateActiveSessionNetwork({ host: host, chainId: Number(chainId) });
        messenger.send(`chainChanged:${host}`, Number(chainId));
      }
      console.warn('PROVIDER TODO: TODO SEND NOTIFICATION');
    }
  };

  handleProviderRequest({
    providerRequestTransport,
    isSupportedChain,
    getFeatureFlags,
    messengerProviderRequest,
    onAddEthereumChain,
    checkRateLimit,
    onSwitchEthereumChainNotSupported,
    onSwitchEthereumChainSupported,
    getProvider,
    getActiveSession,
    getChainNativeCurrency: chainId => useBackendNetworksStore.getState().getChainsNativeAsset()[chainId],
  });

  messenger.dispatch({ data, meta });
};
