import { Wallet } from '@ethersproject/wallet';
import { address } from '@solana/addresses';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { BASE_USDC, BONK, MAX_SELL_AMOUNT, SOL, SOL_TO_BASE_AMOUNT, SOLANA_USDC, solanaToken } from '@/features/solana/core/mvpRoutes';
import { assertSolanaSource, getEnabledSolanaAccount } from '@/features/wallet/data/enableSolanaAccount';
import { withSolanaSigner } from '@/features/wallet/data/loadSolanaSigner';
import { loadWallet } from '@/features/wallet/data/loadWallet';
import { getSolanaAccount } from '@/features/wallet/data/stores/accountMetadataStore';
import { getProvider } from '@/handlers/web3';
import { fetchExternalToken } from '@/resources/assets/externalAssetsQuery';
import { ManagedExecutionFailedError, type RelayService } from '@rainbow-me/solana-sdk';

import { SWAP_ASSETS } from '../core/swap';
import { checkMvpExecution, executeMvpTrade, prepareMvpTrade, prepareSwapTrade, useSolanaMvpExecutionStore } from './mvpTrades';

const mocks = vi.hoisted(() => ({
  prepare: vi.fn(),
  execute: vi.fn(),
  status: vi.fn(),
  send: vi.fn(),
  balance: vi.fn(),
  baseBalance: vi.fn(),
  fee: vi.fn(),
  feeRequest: vi.fn(),
  gasless: true,
  relayExecute: vi.fn(),
  relay: undefined as RelayService | undefined,
}));
vi.mock('@rainbow-me/solana-sdk', async original => {
  const sdk = await original<typeof import('@rainbow-me/solana-sdk')>();
  return {
    ...sdk,
    execute: { prepare: { route: mocks.prepare }, route: mocks.execute, status: mocks.status },
    configure: vi.fn(options => {
      mocks.relay = options.relayService;
    }),
    createRelayService: vi.fn(options => ({ ...sdk.createRelayService(options), execute: mocks.relayExecute })),
  };
});
vi.mock('@solana/rpc', () => ({
  createSolanaRpc: () => ({
    getTokenAccountsByOwner: () => ({ send: mocks.send }),
    getBalance: () => ({ send: mocks.balance }),
    getFeeForMessage: mocks.feeRequest,
  }),
}));
vi.mock('./mvpSdk', async original => ({
  ...(await original<typeof import('./mvpSdk')>()),
  takeSolanaRouteMessage: () => 'AQID',
}));
vi.mock('react-native-dotenv', () => ({
  RAINBOW_RELAY_API_KEY: 'test',
  RAINBOW_RELAY_URL: 'https://reference-relay.example.invalid',
  RAINBOW_RELAY_QUOTE_SIGNER: '0x0000000000000000000000000000000000000001',
}));
vi.mock('@/resources/platform/client', () => ({ getPlatformClient: () => ({}) }));
vi.mock('@/state/wallets/walletsStore', () => ({ useWalletsStore: {} }));
vi.mock('@/logger', () => ({ logger: { DebugContext: { sdk: 'sdk' }, createServiceLogger: () => ({}) } }));
vi.mock('@/features/delegation/utils/calls', () => ({ createDelegationPublicClient: vi.fn() }));
vi.mock('@/features/wallet/data/enableSolanaAccount', () => ({
  assertSolanaSource: vi.fn(),
  getEnabledSolanaAccount: vi.fn(),
  getSolanaSource: vi.fn(),
}));
vi.mock('@/features/wallet/data/loadWallet', () => ({ loadWallet: vi.fn() }));
vi.mock('@/features/wallet/data/loadSolanaSigner', () => ({ withSolanaSigner: vi.fn() }));
vi.mock('@/features/wallet/data/stores/accountMetadataStore', () => ({ getSolanaAccount: vi.fn() }));
vi.mock('@/resources/assets/externalAssetsQuery', () => ({ fetchExternalToken: vi.fn() }));
vi.mock('@/handlers/web3', () => ({ getProvider: vi.fn() }));

const wallet = Wallet.fromMnemonic('abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about');
const account = {
  walletId: 'test',
  index: 0,
  namespace: 'solana' as const,
  version: 1 as const,
  sourceEvmAddress: wallet.address,
  address: 'HAgk14JpMQLgt6rVgv7cBQFJWFto5Dqxi472uT3DKpqk',
};
const executionId = `0x${'01'.repeat(32)}` as const;

function submitToRelay() {
  if (!mocks.relay) throw new Error('Missing configured relay');
  return mocks.relay.execute({ executionId, approval: { kind: 'provider', signature: '0x', walletResults: [] } });
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.gasless = true;
  vi.mocked(fetchExternalToken).mockResolvedValue({ price: { value: 2000 } } as Awaited<ReturnType<typeof fetchExternalToken>>);
  useSolanaMvpExecutionStore.setState({ attempt: null });
  vi.mocked(getEnabledSolanaAccount).mockReturnValue(account);
  vi.mocked(getSolanaAccount).mockReturnValue(account);
  vi.mocked(loadWallet).mockResolvedValue(wallet);
  vi.mocked(withSolanaSigner).mockImplementation(async (_account, operation) =>
    operation({ address: address(account.address), signTransactionMessage: vi.fn() })
  );
  vi.mocked(getProvider).mockReturnValue({ getBalance: mocks.baseBalance } as unknown as ReturnType<typeof getProvider>);
  mocks.baseBalance.mockResolvedValue(1000000000000000000n);
  mocks.feeRequest.mockReturnValue({ send: mocks.fee });
  mocks.fee.mockResolvedValue({ value: 5000n });
  mocks.balance.mockResolvedValue({ value: 13_686_013n });
  mocks.relayExecute.mockResolvedValue({ status: 'PENDING', updatedAtMs: 1 });
  mocks.execute.mockImplementation(submitToRelay);
  mocks.send.mockResolvedValue({
    value: [
      {
        account: {
          data: {
            parsed: {
              info: {
                owner: account.address,
                mint: BONK,
                tokenAmount: { amount: String(MAX_SELL_AMOUNT * 2n) },
              },
            },
          },
        },
      },
    ],
  });
  mocks.prepare.mockImplementation(async params => ({
    kind: 'route.managed',
    executionId,
    review: {
      gasless: params.source.asset.location === 'evm' || mocks.gasless,
      sponsorship: 'full',
      feeEstimate: { totalAmountUsd: 0.5, sponsoredAmountUsd: 0.5 },
      inputAmount: params.source.amount.input,
      expiresAt: BigInt(Math.floor(Date.now() / 1000) + 60),
      output: {
        asset: params.destination.asset,
        amount: 100n,
        minimumAmount: 95n,
        decimals: params.destination.asset.kind === 'native' ? 9 : params.destination.asset.address === BONK ? 5 : 6,
      },
    },
  }));
  mocks.status.mockResolvedValue({ executionId, status: 'CONFIRMED' });
});

afterEach(() => vi.useRealTimers());

describe('expired unsubmitted execution recovery', () => {
  const notFound = { code: 'EXECUTION_NOT_FOUND', message: 'Execution not found' };

  it.each(['buy', 'solToBase'] as const)('recovers an interrupted %s submission after persistence and expiry', async route => {
    vi.useFakeTimers();
    const trade = await prepareMvpTrade(route);
    mocks.relayExecute.mockRejectedValueOnce(new Error('connection lost'));
    await expect(executeMvpTrade(trade)).rejects.toThrow('connection lost');
    const expiresAtMs = Number(trade.prepared.review.expiresAt) * 1000;
    expect(useSolanaMvpExecutionStore.getState().attempt).toMatchObject({ expiresAtMs, status: 'SUBMISSION_UNCERTAIN' });

    const { name, storage, version } = useSolanaMvpExecutionStore.persist.getOptions();
    if (!name || !storage) throw new Error('Execution persistence is not configured');
    await vi.advanceTimersByTimeAsync(5000);
    const saved = await storage.getItem(name);
    expect(saved?.state.attempt?.expiresAtMs).toBe(expiresAtMs);
    useSolanaMvpExecutionStore.setState({ attempt: null });
    await storage.setItem(name, { ...useSolanaMvpExecutionStore.getState(), ...saved?.state }, version);
    await vi.advanceTimersByTimeAsync(5000);
    await useSolanaMvpExecutionStore.persist.rehydrate();
    await expect(prepareMvpTrade(route)).rejects.toThrow('previous execution');

    vi.setSystemTime(expiresAtMs);
    mocks.status.mockRejectedValue(notFound);
    await expect(checkMvpExecution()).resolves.toMatchObject({ executionId, status: 'FAILED' });
    expect(useSolanaMvpExecutionStore.getState().attempt).toMatchObject({ executionId, status: 'FAILED' });
    await expect(prepareMvpTrade(route)).resolves.toBeDefined();
  });

  it('keeps a missing execution locked before its reviewed expiry', async () => {
    const trade = await prepareMvpTrade('buy');
    await executeMvpTrade(trade);
    mocks.status.mockRejectedValue(notFound);
    await expect(checkMvpExecution()).rejects.toBe(notFound);
    expect(useSolanaMvpExecutionStore.getState().attempt?.status).toBe('PENDING');
    await expect(prepareMvpTrade('buy')).rejects.toThrow('previous execution');
  });

  it.each([new Error('timeout'), { status: 404 }, new Error('EXECUTION_NOT_FOUND')])(
    'keeps expired attempts locked for ambiguous status errors: %j',
    async error => {
      vi.useFakeTimers();
      const trade = await prepareMvpTrade('buy');
      await executeMvpTrade(trade);
      vi.setSystemTime(Number(trade.prepared.review.expiresAt) * 1000);
      mocks.status.mockRejectedValue(error);
      await expect(checkMvpExecution()).rejects.toBe(error);
      expect(useSolanaMvpExecutionStore.getState().attempt?.status).toBe('PENDING');
      await expect(prepareMvpTrade('buy')).rejects.toThrow('previous execution');
    }
  );

  it('keeps an accepted execution locked after quote expiry until its terminal status', async () => {
    vi.useFakeTimers();
    const trade = await prepareMvpTrade('buy');
    await executeMvpTrade(trade);
    vi.setSystemTime(Number(trade.prepared.review.expiresAt) * 1000);
    mocks.status.mockResolvedValueOnce({ executionId, status: 'PENDING' });
    await checkMvpExecution();
    await expect(prepareMvpTrade('buy')).rejects.toThrow('previous execution');
    await checkMvpExecution();
    await expect(prepareMvpTrade('buy')).resolves.toBeDefined();
  });

  it('does not overwrite a different execution when an older status request finishes', async () => {
    vi.useFakeTimers();
    const trade = await prepareMvpTrade('buy');
    await executeMvpTrade(trade);
    vi.setSystemTime(Number(trade.prepared.review.expiresAt) * 1000);
    const attempt = useSolanaMvpExecutionStore.getState().attempt;
    if (!attempt) throw new Error('Missing submitted attempt');
    const newerAttempt = { ...attempt, executionId: `0x${'02'.repeat(32)}` as const };
    mocks.status.mockImplementationOnce(async () => {
      useSolanaMvpExecutionStore.setState({ attempt: newerAttempt });
      throw notFound;
    });
    await checkMvpExecution();
    expect(useSolanaMvpExecutionStore.getState().attempt).toEqual(newerAttempt);
  });
});

describe('MVP SDK entry points', () => {
  it.each(['buy', 'buyBonk'] as const)(
    'binds %s to the selected Solana recipient and submits the exact reviewed preparation',
    async route => {
      const trade = await prepareMvpTrade(route);
      expect(fetchExternalToken).toHaveBeenCalledWith({ address: 'eth', chainId: 1, currency: 'USD' });
      expect(mocks.prepare).toHaveBeenCalledWith(
        expect.objectContaining({
          account: wallet.address,
          gasless: true,
          sponsorship: 'required',
          destination: { asset: route === 'buyBonk' ? solanaToken(BONK) : SOL, recipient: account.address },
          source: {
            asset: { location: 'evm', kind: 'native', chainId: 8453 },
            amount: { kind: 'exact-input', input: 500_000_000_000_000n },
          },
        })
      );
      await executeMvpTrade(trade);
      expect(mocks.execute.mock.calls[0][0]).toBe(trade.prepared);
      expect(mocks.execute.mock.calls[0][1].signer).toBe(wallet);
      expect(useSolanaMvpExecutionStore.getState().attempt?.status).toBe('PENDING');
    }
  );

  it.each(['buy', 'buyBonk'] as const)('does not prepare or sign %s when ETH pricing is unavailable', async route => {
    vi.mocked(fetchExternalToken).mockResolvedValue(null);
    await expect(prepareMvpTrade(route)).rejects.toThrow('Unable to price');
    expect(mocks.prepare).not.toHaveBeenCalled();
    expect(loadWallet).not.toHaveBeenCalled();
  });

  it('caps a Solana-source swap and loads only the Solana signer', async () => {
    const signer = { address: address(account.address), signTransactionMessage: vi.fn() };
    vi.mocked(withSolanaSigner).mockImplementation(async (_account, operation) => operation(signer));
    const trade = await prepareMvpTrade('sell');
    expect(trade.input).toBe(MAX_SELL_AMOUNT);
    expect(mocks.prepare.mock.calls[0][0]).not.toHaveProperty('gasless');
    expect(mocks.prepare).toHaveBeenCalledWith(
      expect.objectContaining({
        account: account.address,
        destination: { asset: solanaToken(SOLANA_USDC), recipient: account.address },
        sponsorship: 'required',
      })
    );
    await executeMvpTrade(trade);
    expect(loadWallet).not.toHaveBeenCalled();
    expect(mocks.execute.mock.calls[0][1].signer).toBe(signer);
  });

  it('routes native SOL to the selected EVM account on Base using the Solana signer', async () => {
    const trade = await prepareMvpTrade('solToBase');
    expect(trade.input).toBe(10_000_000n);
    expect(mocks.prepare.mock.calls[0][0]).not.toHaveProperty('gasless');
    expect(mocks.prepare).toHaveBeenCalledWith(
      expect.objectContaining({
        account: account.address,
        source: { asset: SOL, amount: { kind: 'exact-input', input: SOL_TO_BASE_AMOUNT } },
        destination: { asset: BASE_USDC, recipient: wallet.address },
        sponsorship: 'required',
      })
    );
    await executeMvpTrade(trade);
    expect(withSolanaSigner).toHaveBeenCalled();
    expect(loadWallet).not.toHaveBeenCalled();
  });

  it.each([0n, SOL_TO_BASE_AMOUNT - 1n])('rejects SOL balance %s below the swap amount before preparing', async balance => {
    mocks.balance.mockResolvedValue({ value: balance });
    await expect(prepareMvpTrade('solToBase')).rejects.toThrow('Insufficient SOL');
    expect(mocks.prepare).not.toHaveBeenCalled();
    expect(withSolanaSigner).not.toHaveBeenCalled();
  });

  it('prepares sponsored BONK without SOL and sponsored SOL with exactly the swap amount', async () => {
    mocks.balance.mockResolvedValue({ value: 0n });
    await expect(prepareMvpTrade('sell')).resolves.toBeDefined();
    mocks.balance.mockResolvedValue({ value: SOL_TO_BASE_AMOUNT });
    await expect(prepareMvpTrade('solToBase')).resolves.toBeDefined();
    expect(withSolanaSigner).not.toHaveBeenCalled();
  });

  it('keeps ambiguous submissions across retries and unlocks new swaps only after terminal status', async () => {
    const trade = await prepareMvpTrade('buy');
    mocks.relayExecute.mockRejectedValueOnce(new Error('network interrupted'));
    await expect(executeMvpTrade(trade)).rejects.toThrow('network interrupted');
    expect(useSolanaMvpExecutionStore.getState().attempt?.executionId).toBe(executionId);
    expect(useSolanaMvpExecutionStore.getState().attempt?.status).toBe('SUBMISSION_UNCERTAIN');
    await expect(prepareMvpTrade('buy')).rejects.toThrow('previous execution');
    await expect(executeMvpTrade(trade)).rejects.toThrow('already submitted');
    await checkMvpExecution();
    await expect(prepareMvpTrade('buy')).resolves.toBeDefined();
    expect(mocks.execute).toHaveBeenCalledTimes(1);
  });

  it.each(['buy', 'buyBonk', 'sell', 'solToBase'] as const)(
    'keeps an accepted %s pending when a separate status request fails',
    async route => {
      const trade = await prepareMvpTrade(route);
      mocks.status.mockRejectedValueOnce(new Error('status unavailable'));
      await expect(executeMvpTrade(trade)).resolves.toBeUndefined();
      expect(mocks.status).not.toHaveBeenCalled();
      expect(useSolanaMvpExecutionStore.getState().attempt).toMatchObject({ executionId, status: 'PENDING' });
      await expect(checkMvpExecution()).rejects.toThrow('status unavailable');
      expect(useSolanaMvpExecutionStore.getState().attempt?.status).toBe('PENDING');
      await expect(prepareMvpTrade(route)).rejects.toThrow('previous execution');
      await expect(executeMvpTrade(trade)).rejects.toThrow('already submitted');
      await checkMvpExecution();
      expect(useSolanaMvpExecutionStore.getState().attempt?.status).toBe('CONFIRMED');
      await expect(prepareMvpTrade(route)).resolves.toBeDefined();
    }
  );

  it.each(['buy', 'buyBonk', 'sell', 'solToBase'] as const)(
    'records a definitive SDK failure for %s without requiring a status request',
    async route => {
      const trade = await prepareMvpTrade(route);
      const error = new ManagedExecutionFailedError(executionId, { code: 'INSUFFICIENT_SPONSOR_BALANCE', message: 'Sponsor unavailable' });
      mocks.relayExecute.mockRejectedValueOnce(error);
      await expect(executeMvpTrade(trade)).rejects.toBe(error);
      expect(useSolanaMvpExecutionStore.getState().attempt).toMatchObject({ executionId, status: 'FAILED' });
      expect(mocks.status).not.toHaveBeenCalled();
      await expect(prepareMvpTrade(route)).resolves.toBeDefined();
      await expect(executeMvpTrade(trade)).rejects.toThrow('already submitted');
    }
  );

  it('does not mark the current attempt failed for a different SDK execution', async () => {
    const trade = await prepareMvpTrade('buy');
    mocks.relayExecute.mockRejectedValueOnce(new ManagedExecutionFailedError(`0x${'02'.repeat(32)}`, { code: 'FAILED' }));
    await expect(executeMvpTrade(trade)).rejects.toThrow();
    expect(useSolanaMvpExecutionStore.getState().attempt).toMatchObject({ executionId, status: 'SUBMISSION_UNCERTAIN' });
    await expect(prepareMvpTrade('buy')).rejects.toThrow('previous execution');
  });

  it('preserves confirmation across an SDK relay retry and completion', async () => {
    const trade = await prepareMvpTrade('buy');
    mocks.execute.mockImplementationOnce(async () => {
      await submitToRelay();
      await checkMvpExecution();
      await submitToRelay();
      return { executionId };
    });
    await executeMvpTrade(trade);
    expect(useSolanaMvpExecutionStore.getState().attempt?.status).toBe('CONFIRMED');
  });

  it('refuses changed selection after authentication, before submission', async () => {
    const trade = await prepareMvpTrade('buy');
    vi.mocked(loadWallet).mockImplementationOnce(async () => {
      vi.mocked(assertSolanaSource).mockImplementation(() => {
        throw new Error('account changed');
      });
      return wallet;
    });
    await expect(executeMvpTrade(trade)).rejects.toThrow('account changed');
    expect(mocks.execute).not.toHaveBeenCalled();
    expect(useSolanaMvpExecutionStore.getState().attempt).toBeNull();
  });
});

describe('normal swap UI SDK entry points', () => {
  it.each(['sol', 'usdc', 'bonk'] as const)('prepares a variable Base ETH amount to %s and uses the EVM signer', async output => {
    const trade = await prepareSwapTrade('base-eth', output, '0.000123');
    expect(mocks.prepare).toHaveBeenCalledWith(
      expect.objectContaining({
        account: wallet.address,
        gasless: true,
        sponsorship: 'required',
        source: { asset: SWAP_ASSETS['base-eth'].asset, amount: { kind: 'exact-input', input: 123000000000000n } },
        destination: { asset: SWAP_ASSETS[output].asset, recipient: account.address },
      })
    );
    await executeMvpTrade(trade);
    expect(mocks.execute.mock.calls[0][0]).toBe(trade.prepared);
    expect(mocks.execute.mock.calls[0][1].signer).toBe(wallet);
  });
  it('rejects an unfunded Base buy before preparing or unlocking', async () => {
    mocks.baseBalance.mockResolvedValue(1n);
    await expect(prepareSwapTrade('base-eth', 'bonk', '0.001')).rejects.toThrow('Insufficient Base ETH');
    expect(mocks.prepare).not.toHaveBeenCalled();
    expect(loadWallet).not.toHaveBeenCalled();
  });
  it('rechecks Base funds after unlock and never submits when the balance was spent', async () => {
    const trade = await prepareSwapTrade('base-eth', 'bonk', '0.001');
    mocks.baseBalance.mockResolvedValue(1n);
    await expect(executeMvpTrade(trade)).rejects.toThrow('Insufficient Base ETH');
    expect(mocks.execute).not.toHaveBeenCalled();
    expect(useSolanaMvpExecutionStore.getState().attempt).toBeNull();
  });
  it('prepares sponsored token swaps with no SOL and native swaps using the full balance', async () => {
    mocks.balance.mockResolvedValue({ value: 0n });
    expect((await prepareSwapTrade('bonk', 'usdc', '1')).networkFeeLamports).toBe(0n);
    mocks.balance.mockResolvedValue({ value: 1000000n });
    const trade = await prepareSwapTrade('sol', 'bonk', '0.001');
    expect(trade.networkFeeLamports).toBe(0n);
    const sign = vi.fn().mockResolvedValue(new Uint8Array(64));
    vi.mocked(withSolanaSigner).mockImplementation(async (_account, operation) =>
      operation({ address: address(account.address), signTransactionMessage: sign })
    );
    mocks.execute.mockImplementation(async (_prepared, client) =>
      client.signer.signTransactionMessage({ cluster: 'mainnet', messageBytes: new Uint8Array([1]) })
    );
    await executeMvpTrade(trade);
    expect(sign).toHaveBeenCalledOnce();
    expect(mocks.fee).not.toHaveBeenCalled();
    mocks.balance.mockResolvedValue({ value: 999999n });
    useSolanaMvpExecutionStore.setState({ attempt: null });
    await expect(prepareSwapTrade('sol', 'bonk', '0.001')).rejects.toThrow('Insufficient SOL');
  });
  it('does not fall back to wallet-paid fees when the sponsor is unavailable', async () => {
    mocks.prepare.mockRejectedValueOnce(new Error('Solana source fee sponsorship is not configured'));
    await expect(prepareSwapTrade('sol', 'bonk', '0.001')).rejects.toThrow('sponsorship is not configured');
    expect(mocks.prepare).toHaveBeenCalledOnce();
    expect(mocks.prepare.mock.calls[0][0].sponsorship).toBe('required');
    expect(withSolanaSigner).not.toHaveBeenCalled();
  });
  it('blocks identity swaps, excessive precision, and token amounts above the balance', async () => {
    await expect(prepareSwapTrade('sol', 'sol', '1')).rejects.toThrow('different tokens');
    await expect(prepareSwapTrade('bonk', 'sol', '1.123456')).rejects.toThrow('valid token amount');
    await expect(prepareSwapTrade('bonk', 'sol', '9999999')).rejects.toThrow('Insufficient BONK');
    expect(mocks.prepare).not.toHaveBeenCalled();
  });
  it('rejects a quote if the account changes during preparation', async () => {
    mocks.prepare.mockImplementationOnce(async () => {
      vi.mocked(assertSolanaSource).mockImplementation(() => {
        throw new Error('account changed');
      });
      return {};
    });
    await expect(prepareSwapTrade('base-eth', 'bonk', '0.001')).rejects.toThrow('account changed');
    expect(loadWallet).not.toHaveBeenCalled();
  });
  it('uses the Solana signer and validates the actual fee before signing the reviewed message', async () => {
    mocks.gasless = false;
    const sign = vi.fn().mockResolvedValue(new Uint8Array(64));
    vi.mocked(withSolanaSigner).mockImplementation(async (_account, operation) =>
      operation({ address: address(account.address), signTransactionMessage: sign })
    );
    mocks.execute.mockImplementation(async (_prepared, client) =>
      client.signer.signTransactionMessage({ cluster: 'mainnet', messageBytes: new Uint8Array([1, 2, 3]) })
    );
    const trade = await prepareSwapTrade('sol', 'bonk', '0.001');
    expect(mocks.prepare.mock.calls[0][0].gasless).toBeUndefined();
    await executeMvpTrade(trade);
    expect(mocks.fee).toHaveBeenCalledTimes(2);
    expect(mocks.feeRequest).toHaveBeenNthCalledWith(1, 'AQID', { commitment: 'confirmed' });
    expect(mocks.feeRequest).toHaveBeenNthCalledWith(2, 'AQID', { commitment: 'confirmed' });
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
      client.signer.signTransactionMessage({ cluster: 'mainnet', messageBytes: new Uint8Array([1]) })
    );
    const trade = await prepareSwapTrade('sol', 'bonk', '0.001');
    await expect(executeMvpTrade(trade)).rejects.toThrow('Insufficient SOL');
    expect(sign).not.toHaveBeenCalled();
    expect(useSolanaMvpExecutionStore.getState().attempt).toBeNull();
  });
  it('retains uncertain submissions after the signed Solana request reaches the relay', async () => {
    const sign = vi.fn().mockResolvedValue(new Uint8Array(64));
    vi.mocked(withSolanaSigner).mockImplementation(async (_account, operation) =>
      operation({ address: address(account.address), signTransactionMessage: sign })
    );
    mocks.execute.mockImplementation(async (_prepared, client) => {
      await client.signer.signTransactionMessage({ cluster: 'mainnet', messageBytes: new Uint8Array([1]) });
      return submitToRelay();
    });
    mocks.relayExecute.mockRejectedValueOnce(new Error('network unavailable'));
    const trade = await prepareSwapTrade('sol', 'bonk', '0.001');
    await expect(executeMvpTrade(trade)).rejects.toThrow('network unavailable');
    expect(useSolanaMvpExecutionStore.getState().attempt?.status).toBe('SUBMISSION_UNCERTAIN');
    await expect(prepareSwapTrade('base-eth', 'bonk', '0.001')).rejects.toThrow('previous execution');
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
  const amount = input === 'sol' ? '0.001' : '1';
  const trade = await prepareSwapTrade(input, output, amount);
  expect(mocks.prepare).toHaveBeenCalledWith(
    expect.objectContaining({
      account: account.address,
      source: { asset: SWAP_ASSETS[input].asset, amount: { kind: 'exact-input', input: trade.input } },
      destination: { asset: SWAP_ASSETS[output].asset, recipient: account.address },
      sponsorship: 'required',
    })
  );
  expect(mocks.prepare.mock.calls[0][0].gasless).toBeUndefined();
});

it('estimates the reviewed Solana message fee, ignoring the sponsored provider subtotal', async () => {
  mocks.gasless = false;
  mocks.fee.mockResolvedValueOnce({ value: 15000n }).mockResolvedValueOnce({ value: 25000n });
  const first = await prepareSwapTrade('bonk', 'sol', '100000');
  const second = await prepareSwapTrade('bonk', 'sol', '100000');
  expect(first.networkFeeLamports).toBe(15000n);
  expect(second.networkFeeLamports).toBe(25000n);
  expect(withSolanaSigner).not.toHaveBeenCalled();
  expect(mocks.execute).not.toHaveBeenCalled();
});

it('reports zero user-paid network fees for the required gasless Base route without a Solana fee RPC', async () => {
  const trade = await prepareSwapTrade('base-eth', 'sol', '0.001');
  expect(trade.networkFeeLamports).toBe(0n);
  expect(mocks.fee).not.toHaveBeenCalled();
});

it.each([null, new Error('RPC unavailable')])('does not offer a Solana review with an unknown fee: %s', async value => {
  mocks.gasless = false;
  if (value instanceof Error) mocks.fee.mockRejectedValueOnce(value);
  else mocks.fee.mockResolvedValueOnce({ value });
  await expect(prepareSwapTrade('bonk', 'sol', '100000')).rejects.toThrow();
  expect(withSolanaSigner).not.toHaveBeenCalled();
  expect(mocks.execute).not.toHaveBeenCalled();
});

describe('relay submission boundary', () => {
  it.each(['buy', 'buyBonk', 'sell', 'solToBase'] as const)('allows a fresh %s quote after SDK preflight fails', async route => {
    const trade = await prepareMvpTrade(route);
    mocks.execute.mockRejectedValueOnce(new Error('Quote needs refreshing'));
    await expect(executeMvpTrade(trade)).rejects.toThrow('Quote needs refreshing');
    expect(mocks.relayExecute).not.toHaveBeenCalled();
    expect(useSolanaMvpExecutionStore.getState().attempt).toBeNull();
    await expect(prepareMvpTrade(route)).resolves.toBeDefined();
    await expect(executeMvpTrade(trade)).rejects.toThrow('already submitted');
  });

  it.each(['base-eth', 'sol'] as const)('allows a fresh normal %s swap after SDK preflight fails', async input => {
    const trade = await prepareSwapTrade(input, 'bonk', '0.001');
    mocks.execute.mockRejectedValueOnce(new Error('Quote needs refreshing'));
    await expect(executeMvpTrade(trade)).rejects.toThrow('Quote needs refreshing');
    expect(useSolanaMvpExecutionStore.getState().attempt).toBeNull();
    await expect(prepareSwapTrade(input, 'bonk', '0.001')).resolves.toBeDefined();
    // A failed execution must not leave a callback attached to the relay.
    await submitToRelay();
    expect(useSolanaMvpExecutionStore.getState().attempt).toBeNull();
  });

  it('persists the attempt before forwarding the request to the relay', async () => {
    const trade = await prepareSwapTrade('base-eth', 'bonk', '0.001');
    mocks.execute.mockImplementationOnce(async () => {
      expect(useSolanaMvpExecutionStore.getState().attempt).toBeNull();
      return submitToRelay();
    });
    mocks.relayExecute.mockImplementationOnce(async () => {
      expect(useSolanaMvpExecutionStore.getState().attempt).toMatchObject({ executionId, status: 'SUBMISSION_UNCERTAIN' });
      throw new Error('Response lost');
    });
    await expect(executeMvpTrade(trade)).rejects.toThrow('Response lost');
    await expect(prepareSwapTrade('sol', 'bonk', '0.001')).rejects.toThrow('previous execution');
  });

  it('does not block new quotes when signing succeeds but no request reaches the relay', async () => {
    const sign = vi.fn().mockResolvedValue(new Uint8Array(64));
    vi.mocked(withSolanaSigner).mockImplementation(async (_account, operation) =>
      operation({ address: address(account.address), signTransactionMessage: sign })
    );
    const trade = await prepareSwapTrade('sol', 'bonk', '0.001');
    mocks.execute.mockImplementationOnce(async (_prepared, client) => {
      await client.signer.signTransactionMessage({ cluster: 'mainnet', messageBytes: new Uint8Array([1]) });
      throw new Error('Stopped before relay submission');
    });
    await expect(executeMvpTrade(trade)).rejects.toThrow('Stopped before relay submission');
    expect(sign).toHaveBeenCalledOnce();
    expect(mocks.relayExecute).not.toHaveBeenCalled();
    expect(useSolanaMvpExecutionStore.getState().attempt).toBeNull();
    await expect(prepareSwapTrade('sol', 'bonk', '0.001')).resolves.toBeDefined();
  });
});
