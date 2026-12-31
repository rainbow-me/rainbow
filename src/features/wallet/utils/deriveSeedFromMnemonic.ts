import { NativeModules, Platform } from 'react-native';

import { mnemonicToSeed } from 'bip39';

const { RNBip39 } = NativeModules;

export async function deriveSeedFromMnemonic(mnemonic: string): Promise<Buffer> {
  if (Platform.OS === 'ios') return mnemonicToSeed(mnemonic);
  const seed: string = await RNBip39.mnemonicToSeed({ mnemonic, passphrase: null });
  return Buffer.from(seed, 'base64');
}
