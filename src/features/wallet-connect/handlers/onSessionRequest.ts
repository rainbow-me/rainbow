import { Alert, Platform } from 'react-native';

import { formatJsonRpcError } from '@json-rpc-tools/utils';
import type { SignClientTypes } from '@walletconnect/types';

import { analytics } from '@/analytics';
import { isSigningMethod } from '@/features/dapp-request/utils/requestMethods';
import { handleWalletConnectRequest } from '@/features/dapp-request/utils/requestNavigationHandlers';
import { isValidSigningRequest } from '@/features/dapp-request/utils/requestPayload';
import { getCachedDappMetadata } from '@/features/dapp/resources/dapp';
import { maybeSignUri } from '@/handlers/imgix';
import WalletTypes from '@/helpers/walletTypes';
import * as i18n from '@/languages';
import { logger, RainbowError } from '@/logger';
import Navigation from '@/navigation/Navigation';
import Routes from '@/navigation/routesNames';
import { getWallets, getWalletWithAccount } from '@/state/wallets/walletsStore';

import { showErrorSheet } from '../components/showErrorSheet';
import { getWalletKitClient } from '../services/client';
import { maybeGoBackAndClearHasPendingRedirect, setHasPendingDeeplinkPendingRedirect } from '../services/pair';
import { addNewWalletConnectRequest } from '../stores/walletConnectRequestsStore';
import { RPCMethod, type WalletconnectRequestData, type WalletconnectResultType } from '../types';
import { isSupportedMethod, isSupportedSigningMethod, parseRPCParams } from '../utils/rpcParams';

const T = i18n.l.walletconnect;

// For WC v2
export async function onSessionRequest(event: SignClientTypes.EventArguments['session_request']) {
  setHasPendingDeeplinkPendingRedirect(true);
  const client = await getWalletKitClient();

  logger.debug(`[walletConnect]: session_request`, {}, logger.DebugContext.walletconnect);

  const { id, topic } = event;
  const { method: _method, params } = event.params.request;

  const method = _method as RPCMethod;

  logger.debug(`[walletConnect]: session_request method`, { method, params }, logger.DebugContext.walletconnect);

  // we allow eth sign for connections but we dont want to support actual signing
  if (method === RPCMethod.Sign) {
    await client.respondSessionRequest({
      topic,
      response: formatJsonRpcError(id, `Rainbow does not support legacy eth_sign`),
    });
    showErrorSheet({
      title: i18n.t(T.errors.generic_title),
      body: i18n.t(T.errors.eth_sign),
      sheetHeight: 270,
      onClose: maybeGoBackAndClearHasPendingRedirect,
    });
    return;
  }

  const rejectInvalidRequest = async (reason: string) => {
    logger.error(new RainbowError(`[walletConnect]: session_request exited, ${reason}`), { method });
    analytics.track(analytics.event.wcRequestFailed, { type: 'session_request', reason: `session_request exited, ${reason}` });

    await client.respondSessionRequest({
      topic,
      response: formatJsonRpcError(id, `Invalid RPC params`),
    });

    showErrorSheet({
      title: i18n.t(T.errors.generic_title),
      body: i18n.t(T.errors.request_invalid),
      sheetHeight: 270,
      onClose: maybeGoBackAndClearHasPendingRedirect,
    });
  };

  if (isSupportedMethod(method) && isSigningMethod(method)) {
    const { address, message } = parseRPCParams({
      method,
      params,
    });
    if (!address) {
      await rejectInvalidRequest('no valid address in the RPC params');
      return;
    }

    const allWallets = getWallets();

    logger.debug(
      `[walletConnect]: session_request method is supported`,
      { method, params, address, message },
      logger.DebugContext.walletconnect
    );

    if (isSupportedSigningMethod(method)) {
      logger.debug(`[walletConnect]: validating session_request signing method`);

      if (!message) {
        await rejectInvalidRequest('signing request had no address and/or messsage');
        return;
      }

      // for TS only, should never happen
      if (!allWallets) {
        logger.error(new RainbowError(`[walletConnect]: allWallets is null, this should never happen`));
        return;
      }

      const selectedWallet = getWalletWithAccount(address);

      const isReadOnly = selectedWallet?.type === WalletTypes.readOnly;
      if (!selectedWallet || isReadOnly) {
        logger.error(new RainbowError(`[walletConnect]: session_request exited, selectedWallet was falsy or read only`), {
          selectedWalletType: selectedWallet?.type,
        });

        const errorMessageBody = isReadOnly ? i18n.t(T.errors.read_only_wallet_on_signing_method) : i18n.t(T.errors.generic_error);

        analytics.track(analytics.event.wcRequestFailed, {
          type: 'read only wallet',
          reason: 'session_request exited, selectedWallet was falsy or read only',
        });

        await client.respondSessionRequest({
          topic,
          response: formatJsonRpcError(id, `Wallet is read-only`),
        });

        showErrorSheet({
          title: i18n.t(T.errors.generic_title),
          body: errorMessageBody,
          sheetHeight: 270,
          onClose: maybeGoBackAndClearHasPendingRedirect,
        });
        return;
      }
    }

    const session = Object.values(client.getActiveSessions() || {}).find(s => {
      return s.topic === topic;
    });

    // mostly a TS guard, pry won't happen
    if (!session) {
      logger.error(new RainbowError(`[walletConnect]: session_request topic was not found`));

      analytics.track(analytics.event.wcRequestFailed, { type: 'session_request', reason: 'session_request topic was not found' });

      await client.respondSessionRequest({
        topic,
        response: formatJsonRpcError(id, `Session not found`),
      });

      return;
    }

    // The dapp may only use accounts approved for this session (CAIP-10: `eip155:<chainId>:<address>`).
    const isSessionAccount = (session.namespaces.eip155?.accounts ?? []).some(
      account => account.split(':')[2]?.toLowerCase() === address.toLowerCase()
    );
    if (!isSessionAccount) {
      await rejectInvalidRequest('address is not an account of this session');
      return;
    }

    if (!isValidSigningRequest(method, params, address)) {
      await rejectInvalidRequest('params do not match the signing account');
      return;
    }

    const chainId = Number(event.params.chainId.split(':')[1]);

    logger.debug(`[walletConnect]: getting session for topic`, { session });

    logger.debug(`[walletConnect]: handling request`, {}, logger.DebugContext.walletconnect);

    const peerMeta = session.peer.metadata;

    const metadata = getCachedDappMetadata(peerMeta.url);
    const dappName = metadata?.appName || peerMeta.name || i18n.t(i18n.l.walletconnect.unknown_url);
    const dappImage = metadata?.appLogo || peerMeta?.icons?.[0];

    const request: WalletconnectRequestData = {
      clientId: session.topic, // I don't think this is used
      peerId: session.topic, // I don't think this is used
      requestId: event.id,
      dappName,
      dappScheme: 'unused in WC v2', // only used for deeplinks from WC v1
      dappUrl: peerMeta.url || 'Unknown URL',
      imageUrl: maybeSignUri(dappImage, { w: 200 }),
      address,
      chainId,
      payload: event.params.request,
      walletConnectV2RequestValues: {
        sessionRequestEvent: event,
        address,
        chainId,
        onComplete(type: WalletconnectResultType) {
          if (Platform.OS === 'ios') {
            Navigation.handleAction(Routes.WALLET_CONNECT_REDIRECT_SHEET, {
              type,
            });
          }

          maybeGoBackAndClearHasPendingRedirect({ delay: 300 });
        },
      },
    };

    const addedNewRequest = addNewWalletConnectRequest({ walletConnectRequest: request });
    if (addedNewRequest) {
      logger.debug(`[walletConnect]: navigating to CONFIRM_REQUEST sheet`, {}, logger.DebugContext.walletconnect);
      handleWalletConnectRequest(request);

      analytics.track(analytics.event.wcShowingSigningRequest, {
        dappName: request.dappName,
        dappUrl: request.dappUrl,
      });
    }
  } else {
    logger.error(new RainbowError(`[walletConnect]: received unsupported session_request RPC method`), {
      method,
    });

    analytics.track(analytics.event.wcRequestFailed, {
      type: `method not supported`,
      reason: 'received unsupported session_request RPC method',
      method: method,
    });

    try {
      await client.respondSessionRequest({
        topic,
        response: formatJsonRpcError(id, `Method ${method} not supported`),
      });
    } catch (e) {
      logger.error(new RainbowError(`[walletConnect]: error rejecting session_request`), {
        error: (e as Error).message,
      });
    }

    Alert.alert(
      i18n.t(T.errors.generic_title),
      i18n.t(T.errors.request_unsupported_methods),
      [{ text: i18n.t(T.errors.go_back), onPress: () => maybeGoBackAndClearHasPendingRedirect() }],
      { cancelable: true, onDismiss: maybeGoBackAndClearHasPendingRedirect }
    );
  }
}
