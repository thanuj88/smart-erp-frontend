export const RETAIL_MODULES = ['inventory', 'retailPos', 'installments', 'promotions'];

/** Missing modules means an existing retail shop that signed in before business types existed. */
export function userHasModule(user, key) {
  const modules = Array.isArray(user?.modules) ? user.modules : RETAIL_MODULES;
  return modules.includes(key);
}
