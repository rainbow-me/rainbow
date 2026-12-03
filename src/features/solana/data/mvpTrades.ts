import { Wallet } from '@ethersproject/wallet';
import { getBase64Decoder } from '@solana/codecs-strings';
import { createSolanaRpc } from '@solana/rpc';
import { type TransactionMessageBytesBase64 } from '@solana/transactions';
import { createBaseStore } from '@storesjs/stores';
import { getAddress } from 'viem';

import { createDelegationPublicClient } from '@/features/delegation/utils/calls';
import { ChainId } from '@/features/network/types/backendNetworks';
import { type SolanaAddress } from '@/features/solana/core/address';
import { swapInputAmount, validateSwapReview, type SolanaSwapAsset, type SwapAsset } from '@/features/solana/core/swap';
import { configureSolanaMvpSdk, onSolanaMvpSubmission, takeSolanaRouteMessage } from '@/features/solana/data/mvpSdk';
import { type PreparedSwap } from '@/features/solana/data/swapTypes';
import { assertSolanaSource, getEnabledSolanaAccount } from '@/features/wallet/data/enableSolanaAccount';
import { withSolanaSigner } from '@/features/wallet/data/loadSolanaSigner';
import { loadWallet } from '@/features/wallet/data/loadWallet';
import { getSolanaAccount, type EnabledSolanaAccount } from '@/features/wallet/data/stores/accountMetadataStore';
import { getProvider } from '@/handlers/web3';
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
  status: RelayExecutionStatus | 'SUBMISSION_UNCERTAIN';
  expiresAtMs: number;
};
export const useSolanaMvpExecutionStore = createBaseStore<{ attempt: Attempt | null }>(() => ({ attempt: null }), {
  storageKey: 'solanaMvpExecution',
  version: 1,
  // Save recovery state before relay dispatch instead of waiting for the default persistence delay.
  persistThrottleMs: 0,
});

function assertAccount(account: EnabledSolanaAccount): void {
  assertSolanaSource(account);
  if (getSolanaAccount(account.walletId, account.index)?.address !== account.address)
    throw new Error('Enable Solana again for this account.');
}

function assertNoPendingAttempt(): void {
  const attempt = useSolanaMvpExecutionStore.getState().attempt;
  if (attempt && !isTerminalStatus(attempt.status)) throw new Error('Check the previous execution status before starting another swap.');
}

async function tokenBalance(owner: SolanaAddress, mint: SolanaAddress): Promise<bigint> {
  const result = await rpc.getTokenAccountsByOwner(owner, { mint }, { encoding: 'jsonParsed', commitment: 'confirmed' }).send();
  return result.value.reduce((total, item) => {
    const data = item.account.data;
    if (!('parsed' in data)) throw new Error('Unable to read token balance.');
    const info = data.parsed.info;
    if (info.owner !== owner || info.mint !== mint || !/^\d+$/.test(info.tokenAmount.amount))
      throw new Error('Invalid token balance response.');
    return total + BigInt(info.tokenAmount.amount);
  }, 0n);
}

let executing = false;
const submitted = new WeakSet<PreparedRouteExecution>();

export async function executeMvpTrade(trade: PreparedSwap): Promise<void> {
  if (executing) throw new Error('A swap is already executing.');
  if (submitted.has(trade.prepared)) throw new Error('This execution was already submitted. Check its status.');
  assertAccount(trade.account);
  assertNoPendingAttempt();
  validateSwapReview(trade);
  executing = true;
  const begin = () => {
    assertAccount(trade.account);
    validateSwapReview(trade);
    submitted.add(trade.prepared);
  };
  const stopTrackingSubmission = onSolanaMvpSubmission(trade.prepared.executionId, () => {
    useSolanaMvpExecutionStore.setState({
      attempt: {
        executionId: trade.prepared.executionId,
        account: trade.account,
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
    if (trade.sourceChain === 'evm') {
      const provider = getProvider({ chainId: ChainId.base });
      const signer = await loadWallet({ address: trade.account.sourceEvmAddress, provider });
      if (!(signer instanceof Wallet) || signer.address.toLowerCase() !== trade.account.sourceEvmAddress.toLowerCase()) {
        throw new Error('Unable to unlock the selected EVM account.');
      }
      await assertSwapFunds(trade.account, trade.inputAsset, trade.input);
      begin();
      await execute.route(trade.prepared, { signer, provider, chainId: ChainId.base });
    } else {
      await withSolanaSigner(trade.account, async signer => {
        begin();
        await execute.route(trade.prepared, {
          rpc,
          signer: {
            ...signer,
            signTransactionMessage: async request => {
              validateSwapReview(trade);
              await assertSwapFunds(trade.account, trade.inputAsset, trade.input);
              if (!trade.prepared.review.gasless) {
                const message = getBase64Decoder().decode(request.messageBytes) as TransactionMessageBytesBase64;
                const [fee, balance] = await Promise.all([
                  rpc.getFeeForMessage(message, { commitment: 'confirmed' }).send(),
                  rpc.getBalance(trade.account.address, { commitment: 'confirmed' }).send(),
                ]);
                if (fee.value === null) throw new Error('Unable to estimate the Solana network fee. Review a fresh quote.');
                if (balance.value < fee.value + (trade.inputAsset.asset.kind === 'native' ? trade.input : 0n))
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

export async function getSwapBalances(account: EnabledSolanaAccount, assets: readonly SwapAsset[]): Promise<Record<string, bigint>> {
  assertAccount(account);
  const uniqueAssets = [...new Map(assets.map(asset => [asset.id, asset])).values()];
  const balances = await Promise.all(
    uniqueAssets.map(async asset => {
      const balance =
        asset.chain === 'evm'
          ? BigInt((await getProvider({ chainId: ChainId.base }).getBalance(account.sourceEvmAddress)).toString())
          : asset.asset.kind === 'native'
            ? (await rpc.getBalance(account.address, { commitment: 'confirmed' }).send()).value
            : await tokenBalance(account.address, asset.asset.address);
      return [asset.id, balance] as const;
    })
  );
  assertAccount(account);
  return Object.fromEntries(balances);
}

async function assertSwapFunds(account: EnabledSolanaAccount, asset: SwapAsset, amount: bigint): Promise<void> {
  assertAccount(account);
  if (asset.chain === 'evm') {
    const balance = await getProvider({ chainId: ChainId.base }).getBalance(account.sourceEvmAddress);
    if (BigInt(balance.toString()) < amount) throw new Error('Insufficient Base ETH for this swap.');
  } else {
    const sol = (await rpc.getBalance(account.address, { commitment: 'confirmed' }).send()).value;
    const balance = asset.asset.kind === 'native' ? sol : await tokenBalance(account.address, asset.asset.address);
    if (balance < amount) throw new Error(`Insufficient ${asset.symbol} for this swap.`);
  }
  assertAccount(account);
}

export async function prepareSwapTrade(inputAsset: SwapAsset, outputAsset: SolanaSwapAsset, amount: string): Promise<PreparedSwap> {
  const account = getEnabledSolanaAccount();
  if (inputAsset.id === outputAsset.id) throw new Error('Select two different tokens.');
  const input = swapInputAmount(amount, inputAsset);
  assertNoPendingAttempt();
  configureSolanaMvpSdk();
  await assertSwapFunds(account, inputAsset, input);
  const destination = { asset: outputAsset.asset, recipient: account.address };
  let trade: PreparedSwap;
  if (inputAsset.chain === 'evm') {
    const prepared = await execute.prepare.route({
      account: getAddress(account.sourceEvmAddress),
      publicClient: createDelegationPublicClient(ChainId.base),
      source: { asset: inputAsset.asset, amount: { kind: 'exact-input', input } },
      destination,
      gasless: true,
      sponsorship: 'required',
    });
    trade = { sourceChain: 'evm', account, inputAsset, outputAsset, input, prepared, networkFeeLamports: 0n };
  } else {
    const prepared = await execute.prepare.route({
      account: account.address,
      source: { asset: inputAsset.asset, amount: { kind: 'exact-input', input } },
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
    trade = { sourceChain: 'solana', account, inputAsset, outputAsset, input, prepared, networkFeeLamports };
  }
  assertAccount(account);
  assertNoPendingAttempt();
  validateSwapReview(trade);
  return trade;
}
