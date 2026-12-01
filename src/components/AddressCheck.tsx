import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { getBootstrapEndpoints, getDiscoveredEndpoints } from '../state/client';
import { probeAddress, type ProbeResult } from '../../modules/macha-player/app';
import { addressOutcomeText, addressesSummaryText } from '../text/viewerText';
import { colour, rem, type } from '../styles/theme';

/** A route any node answers, signed in or not; the status is not the point. */
const PROBE_PATH = '/api/v1/server/info';
const PROBE_TIMEOUT_MS = 5_000;

export interface AddressCheck {
  addresses: readonly string[];
  results: readonly (ProbeResult | undefined)[];
  /** One sentence for all the addresses together. */
  summary: string;
  check: () => void;
}

/**
 * What happened at each server address this device is set to use. Core's
 * verdict on a failure is only "no response", which `fetch` also gives for a
 * certificate this device will not trust, so each address is asked natively.
 * `enabled` false asks nothing.
 */
export function useAddressCheck(enabled = true): AddressCheck {
  const [addresses] = useState(() => [...new Set([...getBootstrapEndpoints(), ...getDiscoveredEndpoints()])]);
  const [results, setResults] = useState<(ProbeResult | undefined)[]>(() => addresses.map(() => undefined));

  const check = useCallback(() => {
    setResults(addresses.map(() => undefined));
    addresses.forEach((address, index) => {
      void probeAddress(`${address.replace(/\/+$/, '')}${PROBE_PATH}`, PROBE_TIMEOUT_MS).then((result) =>
        setResults((current) => current.map((entry, at) => (at === index ? result : entry))),
      );
    });
  }, [addresses]);
  useEffect(() => {
    if (enabled) check();
  }, [enabled, check]);

  const summary = addresses.length === 0 ? 'This device has no server addresses set.' : addressesSummaryText(results);
  return { addresses, results, summary, check };
}

/** Each address and what happened at it. */
export function AddressList({ check }: { check: AddressCheck }): React.JSX.Element | null {
  if (check.addresses.length === 0) return null;
  return (
    <View style={styles.addresses}>
      {check.addresses.map((address, index) => (
        <View key={address} style={styles.address}>
          <Text style={styles.name}>{address}</Text>
          <Text style={styles.outcome}>{addressOutcomeText(check.results[index])}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  addresses: {
    gap: rem(0.4),
    maxWidth: rem(40),
  },
  address: {
    flexDirection: 'row',
    gap: rem(1),
  },
  name: {
    color: colour.text,
    fontSize: type.body,
  },
  outcome: {
    color: colour.textDim,
    fontSize: type.body,
  },
});
