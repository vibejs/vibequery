import { createApp, hydrate as hydrateApp, readServerState } from '@usevibejs/ui';
import { renderToStringAsync } from '@usevibejs/ui/server';
import { flushPromises, mount } from '@usevibejs/ui/testing';
import { QueryClient, createVibeQueryPlugin, dehydrate, hydrate } from '@usevibejs/query';
import { routeQuery } from '@usevibejs/query/contract';
import { describe, expect, it } from 'vitest';
import ContractFetch from '../src/examples/ContractFetch.vibe';
import Search from '../src/examples/Search.vibe';
import Users from '../src/examples/Users.vibe';
import { directoryApi } from '../src/directory.ts';

function plugin(): ReturnType<typeof createVibeQueryPlugin> {
  return createVibeQueryPlugin(
    new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } }),
  );
}

describe('gallery', () => {
  it('renders a cached person from the built package', async () => {
    const wrapper = mount(Users, { plugins: [plugin()] });
    await flushPromises();
    expect(wrapper.text()).toContain('Ada Lovelace');
    wrapper.unmount();
  });

  it('searches when the query key changes', async () => {
    const wrapper = mount(Search, { plugins: [plugin()] });
    expect(wrapper.text()).toContain('Type a name');
    await wrapper.get('input').setValue('grace');
    await flushPromises();
    expect(wrapper.text()).toContain('Grace Hopper');
    wrapper.unmount();
  });

  it('shows the failure of a contract call, and loads the profile again after a success', async () => {
    const wrapper = mount(ContractFetch, { plugins: [plugin()] });
    await flushPromises();
    expect(wrapper.text()).toContain('Ada Lovelace, Mathematician');
    await wrapper.get('form').trigger('submit');
    await flushPromises();
    expect(wrapper.get('[role="alert"]').text()).toBe('Enter a name');
    await wrapper.get('input').setValue('Ada Byron');
    await wrapper.get('form').trigger('submit');
    await flushPromises();
    expect(wrapper.text()).toContain('Ada Byron, Mathematician');
    expect(wrapper.find('[role="alert"]').exists()).toBe(false);
    wrapper.unmount();
  });

  it('renders a page on the server, and continues with its data in the browser', async () => {
    const template = '<html><head></head><body><div id="app"></div></body></html>';
    const createClient = () =>
      new QueryClient({ defaultOptions: { queries: { staleTime: 60_000 } } });
    const profile = routeQuery(directoryApi.one, { params: { id: 'ada' } });
    const render = (client: QueryClient) =>
      renderToStringAsync(createApp(ContractFetch).use(createVibeQueryPlugin(client)), {
        template,
        state: dehydrate(client),
      });
    const first = createClient();
    await first.prefetchQuery(profile);
    const html = await render(first);
    expect(html).toContain('Mathematician</p>');
    // The next request has a client of its own, so it does not see the data of the first one.
    expect(await render(createClient())).not.toContain('Mathematician');

    const page = new DOMParser().parseFromString(html, 'text/html');
    document.head.innerHTML = page.head.innerHTML;
    document.body.innerHTML = page.body.innerHTML;
    const client = createClient();
    hydrate(client, readServerState());
    const app = createApp(ContractFetch).use(createVibeQueryPlugin(client));
    hydrateApp(app, '#app');
    await flushPromises();
    expect(client.getQueryState(profile.queryKey)?.dataUpdateCount).toBe(1);
    const form = document.querySelector('form')!;
    form.querySelector('input')!.value = 'Augusta Ada King';
    form.querySelector('input')!.dispatchEvent(new Event('input', { bubbles: true }));
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await flushPromises();
    expect(document.querySelector('#app')?.textContent).toContain(
      'Augusta Ada King, Mathematician',
    );
    app.unmount();
    document.head.innerHTML = '';
    document.body.innerHTML = '';
  });
});
