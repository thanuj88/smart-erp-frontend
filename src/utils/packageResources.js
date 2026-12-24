export function linkedResourceIds(pkg) {
  return (pkg?.resource_ids || []).map(String).filter(Boolean);
}

/** A package can be sold on a resource when it is linked to it, or when every linked resource is gone. */
export function packageSoldOnResource(pkg, resourceId, resources) {
  const linked = linkedResourceIds(pkg);
  if (!linked.length) return true;
  if (linked.includes(String(resourceId))) return true;
  const known = new Set((resources || []).map((resource) => String(resource.id)));
  return linked.every((id) => !known.has(id));
}
