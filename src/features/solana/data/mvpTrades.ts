import { Contract } from '@ethersproject/contracts';
import { Wallet } from '@ethersproject/wallet';
import { getBase64Decoder } from '@solana/codecs-strings';
import { type TransactionMessageBytesBase64 } from '@solana/transactions';
import { getAddress, parseUnits, type Address, type EstimateFeesPerGasReturnType, type PublicClient } from 'viem';

import { type SwapTokenListAsset } from '@/__swaps__/types/search';
import { createDelegationPublicClient } from '@/features/delegation/utils/calls';
import { useBackendNetworksStore } from '@/features/network/stores/backendNetworksStore';
import { type SolanaAddress } from '@/features/solana/core/address';
import { SOLANA_CHAIN_ID } from '@/features/solana/core/chainId';
import { isSameRouteAsset, SOL, toRouteAsset, validateSwapReview } from '@/features/solana/core/swap';
import {
  configureSolanaMvpSdk,
  isSmartWalletSettingCurrent,
  onSolanaMvpSubmission,
  syncSmartWalletSetting,
  takeRouteReviewDetails,
  type WalletTransaction,
} from '@/features/solana/data/mvpSdk';
import { getRelayV2Transaction, trackRelayV2Swap, updateRelayV2Transaction } from '@/features/solana/data/pendingTransactions';
import { readRelayV2Status } from '@/features/solana/data/relayTransaction';
import { getSolanaNetworkCost } from '@/features/solana/data/solanaNetworkCost';
import { createSolanaRpcWithTimeout } from '@/features/solana/data/solanaRpc';
import { type PreparedSwap } from '@/features/solana/data/swapTypes';
import { assertSolanaSource, getEnabledSolanaAccount } from '@/features/wallet/data/enableSolanaAccount';
import { withSolanaSigner } from '@/features/wallet/data/loadSolanaSigner';
import { loadWallet } from '@/features/wallet/data/loadWallet';
import { getSolanaAccount, type EnabledSolanaAccount } from '@/features/wallet/data/stores/accountMetadataStore';
import { getProvider } from '@/handlers/web3';
import erc20ABI from '@/references/erc20-abi.json';
import { nonceActions } from '@/state/nonces';
import {
  execute,
  RelayExecutionStatus,
  type ExecutionStatus,
  type PreparedRouteExecution,
  type RelayExecutionId,
} from '@rainbow-me/solana-sdk';

function getSolanaRpc() {
  const rpcUrl = useBackendNetworksStore.getState().getDefaultChains()[SOLANA_CHAIN_ID]?.rpcUrls?.default.http[0];
  if (!rpcUrl) throw new Error('Solana RPC is unavailable.');
  return createSolanaRpcWithTimeout(rpcUrl);
}

function assertAccount(account: EnabledSolanaAccount): void {
  assertSolanaSource(account);
  if (getSolanaAccount(account.walletId, account.index)?.address !== account.address)
    throw new Error('Enable Solana again for this account.');
}

async function tokenBalance(owner: SolanaAddress, mint: SolanaAddress): Promise<bigint> {
  const result = await getSolanaRpc().getTokenAccountsByOwner(owner, { mint }, { encoding: 'jsonParsed', commitment: 'confirmed' }).send();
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
  try {
    if (trade.sourceChain === 'evm') {
      const chainId = trade.inputAsset.chainId;
      const provider = getProvider({ chainId });
      const signer = await loadWallet({ address: trade.account.sourceEvmAddress, provider });
      if (!(signer instanceof Wallet) || signer.address.toLowerCase() !== trade.account.sourceEvmAddress.toLowerCase()) {
        throw new Error('Unable to unlock the selected EVM account.');
      }
      await assertSwapFunds(trade.account, trade.inputAsset, trade.input);
      if (!(await hasFundsForNetworkFee(trade))) throw new Error('Insufficient funds for the swap and network fee.');
      if (!isSmartWalletSettingCurrent(getAddress(trade.account.sourceEvmAddress)))
        throw new Error('Your Smart Wallet setting changed. Review a new quote before signing.');
      const address = trade.account.sourceEvmAddress;
      const nonce = trade.networkFee > 0n ? await provider.getTransactionCount(address, 'pending') : undefined;
      begin();
      const { walletSubmissions } = await execute.route(trade.prepared, { signer, provider, chainId });
      // The SDK sends these itself; record their nonces so the next regular transaction doesn't replace one that is still pending.
      if (nonce !== undefined && walletSubmissions) {
        const currentNonce = nonce + walletSubmissions.length - 1;
        // The node may not know about a transaction the wallet sent just before, so never lower the stored nonce.
        if (currentNonce > (nonceActions.getNonce({ address, chainId })?.currentNonce ?? -1))
          nonceActions.setNonce({ address, chainId, currentNonce });
      }
    } else {
      const rpc = getSolanaRpc();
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
                const cost = await getSolanaNetworkCost({
                  rpc,
                  wallet: trade.account.address,
                  message,
                  nativeInput: trade.inputAsset.isNativeAsset ? trade.input : 0n,
                });
                if (!(await hasFundsForNetworkFee({ ...trade, ...cost })))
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
    // The SDK can also finish without learning whether the relay accepted the submission; the watcher resolves the outcome.
    updateRelayV2Transaction(trade.account.sourceEvmAddress, trade.prepared.executionId, { status: RelayExecutionStatus.Pending });
  } catch (error) {
    if (getRelayV2Transaction(trade.account.sourceEvmAddress, trade.prepared.executionId)) {
      // The relay may have rejected the submission, or only its response was lost. SDK errors also omit the hash of a swap that
      // landed and then failed, so always ask the relay. If this check also fails, the watcher retries.
      await checkMvpExecution(trade.account.sourceEvmAddress, trade.prepared.executionId).catch(() => undefined);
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
  // Leave a confirmation to the pending-transaction watcher, which also refreshes balances, as for EVM swaps.
  if (status.status !== RelayExecutionStatus.Confirmed) updateRelayV2Transaction(address, executionId, status);
  return status;
}

async function swapAssetBalance(account: EnabledSolanaAccount, routeAsset: ReturnType<typeof toRouteAsset>): Promise<bigint> {
  if (routeAsset.location === 'evm') {
    const provider = getProvider({ chainId: routeAsset.chainId });
    const balance =
      routeAsset.kind === 'native'
        ? await provider.getBalance(account.sourceEvmAddress)
        : await new Contract(routeAsset.address, erc20ABI, provider).balanceOf(account.sourceEvmAddress);
    return BigInt(balance.toString());
  }
  return routeAsset.kind === 'native'
    ? (await getSolanaRpc().getBalance(account.address, { commitment: 'confirmed' }).send()).value
    : tokenBalance(account.address, routeAsset.address);
}

async function assertSwapFunds(account: EnabledSolanaAccount, asset: SwapTokenListAsset, amount: bigint): Promise<void> {
  assertAccount(account);
  if ((await swapAssetBalance(account, toRouteAsset(asset))) < amount) throw new Error(`Insufficient ${asset.symbol} for this swap.`);
  assertAccount(account);
}

async function hasFundsForNetworkFee({
  account,
  inputAsset,
  input,
  networkFee,
  accountReserve,
}: Pick<PreparedSwap, 'account' | 'inputAsset' | 'input' | 'networkFee' | 'accountReserve'>): Promise<boolean> {
  if (networkFee === 0n) return true;
  const source = toRouteAsset(inputAsset);
  const nativeAsset = source.location === 'evm' ? ({ location: 'evm', kind: 'native', chainId: source.chainId } as const) : SOL;
  return (await swapAssetBalance(account, nativeAsset)) >= networkFee + accountReserve + (inputAsset.isNativeAsset ? input : 0n);
}

/**
 * What the wallet pays for these transactions, using the quote's gas values and the same fallbacks as the SDK when it sends them.
 * Leaves out the L1 data fee on rollups, which is small and unknown until the transaction is sent.
 */
async function getEvmNetworkCost(
  account: Address,
  publicClient: PublicClient,
  transactions: WalletTransaction[]
): Promise<Pick<PreparedSwap, 'networkFee' | 'estimatedNetworkFee'>> {
  if (!transactions.length) return { networkFee: 0n, estimatedNetworkFee: 0n };
  // Only the displayed estimate needs the base fee. Without it, show the maximum like EVM swaps do.
  const baseFeePerGas = await publicClient.getBlock().then(
    block => block.baseFeePerGas,
    () => null
  );
  // Loaded once, and only if the quote leaves out a fee.
  let fallbackFees: Promise<EstimateFeesPerGasReturnType<'eip1559'>> | undefined;
  const getFallbackFees = () => (fallbackFees ??= publicClient.estimateFeesPerGas());
  const costs = await Promise.all(
    transactions.map(async ({ to, data, value, gas, maxFeePerGas, maxPriorityFeePerGas }, index) => {
      // The SDK would send the approval and then refuse the swap, so don't offer a route that can't finish.
      if (index > 0 && gas === undefined) throw new Error('The swap provider did not estimate gas for every transaction.');
      const [gasLimit, maxFee, priorityFee] = await Promise.all([
        gas ?? publicClient.estimateGas({ account, to, data, value }).then(estimate => (estimate * 120n) / 100n),
        maxFeePerGas ?? getFallbackFees().then(estimate => estimate.maxFeePerGas),
        // Like the base fee, this only affects the displayed estimate.
        maxPriorityFeePerGas ??
          getFallbackFees().then(
            estimate => estimate.maxPriorityFeePerGas,
            () => null
          ),
      ]);
      const expectedFee = baseFeePerGas == null || priorityFee == null ? maxFee : baseFeePerGas + priorityFee;
      return { max: gasLimit * maxFee, estimated: gasLimit * (expectedFee < maxFee ? expectedFee : maxFee) };
    })
  );
  return {
    networkFee: costs.reduce((total, cost) => total + cost.max, 0n),
    estimatedNetworkFee: costs.reduce((total, cost) => total + cost.estimated, 0n),
  };
}

export async function prepareSwapTrade(
  inputAsset: SwapTokenListAsset,
  outputAsset: SwapTokenListAsset,
  amount: string
): Promise<PreparedSwap> {
  const account = getEnabledSolanaAccount();
  const sourceAsset = toRouteAsset(inputAsset);
  const destinationAsset = toRouteAsset(outputAsset);
  if (isSameRouteAsset(sourceAsset, destinationAsset)) throw new Error('Select two different tokens.');
  const input = parseUnits(amount, inputAsset.decimals);
  configureSolanaMvpSdk();
  await assertSwapFunds(account, inputAsset, input);
  const destination =
    destinationAsset.location === 'evm'
      ? { asset: destinationAsset, recipient: getAddress(account.sourceEvmAddress) }
      : { asset: destinationAsset, recipient: account.address };
  let trade: PreparedSwap;
  if (sourceAsset.location === 'evm') {
    await syncSmartWalletSetting(getAddress(account.sourceEvmAddress));
    const evmAddress = getAddress(account.sourceEvmAddress);
    const publicClient = createDelegationPublicClient(sourceAsset.chainId);
    // Don't require a gasless route: the relay already prefers one, and refuses the swap when the wallet has to send it.
    const prepared = await execute.prepare.route({
      account: evmAddress,
      publicClient,
      source: { asset: sourceAsset, amount: { kind: 'exact-input', input } },
      destination,
      sponsorship: useBackendNetworksStore.getState().isSponsorshipEligible(sourceAsset.chainId) ? 'preferred' : undefined,
    });
    const { willDelegate, walletTransactions } = takeRouteReviewDetails(prepared.executionId);
    // The review only shows a network fee when the route isn't gasless.
    if (prepared.review.gasless && walletTransactions.length) throw new Error('The quote requires an unexpected network fee.');
    const cost = await getEvmNetworkCost(evmAddress, publicClient, walletTransactions);
    const hasEnoughFundsForGas = await hasFundsForNetworkFee({
      account,
      inputAsset,
      input,
      networkFee: cost.networkFee,
      accountReserve: 0n,
    });
    trade = {
      sourceChain: 'evm',
      account,
      inputAsset,
      outputAsset,
      input,
      requestedGasless: false,
      prepared,
      ...cost,
      accountReserve: 0n,
      hasEnoughFundsForGas,
      willDelegate,
    };
  } else {
    const prepare = (gasless?: true) =>
      execute.prepare.route({
        account: account.address,
        source: { asset: sourceAsset, amount: { kind: 'exact-input', input } },
        destination,
        gasless,
        sponsorship: 'preferred',
      });
    let requestedGasless = true;
    // When Rainbow can't pay the network fee, ask again so the user pays it instead of being blocked.
    const prepared = await prepare(true).catch(error => {
      if (!configureSolanaMvpSdk().isSponsorshipUnavailableError(error)) throw error;
      requestedGasless = false;
      return prepare();
    });
    let cost = { networkFee: 0n, accountReserve: 0n };
    if (!prepared.review.gasless) {
      const { solanaMessage: message } = takeRouteReviewDetails(prepared.executionId);
      if (!message) throw new Error('Unable to estimate the Solana network fee. Review a fresh quote.');
      cost = await getSolanaNetworkCost({
        rpc: getSolanaRpc(),
        wallet: account.address,
        message,
        nativeInput: inputAsset.isNativeAsset ? input : 0n,
      });
    }
    const hasEnoughFundsForGas = await hasFundsForNetworkFee({ account, inputAsset, input, ...cost });
    trade = {
      sourceChain: 'solana',
      account,
      inputAsset,
      outputAsset,
      input,
      requestedGasless,
      prepared,
      ...cost,
      estimatedNetworkFee: cost.networkFee,
      hasEnoughFundsForGas,
    };
  }
  assertAccount(account);
  validateSwapReview(trade);
  return trade;
}
