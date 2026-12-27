export interface ProblemLike {
  readonly code: string;
  readonly title: string;
  readonly status: number;
  readonly detail?: string;
}

/**
 * A failed `ApiResult` thrown so Query Core records it as a query or mutation error.
 * HTTP and network failures from `@usevibejs/contract` resolve instead of rejecting; this error
 * is the boundary between that result and Query Core.
 */
export class ApiResultError<E extends ProblemLike = ProblemLike> extends Error {
  override readonly name = 'ApiResultError';
  readonly problem: E;
  readonly response: Response | undefined;
  readonly code: E['code'];
  readonly status: E['status'];

  constructor(problem: E, response: Response | undefined) {
    super(problem.detail ?? problem.title);
    this.problem = problem;
    this.response = response;
    this.code = problem.code;
    this.status = problem.status;
  }
}

export interface ApiSuccess<T> {
  readonly ok: true;
  readonly data: T;
  readonly response: Response;
}

export interface ApiFailure<E extends ProblemLike> {
  readonly ok: false;
  readonly error: E;
  readonly response: Response | undefined;
}

/** The function of `routeQuery()` has its call under this key, so a client connects before a load. */
export const ROUTE_CALL: unique symbol = Symbol.for('vibequery.call');

/** Data that came out of a contract call, for the warning about a call without `signal`. */
export const contractData = new WeakSet<object>();

/** What a mutation function may return: its data, or the result of a contract call. */
export type MaybeApiResult<T> = T | ApiSuccess<T> | ApiFailure<ProblemLike>;

/** The success data of `result`, or an {@link ApiResultError} when `result.ok` is false. */
export function unwrapApiResult<T, E extends ProblemLike>(
  result: ApiSuccess<T> | ApiFailure<E>,
): T {
  if (result.ok) {
    if (typeof result.data === 'object' && result.data !== null) contractData.add(result.data);
    return result.data;
  }
  throw new ApiResultError(result.error, result.response);
}

/**
 * Unwraps a contract call for `queryFn`.
 * `ApiResult` is accepted structurally, so a typed contract client keeps its success type.
 *
 * @example
 * queryFn: ({ signal }) => fromApiResult(api.users.one({ params: { id } }, { signal }))
 */
export function fromApiResult<T, E extends ProblemLike>(
  result: ApiSuccess<T> | ApiFailure<E> | Promise<ApiSuccess<T> | ApiFailure<E>>,
): Promise<T> {
  return Promise.resolve(result).then((value) => unwrapApiResult(value));
}

/** The data of a contract call, or `value` itself when it is not the result of one. */
export function openApiResult(value: unknown): unknown {
  const isResult =
    typeof value === 'object' &&
    value !== null &&
    'ok' in value &&
    'response' in value &&
    (value.ok ? 'data' : 'error') in value;
  return isResult ? unwrapApiResult(value as ApiSuccess<unknown> | ApiFailure<ProblemLike>) : value;
}
