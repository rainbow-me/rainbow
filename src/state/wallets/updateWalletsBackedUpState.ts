import { parseTimestampFromBackupFile } from '@/features/backup/backupFile';
import { type AllRainbowWallets } from '@/features/wallet/types';
import walletBackupTypes from '@/helpers/walletBackupTypes';
import { logger } from '@/logger';
import { initializeWallet } from '@/state/wallets/initializeWallet';
import { getWallets, loadWallets, setSelectedWallet, updateWallets } from '@/state/wallets/walletsStore';

export async function updateWalletsBackedUpState({
  filename,
  prevWalletsState,
}: {
  filename?: string;
  prevWalletsState?: AllRainbowWallets | void;
} = {}) {
  const loadedWallets = await loadWallets();
  if (!loadedWallets) return;

  const wallets = { ...getWallets() };
  const walletIds = Object.keys(loadedWallets);
  const restoredIds: string[] = [];
  const restoredBackup = {
    backedUp: true,
    backupType: walletBackupTypes.cloud,
    backupFile: filename,
    backupDate: parseTimestampFromBackupFile(filename ?? null) ?? Date.now(),
  };
  const firstId = walletIds[0];
  let firstWallet = loadedWallets[firstId];

  for (const id of walletIds) {
    const previous = prevWalletsState?.[id];
    if (!previous) restoredIds.push(id);

    // Re-import can reset backup details. Restore just those fields on both the store and the wallet we select.
    const source = previous && !previous.backedUp ? wallets[id] : (previous ?? restoredBackup);
    const { backedUp, backupType, backupFile, backupDate } = source;
    const backup = { backedUp, backupType, backupFile, backupDate };
    wallets[id] = { ...wallets[id], ...backup };
    if (id === firstId) firstWallet = { ...firstWallet, ...backup };
  }

  logger.debug('[RestoreCloudStep]: Updating backup state of wallets with ids', {
    walletIds: JSON.stringify(restoredIds),
  });
  logger.debug(`[RestoreCloudStep]: Selected backup name: ${filename}`);

  await updateWallets(wallets);

  if (firstWallet) {
    await setSelectedWallet(firstWallet, firstWallet.addresses[0].address);
    await initializeWallet({
      shouldRunMigrations: false,
      overwrite: false,
      switching: true,
    });
  }
}
