/**
 * Runtime configuration of the administration web app.
 *
 * The UI always talks to the documented REST contract (`/api/v1/...`). When
 * `useMockApi` is `true` the requests are answered by the seeded in-memory
 * mock API instead of hitting the network, so the frontend can be developed and
 * demonstrated without a running backend.
 *
 * Connecting the real backend only requires:
 *   1. `useMockApi: false`
 *   2. `apiBaseUrl` pointing at the backend origin (e.g. `https://spotgo-api.onrender.com/api/v1`)
 *
 * No component or service has to change.
 */
export const environment = {
  /** Serves the seeded mock API instead of the real backend. */
  useMockApi: true as boolean,
  /** Base path of the REST contract shared by every SpotGo client. */
  apiBaseUrl: '/api/v1' as string,
  /** Marks the production build. */
  production: false as boolean,
};
