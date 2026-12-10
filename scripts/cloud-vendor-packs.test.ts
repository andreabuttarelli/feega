import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { FORK, PACKS, missingPacks } from './cloud-vendor-packs.ts';

const SHA_LENGTH = 40;
const workflow = (name: string) => readFileSync(new URL(`../.github/workflows/${name}`, import.meta.url), 'utf-8');

describe('cloud-vendor-packs', () => {
	it('il fork è fissato a uno sha completo', () => {
		expect(FORK.ref).toMatch(new RegExp(`^[0-9a-f]{${SHA_LENGTH}}$`));
	});

	it('segnala ogni pack mancante', () => {
		expect(missingPacks([])).toEqual(PACKS.map(({ file }) => file));
		expect(missingPacks(['pnpm-pack.bin'])).toEqual(['yarn-pack.bin', 'corepack-pack.bin']);
	});

	it('non segnala nulla con tutti i pack presenti', () => {
		expect(missingPacks(PACKS.map(({ file }) => file))).toEqual([]);
	});

	it('deploy e verifica condividono la chiave di cache', () => {
		const key = /key: (cloud-vendor-packs-\$\{\{ hashFiles\('scripts\/cloud-vendor-packs\.ts'\) \}\})/;
		const deployKey = workflow('deploy.yml').match(key)?.[1];

		expect(deployKey).toBeDefined();
		expect(workflow('vendor-packs.yml')).toContain(deployKey);
	});

	it('la verifica non ha segreti né deploy', () => {
		const text = workflow('vendor-packs.yml');

		expect(text).not.toContain('secrets.');
		expect(text).not.toContain('vercel');
	});
});
