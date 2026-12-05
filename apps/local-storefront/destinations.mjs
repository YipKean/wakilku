export function fixtureDestination(value) {
  return (
    URL.canParse(value) &&
    /(^|\.)(example\.(com|org|net)|example|invalid|test)$/.test(
      new URL(value).hostname.replace(/\.$/, "")
    )
  );
}

export function publicDestination(value) {
  if (typeof value !== "string" || !URL.canParse(value)) return false;
  const url = new URL(value);
  const host = url.hostname.replace(/\.$/, "");
  return (
    url.protocol === "https:" &&
    !url.username &&
    !url.password &&
    !url.port &&
    !fixtureDestination(value) &&
    host.includes(".") &&
    !/^\d+\.\d+\.\d+\.\d+$/.test(host) &&
    !/(^|\.)(localhost|local|internal|home|lan|home\.arpa|linktr\.ee|linktree\.com)$/.test(
      host
    )
  );
}

export function mapDestination(value) {
  if (!publicDestination(value)) return false;
  const url = new URL(value);
  const host = url.hostname.replace(/\.$/, "").replace(/^www\./, "");
  return (
    ["maps.app.goo.gl", "maps.apple.com", "waze.com"].includes(host) ||
    host.endsWith(".waze.com") ||
    /^maps\.google\.(com|com\.my|[a-z]{2}|co\.[a-z]{2})$/.test(host) ||
    ((/^google\.(com|com\.my|[a-z]{2}|co\.[a-z]{2})$/.test(host) ||
      ["goo.gl", "bing.com"].includes(host)) &&
      /^\/maps(?:\/|$)/.test(url.pathname))
  );
}
