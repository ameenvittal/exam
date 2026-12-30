// Keep the long-lived Cloudflare key on the server. Only the two authorized
// participants in a live viewing session receive expiring ICE credentials.
export async function cloudflareIce(key, secret) {
  const response = await fetch(
    "https://rtc.live.cloudflare.com/v1/turn/keys/" +
      encodeURIComponent(key) +
      "/credentials/generate-ice-servers",
    {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(5000),
      headers: {
        Authorization: "Bearer " + secret,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ ttl: 3600 }),
    },
  );
  if (!response.ok) throw Error("TURN API returned " + response.status);
  const { iceServers } = await response.json();
  if (!Array.isArray(iceServers)) throw Error("Missing relay configuration");
  const servers = [];
  for (const { urls, username, credential } of iceServers) {
    const allowed = [urls]
      .flat()
      .filter(
        (url) =>
          typeof url === "string" &&
          /^(stun|turn|turns):/.test(url) &&
          !/:53(?:$|\?)/.test(url),
      );
    if (allowed.length) servers.push({ urls: allowed, username, credential });
  }
  if (
    !servers.some(
      (server) =>
        server.credential && server.urls.some((url) => /^turns?:/.test(url)),
    )
  )
    throw Error("Missing TURN credentials");
  return servers;
}
