const visitorStorageKey = "na-ui-gyeol-visitor-id";

export function getVisitorId() {
  const existing = localStorage.getItem(visitorStorageKey);
  if (existing) return existing;
  const visitorId = crypto.randomUUID();
  localStorage.setItem(visitorStorageKey, visitorId);
  return visitorId;
}