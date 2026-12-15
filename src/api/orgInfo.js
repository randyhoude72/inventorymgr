let orgInfoPromise = null;

export function loadOrgInfo() {
  if (!orgInfoPromise) {
    const configUrl = `${import.meta.env.BASE_URL}config/orgConfig.json`;

    orgInfoPromise = fetch(configUrl, { cache: 'no-cache' })
      .then((response) => {
        if (!response.ok) {
          throw new Error(`Unable to load organization configuration: ${response.status}`);
        }

        return response.json();
      })
      .then((config) => {
        return config;
      })
      .catch((error) => {
        orgInfoPromise = null;
        throw error;
      });
  }

  return orgInfoPromise;
}
