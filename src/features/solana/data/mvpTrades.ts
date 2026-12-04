import { Contract } from '@ethersproject/contracts';
import { Wallet } from '@ethersproject/wallet';
import { getBase64Decoder } from '@solana/codecs-strings';
import { createSolanaRpc } from '@solana/rpc';
import { type TransactionMessageBytesBase64 } from '@solana/transactions';
import { getAddress } from 'viem';

import { createDelegationPublicClient } from '@/features/delegation/utils/calls';
import { type SolanaAddress } from '@/features/solana/core/address';
import { isSameRouteAsset, swapInputAmount, validateSwapReview, type SwapAsset } from '@/features/solana/core/swap';
import { configureSolanaMvpSdk, onSolanaMvpSubmission, takeSolanaRouteMessage } from '@/features/solana/data/mvpSdk';
import { getRelayV2Transaction, trackRelayV2Swap, updateRelayV2Transaction } from '@/features/solana/data/pendingTransactions';
import { readRelayV2Status } from '@/features/solana/data/relayTransaction';
import { type PreparedSwap } from '@/features/solana/data/swapTypes';
import { assertSolanaSource, getEnabledSolanaAccount } from '@/features/wallet/data/enableSolanaAccount';
import { withSolanaSigner } from '@/features/wallet/data/loadSolanaSigner';
import { loadWallet } from '@/features/wallet/data/loadWallet';
import { getSolanaAccount, type EnabledSolanaAccount } from '@/features/wallet/data/stores/accountMetadataStore';
import { getProvider } from '@/handlers/web3';
import erc20ABI from '@/references/erc20-abi.json';
import {
  execute,
  ManagedExecutionFailedError,
  RelayExecutionStatus,
  type ExecutionStatus,
  type PreparedRouteExecution,
  type RelayExecutionId,
} from '@rainbow-me/solana-sdk';

// shortcut: public mainnet RPC for the internal harness; use Rainbow's Solana RPC before wider rollout.
const rpc = createSolanaRpc('https://api.mainnet-beta.solana.com');

function assertAccount(account: EnabledSolanaAccount): void {
  assertSolanaSource(account);
  if (getSolanaAccount(account.walletId, account.index)?.address !== account.address)
    throw new Error('Enable Solana again for this account.');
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
  if (submitted.has(trade.prepared) || getRelayV2Transaction(trade.account.sourceEvmAddress, trade.prepared.executionId))
    throw new Error('This execution was already submitted. Check its status.');
  assertAccount(trade.account);
  validateSwapReview(trade);
  executing = true;
  const begin = () => {
    assertAccount(trade.account);
    validateSwapReview(trade);
    submitted.add(trade.prepared);
  };
  const stopTrackingSubmission = onSolanaMvpSubmission(trade.prepared.executionId, () => trackRelayV2Swap(trade));
  const setSubmissionStatus = (status: RelayExecutionStatus) =>
    updateRelayV2Transaction(trade.account.sourceEvmAddress, trade.prepared.executionId, { status });
  try {
    if (trade.sourceChain === 'evm') {
      const chainId = trade.inputAsset.asset.chainId;
      const provider = getProvider({ chainId });
      const signer = await loadWallet({ address: trade.account.sourceEvmAddress, provider });
      if (!(signer instanceof Wallet) || signer.address.toLowerCase() !== trade.account.sourceEvmAddress.toLowerCase()) {
        throw new Error('Unable to unlock the selected EVM account.');
      }
      await assertSwapFunds(trade.account, trade.inputAsset, trade.input);
      begin();
      await execute.route(trade.prepared, { signer, provider, chainId });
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
    // The shared queue retains each execution after an ambiguous submission.
    // eslint-disable-next-line require-atomic-updates -- only the operation holding this lock reaches finally
    executing = false;
  }
}

export async function checkMvpExecution(address: string, executionId: RelayExecutionId): Promise<ExecutionStatus> {
  const transaction = getRelayV2Transaction(address, executionId);
  if (!transaction) throw new Error('No execution to check.');
  const status = await readRelayV2Status(transaction);
  updateRelayV2Transaction(address, executionId, status);
  return status;
}

export async function getSwapBalances(account: EnabledSolanaAccount, assets: readonly SwapAsset[]): Promise<Record<string, bigint>> {
  assertAccount(account);
  const uniqueAssets = [...new Map(assets.map(asset => [asset.id, asset])).values()];
  const balances = await Promise.all(
    uniqueAssets.map(async asset => {
      const balance = await swapAssetBalance(account, asset);
      return [asset.id, balance] as const;
    })
  );
  assertAccount(account);
  return Object.fromEntries(balances);
}

async function swapAssetBalance(account: EnabledSolanaAccount, asset: SwapAsset): Promise<bigint> {
  if (asset.chain === 'evm') {
    const provider = getProvider({ chainId: asset.asset.chainId });
    const balance =
      asset.asset.kind === 'native'
        ? await provider.getBalance(account.sourceEvmAddress)
        : await new Contract(asset.asset.address, erc20ABI, provider).balanceOf(account.sourceEvmAddress);
    return BigInt(balance.toString());
  }
  return asset.asset.kind === 'native'
    ? (await rpc.getBalance(account.address, { commitment: 'confirmed' }).send()).value
    : tokenBalance(account.address, asset.asset.address);
}

async function assertSwapFunds(account: EnabledSolanaAccount, asset: SwapAsset, amount: bigint): Promise<void> {
  assertAccount(account);
  if ((await swapAssetBalance(account, asset)) < amount) throw new Error(`Insufficient ${asset.symbol} for this swap.`);
  assertAccount(account);
}

export async function prepareSwapTrade(inputAsset: SwapAsset, outputAsset: SwapAsset, amount: string): Promise<PreparedSwap> {
  const account = getEnabledSolanaAccount();
  if (isSameRouteAsset(inputAsset.asset, outputAsset.asset)) throw new Error('Select two different tokens.');
  const input = swapInputAmount(amount, inputAsset);
  configureSolanaMvpSdk();
  await assertSwapFunds(account, inputAsset, input);
  const destination =
    outputAsset.chain === 'evm'
      ? { asset: outputAsset.asset, recipient: getAddress(account.sourceEvmAddress) }
      : { asset: outputAsset.asset, recipient: account.address };
  let trade: PreparedSwap;
  if (inputAsset.chain === 'evm') {
    const prepared = await execute.prepare.route({
      account: getAddress(account.sourceEvmAddress),
      publicClient: createDelegationPublicClient(inputAsset.asset.chainId),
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
  validateSwapReview(trade);
  return trade;
}
