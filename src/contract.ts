import type {
  ApiError,
  ApiResult,
  Call,
  CallInput,
  CallOptions,
  Route,
  RouteData,
} from '@usevibejs/contract';
import type { DataTag, QueryFunctionContext, QueryObserverOptions } from '@tanstack/query-core';
import { fromApiResult, ROUTE_CALL, type ApiResultError } from './result.ts';

export { ApiResultError, fromApiResult, unwrapApiResult } from './result.ts';
export type { ApiError, ApiResult, Route, RouteData };

/** The key of {@link routeQuery}. `[method, path]` matches the queries of the route with any input. */
export type RouteQueryKey<R extends Route> = readonly [
  method: R['method'],
  path: R['path'],
  input: CallInput<R> | null,
];

/**
 * The key, the function and the types of a query that reads a GET route of a contract. A call of
 * the same API client whose route names this one in `invalidates` loads the query again.
 *
 * @example
 * const user = useQuery(() => routeQuery(api.users.one, { params: { id: props.id } }));
 */
export function routeQuery<R extends Route<'GET'>>(
  call: Call<R>,
  ...[input]: {} extends CallInput<R> ? [input?: CallInput<R>] : [input: CallInput<R>]
): QueryObserverOptions<
  RouteData<R>,
  ApiResultError<ApiError<R>>,
  RouteData<R>,
  RouteData<R>,
  RouteQueryKey<R>
> & {
  readonly queryKey: DataTag<RouteQueryKey<R>, RouteData<R>, ApiResultError<ApiError<R>>>;
} {
  const send = call as (input: unknown, options: CallOptions) => Promise<ApiResult<R>>;
  // The input comes from the key, which is a copy: a reactive `input` can change after the load.
  const queryFn = ({ queryKey, signal }: QueryFunctionContext<RouteQueryKey<R>>) =>
    fromApiResult(send(queryKey[2] ?? undefined, { signal }));
  return {
    // `null`, because a key that came from the server as JSON has no `undefined`.
    queryKey: [call.route.method, call.route.path, input ?? null] as never,
    queryFn: Object.assign(queryFn, { [ROUTE_CALL]: call }) as never,
  };
}
