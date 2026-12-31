import React, { useMemo, type RefObject } from 'react';
import { type Insets, type LayoutChangeEvent, type StyleProp, type ViewProps, type ViewStyle } from 'react-native';

import { Gesture, GestureDetector, type GestureType, type LongPressGesture, type TapGesture } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withTiming, type AnimatedStyle } from 'react-native-reanimated';
import { triggerHaptics, type HapticType } from 'react-native-turbo-haptics';

import { TIMING_CONFIGS } from '@/components/animations/animationConfigs';
import { LONG_PRESS_DURATION_IN_MS } from '@/components/buttons/hold-to-authorize/constants';

export type GestureHandlerButtonProps = {
  accessibilityLabel?: string;
  blocksExternalGesture?: RefObject<GestureType>;
  children: React.ReactNode;
  disableHaptics?: boolean;
  disableScale?: boolean;
  disabled?: boolean;
  hapticTrigger?: 'tap-end' | 'tap-start';
  hapticType?: HapticType;
  hitSlop?: number | Insets;
  longPressDuration?: number;
  longPressRef?: RefObject<LongPressGesture>;
  onLayout?: (e: LayoutChangeEvent) => void;
  onLongPressEndWorklet?: (success?: boolean) => void;
  onLongPressJS?: () => void;
  onLongPressWorklet?: () => void;
  onPressJS?: () => void;
  onPressStartWorklet?: () => void;
  onPressWorklet?: () => void;
  pointerEvents?: ViewProps['pointerEvents'];
  requireExternalGestureToFail?: RefObject<GestureType>;
  scaleTo?: number;
  simultaneousWithExternalGesture?: RefObject<GestureType>;
  style?: StyleProp<ViewStyle> | AnimatedStyle;
  tapRef?: RefObject<TapGesture>;
  testID?: string;
};

/**
 * @description This button runs its press functions directly on the UI thread,
 * which is useful when working with Reanimated, as it allows for the instant
 * manipulation of shared values without any dependence on the JS thread.
 *
 * 👉 Intended for use with react-native-gesture-handler v2
 *
 * Its onPress props accept worklets, which need to be tagged with `'worklet';`
 * like so:
 *
 * ```
 *  const onPressWorklet = () => {
 *    'worklet';
 *    opacity.value = withTiming(1);
 *  };
 * ```
 */
export function GestureHandlerButton({
  accessibilityLabel,
  blocksExternalGesture,
  children,
  disableHaptics = false,
  disableScale = false,
  disabled = false,
  hapticTrigger = 'tap-start',
  hapticType = 'selection',
  hitSlop,
  longPressDuration = LONG_PRESS_DURATION_IN_MS,
  longPressRef,
  onLayout,
  onLongPressEndWorklet,
  onLongPressJS,
  onLongPressWorklet,
  onPressJS,
  onPressStartWorklet,
  onPressWorklet,
  pointerEvents = 'box-only',
  requireExternalGestureToFail,
  scaleTo = 0.86,
  simultaneousWithExternalGesture,
  style,
  tapRef,
  testID,
}: GestureHandlerButtonProps) {
  const isPressed = useSharedValue(false);

  const pressStyle = useAnimatedStyle(() => {
    if (disableScale) return {};
    return {
      transform: [{ scale: withTiming(isPressed.value ? scaleTo : 1, TIMING_CONFIGS.buttonPressConfig) }],
    };
  });

  const gesture = useMemo(() => {
    const tap = Gesture.Tap()
      .enabled(!disabled)
      .maxDistance(20)
      .onBegin(() => {
        if (!disableScale) isPressed.value = true;
        if (!disableHaptics && hapticTrigger === 'tap-start') triggerHaptics(hapticType);
        onPressStartWorklet?.();
      })
      .onEnd(() => {
        if (!disableScale) isPressed.value = false;
        if (!disableHaptics && hapticTrigger === 'tap-end') triggerHaptics(hapticType);
        onPressWorklet?.();
        if (onPressJS) runOnJS(onPressJS)();
      })
      .onFinalize(() => {
        if (!disableScale) isPressed.value = false;
      })
      .onTouchesCancelled(() => {
        if (!disableScale) isPressed.value = false;
      });

    if (tapRef) tap.withRef(tapRef);
    if (blocksExternalGesture) tap.blocksExternalGesture(blocksExternalGesture);
    if (requireExternalGestureToFail) tap.requireExternalGestureToFail(requireExternalGestureToFail);
    if (simultaneousWithExternalGesture) tap.simultaneousWithExternalGesture(simultaneousWithExternalGesture);

    const longPressEnabled = !!(onLongPressEndWorklet || onLongPressJS || onLongPressWorklet);

    if (!longPressEnabled) return tap;

    const longPress = Gesture.LongPress()
      .enabled(!disabled)
      .maxDistance(20)
      .minDuration(longPressDuration)
      .onStart(() => {
        if (!disableScale) isPressed.value = true;
        onLongPressWorklet?.();
        if (onLongPressJS) runOnJS(onLongPressJS)();
      })
      .onFinalize((_, success) => {
        if (!disableScale) isPressed.value = false;
        onLongPressEndWorklet?.(success);
      });

    if (longPressRef) longPress.withRef(longPressRef);
    if (blocksExternalGesture) longPress.blocksExternalGesture(blocksExternalGesture);
    if (requireExternalGestureToFail) longPress.requireExternalGestureToFail(requireExternalGestureToFail);
    if (simultaneousWithExternalGesture) longPress.simultaneousWithExternalGesture(simultaneousWithExternalGesture);

    return Gesture.Race(tap, longPress);
  }, [
    blocksExternalGesture,
    disableHaptics,
    disableScale,
    disabled,
    hapticTrigger,
    hapticType,
    isPressed,
    longPressDuration,
    longPressRef,
    onLongPressEndWorklet,
    onLongPressJS,
    onLongPressWorklet,
    onPressJS,
    onPressStartWorklet,
    onPressWorklet,
    requireExternalGestureToFail,
    simultaneousWithExternalGesture,
    tapRef,
  ]);

  return (
    <GestureDetector gesture={gesture}>
      <Animated.View
        accessible
        accessibilityLabel={accessibilityLabel}
        accessibilityRole="button"
        hitSlop={hitSlop}
        onLayout={onLayout}
        pointerEvents={pointerEvents}
        style={[style, pressStyle]}
        testID={testID}
      >
        {children}
      </Animated.View>
    </GestureDetector>
  );
}
