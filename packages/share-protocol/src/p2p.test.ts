import { describe, expect, it } from 'vitest';
import { MAX_SDP_BYTES, Side, bindProof, fingerprintOf, proofMatches, sdpCheck } from './p2p';

const FP = 'AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99:AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99';
const OTHER_FP = '11:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99:AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99';

const sdp = (...lines: string[]) => ['v=0', 'o=- 1 2 IN IP4 127.0.0.1', 's=-', 't=0 0', ...lines, ''].join('\r\n');
const dataSdp = (fp = FP) => sdp(`a=fingerprint:sha-256 ${fp}`, 'm=application 9 UDP/DTLS/SCTP webrtc-datachannel', 'a=setup:actpass', 'a=sctp-port:5000');

describe('fingerprintOf', () => {
  it('reads the sha-256 fingerprint, lower case', () => {
    expect(fingerprintOf(dataSdp())).toBe(FP.toLowerCase());
  });

  it('reads a fingerprint declared per media section', () => {
    expect(fingerprintOf(sdp('m=application 9 UDP/DTLS/SCTP webrtc-datachannel', `a=fingerprint:sha-256 ${FP}`))).toBe(FP.toLowerCase());
  });

  it('refuses a description with two different fingerprints', () => {
    expect(fingerprintOf(sdp(`a=fingerprint:sha-256 ${FP}`, 'm=application 9 UDP/DTLS/SCTP webrtc-datachannel', `a=fingerprint:sha-256 ${OTHER_FP}`))).toBeNull();
  });

  it('refuses a weaker hash and a description without a fingerprint', () => {
    expect(fingerprintOf(sdp('a=fingerprint:sha-1 AA:BB'))).toBeNull();
    expect(fingerprintOf(sdp('m=application 9 UDP/DTLS/SCTP webrtc-datachannel'))).toBeNull();
  });
});

describe('sdpCheck', () => {
  it('accepts a data channel only description and returns its fingerprint', () => {
    expect(sdpCheck(dataSdp())).toEqual({ ok: true, fp: FP.toLowerCase() });
  });

  it('refuses media sections: audio and video are not part of a share', () => {
    const withAudio = sdp(`a=fingerprint:sha-256 ${FP}`, 'm=application 9 UDP/DTLS/SCTP webrtc-datachannel', 'm=audio 9 UDP/TLS/RTP/SAVPF 111');

    expect(sdpCheck(withAudio)).toEqual({ ok: false, reason: 'one data channel section only' });
  });

  it('refuses a description without any section', () => {
    expect(sdpCheck(sdp(`a=fingerprint:sha-256 ${FP}`))).toEqual({ ok: false, reason: 'one data channel section only' });
  });

  it('refuses a description over the size cap', () => {
    const big = dataSdp() + `a=x-pad:${'0'.repeat(MAX_SDP_BYTES)}`;

    expect(sdpCheck(big)).toEqual({ ok: false, reason: 'description too large' });
  });

  it('refuses a description without a usable fingerprint', () => {
    expect(sdpCheck(sdp('m=application 9 UDP/DTLS/SCTP webrtc-datachannel'))).toEqual({ ok: false, reason: 'fingerprint missing' });
  });

  it('refuses anything that is not text', () => {
    expect(sdpCheck(undefined)).toEqual({ ok: false, reason: 'description missing' });
    expect(sdpCheck(42)).toEqual({ ok: false, reason: 'description missing' });
  });
});

describe('bindProof', () => {
  const key = 'k'.repeat(43);
  const proof = (side: Side, over: Partial<{ key: string; peerId: string; visitorFp: string; hostFp: string }> = {}) => bindProof(over.key ?? key, side, over.peerId ?? 'peer-1', over.visitorFp ?? 'aa', over.hostFp ?? 'bb');

  it('is the same for the same inputs', async () => {
    expect(await proof(Side.Visitor)).toBe(await proof(Side.Visitor));
  });

  it('differs when either fingerprint, the peer, the key or the side differs', async () => {
    const base = await proof(Side.Visitor);

    expect(await proof(Side.Visitor, { visitorFp: 'cc' })).not.toBe(base);
    expect(await proof(Side.Visitor, { hostFp: 'cc' })).not.toBe(base);
    expect(await proof(Side.Visitor, { peerId: 'peer-2' })).not.toBe(base);
    expect(await proof(Side.Visitor, { key: 'z'.repeat(43) })).not.toBe(base);
    expect(await proof(Side.Host)).not.toBe(base);
  });

  it('cannot be reflected: the host proof is not the visitor proof', async () => {
    expect(proofMatches(await proof(Side.Visitor), await proof(Side.Host))).toBe(false);
  });
});

describe('proofMatches', () => {
  it('compares whole strings', () => {
    expect(proofMatches('abc', 'abc')).toBe(true);
    expect(proofMatches('abc', 'abd')).toBe(false);
    expect(proofMatches('abc', 'abcd')).toBe(false);
    expect(proofMatches('', '')).toBe(true);
  });
});
