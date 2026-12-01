import { requireNativeModule } from 'expo-modules-core';

/**
 * Application lifecycle, and why a request failed. Shares the `macha-player`
 * Gradle module; the Kotlin is in its own `foundation.macha.app` package.
 */

/**
 * What one request to an address came to. `answered` is any HTTP response;
 * the rest are the ways of getting none, which `fetch` reports identically.
 */
export type ProbeOutcome =
  | 'answered'
  | 'untrusted-certificate'
  | 'tls-failed'
  | 'no-such-host'
  | 'connection-refused'
  | 'timed-out'
  | 'failed';

export interface ProbeResult {
  outcome: ProbeOutcome;
  /** The HTTP status, when the address answered. */
  status?: number;
  /** The platform's message, for a log. Not viewer text. */
  detail?: string;
}

interface MachaAppNativeModule {
  restart(): void;
  probe(url: string, timeoutMs: number): Promise<ProbeResult>;
}

const MachaApp = requireNativeModule<MachaAppNativeModule>('MachaApp');

/** Reloads the JavaScript application; storage is re-read on the way back up. */
export function restartApplication(): void {
  MachaApp.restart();
}

/** One GET to `url`, saying what happened to it. Never rejects. */
export async function probeAddress(url: string, timeoutMs: number): Promise<ProbeResult> {
  try {
    return await MachaApp.probe(url, timeoutMs);
  } catch (error) {
    return { outcome: 'failed', detail: error instanceof Error ? error.message : String(error) };
  }
}
