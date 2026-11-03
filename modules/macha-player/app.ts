import { requireNativeModule } from 'expo-modules-core';

/**
 * Application lifecycle. Shares the `macha-player` Gradle module; the Kotlin is
 * in its own `foundation.macha.app` package.
 */

interface MachaAppNativeModule {
  restart(): void;
}

const MachaApp = requireNativeModule<MachaAppNativeModule>('MachaApp');

/** Reloads the JavaScript application; storage is re-read on the way back up. */
export function restartApplication(): void {
  MachaApp.restart();
}
