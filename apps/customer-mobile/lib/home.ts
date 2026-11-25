import { getApiClient } from './api';
import { homeResponseSchema, type StorefrontHome } from './schemas';

export async function fetchStorefrontHome(input?: {
  categoryId?: string;
  q?: string;
  branchId?: string;
}): Promise<StorefrontHome> {
  const query: Record<string, string> = {};
  if (input?.categoryId) query.categoryId = input.categoryId;
  if (input?.q) query.q = input.q;
  if (input?.branchId) query.branchId = input.branchId;
  const res = await getApiClient().request({
    method: 'GET',
    path: '/storefront/home',
    query: Object.keys(query).length > 0 ? query : undefined,
    schema: homeResponseSchema,
  });
  return res.data;
}
