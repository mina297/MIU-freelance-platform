export function mapRemoteOrder(value) {
  const terms = value.terms ?? {};
  const pkg = terms.package;
  return { ...value, remote: true, sourceType: value.source.toLowerCase(),
    sourceId: value.source === "PROJECT" ? value.projectId : value.serviceId,
    status: value.status.toLowerCase(), projectTerms: terms.project,
    remoteTitle: terms.project?.title ?? terms.service?.title ?? "Service order",
    serviceTerms: pkg && Array.isArray(pkg.includedFeatures) ? {
      serviceTitle: terms.service?.title ?? "Service order", packageName: pkg.name,
      packageDescription: pkg.description, packagePriceEGP: pkg.priceEGP,
      includedFeatures: pkg.includedFeatures, extras: terms.extras ?? [],
    } : null };
}
export function mergeMessages(current, incoming) {
  return [...new Map([...current, ...incoming].map(item => [item.id, item])).values()]
    .sort((a, b) => a.sequence - b.sequence || a.id.localeCompare(b.id));
}
