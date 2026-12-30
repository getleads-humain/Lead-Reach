/**
 * Databuddy, for visits to the published site. The website's ID comes from the build's environment, never from this
 * repository, so a site built from a clone sends nothing. Both layouts put this in their head.
 */
export function Analytics() {
  const id = process.env.DATABUDDY_CLIENT_ID;
  if (!id) return null;
  return (
    <script
      src="https://cdn.databuddy.cc/databuddy.js"
      data-client-id={id}
      data-track-outgoing-links="true"
      data-track-web-vitals="true"
      data-track-errors="true"
      crossOrigin="anonymous"
      async
    />
  );
}
