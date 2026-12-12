const LOOPBACK_HOSTNAMES = new Set(["127.0.0.1", "localhost", "[::1]"]);

/**
 * Analysis endpoints read arbitrary local directories, so they only answer
 * same-origin requests addressed to a loopback host. Checking the Host header
 * defeats DNS-rebinding pages whose Origin and Host both name an attacker
 * domain that resolves to 127.0.0.1.
 */
export function isTrustedLocalRequest(request: Request): boolean {
  const host = request.headers.get("host");
  if (!host || !isLoopbackHost(host)) return false;
  if (request.headers.get("sec-fetch-site") === "cross-site") return false;
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    const url = new URL(origin);
    return (
      (url.protocol === "http:" || url.protocol === "https:") &&
      url.host === host.toLowerCase()
    );
  } catch {
    return false;
  }
}

export function isLoopbackHost(host: string): boolean {
  let url: URL;
  try {
    url = new URL(`http://${host}`);
  } catch {
    return false;
  }
  return (
    url.host === host.toLowerCase() &&
    !url.username &&
    !url.password &&
    url.pathname === "/" &&
    LOOPBACK_HOSTNAMES.has(url.hostname)
  );
}

export function untrustedRequestResponse(action: string): Response {
  return Response.json(
    {
      message: `${action} is only available to the local InsideRepo workspace on a loopback address.`,
    },
    { status: 403 },
  );
}
