import { useEffect } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { Button } from '../components/Button';
import { AddressList, useAddressCheck } from '../components/AddressCheck';
import { tvFocus } from '../hooks/tvFocus';
import { colour, font, rem, type } from '../styles/theme';

export const OFFLINE_SCOPE = 'offline';

/**
 * No session could be had and core saw no node refuse one. Shows what
 * actually happened at each address (`useAddressCheck`), and offers Settings,
 * where the addresses are changed.
 */
export function OfflineScreen({
  onOpenSettings,
}: {
  onOpenSettings?: () => void;
}): React.JSX.Element {
  useEffect(() => {
    tvFocus.pushScope(OFFLINE_SCOPE);
    return () => tvFocus.popScope(OFFLINE_SCOPE);
  }, []);

  const addresses = useAddressCheck();

  return (
    <View style={styles.page}>
      <Image source={require('../../assets/icon.png')} style={styles.logo} resizeMode="contain" />
      <Text style={styles.title}>Can’t connect to Macha</Text>
      <Text style={styles.blurb}>{addresses.summary}</Text>
      <AddressList check={addresses} />
      <View style={styles.actions}>
        {onOpenSettings ? (
          <Button label="Server settings" onSelect={onOpenSettings} scope={OFFLINE_SCOPE} defaultFocus />
        ) : null}
        {addresses.addresses.length > 0 ? (
          <Button label="Check again" onSelect={addresses.check} scope={OFFLINE_SCOPE} />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colour.background,
    paddingHorizontal: rem(3),
  },
  logo: {
    width: rem(4),
    height: rem(4),
    marginBottom: rem(1),
    opacity: 0.5,
  },
  title: {
    color: colour.text,
    fontSize: type.h2,
    fontWeight: font.weightSemibold,
  },
  blurb: {
    color: colour.textDim,
    fontSize: type.body,
    marginTop: rem(0.4),
    marginBottom: rem(1),
    textAlign: 'center',
    maxWidth: rem(30),
  },
  actions: {
    flexDirection: 'row',
    gap: rem(1),
    marginTop: rem(1.4),
  },
});
