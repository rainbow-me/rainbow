type AssetWithNativeBalance = { native?: { balance?: { amount?: string } } };

export function compareAssetsByNativeBalance(a: AssetWithNativeBalance, b: AssetWithNativeBalance): number {
  return (Number(b.native?.balance?.amount) || 0) - (Number(a.native?.balance?.amount) || 0);
}
