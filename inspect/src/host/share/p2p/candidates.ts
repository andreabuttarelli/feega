export enum CandidatePolicy {
  PublicOnly = 'public-only',
  All = 'all'
}

const POLICY_VAR = 'FEEGA_SHARE_P2P_CANDIDATES';
const CANDIDATE = /^a=candidate:/;
const LOCAL_TYPE = / typ host(?: |$)/;
const RELATED = / raddr \S+ rport \d+/;
const HIDDEN_RELATED = ' raddr 0.0.0.0 rport 0';

const publicOnly = (lines: string[]): string[] =>
  lines.flatMap((line) => {
    if (!CANDIDATE.test(line)) {
      return [line];
    }

    return LOCAL_TYPE.test(line) ? [] : [line.replace(RELATED, HIDDEN_RELATED)];
  });

export function withCandidates(sdp: string, policy: CandidatePolicy): string {
  return policy === CandidatePolicy.All ? sdp : publicOnly(sdp.split('\r\n')).join('\r\n');
}

export const policyOf = (env: NodeJS.ProcessEnv): CandidatePolicy => (env[POLICY_VAR] === CandidatePolicy.All ? CandidatePolicy.All : CandidatePolicy.PublicOnly);
