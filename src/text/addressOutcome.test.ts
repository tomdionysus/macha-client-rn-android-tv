import { describe, expect, it } from 'vitest';
import { MachaClusterRouteError, MachaConnectionError } from '@machafoundation/core';
import { addressOutcomeText, addressesSummaryText, isNoResponse, skipSegmentLabel } from './viewerText';

describe('skipSegmentLabel', () => {
  it('names each skippable segment, and still offers a kind a later server adds', () => {
    expect(skipSegmentLabel('intro')).toBe('Skip intro');
    expect(skipSegmentLabel('credits')).toBe('Skip credits');
    expect(skipSegmentLabel('recap')).toBe('Skip recap');
    expect(skipSegmentLabel('preview')).toBe('Skip preview');
    expect(skipSegmentLabel('outro')).toBe('Skip');
  });
});

describe('isNoResponse', () => {
  const timedOut = new MachaConnectionError('Request exceeded 8000 ms.');

  it('is core saying no node gave a response', () => {
    expect(isNoResponse(timedOut)).toBe(true);
    expect(isNoResponse(new MachaClusterRouteError(['a', 'b'], true, timedOut))).toBe(true);
  });

  it('is not a node that answered and refused', () => {
    expect(isNoResponse(new MachaClusterRouteError(['a', 'b'], false, timedOut))).toBe(false);
    expect(isNoResponse(new Error('HTTP 403'))).toBe(false);
  });
});

describe('the offline screen', () => {
  it('says an address whose certificate was refused answered', () => {
    expect(addressOutcomeText({ outcome: 'untrusted-certificate' })).toBe(
      "Answered, but this device doesn't trust its certificate",
    );
  });

  it('never says nothing answered when a certificate was refused', () => {
    const summary = addressesSummaryText([{ outcome: 'untrusted-certificate' }, { outcome: 'timed-out' }]);
    expect(summary).toBe("The Macha servers answered, but this device couldn't set up a secure connection to them.");
  });

  it('says a server answered when any address gave a status', () => {
    const summary = addressesSummaryText([{ outcome: 'timed-out' }, { outcome: 'answered', status: 403 }]);
    expect(summary).toBe('A Macha server answered, but this device could not start a session with it.');
  });

  it('claims silence only when every address was silent', () => {
    expect(addressesSummaryText([{ outcome: 'timed-out' }, { outcome: 'no-such-host' }])).toBe(
      'None of the server addresses this device is set to use answered.',
    );
  });

  it('waits for every address before summarising', () => {
    expect(addressesSummaryText([{ outcome: 'timed-out' }, undefined])).toBe('Checking the server addresses…');
  });
});
