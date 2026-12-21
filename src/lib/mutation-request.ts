export function isTrustedMutationRequest(request: Request) {
  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite !== null && fetchSite !== "same-origin" && fetchSite !== "none") return false;
  // The custom header requires a preflight that these routes do not permit.
  if (request.headers.get("x-mymarriage-request") === "1") return true;
  return request.headers.get("origin") === new URL(request.url).origin;
}
