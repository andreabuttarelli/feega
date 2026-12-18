import { describe, expect, it } from 'vitest';
import { CandidatePolicy, withCandidates } from './candidates';

const HOST = 'a=candidate:1 1 UDP 2122252543 192.168.1.20 50000 typ host';
const HOST_V6 = 'a=candidate:2 1 UDP 2122252542 fe80::1 50001 typ host';
const SRFLX = 'a=candidate:3 1 UDP 1686052607 203.0.113.9 50000 typ srflx raddr 192.168.1.20 rport 50000';
const RELAY = 'a=candidate:4 1 UDP 41885439 198.51.100.4 60000 typ relay raddr 0.0.0.0 rport 0';

const sdp = (...candidates: string[]) => ['v=0', 'o=- 1 2 IN IP4 0.0.0.0', 's=-', 't=0 0', 'm=application 9 UDP/DTLS/SCTP webrtc-datachannel', 'a=mid:0', ...candidates, 'a=end-of-candidates', ''].join('\r\n');

const candidatesIn = (text: string) => text.split('\r\n').filter((line) => line.startsWith('a=candidate:'));

describe('withCandidates', () => {
  it('keeps only candidates that are not on the local network when the policy is public only', () => {
    const answer = withCandidates(sdp(HOST, HOST_V6, SRFLX, RELAY), CandidatePolicy.PublicOnly);

    expect(candidatesIn(answer)).toEqual([SRFLX.replace('raddr 192.168.1.20 rport 50000', 'raddr 0.0.0.0 rport 0'), RELAY]);
  });

  it('never lets the local address through, even as the related address of a public one', () => {
    const answer = withCandidates(sdp(HOST, SRFLX), CandidatePolicy.PublicOnly);

    expect(answer).not.toContain('192.168.1.20 50000 typ host');
    expect(answer).toContain('raddr 0.0.0.0 rport 0');
  });

  it('keeps everything when the policy is all', () => {
    expect(candidatesIn(withCandidates(sdp(HOST, SRFLX), CandidatePolicy.All))).toEqual([HOST, SRFLX]);
  });

  it('leaves the other lines of the description alone', () => {
    const answer = withCandidates(sdp(HOST, SRFLX), CandidatePolicy.PublicOnly);

    expect(answer).toContain('m=application 9 UDP/DTLS/SCTP webrtc-datachannel');
    expect(answer).toContain('a=mid:0');
    expect(answer.endsWith('\r\n')).toBe(true);
  });

  it('survives a description without candidates', () => {
    expect(candidatesIn(withCandidates(sdp(), CandidatePolicy.PublicOnly))).toEqual([]);
  });
});
