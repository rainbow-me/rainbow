import React, { forwardRef, memo, useCallback, useImperativeHandle, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import ImgixImage from '@/components/images/ImgixImage';

import type { PrepareIcon } from '../data/simulationAssets';

export const SIMULATION_ICON_SIZE = 16;

/** One physical pixel of bleed keeps the thumbnail’s own antialiased edge outside the mask. */
const ARTWORK_SIZE = SIMULATION_ICON_SIZE + StyleSheet.hairlineWidth * 2;
const MEMORY_CACHE = { cachePolicy: 'memory' } as const;
const NO_ICON = Promise.resolve(false);

const styles = StyleSheet.create({
  icon: { width: ARTWORK_SIZE, height: ARTWORK_SIZE },
  preload: { position: 'absolute', opacity: 0 },
});

type PendingIcon = {
  url: string;
  loaded: () => void;
  failed: () => void;
};

type EffectIconProps = {
  url: string;
  onLoad?: () => void;
  onError?: () => void;
};

/**
 * Loads the same sized image into FasterImage's memory cache for preparation and display.
 */
export const SimulationEffectIcon = memo(function SimulationEffectIcon({ url, onLoad, onError }: EffectIconProps) {
  return (
    <ImgixImage
      enableFasterImage
      fasterImageConfig={MEMORY_CACHE}
      onError={onError}
      onLoad={onLoad}
      size={ARTWORK_SIZE}
      source={{ uri: url }}
      style={styles.icon}
    />
  );
});

/**
 * Supplies a FasterImage decode operation to the preview. Only the hidden loader
 * re-renders as images arrive, not the signing sheet.
 */
export function useSimulationIcons(): { prepareIcon: PrepareIcon; preload: React.ReactNode } {
  const loader = useRef<PrepareIcon>(null);
  const prepareIcon = useCallback<PrepareIcon>((url, signal) => loader.current?.(url, signal) ?? NO_ICON, []);

  return { prepareIcon, preload: <IconLoader ref={loader} /> };
}

const IconLoader = forwardRef<PrepareIcon>(function IconLoader(_, ref) {
  const [pending, setPending] = useState<PendingIcon[]>([]);

  useImperativeHandle(
    ref,
    () => (url, signal) => {
      if (signal.aborted) return NO_ICON;

      return new Promise(resolve => {
        const icon = { url, loaded: () => finish(true), failed: () => finish(false) };

        function finish(loaded: boolean): void {
          signal.removeEventListener('abort', icon.failed);
          setPending(icons => icons.filter(pendingIcon => pendingIcon !== icon));
          resolve(loaded);
        }

        signal.addEventListener('abort', icon.failed);
        setPending(icons => [...icons, icon]);
      });
    },
    []
  );

  if (!pending.length) return null;

  return (
    <View style={styles.preload} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {pending.map(icon => (
        <SimulationEffectIcon key={icon.url} url={icon.url} onLoad={icon.loaded} onError={icon.failed} />
      ))}
    </View>
  );
});
