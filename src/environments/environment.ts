const deployedApi = document.querySelector<HTMLMetaElement>('meta[name="spotgo-api-base"]')?.content;

export const environment = {
  useMockApi: false as boolean,
  apiBaseUrl: deployedApi || '/api/v1',
  production: false as boolean,
};
