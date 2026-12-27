import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { createApp } from '@usevibejs/ui';
import { QueryClient, createVibeQueryPlugin, useQuery } from '@usevibejs/query';
import { describe, expect, it } from 'vitest';

const importsContract = (file: string): boolean =>
  /from ["']@usevibejs\/contract["']/.test(readFileSync(resolve('dist', file), 'utf8'));

describe('published package', () => {
  it('resolves the built entry and keeps devtools and contract out of it', async () => {
    const source = readFileSync(resolve('dist/index.js'), 'utf8');
    expect(source).not.toContain('useQueryDevtools');
    // `@usevibejs/contract` is an optional peer, so only the types of its own entry name it.
    const needsContract = readdirSync('dist').filter(
      (file) => /\.(js|d\.ts)$/.test(file) && importsContract(file),
    );
    expect(needsContract).toEqual(['contract.d.ts']);
    const devtools = await import('@usevibejs/query/devtools');
    const contract = await import('@usevibejs/query/contract');
    expect(devtools.useQueryDevtools).toBeTypeOf('function');
    expect(contract.unwrapApiResult).toBeTypeOf('function');

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const app = createApp({
      name: 'PackageHost',
      setup: () => {
        const query = useQuery({
          queryKey: ['built'],
          queryFn: async () => 'from-dist',
        });
        return { query };
      },
      render: () => [],
    });
    app.use(createVibeQueryPlugin(client));
    const element = document.createElement('div');
    document.body.append(element);
    app.mount(element);
    expect(client.getQueryCache().find({ queryKey: ['built'] })).toBeDefined();
    await client.prefetchQuery({ queryKey: ['built'], queryFn: async () => 'from-dist' });
    expect(client.getQueryData(['built'])).toBe('from-dist');
    app.unmount();
    element.remove();
  });
});
