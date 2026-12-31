import { Wallet } from '@ethersproject/wallet';
import { address } from '@solana/addresses';
import { getBase64Decoder } from '@solana/codecs-strings';
import { type BaseStoreOptions, type StateCreator } from '@storesjs/stores';
import { type PublicClient } from 'viem';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { type SwapTokenListAsset } from '@/__swaps__/types/search';
import { rainbowToastsActions } from '@/components/rainbow-toast/useRainbowToastsStore';
import { createDelegationPublicClient } from '@/features/delegation/utils/calls';
import { BONK, SOLANA_USDC, TEST_SWAP_ASSETS } from '@/features/solana/core/__fixtures__/swapAssets';
import { encodeTransactionMessage } from '@/features/solana/core/__fixtures__/transactionMessage';
import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';
import { solanaToken, toRouteAsset } from '@/features/solana/core/swap';
import { assertSolanaSource, getEnabledSolanaAccount } from '@/features/wallet/data/enableSolanaAccount';
import { withSolanaSigner } from '@/features/wallet/data/loadSolanaSigner';
import { loadWallet } from '@/features/wallet/data/loadWallet';
import { getSolanaAccount } from '@/features/wallet/data/stores/accountMetadataStore';
import { getProvider } from '@/handlers/web3';
import { nonceActions } from '@/state/nonces';
import { pendingTransactionsActions, usePendingTransactionsStore } from '@/state/pendingTransactions';
import {
  ManagedExecutionFailedError,
  RelayExecutionStatus,
  type execute,
  type RelayService,
  type RouteSponsorship,
} from '@rainbow-me/solana-sdk';

import { type WalletTransaction } from './mvpSdk';
import { checkMvpExecution, executeMvpTrade, prepareSwapTrade } from './mvpTrades';
import { getRelayV2Transaction, updateRelayV2Transaction } from './pendingTransactions';
import { createSolanaRpcWithTimeout } from './solanaRpc';

// Install the clock before the store captures performance.now for persistence throttling.
vi.hoisted(() => vi.useFakeTimers());
afterAll(() => vi.useRealTimers());

const mocks = vi.hoisted(() => ({
  prepare: vi.fn(),
  execute: vi.fn(),
  status: vi.fn(),
  send: vi.fn(),
  balance: vi.fn(),
  baseBalance: vi.fn(),
  transactionCount: vi.fn(),
  tokenBalance: vi.fn(),
  tokenContract: vi.fn(),
  fee: vi.fn(),
  feeRequest: vi.fn(),
  minimumBalance: vi.fn(),
  solanaMessage: '',
  takeRouteReviewDetails: vi.fn(),
  rpcUrl: undefined as string | undefined,
  gasless: true,
  sponsorship: 'full' as RouteSponsorship,
  walletTransactions: [] as WalletTransaction[],
  willDelegate: false,
  relayExecute: vi.fn(),
  relay: undefined as RelayService | undefined,
  smartWallet: true,
  previewSmartWallet: true,
}));
vi.mock('@rainbow-me/solana-sdk', async original => {
  const sdk = await original<typeof import('@rainbow-me/solana-sdk')>();
  return {
    ...sdk,
    execute: { prepare: { route: mocks.prepare }, route: mocks.execute, status: mocks.status },
    delegation: {
      enable: () => (mocks.previewSmartWallet = true),
      disable: () => (mocks.previewSmartWallet = false),
      isEnabled: () => mocks.previewSmartWallet,
    },
    configure: vi.fn(options => {
      mocks.relay = options.relayService;
    }),
    createRelayService: vi.fn(options => ({ ...sdk.createRelayService(options), execute: mocks.relayExecute, getStatus: mocks.status })),
  };
});
// The library disables its default persistence delay in tests; exercise the native iOS timing.
vi.mock('@storesjs/stores', async original => {
  const stores = await original<typeof import('@storesjs/stores')>();
  return {
    ...stores,
    createBaseStore: <S>(initializer: StateCreator<S>, options?: BaseStoreOptions<S>) =>
      stores.createBaseStore(initializer, options?.storageKey ? { persistThrottleMs: 3000, ...options } : options),
  };
});
vi.mock('@/components/rainbow-toast/useRainbowToastsStore', () => ({ rainbowToastsActions: { handleTransaction: vi.fn() } }));
vi.mock('./solanaRpc', () => ({
  createSolanaRpcWithTimeout: vi.fn(() => ({
    getTokenAccountsByOwner: () => ({ send: mocks.send }),
    getBalance: () => ({ send: mocks.balance }),
    getFeeForMessage: mocks.feeRequest,
    getMinimumBalanceForRentExemption: () => ({ send: mocks.minimumBalance }),
  })),
}));
vi.mock('./mvpSdk', async original => ({
  ...(await original<typeof import('./mvpSdk')>()),
  takeRouteReviewDetails: mocks.takeRouteReviewDetails,
}));
vi.mock('react-native-dotenv', () => ({
  RAINBOW_RELAY_API_KEY: 'test',
  RAINBOW_RELAY_URL: 'https://reference-relay.example.invalid',
  RAINBOW_RELAY_QUOTE_SIGNER: '0x0000000000000000000000000000000000000001',
}));
vi.mock('@/resources/platform/client', () => ({ getPlatformClient: () => ({}) }));
vi.mock('@/state/wallets/walletsStore', () => ({ useWalletsStore: {} }));
vi.mock('@/logger', () => ({ logger: { DebugContext: { sdk: 'sdk' }, createServiceLogger: () => ({}) } }));
vi.mock('@/resources/assets/assets', () => ({ parseGoldskyAddressAsset: vi.fn(), parseGoldskyAsset: vi.fn() }));
vi.mock('@/features/delegation/utils/willDelegate', () => ({ canUseDelegatedExecution: () => mocks.smartWallet }));
vi.mock('@/features/delegation/utils/calls', () => ({ createDelegationPublicClient: vi.fn() }));
vi.mock('@/features/wallet/data/enableSolanaAccount', () => ({
  assertSolanaSource: vi.fn(),
  getEnabledSolanaAccount: vi.fn(),
  getSolanaSource: vi.fn(),
}));
vi.mock('@/features/wallet/data/loadWallet', () => ({ loadWallet: vi.fn() }));
vi.mock('@/features/wallet/data/loadSolanaSigner', () => ({ withSolanaSigner: vi.fn() }));
vi.mock('@/features/wallet/data/stores/accountMetadataStore', () => ({ getSolanaAccount: vi.fn() }));
vi.mock('@/handlers/web3', () => ({ getProvider: vi.fn() }));
vi.mock('@/state/nonces', () => ({ nonceActions: { getNonce: vi.fn(), setNonce: vi.fn() } }));
vi.mock('@ethersproject/contracts', () => ({
  Contract: class {
    balanceOf = mocks.tokenBalance;
    constructor(...args: unknown[]) {
      mocks.tokenContract(...args);
    }
  },
}));
vi.mock('@/features/network/stores/backendNetworksStore', () => ({
  useBackendNetworksStore: {
    getState: () => ({
      isSponsorshipEligible: (chainId: number) => chainId !== 1,
      getChainsName: () => ({ 1: 'mainnet', 8453: 'base', [SOLANA_CHAIN_ID]: 'solana' }),
      getDefaultChains: () => (mocks.rpcUrl ? { [SOLANA_CHAIN_ID]: { rpcUrls: { default: { http: [mocks.rpcUrl] } } } } : {}),
    }),
  },
}));

const wallet = Wallet.fromMnemonic('abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about');
const account = {
  walletId: 'test',
  index: 0,
  namespace: 'solana' as const,
  version: 1 as const,
  sourceEvmAddress: wallet.address,
  address: address('HAgk14JpMQLgt6rVgv7cBQFJWFto5Dqxi472uT3DKpqk'),
};
const executionId = `0x${'01'.repeat(32)}` as const;
const messageBytes = encodeTransactionMessage(account.address);
/** What a wallet must keep after a swap it pays for. */
const MINIMUM_BALANCE = 329_600n;

function getAttempt(id = executionId) {
  const transaction = getRelayV2Transaction(account.sourceEvmAddress, id);
  return transaction ? { executionId: transaction.relayExecutionId, ...transaction.relayV2 } : null;
}

/** The pending-transaction watcher confirms swaps; this applies the same update. */
function confirmFromWatcher() {
  updateRelayV2Transaction(account.sourceEvmAddress, executionId, { status: RelayExecutionStatus.Confirmed });
}

function submitToRelay(id = executionId) {
  if (!mocks.relay) throw new Error('Missing configured relay');
  return mocks.relay.execute({ executionId: id, approval: { kind: 'provider', signature: '0x', walletResults: [] } });
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.rpcUrl = 'https://rpc.rainbow.me/v1/1399811149/test-key';
  mocks.gasless = true;
  mocks.sponsorship = 'full';
  mocks.walletTransactions = [];
  mocks.willDelegate = false;
  mocks.smartWallet = true;
  mocks.previewSmartWallet = true;
  pendingTransactionsActions.clearPendingTransactions();
  vi.mocked(getEnabledSolanaAccount).mockReturnValue(account);
  vi.mocked(getSolanaAccount).mockReturnValue(account);
  vi.mocked(loadWallet).mockResolvedValue(wallet);
  vi.mocked(withSolanaSigner).mockImplementation(async (_account, operation) =>
    operation({ address: address(account.address), signTransactionMessage: vi.fn() })
  );
  vi.mocked(getProvider).mockReturnValue({
    getBalance: mocks.baseBalance,
    getTransactionCount: mocks.transactionCount,
  } as unknown as ReturnType<typeof getProvider>);
  mocks.baseBalance.mockResolvedValue(1000000000000000000n);
  mocks.tokenBalance.mockResolvedValue(1000000n);
  mocks.feeRequest.mockReturnValue({ send: mocks.fee });
  mocks.fee.mockResolvedValue({ value: 5000n });
  mocks.minimumBalance.mockResolvedValue(MINIMUM_BALANCE);
  mocks.solanaMessage = getBase64Decoder().decode(messageBytes);
  mocks.takeRouteReviewDetails.mockImplementation(() => ({
    solanaMessage: mocks.solanaMessage,
    willDelegate: mocks.willDelegate,
    walletTransactions: mocks.walletTransactions,
  }));
  mocks.balance.mockResolvedValue({ value: 13_686_013n });
  mocks.relayExecute.mockResolvedValue({ status: 'PENDING', updatedAtMs: 1 });
  mocks.execute.mockImplementation(prepared => submitToRelay(prepared.executionId));
  mocks.send.mockResolvedValue({
    value: [
      {
        account: {
          data: {
            parsed: {
              info: {
                owner: account.address,
                mint: BONK,
                tokenAmount: { amount: '20000000000' },
              },
            },
          },
        },
      },
    ],
  });
  mocks.prepare.mockImplementation(async params => {
    // The Go relayer refuses a gasless route that it would fund itself, or that the wallet has to send.
    if (params.gasless && !mocks.gasless) throw sponsorshipUnavailable;
    return preparedRoute(params);
  });
  mocks.status.mockRejectedValue(new Error('Status unavailable'));
});

const sponsorshipUnavailable = Object.assign(new Error('Sponsorship unavailable'), { code: 'SPONSORSHIP_UNAVAILABLE' });

function preparedRoute(params: Parameters<typeof execute.prepare.route>[0]) {
  if (params.source.amount.kind !== 'exact-input') throw new Error('Expected an exact input');
  return {
    kind: 'route.managed',
    executionId,
    review: {
      gasless: mocks.gasless,
      sponsorship: mocks.sponsorship,
      feeEstimate: { totalAmountUsd: 0.5, sponsoredAmountUsd: 0.5 },
      inputAmount: params.source.amount.input,
      expiresAt: BigInt(Math.floor(Date.now() / 1000) + 60),
      output: {
        asset: params.destination.asset,
        amount: 100n,
        minimumAmount: 95n,
        decimals:
          params.destination.asset.kind === 'native'
            ? params.destination.asset.location === 'evm'
              ? 18
              : 9
            : params.destination.asset.address === BONK
              ? 5
              : 6,
      },
    },
  };
}

afterEach(async () => {
  await vi.runOnlyPendingTimersAsync();
});

describe('expired unsubmitted execution recovery', () => {
  const notFound = { code: 'EXECUTION_NOT_FOUND', message: 'Execution not found' };

  it.each(['base-eth', 'sol'] as const)('recovers an interrupted %s submission after persistence and expiry', async route => {
    const trade = await prepareSwapTrade(TEST_SWAP_ASSETS[route], TEST_SWAP_ASSETS.usdc, '0.001');
    mocks.relayExecute.mockRejectedValueOnce(new Error('connection lost'));
    await expect(executeMvpTrade(trade)).rejects.toThrow('connection lost');
    const expiresAtMs = Number(trade.prepared.review.expiresAt) * 1000;
    expect(getAttempt()).toMatchObject({ expiresAtMs, status: 'SUBMISSION_UNCERTAIN' });

    const { name, storage, version } = usePendingTransactionsStore.persist.getOptions();
    if (!name || !storage) throw new Error('Execution persistence is not configured');
    await vi.advanceTimersByTimeAsync(5000);
    const saved = await storage.getItem(name);
    expect(saved?.state.pendingTransactions?.[account.sourceEvmAddress]?.[0].relayV2?.expiresAtMs).toBe(expiresAtMs);
    pendingTransactionsActions.clearPendingTransactions();
    await storage.setItem(name, { ...usePendingTransactionsStore.getState(), ...saved?.state }, version);
    await vi.advanceTimersByTimeAsync(5000);
    await usePendingTransactionsStore.persist.rehydrate();
    await expect(prepareSwapTrade(TEST_SWAP_ASSETS[route], TEST_SWAP_ASSETS.usdc, '0.001')).resolves.toBeDefined();

    vi.setSystemTime(expiresAtMs);
    mocks.status.mockRejectedValue(notFound);
    await expect(checkMvpExecution(account.sourceEvmAddress, executionId)).resolves.toMatchObject({ executionId, status: 'FAILED' });
    expect(getAttempt()).toBeNull();
    expect(rainbowToastsActions.handleTransaction).toHaveBeenCalledWith(
      expect.objectContaining({ relayExecutionId: executionId, status: 'failed' })
    );
    await expect(prepareSwapTrade(TEST_SWAP_ASSETS[route], TEST_SWAP_ASSETS.usdc, '0.001')).resolves.toBeDefined();
  });

  it('retains a missing execution before expiry without blocking new swaps', async () => {
    const trade = await prepareSwapTrade(TEST_SWAP_ASSETS['base-eth'], TEST_SWAP_ASSETS.sol, '0.001');
    await executeMvpTrade(trade);
    mocks.status.mockRejectedValue(notFound);
    await expect(checkMvpExecution(account.sourceEvmAddress, executionId)).rejects.toBe(notFound);
    expect(getAttempt()?.status).toBe('PENDING');
    await expect(prepareSwapTrade(TEST_SWAP_ASSETS['base-eth'], TEST_SWAP_ASSETS.sol, '0.001')).resolves.toBeDefined();
  });

  it.each([new Error('timeout'), { status: 404 }, new Error('EXECUTION_NOT_FOUND')])(
    'retains expired attempts for ambiguous status errors: %j',
    async error => {
      const trade = await prepareSwapTrade(TEST_SWAP_ASSETS['base-eth'], TEST_SWAP_ASSETS.sol, '0.001');
      await executeMvpTrade(trade);
      vi.setSystemTime(Number(trade.prepared.review.expiresAt) * 1000);
      mocks.status.mockRejectedValue(error);
      await expect(checkMvpExecution(account.sourceEvmAddress, executionId)).rejects.toBe(error);
      expect(getAttempt()?.status).toBe('PENDING');
      await expect(prepareSwapTrade(TEST_SWAP_ASSETS['base-eth'], TEST_SWAP_ASSETS.sol, '0.001')).resolves.toBeDefined();
    }
  );

  it('keeps polling an accepted execution after quote expiry without blocking new swaps', async () => {
    const trade = await prepareSwapTrade(TEST_SWAP_ASSETS['base-eth'], TEST_SWAP_ASSETS.sol, '0.001');
    await executeMvpTrade(trade);
    vi.setSystemTime(Number(trade.prepared.review.expiresAt) * 1000);
    mocks.status.mockResolvedValueOnce({ executionId, status: 'PENDING' });
    await checkMvpExecution(account.sourceEvmAddress, executionId);
    await expect(prepareSwapTrade(TEST_SWAP_ASSETS['base-eth'], TEST_SWAP_ASSETS.sol, '0.001')).resolves.toBeDefined();
    confirmFromWatcher();
    await expect(prepareSwapTrade(TEST_SWAP_ASSETS['base-eth'], TEST_SWAP_ASSETS.sol, '0.001')).resolves.toBeDefined();
  });
});

describe('swap execution lifecycle', () => {
  it('retains ambiguous submissions and prevents resubmitting the same execution while allowing new swaps', async () => {
    const trade = await prepareSwapTrade(TEST_SWAP_ASSETS['base-eth'], TEST_SWAP_ASSETS.sol, '0.001');
    mocks.relayExecute.mockRejectedValueOnce(new Error('network interrupted'));
    await expect(executeMvpTrade(trade)).rejects.toThrow('network interrupted');
    expect(getAttempt()?.executionId).toBe(executionId);
    expect(getAttempt()?.status).toBe('SUBMISSION_UNCERTAIN');
    await expect(prepareSwapTrade(TEST_SWAP_ASSETS['base-eth'], TEST_SWAP_ASSETS.sol, '0.001')).resolves.toBeDefined();
    await expect(executeMvpTrade(trade)).rejects.toThrow('already submitted');
    confirmFromWatcher();
    await expect(prepareSwapTrade(TEST_SWAP_ASSETS['base-eth'], TEST_SWAP_ASSETS.sol, '0.001')).resolves.toBeDefined();
    expect(mocks.execute).toHaveBeenCalledTimes(1);
  });

  it.each(['base-eth', 'sol', 'bonk'] as const)('keeps an accepted %s pending when a separate status request fails', async route => {
    const trade = await prepareSwapTrade(TEST_SWAP_ASSETS[route], TEST_SWAP_ASSETS.usdc, '0.001');
    mocks.status.mockRejectedValueOnce(new Error('status unavailable'));
    await expect(executeMvpTrade(trade)).resolves.toBeUndefined();
    expect(mocks.status).not.toHaveBeenCalled();
    expect(getAttempt()).toMatchObject({ executionId, status: 'PENDING' });
    await expect(checkMvpExecution(account.sourceEvmAddress, executionId)).rejects.toThrow('status unavailable');
    expect(getAttempt()?.status).toBe('PENDING');
    await expect(prepareSwapTrade(TEST_SWAP_ASSETS[route], TEST_SWAP_ASSETS.usdc, '0.001')).resolves.toBeDefined();
    await expect(executeMvpTrade(trade)).rejects.toThrow('already submitted');
    confirmFromWatcher();
    expect(rainbowToastsActions.handleTransaction).toHaveBeenLastCalledWith(
      expect.objectContaining({ relayExecutionId: executionId, status: 'confirmed' })
    );
    await expect(prepareSwapTrade(TEST_SWAP_ASSETS[route], TEST_SWAP_ASSETS.usdc, '0.001')).resolves.toBeDefined();
  });

  it.each(['base-eth', 'sol', 'bonk'] as const)(
    'removes a %s swap that the relay reports as failed before it reached the chain',
    async route => {
      const trade = await prepareSwapTrade(TEST_SWAP_ASSETS[route], TEST_SWAP_ASSETS.usdc, '0.001');
      const error = new ManagedExecutionFailedError(executionId, { code: 'INSUFFICIENT_SPONSOR_BALANCE', message: 'Sponsor unavailable' });
      mocks.relayExecute.mockRejectedValueOnce(error);
      mocks.status.mockResolvedValueOnce({ status: RelayExecutionStatus.Failed, updatedAtMs: 1 });
      await expect(executeMvpTrade(trade)).rejects.toBe(error);
      expect(getAttempt()).toBeNull();
      expect(rainbowToastsActions.handleTransaction).toHaveBeenCalledWith(
        expect.objectContaining({ relayExecutionId: executionId, status: 'failed' })
      );
      await expect(prepareSwapTrade(TEST_SWAP_ASSETS[route], TEST_SWAP_ASSETS.usdc, '0.001')).resolves.toBeDefined();
      await expect(executeMvpTrade(trade)).rejects.toThrow('already submitted');
    }
  );

  it('keeps a Solana swap that landed and then failed, although the SDK error has no signature', async () => {
    const trade = await prepareSwapTrade(TEST_SWAP_ASSETS.sol, TEST_SWAP_ASSETS['base-eth'], '0.001');
    const error = new ManagedExecutionFailedError(executionId, { code: 'ROUTE_FAILED' });
    mocks.relayExecute.mockRejectedValueOnce(error);
    mocks.status.mockResolvedValueOnce({
      status: RelayExecutionStatus.Failed,
      updatedAtMs: 1,
      onchain: { source: { kind: 'solana', cluster: 'mainnet-beta', signatures: ['landed-signature'] } },
    });
    await expect(executeMvpTrade(trade)).rejects.toBe(error);
    expect(getRelayV2Transaction(account.sourceEvmAddress, executionId)).toMatchObject({ hash: 'landed-signature', status: 'failed' });
  });

  it('preserves confirmation across an SDK relay retry and completion', async () => {
    const trade = await prepareSwapTrade(TEST_SWAP_ASSETS['base-eth'], TEST_SWAP_ASSETS.sol, '0.001');
    mocks.execute.mockImplementationOnce(async () => {
      await submitToRelay();
      confirmFromWatcher();
      await submitToRelay();
      return { executionId };
    });
    await executeMvpTrade(trade);
    expect(rainbowToastsActions.handleTransaction).toHaveBeenLastCalledWith(
      expect.objectContaining({ relayExecutionId: executionId, status: 'confirmed' })
    );
  });

  it('refuses changed selection after authentication, before submission', async () => {
    const trade = await prepareSwapTrade(TEST_SWAP_ASSETS['base-eth'], TEST_SWAP_ASSETS.sol, '0.001');
    vi.mocked(loadWallet).mockImplementationOnce(async () => {
      vi.mocked(assertSolanaSource).mockImplementation(() => {
        throw new Error('account changed');
      });
      return wallet;
    });
    await expect(executeMvpTrade(trade)).rejects.toThrow('account changed');
    expect(mocks.execute).not.toHaveBeenCalled();
    expect(getAttempt()).toBeNull();
  });
});

describe('normal swap UI SDK entry points', () => {
  it.each(['sol', 'usdc', 'bonk'] as const)('prepares a variable Base ETH amount to %s and uses the EVM signer', async output => {
    const trade = await prepareSwapTrade(TEST_SWAP_ASSETS['base-eth'], TEST_SWAP_ASSETS[output], '0.000123');
    expect(mocks.prepare).toHaveBeenCalledWith(
      expect.objectContaining({
        account: wallet.address,
        sponsorship: 'preferred',
        source: { asset: toRouteAsset(TEST_SWAP_ASSETS['base-eth']), amount: { kind: 'exact-input', input: 123000000000000n } },
        destination: { asset: toRouteAsset(TEST_SWAP_ASSETS[output]), recipient: account.address },
      })
    );
    await executeMvpTrade(trade);
    expect(mocks.execute.mock.calls[0][0]).toBe(trade.prepared);
    expect(mocks.execute.mock.calls[0][1].signer).toBe(wallet);
  });
  it('rejects an unfunded Base buy before preparing or unlocking', async () => {
    mocks.baseBalance.mockResolvedValue(1n);
    await expect(prepareSwapTrade(TEST_SWAP_ASSETS['base-eth'], TEST_SWAP_ASSETS['bonk'], '0.001')).rejects.toThrow('Insufficient ETH');
    expect(mocks.prepare).not.toHaveBeenCalled();
    expect(loadWallet).not.toHaveBeenCalled();
  });
  it('rechecks Base funds after unlock and never submits when the balance was spent', async () => {
    const trade = await prepareSwapTrade(TEST_SWAP_ASSETS['base-eth'], TEST_SWAP_ASSETS['bonk'], '0.001');
    mocks.baseBalance.mockResolvedValue(1n);
    await expect(executeMvpTrade(trade)).rejects.toThrow('Insufficient ETH');
    expect(mocks.execute).not.toHaveBeenCalled();
    expect(getAttempt()).toBeNull();
  });
  it('prepares sponsored token swaps with no SOL and native swaps using the full balance', async () => {
    mocks.balance.mockResolvedValue({ value: 0n });
    expect((await prepareSwapTrade(TEST_SWAP_ASSETS['bonk'], TEST_SWAP_ASSETS['usdc'], '1')).networkFee).toBe(0n);
    mocks.balance.mockResolvedValue({ value: 1000000n });
    const trade = await prepareSwapTrade(TEST_SWAP_ASSETS['sol'], TEST_SWAP_ASSETS['bonk'], '0.001');
    expect(trade.networkFee).toBe(0n);
    const sign = vi.fn().mockResolvedValue(new Uint8Array(64));
    vi.mocked(withSolanaSigner).mockImplementation(async (_account, operation) =>
      operation({ address: address(account.address), signTransactionMessage: sign })
    );
    mocks.execute.mockImplementation(async (_prepared, client) =>
      client.signer.signTransactionMessage({ cluster: 'mainnet', messageBytes })
    );
    await executeMvpTrade(trade);
    expect(sign).toHaveBeenCalledOnce();
    expect(mocks.fee).not.toHaveBeenCalled();
    mocks.balance.mockResolvedValue({ value: 999999n });
    pendingTransactionsActions.clearPendingTransactions();
    await expect(prepareSwapTrade(TEST_SWAP_ASSETS['sol'], TEST_SWAP_ASSETS['bonk'], '0.001')).rejects.toThrow('Insufficient SOL');
  });
  it('rechecks SOL funds before signing a sponsored swap', async () => {
    mocks.balance.mockResolvedValue({ value: 1_000_000n });
    const trade = await prepareSwapTrade(TEST_SWAP_ASSETS['sol'], TEST_SWAP_ASSETS['bonk'], '0.001');
    const sign = vi.fn().mockResolvedValue(new Uint8Array(64));
    vi.mocked(withSolanaSigner).mockImplementation(async (_account, operation) =>
      operation({ address: address(account.address), signTransactionMessage: sign })
    );
    mocks.execute.mockImplementation(async (_prepared, client) => {
      await client.signer.signTransactionMessage({ cluster: 'mainnet', messageBytes });
      return submitToRelay();
    });
    mocks.balance.mockResolvedValue({ value: 999_999n });
    await expect(executeMvpTrade(trade)).rejects.toThrow('Insufficient SOL');
    expect(mocks.execute).toHaveBeenCalledOnce();
    expect(sign).not.toHaveBeenCalled();
    expect(mocks.relayExecute).not.toHaveBeenCalled();
  });
  it.each(['base-eth', 'sol'] as const)('rejects a %s quote at its exact expiry before unlocking the wallet', async input => {
    const trade = await prepareSwapTrade(TEST_SWAP_ASSETS[input], TEST_SWAP_ASSETS['bonk'], '0.001');
    vi.setSystemTime(Number(trade.prepared.review.expiresAt) * 1000);
    await expect(executeMvpTrade(trade)).rejects.toThrow('Quote expired');
    expect(loadWallet).not.toHaveBeenCalled();
    expect(withSolanaSigner).not.toHaveBeenCalled();
    expect(mocks.execute).not.toHaveBeenCalled();
  });
  it('needs the cached Solana message only when the wallet pays the network fee', async () => {
    mocks.takeRouteReviewDetails.mockImplementation(() => {
      throw new Error('Missing review details');
    });
    const trade = await prepareSwapTrade(TEST_SWAP_ASSETS['sol'], TEST_SWAP_ASSETS['bonk'], '0.001');
    expect(trade).toMatchObject({ networkFee: 0n, accountReserve: 0n });
    mocks.gasless = false;
    await expect(prepareSwapTrade(TEST_SWAP_ASSETS['sol'], TEST_SWAP_ASSETS['bonk'], '0.001')).rejects.toThrow('Missing review details');
  });
  it('does not fall back to wallet-paid fees for unrelated errors', async () => {
    mocks.prepare.mockRejectedValueOnce(new Error('Route unavailable'));
    await expect(prepareSwapTrade(TEST_SWAP_ASSETS['sol'], TEST_SWAP_ASSETS['bonk'], '0.001')).rejects.toThrow('Route unavailable');
    expect(mocks.prepare).toHaveBeenCalledOnce();
    expect(withSolanaSigner).not.toHaveBeenCalled();
  });
  it('blocks identity swaps and token amounts above the balance', async () => {
    await expect(prepareSwapTrade(TEST_SWAP_ASSETS['sol'], TEST_SWAP_ASSETS['sol'], '1')).rejects.toThrow('different tokens');
    await expect(prepareSwapTrade(TEST_SWAP_ASSETS['bonk'], TEST_SWAP_ASSETS['sol'], '9999999')).rejects.toThrow('Insufficient BONK');
    expect(mocks.prepare).not.toHaveBeenCalled();
  });
  it('rejects a quote if the account changes during preparation', async () => {
    mocks.prepare.mockImplementationOnce(async params => {
      vi.mocked(assertSolanaSource).mockImplementation(() => {
        throw new Error('account changed');
      });
      return preparedRoute(params);
    });
    await expect(prepareSwapTrade(TEST_SWAP_ASSETS['base-eth'], TEST_SWAP_ASSETS['bonk'], '0.001')).rejects.toThrow('account changed');
    expect(loadWallet).not.toHaveBeenCalled();
  });
  it('uses the Solana signer and validates the actual fee before signing the reviewed message', async () => {
    mocks.gasless = false;
    const sign = vi.fn().mockResolvedValue(new Uint8Array(64));
    vi.mocked(withSolanaSigner).mockImplementation(async (_account, operation) =>
      operation({ address: address(account.address), signTransactionMessage: sign })
    );
    mocks.execute.mockImplementation(async (_prepared, client) =>
      client.signer.signTransactionMessage({ cluster: 'mainnet', messageBytes })
    );
    const trade = await prepareSwapTrade(TEST_SWAP_ASSETS['sol'], TEST_SWAP_ASSETS['bonk'], '0.001');
    await executeMvpTrade(trade);
    expect(mocks.fee).toHaveBeenCalledTimes(2);
    expect(mocks.feeRequest).toHaveBeenNthCalledWith(1, mocks.solanaMessage, { commitment: 'confirmed' });
    expect(mocks.feeRequest).toHaveBeenNthCalledWith(2, mocks.solanaMessage, { commitment: 'confirmed' });
    expect(sign).toHaveBeenCalledOnce();
    expect(loadWallet).not.toHaveBeenCalled();
  });
  it('does not sign when the actual fee exceeds the remaining SOL, and releases the unsigned attempt', async () => {
    mocks.gasless = false;
    const sign = vi.fn();
    vi.mocked(withSolanaSigner).mockImplementation(async (_account, operation) =>
      operation({ address: address(account.address), signTransactionMessage: sign })
    );
    mocks.fee.mockResolvedValue({ value: 99999999n });
    mocks.execute.mockImplementation(async (_prepared, client) =>
      client.signer.signTransactionMessage({ cluster: 'mainnet', messageBytes })
    );
    const trade = await prepareSwapTrade(TEST_SWAP_ASSETS['sol'], TEST_SWAP_ASSETS['bonk'], '0.001');
    await expect(executeMvpTrade(trade)).rejects.toThrow('Insufficient SOL');
    expect(sign).not.toHaveBeenCalled();
    expect(getAttempt()).toBeNull();
  });
  it('retains uncertain submissions after the signed Solana request reaches the relay', async () => {
    const sign = vi.fn().mockResolvedValue(new Uint8Array(64));
    vi.mocked(withSolanaSigner).mockImplementation(async (_account, operation) =>
      operation({ address: address(account.address), signTransactionMessage: sign })
    );
    mocks.execute.mockImplementation(async (_prepared, client) => {
      await client.signer.signTransactionMessage({ cluster: 'mainnet', messageBytes });
      return submitToRelay();
    });
    mocks.relayExecute.mockRejectedValueOnce(new Error('network unavailable'));
    const trade = await prepareSwapTrade(TEST_SWAP_ASSETS['sol'], TEST_SWAP_ASSETS['bonk'], '0.001');
    await expect(executeMvpTrade(trade)).rejects.toThrow('network unavailable');
    expect(getAttempt()?.status).toBe('SUBMISSION_UNCERTAIN');
    await expect(prepareSwapTrade(TEST_SWAP_ASSETS['base-eth'], TEST_SWAP_ASSETS['bonk'], '0.001')).resolves.toBeDefined();
  });
});

it.each([
  ['sol', 'usdc'],
  ['sol', 'bonk'],
  ['usdc', 'sol'],
  ['usdc', 'bonk'],
  ['bonk', 'sol'],
  ['bonk', 'usdc'],
] as const)('prepares the distinct Solana pair %s → %s with the correct mint and decimals', async (input, output) => {
  if (input === 'usdc')
    mocks.send.mockResolvedValue({
      value: [
        {
          account: {
            data: {
              parsed: {
                info: {
                  owner: account.address,
                  mint: SOLANA_USDC,
                  tokenAmount: { amount: '5000000' },
                },
              },
            },
          },
        },
      ],
    });
  const { amount, rawAmount } = {
    sol: { amount: '0.001', rawAmount: 1_000_000n },
    usdc: { amount: '1', rawAmount: 1_000_000n },
    bonk: { amount: '1', rawAmount: 100_000n },
  }[input];
  const trade = await prepareSwapTrade(TEST_SWAP_ASSETS[input], TEST_SWAP_ASSETS[output], amount);
  expect(trade.input).toBe(rawAmount);
  expect(mocks.prepare).toHaveBeenCalledWith(
    expect.objectContaining({
      account: account.address,
      source: { asset: toRouteAsset(TEST_SWAP_ASSETS[input]), amount: { kind: 'exact-input', input: trade.input } },
      destination: { asset: toRouteAsset(TEST_SWAP_ASSETS[output]), recipient: account.address },
      sponsorship: 'preferred',
    })
  );
  expect(mocks.prepare.mock.calls[0][0].gasless).toBe(true);
});

it('estimates the reviewed Solana message fee, ignoring the sponsored provider subtotal', async () => {
  mocks.gasless = false;
  mocks.fee.mockResolvedValueOnce({ value: 15000n }).mockResolvedValueOnce({ value: 25000n });
  const first = await prepareSwapTrade(TEST_SWAP_ASSETS['bonk'], TEST_SWAP_ASSETS['sol'], '100000');
  const second = await prepareSwapTrade(TEST_SWAP_ASSETS['bonk'], TEST_SWAP_ASSETS['sol'], '100000');
  expect(first.networkFee).toBe(15000n);
  expect(second.networkFee).toBe(25000n);
  expect(withSolanaSigner).not.toHaveBeenCalled();
  expect(mocks.execute).not.toHaveBeenCalled();
});

it('reports zero user-paid network fees for the required gasless Base route without a Solana fee RPC', async () => {
  const trade = await prepareSwapTrade(TEST_SWAP_ASSETS['base-eth'], TEST_SWAP_ASSETS['sol'], '0.001');
  expect(trade.networkFee).toBe(0n);
  expect(mocks.fee).not.toHaveBeenCalled();
});

it.each([null, new Error('RPC unavailable')])('does not offer a Solana review with an unknown fee: %s', async value => {
  mocks.gasless = false;
  if (value instanceof Error) mocks.fee.mockRejectedValueOnce(value);
  else mocks.fee.mockResolvedValueOnce({ value });
  await expect(prepareSwapTrade(TEST_SWAP_ASSETS['bonk'], TEST_SWAP_ASSETS['sol'], '100000')).rejects.toThrow();
  expect(withSolanaSigner).not.toHaveBeenCalled();
  expect(mocks.execute).not.toHaveBeenCalled();
});

describe('relay submission boundary', () => {
  it.each(['base-eth', 'sol', 'bonk'] as const)('allows a fresh %s quote after SDK preflight fails', async route => {
    const trade = await prepareSwapTrade(TEST_SWAP_ASSETS[route], TEST_SWAP_ASSETS.usdc, '0.001');
    mocks.execute.mockRejectedValueOnce(new Error('Quote needs refreshing'));
    await expect(executeMvpTrade(trade)).rejects.toThrow('Quote needs refreshing');
    expect(mocks.relayExecute).not.toHaveBeenCalled();
    expect(getAttempt()).toBeNull();
    await expect(prepareSwapTrade(TEST_SWAP_ASSETS[route], TEST_SWAP_ASSETS.usdc, '0.001')).resolves.toBeDefined();
    await expect(executeMvpTrade(trade)).rejects.toThrow('already submitted');
  });

  it.each(['base-eth', 'sol'] as const)('allows a fresh normal %s swap after SDK preflight fails', async input => {
    const trade = await prepareSwapTrade(TEST_SWAP_ASSETS[input], TEST_SWAP_ASSETS.bonk, '0.001');
    mocks.execute.mockRejectedValueOnce(new Error('Quote needs refreshing'));
    await expect(executeMvpTrade(trade)).rejects.toThrow('Quote needs refreshing');
    expect(getAttempt()).toBeNull();
    await expect(prepareSwapTrade(TEST_SWAP_ASSETS[input], TEST_SWAP_ASSETS.bonk, '0.001')).resolves.toBeDefined();
    // A failed execution must not leave a callback attached to the relay.
    await submitToRelay();
    expect(getAttempt()).toBeNull();
  });

  it('queues before relay dispatch and uses the shared persistence delay', async () => {
    usePendingTransactionsStore.persist.clearStorage();
    const { name, storage } = usePendingTransactionsStore.persist.getOptions();
    if (!name || !storage) throw new Error('Execution persistence is not configured');
    const trade = await prepareSwapTrade(TEST_SWAP_ASSETS['base-eth'], TEST_SWAP_ASSETS['bonk'], '0.001');
    mocks.execute.mockImplementationOnce(async () => {
      expect(getAttempt()).toBeNull();
      return submitToRelay();
    });
    mocks.relayExecute.mockImplementationOnce(async () => {
      expect(getAttempt()).toMatchObject({ executionId, status: 'SUBMISSION_UNCERTAIN' });
      expect((await storage.getItem(name))?.state.pendingTransactions?.[account.sourceEvmAddress]).toBeUndefined();
      throw new Error('Response lost');
    });
    await expect(executeMvpTrade(trade)).rejects.toThrow('Response lost');
    await vi.advanceTimersByTimeAsync(3000);
    expect((await storage.getItem(name))?.state.pendingTransactions?.[account.sourceEvmAddress]?.[0]).toMatchObject({
      relayExecutionId: executionId,
      relayV2: { status: 'SUBMISSION_UNCERTAIN' },
    });
    await expect(prepareSwapTrade(TEST_SWAP_ASSETS['sol'], TEST_SWAP_ASSETS['bonk'], '0.001')).resolves.toBeDefined();
  });

  it('does not block new quotes when signing succeeds but no request reaches the relay', async () => {
    const sign = vi.fn().mockResolvedValue(new Uint8Array(64));
    vi.mocked(withSolanaSigner).mockImplementation(async (_account, operation) =>
      operation({ address: address(account.address), signTransactionMessage: sign })
    );
    const trade = await prepareSwapTrade(TEST_SWAP_ASSETS['sol'], TEST_SWAP_ASSETS['bonk'], '0.001');
    mocks.execute.mockImplementationOnce(async (_prepared, client) => {
      await client.signer.signTransactionMessage({ cluster: 'mainnet', messageBytes });
      throw new Error('Stopped before relay submission');
    });
    await expect(executeMvpTrade(trade)).rejects.toThrow('Stopped before relay submission');
    expect(sign).toHaveBeenCalledOnce();
    expect(mocks.relayExecute).not.toHaveBeenCalled();
    expect(getAttempt()).toBeNull();
    await expect(prepareSwapTrade(TEST_SWAP_ASSETS['sol'], TEST_SWAP_ASSETS['bonk'], '0.001')).resolves.toBeDefined();
  });
});

it('buys an arbitrary token descriptor using its mint and precision, then sells it through the same signer path', async () => {
  const mint = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN';
  const asset: SwapTokenListAsset = {
    ...TEST_SWAP_ASSETS.usdc,
    uniqueId: `${mint}_${SOLANA_CHAIN_ID}`,
    name: 'Jupiter',
    symbol: 'JUP',
    decimals: 6,
    address: address(mint),
  };
  const buy = await prepareSwapTrade(TEST_SWAP_ASSETS['base-eth'], asset, '0.001');
  expect(mocks.prepare.mock.calls[0][0].destination).toEqual({ asset: solanaToken(address(mint)), recipient: account.address });
  await executeMvpTrade(buy);
  expect(mocks.execute.mock.calls[0][0]).toBe(buy.prepared);
  pendingTransactionsActions.clearPendingTransactions();

  mocks.send.mockResolvedValue({
    value: [{ account: { data: { parsed: { info: { owner: account.address, mint, tokenAmount: { amount: '1234567' } } } } } }],
  });
  const sell = await prepareSwapTrade(asset, TEST_SWAP_ASSETS.sol, '1.234567');
  expect(mocks.prepare.mock.lastCall?.[0].source).toEqual({
    asset: solanaToken(address(mint)),
    amount: { kind: 'exact-input', input: 1234567n },
  });
  await executeMvpTrade(sell);
  expect(withSolanaSigner).toHaveBeenCalled();
  expect(mocks.execute.mock.lastCall?.[0]).toBe(sell.prepared);
});

describe('shared pending queue', () => {
  it('retains an uncertain swap while submitting another, and restores both after restart', async () => {
    const first = await prepareSwapTrade(TEST_SWAP_ASSETS.sol, TEST_SWAP_ASSETS.usdc, '0.001');
    mocks.relayExecute.mockRejectedValueOnce(new Error('response lost'));
    await expect(executeMvpTrade(first)).rejects.toThrow('response lost');
    const secondId = `0x${'02'.repeat(32)}` as const;
    mocks.prepare.mockResolvedValueOnce({ ...first.prepared, executionId: secondId });
    const second = await prepareSwapTrade(TEST_SWAP_ASSETS.sol, TEST_SWAP_ASSETS.usdc, '0.001');
    await executeMvpTrade(second);
    expect(usePendingTransactionsStore.getState().getPendingTransactions(account.sourceEvmAddress)).toMatchObject([
      { relayExecutionId: executionId, status: 'pending', relayV2: { status: 'SUBMISSION_UNCERTAIN' } },
      { relayExecutionId: secondId, status: 'pending', relayV2: { status: 'PENDING' } },
    ]);
    expect(mocks.relayExecute).toHaveBeenCalledTimes(2);
    const { name, storage, version } = usePendingTransactionsStore.persist.getOptions();
    if (!storage || !name) throw new Error('Missing persistence');
    await vi.advanceTimersByTimeAsync(3000);
    const saved = await storage.getItem(name);
    if (!saved) throw new Error('Missing saved queue');
    pendingTransactionsActions.clearPendingTransactions();
    await storage.setItem(name, { ...usePendingTransactionsStore.getState(), ...saved.state }, version);
    await vi.advanceTimersByTimeAsync(3000);
    await usePendingTransactionsStore.persist.rehydrate();
    expect(usePendingTransactionsStore.getState().getPendingTransactions(account.sourceEvmAddress)).toHaveLength(2);
    if (second.sourceChain !== 'solana') throw new Error('Expected Solana route');
    await expect(executeMvpTrade({ ...second, prepared: { ...second.prepared } })).rejects.toThrow('already submitted');
    mocks.status.mockResolvedValueOnce({ status: 'FAILED', updatedAtMs: Date.now() });
    await checkMvpExecution(account.sourceEvmAddress, executionId);
    expect(usePendingTransactionsStore.getState().getPendingTransactions(account.sourceEvmAddress)).toMatchObject([
      { relayExecutionId: secondId, relayV2: { status: 'PENDING' } },
    ]);
  });

  it('does not restore a pending record when an older status request finishes after confirmation', async () => {
    const trade = await prepareSwapTrade(TEST_SWAP_ASSETS.sol, TEST_SWAP_ASSETS.usdc, '0.001');
    await executeMvpTrade(trade);
    let finishOldStatus!: (value: unknown) => void;
    mocks.status.mockImplementationOnce(
      () =>
        new Promise(resolve => {
          finishOldStatus = resolve;
        })
    );
    const oldCheck = checkMvpExecution(account.sourceEvmAddress, executionId);
    confirmFromWatcher();
    finishOldStatus({ status: 'PENDING', updatedAtMs: Date.now() });
    await oldCheck;
    expect(getAttempt()?.status).toBe('CONFIRMED');
    expect(rainbowToastsActions.handleTransaction).toHaveBeenLastCalledWith(expect.objectContaining({ status: 'confirmed' }));
  });

  it('keeps another account independent of an uncertain submission', async () => {
    const first = await prepareSwapTrade(TEST_SWAP_ASSETS.sol, TEST_SWAP_ASSETS.usdc, '0.001');
    mocks.relayExecute.mockRejectedValueOnce(new Error('response lost'));
    await expect(executeMvpTrade(first)).rejects.toThrow('response lost');
    const secondAccount = { ...account, walletId: 'other', sourceEvmAddress: '0x0000000000000000000000000000000000000002' };
    vi.mocked(getEnabledSolanaAccount).mockReturnValue(secondAccount);
    vi.mocked(getSolanaAccount).mockReturnValue(secondAccount);
    const secondId = `0x${'02'.repeat(32)}` as const;
    mocks.prepare.mockResolvedValueOnce({ ...first.prepared, executionId: secondId });
    const second = await prepareSwapTrade(TEST_SWAP_ASSETS.sol, TEST_SWAP_ASSETS.usdc, '0.001');
    await executeMvpTrade(second);
    expect(usePendingTransactionsStore.getState().getPendingTransactions(account.sourceEvmAddress)).toHaveLength(1);
    expect(usePendingTransactionsStore.getState().getPendingTransactions(secondAccount.sourceEvmAddress)).toHaveLength(1);
  });
});

describe('routes across EVM and Solana', () => {
  it('checks and spends ERC-20 funds without requiring native ETH', async () => {
    mocks.baseBalance.mockResolvedValue(0n);
    const input = TEST_SWAP_ASSETS['base-usdc'];
    const trade = await prepareSwapTrade(input, TEST_SWAP_ASSETS.sol, '0.5');
    expect(mocks.tokenContract).toHaveBeenCalledWith(input.address, expect.any(Array), expect.anything());
    expect(mocks.tokenBalance).toHaveBeenCalledWith(account.sourceEvmAddress);
    expect(mocks.prepare).toHaveBeenCalledWith(
      expect.objectContaining({
        source: { asset: toRouteAsset(input), amount: { kind: 'exact-input', input: 500000n } },
        destination: { asset: toRouteAsset(TEST_SWAP_ASSETS.sol), recipient: account.address },
      })
    );
    await executeMvpTrade(trade);
    expect(mocks.execute).toHaveBeenCalledWith(trade.prepared, expect.objectContaining({ chainId: 8453 }));
    expect(getRelayV2Transaction(account.sourceEvmAddress, executionId)?.changes?.[0]?.asset).toMatchObject({
      address: input.address,
      chainId: 8453,
      decimals: 6,
      isNativeAsset: false,
    });
    expect(mocks.baseBalance).not.toHaveBeenCalled();
  });
  it('uses the selected EVM network for balance, preparation and signing', async () => {
    const trade = await prepareSwapTrade(TEST_SWAP_ASSETS['mainnet-eth'], TEST_SWAP_ASSETS.sol, '0.001');
    await executeMvpTrade(trade);
    expect(getProvider).toHaveBeenCalledWith({ chainId: 1 });
    expect(mocks.execute).toHaveBeenCalledWith(trade.prepared, expect.objectContaining({ chainId: 1 }));
    expect(getRelayV2Transaction(account.sourceEvmAddress, executionId)?.chainId).toBe(1);
  });
  it.each(['base-eth', 'base-usdc'] as const)('sends Solana output to the paired EVM address for %s', async output => {
    const trade = await prepareSwapTrade(TEST_SWAP_ASSETS.sol, TEST_SWAP_ASSETS[output], '0.001');
    expect(mocks.prepare).toHaveBeenCalledWith(
      expect.objectContaining({
        destination: { asset: toRouteAsset(TEST_SWAP_ASSETS[output]), recipient: account.sourceEvmAddress },
      })
    );
    await executeMvpTrade(trade);
    expect(getRelayV2Transaction(account.sourceEvmAddress, executionId)).toMatchObject({
      chainId: 1399811149,
      from: account.address,
      to: account.sourceEvmAddress,
      changes: [
        expect.objectContaining({ asset: expect.objectContaining({ chainId: 1399811149 }) }),
        expect.objectContaining({ asset: expect.objectContaining({ chainId: 8453, decimals: TEST_SWAP_ASSETS[output].decimals }) }),
      ],
    });
  });
  it('allows EVM to EVM routes with distinct source and destination chains', async () => {
    const trade = await prepareSwapTrade(TEST_SWAP_ASSETS['mainnet-eth'], TEST_SWAP_ASSETS['base-usdc'], '0.001');
    await executeMvpTrade(trade);
    expect(getRelayV2Transaction(account.sourceEvmAddress, executionId)).toMatchObject({ chainId: 1, to: account.sourceEvmAddress });
  });
  it('blocks ERC-20 overspending and propagates a failed balance read', async () => {
    await expect(prepareSwapTrade(TEST_SWAP_ASSETS['base-usdc'], TEST_SWAP_ASSETS.sol, '2')).rejects.toThrow('Insufficient USDC');
    mocks.tokenBalance.mockRejectedValueOnce(new Error('RPC unavailable'));
    await expect(prepareSwapTrade(TEST_SWAP_ASSETS['base-usdc'], TEST_SWAP_ASSETS.sol, '0.5')).rejects.toThrow('RPC unavailable');
    expect(mocks.prepare).not.toHaveBeenCalled();
  });
});

it('retains the original selected tokens and their metadata through preparation and submission', async () => {
  const input = {
    ...TEST_SWAP_ASSETS['base-usdc'],
    highLiquidity: true,
    rainbowMetadataId: 123,
    mainnetAddress: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48' as const,
    colors: { primary: '#2775CA', fallback: '#111111' },
    networks: {
      ...TEST_SWAP_ASSETS['base-usdc'].networks,
      1: { address: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48' as const, decimals: 6 },
    },
  };
  const output = { ...TEST_SWAP_ASSETS.sol, isRainbowCurated: true, colors: { primary: '#9945FF' } };
  const originalInput = structuredClone(input);
  const originalOutput = structuredClone(output);
  const trade = await prepareSwapTrade(input, output, '0.5');
  expect(trade.inputAsset).toBe(input);
  expect(trade.outputAsset).toBe(output);
  await executeMvpTrade(trade);
  expect(input).toEqual(originalInput);
  expect(output).toEqual(originalOutput);
  const transaction = getRelayV2Transaction(account.sourceEvmAddress, trade.prepared.executionId);
  expect(transaction?.changes?.[0]?.asset).toMatchObject({
    address: input.address,
    uniqueId: input.uniqueId,
    networks: input.networks,
    colors: input.colors,
    mainnet_address: input.mainnetAddress,
  });
  expect(transaction?.changes?.[1]?.asset).toMatchObject({
    address: output.address,
    uniqueId: output.uniqueId,
    colors: output.colors,
  });
});

it('records the swap through the shared transaction converter with raw input and quoted output amounts', async () => {
  const trade = await prepareSwapTrade(TEST_SWAP_ASSETS.sol, TEST_SWAP_ASSETS['base-usdc'], '0.001');
  await executeMvpTrade(trade);
  const transaction = getRelayV2Transaction(account.sourceEvmAddress, executionId);
  expect(transaction).toMatchObject({
    description: TEST_SWAP_ASSETS.sol.name,
    network: 'solana',
    asset: { uniqueId: TEST_SWAP_ASSETS.sol.uniqueId },
    changes: [{ value: '1000000' }, { value: trade.prepared.review.output.amount.toString() }],
  });
  expect(transaction?.nonce).toBeUndefined();
});

it('keeps a confirmed swap in Activity when the relay reports no source hash', async () => {
  await executeMvpTrade(await prepareSwapTrade(TEST_SWAP_ASSETS['base-usdc'], TEST_SWAP_ASSETS.sol, '0.001'));
  confirmFromWatcher();
  expect(usePendingTransactionsStore.getState().getTransactionsInReverseOrder(account.sourceEvmAddress)).toMatchObject([
    { hash: executionId, status: 'confirmed' },
  ]);
});

describe('Smart Wallet setting', () => {
  it.each([true, false])('gives the preview SDK the saved setting before each EVM quote: %s', async enabled => {
    mocks.smartWallet = enabled;
    mocks.previewSmartWallet = !enabled;
    const prepare = mocks.prepare.getMockImplementation();
    mocks.prepare.mockImplementationOnce(params => {
      expect(mocks.previewSmartWallet).toBe(enabled);
      return prepare?.(params);
    });
    const trade = await prepareSwapTrade(TEST_SWAP_ASSETS['base-eth'], TEST_SWAP_ASSETS.sol, '0.001');
    await expect(executeMvpTrade(trade)).resolves.toBeUndefined();
    expect(mocks.prepare).toHaveBeenCalledOnce();
  });

  it('requires a new quote when the setting changes before signing', async () => {
    const trade = await prepareSwapTrade(TEST_SWAP_ASSETS['base-eth'], TEST_SWAP_ASSETS.sol, '0.001');
    mocks.smartWallet = false;
    await expect(executeMvpTrade(trade)).rejects.toThrow('Smart Wallet setting changed');
    expect(mocks.execute).not.toHaveBeenCalled();
    expect(getAttempt()).toBeNull();
  });
});

describe('failed submission', () => {
  const notFound = Object.assign(new Error('Execution not found'), { code: 'EXECUTION_NOT_FOUND' });

  it('marks an expired swap the relay no longer knows as failed, so the screen can report the error', async () => {
    const trade = await prepareSwapTrade(TEST_SWAP_ASSETS.sol, TEST_SWAP_ASSETS.usdc, '0.001');
    mocks.relayExecute.mockImplementationOnce(async () => {
      vi.setSystemTime(Number(trade.prepared.review.expiresAt) * 1000);
      throw new Error('Quote expired');
    });
    mocks.status.mockRejectedValueOnce(notFound);
    await expect(executeMvpTrade(trade)).rejects.toThrow('Quote expired');
    expect(getAttempt()).toBeNull();
    expect(rainbowToastsActions.handleTransaction).toHaveBeenCalledWith(expect.objectContaining({ status: 'failed' }));
  });

  it('keeps a swap pending when the relay accepted it but its response was lost', async () => {
    const trade = await prepareSwapTrade(TEST_SWAP_ASSETS.sol, TEST_SWAP_ASSETS.usdc, '0.001');
    mocks.relayExecute.mockRejectedValueOnce(new Error('Response lost'));
    mocks.status.mockResolvedValueOnce({ status: 'PENDING', updatedAtMs: Date.now() });
    await expect(executeMvpTrade(trade)).rejects.toThrow('Response lost');
    expect(getAttempt()?.status).toBe('PENDING');
  });

  it('leaves a swap that already confirmed for the watcher, so its balances are refreshed', async () => {
    const trade = await prepareSwapTrade(TEST_SWAP_ASSETS.sol, TEST_SWAP_ASSETS.usdc, '0.001');
    mocks.relayExecute.mockRejectedValueOnce(new Error('Response lost'));
    mocks.status.mockResolvedValueOnce({ status: 'CONFIRMED', updatedAtMs: Date.now() });
    await expect(executeMvpTrade(trade)).rejects.toThrow('Response lost');
    expect(usePendingTransactionsStore.getState().getPendingTransactions(account.sourceEvmAddress)).toHaveLength(1);
  });

  it('keeps an unexpired unknown swap uncertain', async () => {
    const trade = await prepareSwapTrade(TEST_SWAP_ASSETS.sol, TEST_SWAP_ASSETS.usdc, '0.001');
    mocks.relayExecute.mockRejectedValueOnce(new Error('Response lost'));
    mocks.status.mockRejectedValueOnce(notFound);
    await expect(executeMvpTrade(trade)).rejects.toThrow('Response lost');
    expect(getAttempt()?.status).toBe('SUBMISSION_UNCERTAIN');
  });
});

describe('backend Solana RPC', () => {
  it('uses the current backend URL for reads after metadata refreshes', async () => {
    await prepareSwapTrade(TEST_SWAP_ASSETS.sol, TEST_SWAP_ASSETS.bonk, '0.001');
    expect(createSolanaRpcWithTimeout).toHaveBeenLastCalledWith(mocks.rpcUrl);

    mocks.rpcUrl = 'https://rpc.rainbow.me/v2/1399811149/test-key';
    await prepareSwapTrade(TEST_SWAP_ASSETS.sol, TEST_SWAP_ASSETS.bonk, '0.001');
    expect(createSolanaRpcWithTimeout).toHaveBeenLastCalledWith(mocks.rpcUrl);
    expect(withSolanaSigner).not.toHaveBeenCalled();
  });

  it('passes the current backend RPC client to SDK execution', async () => {
    const trade = await prepareSwapTrade(TEST_SWAP_ASSETS.sol, TEST_SWAP_ASSETS.bonk, '0.001');
    mocks.rpcUrl = 'https://rpc.rainbow.me/v2/1399811149/test-key';
    await executeMvpTrade(trade);
    expect(createSolanaRpcWithTimeout).toHaveBeenLastCalledWith(mocks.rpcUrl);
    expect(mocks.execute.mock.lastCall?.[1].rpc).toBe(vi.mocked(createSolanaRpcWithTimeout).mock.results.at(-1)?.value);
  });

  it('rejects unavailable backend RPC before reading balances or unlocking a signer', async () => {
    mocks.rpcUrl = undefined;
    await expect(prepareSwapTrade(TEST_SWAP_ASSETS.sol, TEST_SWAP_ASSETS.bonk, '0.001')).rejects.toThrow('Solana RPC is unavailable');
    expect(createSolanaRpcWithTimeout).not.toHaveBeenCalled();
    expect(mocks.balance).not.toHaveBeenCalled();
    expect(withSolanaSigner).not.toHaveBeenCalled();
  });

  it('can retry execution after unavailable metadata stops before signing', async () => {
    const trade = await prepareSwapTrade(TEST_SWAP_ASSETS.sol, TEST_SWAP_ASSETS.bonk, '0.001');
    const rpcUrl = mocks.rpcUrl;
    mocks.rpcUrl = undefined;
    await expect(executeMvpTrade(trade)).rejects.toThrow('Solana RPC is unavailable');
    expect(withSolanaSigner).not.toHaveBeenCalled();
    expect(mocks.execute).not.toHaveBeenCalled();
    expect(getAttempt()).toBeNull();

    mocks.rpcUrl = rpcUrl;
    await expect(executeMvpTrade(trade)).resolves.toBeUndefined();
    expect(mocks.execute).toHaveBeenCalledOnce();
  });
});

it.each([true, false])('carries the prepared EVM activation requirement into swap review: %s', async willDelegate => {
  mocks.willDelegate = willDelegate;
  const evmTrade = await prepareSwapTrade(TEST_SWAP_ASSETS['base-eth'], TEST_SWAP_ASSETS.sol, '0.001');
  expect(evmTrade).toMatchObject({ sourceChain: 'evm', willDelegate });
  const solanaTrade = await prepareSwapTrade(TEST_SWAP_ASSETS.sol, TEST_SWAP_ASSETS['base-eth'], '0.001');
  expect(solanaTrade.sourceChain).toBe('solana');
  expect(solanaTrade).not.toHaveProperty('willDelegate');
});

describe('unsponsored swaps', () => {
  const deposit = {
    chainId: 1,
    to: '0x4cd00e387622c35bddb9b4c962c136462338bc31',
    data: '0x',
    value: 0n,
    gas: 100_000n,
    maxFeePerGas: 1_000_000_000n,
    maxPriorityFeePerGas: 100_000_000n,
  } satisfies WalletTransaction;
  const depositFee = 100_000_000_000_000n;
  const getBlock = vi.fn();

  beforeEach(() => {
    getBlock.mockReset().mockResolvedValue({ baseFeePerGas: 400_000_000n });
    vi.mocked(createDelegationPublicClient).mockReturnValue({ getBlock } as unknown as PublicClient);
  });

  function useWalletPaidRoute(transactions: WalletTransaction[] = [deposit]) {
    mocks.gasless = false;
    mocks.sponsorship = 'none';
    mocks.walletTransactions = transactions;
  }

  it.each([
    ['mainnet-eth', 'sol', undefined, undefined],
    ['base-eth', 'sol', undefined, 'preferred'],
    ['base-usdc', 'sol', undefined, 'preferred'],
    ['sol', 'usdc', true, 'preferred'],
    ['sol', 'mainnet-eth', true, 'preferred'],
  ] as const)('requests %s to %s with gasless=%s and sponsorship=%s', async (input, output, gasless, sponsorship) => {
    const trade = await prepareSwapTrade(TEST_SWAP_ASSETS[input], TEST_SWAP_ASSETS[output], '0.001');
    expect(mocks.prepare).toHaveBeenCalledOnce();
    expect(mocks.prepare.mock.calls[0][0].gasless).toBe(gasless);
    expect(mocks.prepare.mock.calls[0][0].sponsorship).toBe(sponsorship);
    expect(trade).toMatchObject({ networkFee: 0n, accountReserve: 0n, hasEnoughFundsForGas: true });
  });

  it.each(['none', 'partial'] as const)('accepts a gasless Base route with %s sponsorship', async sponsorship => {
    mocks.sponsorship = sponsorship;
    const trade = await prepareSwapTrade(TEST_SWAP_ASSETS['base-eth'], TEST_SWAP_ASSETS.sol, '0.001');
    expect(trade).toMatchObject({ networkFee: 0n, prepared: { review: { gasless: true, sponsorship } } });
    await expect(executeMvpTrade(trade)).resolves.toBeUndefined();
  });

  it('lets the wallet pay for a Base route the relay cannot make gasless, with one request', async () => {
    useWalletPaidRoute([{ ...deposit, chainId: 8453 }]);
    const trade = await prepareSwapTrade(TEST_SWAP_ASSETS['base-usdc'], TEST_SWAP_ASSETS.bonk, '0.001');
    expect(mocks.prepare).toHaveBeenCalledOnce();
    expect(trade).toMatchObject({ networkFee: depositFee, accountReserve: 0n });
  });

  it('lets the wallet pay when the relay refuses a gasless Solana route', async () => {
    useWalletPaidRoute([]);
    const trade = await prepareSwapTrade(TEST_SWAP_ASSETS.sol, TEST_SWAP_ASSETS.bonk, '0.001');
    expect(mocks.prepare.mock.calls.map(([params]) => params.gasless)).toEqual([true, undefined]);
    expect(trade).toMatchObject({ networkFee: 5000n, estimatedNetworkFee: 5000n, accountReserve: MINIMUM_BALANCE });
  });

  it.each([
    ['the base fee plus the priority fee', { baseFeePerGas: 400_000_000n }, 500_000_000n],
    ['no more than the maximum', { baseFeePerGas: 5_000_000_000n }, 1_000_000_000n],
    ['the maximum when the network has no base fee', { baseFeePerGas: null }, 1_000_000_000n],
    ['the maximum when the base fee fails to load', null, 1_000_000_000n],
  ])('estimates the fee with the gas values from the quote: %s', async (_, block, gasPrice) => {
    if (block) getBlock.mockResolvedValue(block);
    else getBlock.mockRejectedValue(new Error('offline'));
    useWalletPaidRoute();
    mocks.baseBalance.mockResolvedValue(1_000_000_000_000_000n + depositFee - 1n);
    const trade = await prepareSwapTrade(TEST_SWAP_ASSETS['mainnet-eth'], TEST_SWAP_ASSETS.sol, '0.001');
    // The balance check still covers the most the wallet can pay.
    expect(trade).toMatchObject({ networkFee: depositFee, estimatedNetworkFee: 100_000n * gasPrice, hasEnoughFundsForGas: false });
  });

  it.each(['mainnet-eth', 'base-eth'] as const)(
    'refuses a %s quote that looks gasless but makes the wallet send a transaction',
    async input => {
      mocks.walletTransactions = [deposit];
      await expect(prepareSwapTrade(TEST_SWAP_ASSETS[input], TEST_SWAP_ASSETS.sol, '0.001')).rejects.toThrow('unexpected network fee');
    }
  );

  it.each([
    ['sol', '0.001', 1_000_000n],
    ['bonk', '1', 0n],
  ] as const)(
    'needs the minimum wallet balance on top of the fee to swap %s, at quote time and before signing',
    async (input, amount, sol) => {
      useWalletPaidRoute([]);
      const sign = vi.fn();
      vi.mocked(withSolanaSigner).mockImplementation(async (_account, operation) =>
        operation({ address: account.address, signTransactionMessage: sign })
      );
      mocks.execute.mockImplementation(async (_prepared, client) =>
        client.signer.signTransactionMessage({ cluster: 'mainnet', messageBytes })
      );
      const required = sol + 5000n + MINIMUM_BALANCE;
      mocks.balance.mockResolvedValue({ value: required });
      const trade = await prepareSwapTrade(TEST_SWAP_ASSETS[input], TEST_SWAP_ASSETS.usdc, amount);
      expect(trade.hasEnoughFundsForGas).toBe(true);
      mocks.balance.mockResolvedValue({ value: required - 1n });
      expect((await prepareSwapTrade(TEST_SWAP_ASSETS[input], TEST_SWAP_ASSETS.usdc, amount)).hasEnoughFundsForGas).toBe(false);
      await expect(executeMvpTrade(trade)).rejects.toThrow('Insufficient SOL for the swap and network fee');
      expect(sign).not.toHaveBeenCalled();
    }
  );

  it('adds up the approval and swap transactions, estimating what the provider leaves out', async () => {
    const publicClient = {
      getBlock,
      estimateGas: vi.fn().mockResolvedValue(50_000n),
      estimateFeesPerGas: vi.fn().mockResolvedValue({ maxFeePerGas: 2_000_000_000n, maxPriorityFeePerGas: 1n }),
    };
    vi.mocked(createDelegationPublicClient).mockReturnValue(publicClient as unknown as PublicClient);
    useWalletPaidRoute([{ ...deposit, gas: undefined, maxFeePerGas: undefined, maxPriorityFeePerGas: undefined }, deposit]);
    const trade = await prepareSwapTrade(TEST_SWAP_ASSETS['mainnet-eth'], TEST_SWAP_ASSETS.sol, '0.001');
    expect(trade.networkFee).toBe(60_000n * 2_000_000_000n + depositFee);
    expect(trade.estimatedNetworkFee).toBe(60_000n * 400_000_001n + 100_000n * 500_000_000n);
    expect(publicClient.estimateGas).toHaveBeenCalledOnce();
    expect(publicClient.estimateFeesPerGas).toHaveBeenCalledOnce();
  });

  it.each([
    ['the priority fee the SDK would use', { maxFeePerGas: 9_000_000_000n, maxPriorityFeePerGas: 200_000_000n }, 600_000_000n],
    ['the maximum when that fails to load', null, 1_000_000_000n],
  ])('estimates a quote that only leaves out the priority fee with %s', async (_, fees, gasPrice) => {
    const estimateFeesPerGas = fees ? vi.fn().mockResolvedValue(fees) : vi.fn().mockRejectedValue(new Error('offline'));
    vi.mocked(createDelegationPublicClient).mockReturnValue({ getBlock, estimateFeesPerGas } as unknown as PublicClient);
    useWalletPaidRoute([{ ...deposit, maxPriorityFeePerGas: undefined }]);
    const trade = await prepareSwapTrade(TEST_SWAP_ASSETS['mainnet-eth'], TEST_SWAP_ASSETS.sol, '0.001');
    expect(trade).toMatchObject({ networkFee: depositFee, estimatedNetworkFee: 100_000n * gasPrice });
  });

  it('refuses a route that would fail after the approval because the swap has no gas limit', async () => {
    const publicClient = { getBlock, estimateGas: vi.fn().mockResolvedValue(50_000n) };
    vi.mocked(createDelegationPublicClient).mockReturnValue(publicClient as unknown as PublicClient);
    useWalletPaidRoute([deposit, { ...deposit, gas: undefined }]);
    await expect(prepareSwapTrade(TEST_SWAP_ASSETS['mainnet-eth'], TEST_SWAP_ASSETS.sol, '0.001')).rejects.toThrow(
      'did not estimate gas for every transaction'
    );
  });

  it('counts the ETH being sold when checking that the wallet can pay for gas', async () => {
    useWalletPaidRoute();
    const input = 1_000_000_000_000_000n;
    mocks.baseBalance.mockResolvedValue(input + depositFee);
    expect((await prepareSwapTrade(TEST_SWAP_ASSETS['mainnet-eth'], TEST_SWAP_ASSETS.sol, '0.001')).hasEnoughFundsForGas).toBe(true);
    mocks.baseBalance.mockResolvedValue(input + depositFee - 1n);
    expect((await prepareSwapTrade(TEST_SWAP_ASSETS['mainnet-eth'], TEST_SWAP_ASSETS.sol, '0.001')).hasEnoughFundsForGas).toBe(false);
  });

  it('quotes a token swap without native funds, but never starts it', async () => {
    useWalletPaidRoute();
    mocks.baseBalance.mockResolvedValue(0n);
    const evmTrade = await prepareSwapTrade(TEST_SWAP_ASSETS['base-usdc'], TEST_SWAP_ASSETS.sol, '0.5');
    expect(evmTrade.hasEnoughFundsForGas).toBe(false);
    await expect(executeMvpTrade(evmTrade)).rejects.toThrow('Insufficient funds for the swap and network fee');
    expect(mocks.execute).not.toHaveBeenCalled();
    expect(getAttempt()).toBeNull();

    mocks.balance.mockResolvedValue({ value: 0n });
    expect((await prepareSwapTrade(TEST_SWAP_ASSETS.bonk, TEST_SWAP_ASSETS.usdc, '1')).hasEnoughFundsForGas).toBe(false);
  });

  it('sends a funded mainnet route with the EVM signer and records the nonces it used', async () => {
    useWalletPaidRoute();
    mocks.transactionCount.mockResolvedValue(7);
    mocks.execute.mockResolvedValue({ walletSubmissions: [{}, {}] });
    const trade = await prepareSwapTrade(TEST_SWAP_ASSETS['mainnet-eth'], TEST_SWAP_ASSETS.sol, '0.001');
    await executeMvpTrade(trade);
    expect(mocks.execute).toHaveBeenCalledExactlyOnceWith(trade.prepared, expect.objectContaining({ signer: wallet, chainId: 1 }));
    expect(nonceActions.setNonce).toHaveBeenCalledExactlyOnceWith({ address: account.sourceEvmAddress, chainId: 1, currentNonce: 8 });
  });

  it.each([
    [7, true],
    [8, false],
    [12, false],
  ])('only raises the stored nonce: stored %s, updated %s', async (currentNonce, updates) => {
    useWalletPaidRoute();
    vi.mocked(nonceActions.getNonce).mockReturnValue({ currentNonce });
    mocks.transactionCount.mockResolvedValue(7);
    mocks.execute.mockResolvedValue({ walletSubmissions: [{}, {}] });
    await executeMvpTrade(await prepareSwapTrade(TEST_SWAP_ASSETS['mainnet-eth'], TEST_SWAP_ASSETS.sol, '0.001'));
    expect(nonceActions.setNonce).toHaveBeenCalledTimes(updates ? 1 : 0);
  });
});
