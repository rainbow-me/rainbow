import Navigation from '@/navigation/Navigation';
import Routes from '@/navigation/routesNames';

/** Leaves the swap screen after a submission, skipping the token sheet the swap was opened from. */
export function dismissSwapSheet(goBackOnSwapSubmit?: boolean): void {
  if (goBackOnSwapSubmit) {
    Navigation.goBack();
    return;
  }

  const navState = Navigation.getState();
  const activeRoute = Navigation.getActiveRoute();
  if (
    navState?.index === 0 ||
    navState?.routes[navState.index - 1].name === Routes.EXPANDED_ASSET_SHEET_V2 ||
    activeRoute?.name === Routes.PAIR_HARDWARE_WALLET_AGAIN_SHEET
  ) {
    Navigation.handleAction(Routes.WALLET_SCREEN);
  } else {
    Navigation.goBack();
  }
}
