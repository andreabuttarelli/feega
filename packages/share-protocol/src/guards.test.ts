import { describe, expect, it } from 'vitest';
import { refusalOf } from './guards';

const url = (path: string) => new URL(`https://abcdefghij.feega.link${path}`);

describe('what a visitor may ask of the shared app', () => {
  it('lets a viewer read and an editor write', () => {
    expect(refusalOf('GET', url('/a?b=1'), 'viewer')).toBeNull();
    expect(refusalOf('HEAD', url('/a'), 'viewer')).toBeNull();
    expect(refusalOf('OPTIONS', url('/a'), 'viewer')).toBeNull();
    expect(refusalOf('POST', url('/api/x'), 'editor')).toBeNull();
  });

  it('refuses a viewer every method that changes something', () => {
    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
      expect(refusalOf(method, url('/api/x'), 'viewer')).toMatchObject({ status: 405 });
    }
  });

  it('refuses the editor launchers of dev servers to everyone', () => {
    for (const path of ['/__open-in-editor?file=a', '/__nextjs_launch-editor?file=a', '/__OPEN-IN-EDITOR']) {
      expect(refusalOf('GET', url(path), 'editor')).toMatchObject({ status: 403 });
    }
  });

  it('refuses secret files however the path is written', () => {
    for (const path of ['/.env', '/@fs/Users/me/app/.env.local', '/%2eenv', '/a/.git/config', '/@fs/home/me/.ssh/id_rsa', '/a%2F..%2F.env', '/cert.PEM', '/%2e%2e%2fetc%2fpasswd', '/%252e%252e%252f.env', '/@fs/Users/me/keys/id_ecdsa']) {
      expect(refusalOf('GET', url(path), 'editor')).toMatchObject({ status: 403 });
    }
    expect(refusalOf('GET', url('/%E0%A4%A'), 'editor')).toMatchObject({ status: 403 });
  });

  it('lets monorepo files and ordinary pages through', () => {
    for (const path of ['/@fs/Users/me/mono/packages/ui/button.tsx', '/@id/__x00__vite/modulepreload-polyfill', '/environment', '/a/b.png']) {
      expect(refusalOf('GET', url(path), 'viewer')).toBeNull();
    }
  });

  it('refuses the image optimiser for a remote address only', () => {
    expect(refusalOf('GET', url('/_next/image?url=http%3A%2F%2F169.254.169.254%2F&w=64'), 'viewer')).toMatchObject({ status: 403 });
    expect(refusalOf('GET', url('/_next/image?url=%2F%2Fevil.example%2Fa.png&w=64'), 'viewer')).toMatchObject({ status: 403 });
    expect(refusalOf('GET', url('/_next/image?url=%2Fa.png&w=64'), 'viewer')).toBeNull();
  });
});
