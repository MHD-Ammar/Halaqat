/** One page of a list, with what a pager needs to show the rest */
export interface PaginatedResult<T> {
  data: T[];
  meta: {
    total: number;
    page: number;
    /** The last page's number (0 when the list is empty) */
    lastPage: number;
    limit: number;
  };
}

/** A page of `total` rows, `limit` a page */
export function paginated<T>(data: T[], total: number, page: number, limit: number): PaginatedResult<T> {
  return { data, meta: { total, page, lastPage: Math.ceil(total / limit), limit } };
}
