import { Wallet } from '@ethersproject/wallet';
import { address, type Address } from '@solana/addresses';
import { getBase64Decoder } from '@solana/codecs-strings';
import { createSolanaRpc } from '@solana/rpc';
import { type TransactionMessageBytesBase64 } from '@solana/transactions';
import { createBaseStore } from '@storesjs/stores';
import { getAddress } from 'viem';

import { createDelegationPublicClient } from '@/features/delegation/utils/calls';
import { ChainId } from '@/features/network/types/backendNetworks';
import {
  BASE_USDC,
  BONK,
  buyAmount,
  sellAmount,
  SOL,
  SOL_TO_BASE_AMOUNT,
  SOLANA_USDC,
  solanaToken,
  validateMvpReview,
  type MvpRoute,
} from '@/features/solana/core/mvpRoutes';
import { SWAP_ASSETS, swapInputAmount, validateSwapReview, type SolanaSwapAssetId, type SwapAssetId } from '@/features/solana/core/swap';
import { configureSolanaMvpSdk, onSolanaMvpSubmission, takeSolanaRouteMessage } from '@/features/solana/data/mvpSdk';
import { type PreparedSwap } from '@/features/solana/data/swapTypes';
import { assertSolanaSource, getEnabledSolanaAccount } from '@/features/wallet/data/enableSolanaAccount';
import { withSolanaSigner } from '@/features/wallet/data/loadSolanaSigner';
import { loadWallet } from '@/features/wallet/data/loadWallet';
import { getSolanaAccount, type EnabledSolanaAccount } from '@/features/wallet/data/stores/accountMetadataStore';
import { getProvider } from '@/handlers/web3';
import { ETH_ADDRESS } from '@/references/constants';
import { fetchExternalToken } from '@/resources/assets/externalAssetsQuery';
import {
  execute,
  isTerminalStatus,
  ManagedExecutionFailedError,
  RelayExecutionStatus,
  type ExecutionStatus,
  type PreparedRouteExecution,
  type RelayExecutionId,
} from '@rainbow-me/solana-sdk';

// shortcut: public mainnet RPC for the internal harness; use Rainbow's Solana RPC before wider rollout.
const rpc = createSolanaRpc('https://api.mainnet-beta.solana.com');

type Attempt = {
  executionId: RelayExecutionId;
  account: EnabledSolanaAccount;
  route: MvpRoute | 'swap';
  status: string;
  expiresAtMs: number;
};
export const useSolanaMvpExecutionStore = createBaseStore<{ attempt: Attempt | null }>(() => ({ attempt: null }), {
  storageKey: 'solanaMvpExecution',
  version: 1,
});

type ReviewContext = { account: EnabledSolanaAccount; input: bigint };
export type MvpTrade = ReviewContext &
  (
    | { route: 'buy'; prepared: PreparedRouteExecution<'evm'> }
    | { route: 'buyBonk'; prepared: PreparedRouteExecution<'evm'> }
    | { route: 'sell' | 'solToBase'; prepared: PreparedRouteExecution<'solana'> }
  );

function assertAccount(account: EnabledSolanaAccount): void {
  assertSolanaSource(account);
  if (getSolanaAccount(account.walletId, account.index)?.address !== account.address)
    throw new Error('Enable Solana again for this account.');
}

function assertNoPendingAttempt(): void {
  const attempt = useSolanaMvpExecutionStore.getState().attempt;
  if (attempt && !isTerminalStatus(attempt.status)) throw new Error('Check the previous execution status before starting another swap.');
}

async function tokenBalance(owner: string, mint: Address): Promise<bigint> {
  const result = await rpc.getTokenAccountsByOwner(address(owner), { mint }, { encoding: 'jsonParsed', commitment: 'confirmed' }).send();
  return result.value.reduce((total, item) => {
    const data = item.account.data;
    if (!('parsed' in data)) throw new Error('Unable to read token balance.');
    const info = data.parsed.info;
    if (info.owner !== owner || info.mint !== mint || !/^\d+$/.test(info.tokenAmount.amount))
      throw new Error('Invalid token balance response.');
    return total + BigInt(info.tokenAmount.amount);
  }, 0n);
}

export async function getMvpBalances() {
  const account = getEnabledSolanaAccount();
  const [bonk, usdc, sol] = await Promise.all([
    tokenBalance(account.address, BONK),
    tokenBalance(account.address, SOLANA_USDC),
    rpc.getBalance(address(account.address), { commitment: 'confirmed' }).send(),
  ]);
  assertAccount(account);
  return { address: account.address, bonk, usdc, sol: sol.value };
}

export async function prepareMvpTrade(route: MvpRoute): Promise<MvpTrade> {
  const account = getEnabledSolanaAccount();
  assertNoPendingAttempt();
  configureSolanaMvpSdk();
  let trade: MvpTrade;
  if (route === 'buy' || route === 'buyBonk') {
    const eth = await fetchExternalToken({ address: ETH_ADDRESS, chainId: ChainId.mainnet, currency: 'USD' });
    const input = buyAmount(eth?.price?.value);
    assertAccount(account);
    const prepared = await execute.prepare.route({
      account: getAddress(account.sourceEvmAddress),
      publicClient: createDelegationPublicClient(ChainId.base),
      source: {
        asset: { location: 'evm', kind: 'native', chainId: ChainId.base },
        amount: { kind: 'exact-input', input },
      },
      destination: { asset: route === 'buyBonk' ? solanaToken(BONK) : SOL, recipient: address(account.address) },
      gasless: true,
      sponsorship: 'required',
    });
    trade = { route, account, input, prepared };
  } else {
    const input = route === 'solToBase' ? SOL_TO_BASE_AMOUNT : sellAmount(await tokenBalance(account.address, BONK));
    const solBalance = (await rpc.getBalance(address(account.address), { commitment: 'confirmed' }).send()).value;
    if (route === 'solToBase' && solBalance < input) throw new Error('Insufficient SOL for this swap.');
    assertAccount(account);
    const prepared = await execute.prepare.route({
      account: address(account.address),
      source: { asset: route === 'solToBase' ? SOL : solanaToken(BONK), amount: { kind: 'exact-input', input } },
      destination:
        route === 'solToBase'
          ? { asset: BASE_USDC, recipient: getAddress(account.sourceEvmAddress) }
          : { asset: solanaToken(SOLANA_USDC), recipient: address(account.address) },
      sponsorship: 'required',
    });
    trade = { route, account, input, prepared };
  }
  assertAccount(account);
  validateMvpReview(route, trade.input, trade.prepared);
  return trade;
}

let executing = false;
const submitted = new WeakSet<PreparedRouteExecution>();

/** The exact opaque prepared object reviewed by the user is submitted once. */
function validateTrade(trade: MvpTrade | PreparedSwap): void {
  if (trade.route === 'swap') validateSwapReview(trade);
  else validateMvpReview(trade.route, trade.input, trade.prepared);
}

export async function executeMvpTrade(trade: MvpTrade | PreparedSwap): Promise<void> {
  if (executing) throw new Error('A swap is already executing.');
  if (submitted.has(trade.prepared)) throw new Error('This execution was already submitted. Check its status.');
  assertAccount(trade.account);
  assertNoPendingAttempt();
  validateTrade(trade);
  executing = true;
  const begin = () => {
    assertAccount(trade.account);
    validateTrade(trade);
    submitted.add(trade.prepared);
  };
  const stopTrackingSubmission = onSolanaMvpSubmission(trade.prepared.executionId, () => {
    useSolanaMvpExecutionStore.setState({
      attempt: {
        executionId: trade.prepared.executionId,
        account: trade.account,
        route: trade.route,
        status: 'SUBMISSION_UNCERTAIN',
        expiresAtMs: Number(trade.prepared.review.expiresAt) * 1000,
      },
    });
  });
  const setSubmissionStatus = (status: RelayExecutionStatus) => {
    useSolanaMvpExecutionStore.setState(state =>
      state.attempt?.executionId === trade.prepared.executionId && !isTerminalStatus(state.attempt.status)
        ? { attempt: { ...state.attempt, status } }
        : state
    );
  };
  try {
    if (trade.route === 'buy' || trade.route === 'buyBonk' || (trade.route === 'swap' && trade.inputAsset === 'base-eth')) {
      const provider = getProvider({ chainId: ChainId.base });
      const signer = await loadWallet({ address: trade.account.sourceEvmAddress, provider });
      if (!(signer instanceof Wallet) || signer.address.toLowerCase() !== trade.account.sourceEvmAddress.toLowerCase()) {
        throw new Error('Unable to unlock the selected EVM account.');
      }
      if (trade.route === 'swap') await assertSwapFunds(trade.account, trade.inputAsset, trade.input);
      begin();
      await execute.route(trade.prepared, { signer, provider, chainId: ChainId.base });
    } else {
      await withSolanaSigner(trade.account, async signer => {
        begin();
        await execute.route(trade.prepared, {
          rpc,
          signer:
            trade.route !== 'swap'
              ? signer
              : {
                  ...signer,
                  signTransactionMessage: async request => {
                    validateSwapReview(trade);
                    await assertSwapFunds(trade.account, trade.inputAsset, trade.input);
                    if (!trade.prepared.review.gasless) {
                      const message = getBase64Decoder().decode(request.messageBytes) as TransactionMessageBytesBase64;
                      const [fee, balance] = await Promise.all([
                        rpc.getFeeForMessage(message, { commitment: 'confirmed' }).send(),
                        rpc.getBalance(address(trade.account.address), { commitment: 'confirmed' }).send(),
                      ]);
                      if (fee.value === null) throw new Error('Unable to estimate the Solana network fee. Review a fresh quote.');
                      if (balance.value < fee.value + (trade.inputAsset === 'sol' ? trade.input : 0n))
                        throw new Error('Insufficient SOL for the swap and network fee.');
                    }
                    assertAccount(trade.account);
                    validateSwapReview(trade);
                    return signer.signTransactionMessage(request);
                  },
                },
        });
      });
    }
    // SDK resolution means submission was accepted; confirmation is checked separately.
    setSubmissionStatus(RelayExecutionStatus.Pending);
  } catch (error) {
    if (error instanceof ManagedExecutionFailedError && error.executionId === trade.prepared.executionId) {
      setSubmissionStatus(RelayExecutionStatus.Failed);
    }
    throw error;
  } finally {
    stopTrackingSubmission();
    // Keep the execution ID after ambiguous failures; a new quote could spend twice.
    // eslint-disable-next-line require-atomic-updates -- only the operation holding this lock reaches finally
    executing = false;
  }
}

export async function checkMvpExecution(): Promise<ExecutionStatus> {
  const relay = configureSolanaMvpSdk();
  const attempt = useSolanaMvpExecutionStore.getState().attempt;
  if (!attempt) throw new Error('No test execution to check.');
  let status: ExecutionStatus;
  try {
    status = await execute.status({ executionId: attempt.executionId });
  } catch (error) {
    const now = Date.now();
    // The reference relay deletes expired, unaccepted preparations and retains accepted executions.
    if (!(attempt.expiresAtMs <= now && relay.isExecutionNotFoundError(error))) throw error;
    status = {
      executionId: attempt.executionId,
      status: RelayExecutionStatus.Failed,
      updatedAtMs: now,
      error: { code: 'EXECUTION_NOT_FOUND', message: 'The swap expired before it was submitted.' },
    };
  }
  if (status.executionId !== attempt.executionId) throw new Error('Execution status identity mismatch.');
  if (useSolanaMvpExecutionStore.getState().attempt?.executionId === attempt.executionId) {
    useSolanaMvpExecutionStore.setState({ attempt: { ...attempt, status: status.status } });
  }
  return status;
}

export async function getSwapBalances(account: EnabledSolanaAccount): Promise<Record<SwapAssetId, bigint>> {
  assertAccount(account);
  const [baseEth, sol, usdc, bonk] = await Promise.all([
    getProvider({ chainId: ChainId.base }).getBalance(account.sourceEvmAddress),
    rpc.getBalance(address(account.address), { commitment: 'confirmed' }).send(),
    tokenBalance(account.address, SOLANA_USDC),
    tokenBalance(account.address, BONK),
  ]);
  assertAccount(account);
  return { 'base-eth': BigInt(baseEth.toString()), 'sol': sol.value, usdc, bonk };
}

async function assertSwapFunds(account: EnabledSolanaAccount, asset: SwapAssetId, amount: bigint): Promise<void> {
  assertAccount(account);
  if (asset === 'base-eth') {
    const balance = await getProvider({ chainId: ChainId.base }).getBalance(account.sourceEvmAddress);
    if (BigInt(balance.toString()) < amount) throw new Error('Insufficient Base ETH for this swap.');
  } else {
    const sol = (await rpc.getBalance(address(account.address), { commitment: 'confirmed' }).send()).value;
    const balance = asset === 'sol' ? sol : await tokenBalance(account.address, SWAP_ASSETS[asset].asset.address);
    if (balance < amount) throw new Error(`Insufficient ${SWAP_ASSETS[asset].symbol} for this swap.`);
  }
  assertAccount(account);
}

export async function prepareSwapTrade(inputAsset: SwapAssetId, outputAsset: SolanaSwapAssetId, amount: string): Promise<PreparedSwap> {
  const account = getEnabledSolanaAccount();
  if (inputAsset === outputAsset) throw new Error('Select two different tokens.');
  const input = swapInputAmount(amount, inputAsset);
  assertNoPendingAttempt();
  configureSolanaMvpSdk();
  await assertSwapFunds(account, inputAsset, input);
  const destination = { asset: SWAP_ASSETS[outputAsset].asset, recipient: address(account.address) };
  let trade: PreparedSwap;
  if (inputAsset === 'base-eth') {
    const prepared = await execute.prepare.route({
      account: getAddress(account.sourceEvmAddress),
      publicClient: createDelegationPublicClient(ChainId.base),
      source: { asset: SWAP_ASSETS[inputAsset].asset, amount: { kind: 'exact-input', input } },
      destination,
      gasless: true,
      sponsorship: 'required',
    });
    trade = { route: 'swap', account, inputAsset, outputAsset, input, prepared, networkFeeLamports: 0n };
  } else {
    const prepared = await execute.prepare.route({
      account: address(account.address),
      source: { asset: SWAP_ASSETS[inputAsset].asset, amount: { kind: 'exact-input', input } },
      destination,
      sponsorship: 'required',
    });
    const message = takeSolanaRouteMessage(prepared.executionId);
    let networkFeeLamports = 0n;
    if (!prepared.review.gasless) {
      const fee = await rpc.getFeeForMessage(message, { commitment: 'confirmed' }).send();
      if (fee.value === null) throw new Error('Unable to estimate the Solana network fee. Review a fresh quote.');
      networkFeeLamports = fee.value;
    }
    trade = { route: 'swap', account, inputAsset, outputAsset, input, prepared, networkFeeLamports };
  }
  assertAccount(account);
  assertNoPendingAttempt();
  validateSwapReview(trade);
  return trade;
}
