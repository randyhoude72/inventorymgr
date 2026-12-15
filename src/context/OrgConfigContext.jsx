import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { loadOrgInfo } from '../api/orgInfo';

const OrgConfigContext = createContext(null);

export function OrgConfigProvider({ children }) {
  const [orgInfo, setOrgInfo] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    let isMounted = true;

    loadOrgInfo()
      .then((config) => {
        if (isMounted) {
          setOrgInfo(config);
        }
      })
      .catch((loadError) => {
        if (isMounted) {
          setError(loadError);
        }
      });

    return () => {
      isMounted = false;
    };
  }, []);

  const value = useMemo(
    () => ({ orgInfo, isLoading: !orgInfo && !error, error }),
    [orgInfo, error],
  );

  return <OrgConfigContext.Provider value={value}>{children}</OrgConfigContext.Provider>;
}

export function useOrgConfig() {
  const context = useContext(OrgConfigContext);
  if (!context) {
    throw new Error('useOrgConfig must be used within an OrgConfigProvider.');
  }

  return context;
}
