import {
  getCurrentScope,
  hasInjectionContext,
  inject,
  type InjectionKey,
  type Plugin,
} from '@usevibejs/ui';
import {
  hydrate as coreHydrate,
  QueryCache as CoreQueryCache,
  QueryClient as CoreQueryClient,
  type DehydratedState,
  type HydrateOptions,
  type Query,
  type QueryClientConfig,
  type QueryFilters,
  type QueryKey,
} from '@tanstack/query-core';
import { VibeQueryError } from './errors.ts';
import { cloneDeepUnref } from './resolve.ts';
import { contractData, openApiResult, ROUTE_CALL } from './result.ts';

/** Query Core's cache. The key in its filters may hold refs and getters, as in `useQuery`. */
export class QueryCache extends CoreQueryCache {
  override find: CoreQueryCache['find'] = (filters) =>
    super.find(cloneDeepUnref(filters) as typeof filters);

  override findAll: CoreQueryCache['findAll'] = (filters) =>
    super.findAll(cloneDeepUnref(filters) as QueryFilters | undefined);
}

// The client of `@usevibejs/contract` gives each call to the function that the signal of the call has
// under this key.
const CALL = Symbol.for('vibejs.call');

/** The part of a contract call that the client needs to know when its data is stale. */
interface Read {
  readonly route: { readonly method: string; readonly path: string };
  onStale(listener: (signal: AbortSignal | undefined) => void): () => void;
}

/**
 * Query Core's client for vibe.js. The query keys that it takes may hold refs and getters, as in
 * `useQuery`. While an application has it, a contract call loads the queries again that read a
 * route in `invalidates` of its own route. A mutation function that returns the result of a
 * contract call gives its data, or fails with `ApiResultError`.
 */
export class QueryClient extends CoreQueryClient {
  readonly #reads = new Set<Read>();
  readonly #stops: (() => void)[] = [];
  /** The calls that the last run of each query made with its signal. */
  readonly #runs = new WeakMap<
    QueryKey,
    { readonly signal: AbortSignal; readonly reads: Set<Read> }
  >();
  #changes: { readonly read: Read; readonly signal: AbortSignal | undefined }[] = [];
  #mounts = 0;

  constructor(config: QueryClientConfig = {}) {
    super({ ...config, queryCache: config.queryCache ?? new QueryCache() });
  }

  override mount(): void {
    super.mount();
    this.#mounts += 1;
    if (this.#mounts === 1) for (const read of this.#reads) this.#listen(read);
  }

  override unmount(): void {
    super.unmount();
    this.#mounts -= 1;
    if (this.#mounts === 0) for (const stop of this.#stops.splice(0)) stop();
  }

  override defaultQueryOptions: CoreQueryClient['defaultQueryOptions'] = (options) => {
    const { _defaulted: isDefaulted } = options;
    if (isDefaulted) return super.defaultQueryOptions(options);
    const defaulted = super.defaultQueryOptions({
      ...options,
      queryKey: cloneDeepUnref(options.queryKey, 'queryKey') as typeof options.queryKey,
    });
    const { queryFn } = defaulted;
    if (typeof queryFn !== 'function') return defaulted;
    if (ROUTE_CALL in queryFn) this.#connect(queryFn[ROUTE_CALL] as Read);
    defaulted.queryFn = async (context) => {
      const data = await queryFn(this.#track(context));
      if (
        process.env.NODE_ENV !== 'production' &&
        contractData.has(data as object) &&
        !this.#runs.get(context.queryKey)?.reads.size
      ) {
        console.warn(
          `[QUERY006] The query ${defaulted.queryHash} has the data of a contract call that did not get \`signal\`, so a change to this data does not load the query again. Use routeQuery(), or pass \`signal\` to the call.`,
        );
      }
      return data;
    };
    return defaulted;
  };

  override defaultMutationOptions: CoreQueryClient['defaultMutationOptions'] = (options) => {
    const defaulted = super.defaultMutationOptions(options);
    const { mutationFn } = defaulted;
    if (!mutationFn) return defaulted;
    return {
      ...defaulted,
      mutationFn: async (variables, context) => openApiResult(await mutationFn(variables, context)),
    };
  };

  /** `context` with a signal that notes the contract calls that the query function makes with it. */
  #track<T extends { readonly queryKey: QueryKey; readonly signal: AbortSignal }>(context: T): T {
    // Query Core aborts a request only when its function read the signal, so this stays a getter.
    const get = (): AbortSignal => {
      const { queryKey, signal } = context;
      let run = this.#runs.get(queryKey);
      if (run?.signal !== signal) this.#runs.set(queryKey, (run = { signal, reads: new Set() }));
      const { reads } = run;
      const note = (read: Read): void => {
        reads.add(read);
        this.#connect(read);
      };
      return Object.assign(signal, { [CALL]: note });
    };
    const signal = { enumerable: true, get };
    return Object.defineProperties(
      {},
      { ...Object.getOwnPropertyDescriptors(context), signal },
    ) as T;
  }

  #connect(read: Read): void {
    if (this.#reads.has(read)) return;
    this.#reads.add(read);
    if (this.#mounts > 0) this.#listen(read);
  }

  #listen(read: Read): void {
    const stop = read.onStale((signal) => {
      this.#changes.push({ read, signal });
      // Changes that finish together load a query once.
      if (this.#changes.length === 1) queueMicrotask(() => this.#refetchStale());
    });
    this.#stops.push(stop);
  }

  #refetchStale(): void {
    const changes = this.#changes;
    this.#changes = [];
    const isStale = ({ queryKey }: Query): boolean => {
      const run = this.#runs.get(queryKey);
      return changes.some(({ read, signal }) => {
        // A query whose own function makes the change would load without end.
        if (run && run.signal === signal) return false;
        const { method, path } = read.route;
        return run?.reads.has(read) || (queryKey[0] === method && queryKey[1] === path);
      });
    };
    // The answer of a first load in progress may be older than the change, and only a reset stops it.
    void this.resetQueries({
      type: 'active',
      predicate: (query) => query.state.data === undefined && isStale(query),
    });
    void this.invalidateQueries({ predicate: isStale });
  }
}

/** App-level key for the `QueryClient` installed by {@link createVibeQueryPlugin}. */
export const queryClientKey: InjectionKey<QueryClient> = Symbol('vibequery.QueryClient');

/** Options for {@link createVibeQueryPlugin}. Pass a `QueryClient` directly to use that instance. */
export interface VibeQueryPluginOptions {
  /** An existing client. When omitted, the plugin builds one from `queryClientConfig`. */
  readonly queryClient?: QueryClient;
  /** Forwarded to `new QueryClient` when `queryClient` is omitted. */
  readonly queryClientConfig?: QueryClientConfig;
}

function createClient(options: QueryClient | VibeQueryPluginOptions): QueryClient {
  if (options instanceof CoreQueryClient) return options;
  return options.queryClient ?? new QueryClient(options.queryClientConfig);
}

/**
 * Installs a `QueryClient` on the application. `app.use(plugin)` provides the client to
 * `useQueryClient()` and mounts Query Core's focus and online listeners. Each application that
 * installs the plugin holds one mount; the listeners disconnect when the last of those
 * applications unmounts. The client and its cache stay in memory, so a shared client can outlive
 * one application without leaking listeners into the next.
 *
 * Creating the plugin does not install a process-wide singleton. Two applications that do not
 * share a client cannot see each other's queries.
 */
export function createVibeQueryPlugin(options: QueryClient | VibeQueryPluginOptions = {}): Plugin {
  const client = createClient(options);
  return {
    install(app) {
      client.mount();
      app.provide(queryClientKey, client);
      app.onUnmount(() => {
        client.unmount();
      });
    },
  };
}

/**
 * The `QueryClient` provided by the surrounding application. Pass `override` to use a specific
 * client, which is how tests and helpers target a client without an injection context.
 */
export function useQueryClient(override?: QueryClient): QueryClient {
  if (override) return override;
  if (!hasInjectionContext()) {
    throw new VibeQueryError(
      'QUERY002',
      'useQueryClient() must run inside a component setup or app.runWithContext() after createVibeQueryPlugin() is installed.',
    );
  }
  const client = inject(queryClientKey, null);
  if (!client) {
    throw new VibeQueryError(
      'QUERY001',
      'No QueryClient was provided. Install createVibeQueryPlugin() with app.use().',
    );
  }
  return client;
}

/** Throws when `hook` runs outside a component setup or an effect scope. */
export function assertScope(hook: string): void {
  if (!getCurrentScope()) {
    throw new VibeQueryError(
      'QUERY002',
      `${hook}() must be called inside a component setup or an effect scope.`,
    );
  }
}

/**
 * Fills the cache of `client` with the `state` of `dehydrate()`, such as `readServerState()`. A page
 * without server HTML has no state, and `client` then stays as it is.
 */
export function hydrate(client: CoreQueryClient, state: unknown, options?: HydrateOptions): void {
  if (state) coreHydrate(client, state as DehydratedState, options);
}
