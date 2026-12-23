// eslint-disable-next-line import/no-unresolved -- Metro resolves badge.png to its @3x variant.
import badgeImage from '@/assets/networks/solana/badge.png';

// shortcut: bundled until the network registry supports Solana badge assets (DES-190).
export const SOLANA_NETWORK_COLOR = { light: '#000100', dark: '#373737' };
export const SOLANA_NETWORK_SHADOW_COLOR = { light: '#25E6B2', dark: '#25E6B2' };
export const SOLANA_NETWORK_BADGE = badgeImage;
