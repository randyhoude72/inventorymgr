import React, { useContext, useEffect, useRef, useState } from 'react';
import { INVENTORY_SCOPE } from '../api/inventorySheet';
import { fetchWithAccessToken } from '../api/googleSheets';
import { loadGoogleIdentity } from '../api/googleIdentity';
import { AuthContext } from '../App';
import { useOrgConfig } from '../context/OrgConfigContext';

export default function GoogleLoginButton() {
  // Use a ref to store the token client instance across renders
  const tokenClientRef = useRef(null);
  const [isSdkReady, setIsSdkReady] = useState(false);
  const [sdkError, setSdkError] = useState(null);
  const { login, setUserProfile, token } = useContext(AuthContext);
  const { orgInfo, isLoading: isConfigLoading, error: configError } = useOrgConfig();
  const loginRef = useRef(login);
  const setUserProfileRef = useRef(setUserProfile);
  const accessTokenRef = useRef(token);

  loginRef.current = login;
  setUserProfileRef.current = setUserProfile;
  accessTokenRef.current = token;

  useEffect(() => {
    let isMounted = true;

    if (isConfigLoading || configError || !orgInfo) {
      return () => {
        isMounted = false;
      };
    }

    if (!orgInfo.clientId) {
      setSdkError('Organization configuration does not include a Google client ID.');
      return () => {
        isMounted = false;
      };
    }

    loadGoogleIdentity()
      .then((google) => {
        if (!isMounted) {
          return;
        }

        tokenClientRef.current = google.accounts.oauth2.initTokenClient({
          client_id: orgInfo.clientId,
          scope: `https://www.googleapis.com/auth/userinfo.profile https://www.googleapis.com/auth/userinfo.email ${INVENTORY_SCOPE}`,
          callback: (tokenResponse) => {
            if (tokenResponse?.error) {
              setSdkError(`Google sign-in failed: ${tokenResponse.error}`);
              return;
            }

            if (!tokenResponse?.access_token) {
              setSdkError('Google sign-in did not return an access token.');
              return;
            }

            const expiresIn = Number(tokenResponse.expires_in);
            if (!Number.isFinite(expiresIn) || expiresIn <= 0) {
              setSdkError('Google sign-in did not return a valid token expiration.');
              return;
            }

            accessTokenRef.current = tokenResponse.access_token;
            loginRef.current(tokenResponse.access_token, expiresIn);
            handleFetchUserData(tokenResponse.access_token);
          },
        });
        setIsSdkReady(true);
      })
      .catch((error) => {
        if (isMounted) {
          setSdkError(error.message || 'Google SDK failed to initialize.');
        }
      });

    return () => {
      isMounted = false;
    };
  }, [configError, isConfigLoading, orgInfo]);

  // 3. Handle user profile fetching
  const handleFetchUserData = async (accessToken) => {
    try {
      const response = await fetchWithAccessToken(
        'https://www.googleapis.com/oauth2/v3/userinfo',
        {},
        accessToken,
      );
      if (!response.ok) {
        throw new Error(`Unable to load Google profile (${response.status}).`);
      }

      const data = await response.json();
      if (accessTokenRef.current !== accessToken) {
        return;
      }
      setUserProfileRef.current({ username: data.name || data.email });
    } catch (error) {
      setSdkError(error.message || 'Unable to load Google profile.');
    }
  };

  // 4. Triggered by the button click
  const loginGoogleUser = () => {
    if (isSdkReady && tokenClientRef.current) {
      tokenClientRef.current.requestAccessToken();
    } else {
      console.error('Google SDK not loaded yet.');
    }
  };

  return (
     <div style={styles.container}>
       <div className="card" style={styles.card}>
         <button onClick={loginGoogleUser} disabled={!isSdkReady}>Login with Google</button>
         {(configError || sdkError) && (
           <p role="alert" style={styles.error}>
             {configError?.message || sdkError}
           </p>
         )}
       </div>
    </div>
  );
}

const styles = {
    container: {
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        minHeight: '80vh', // Make it take up most of the screen height
        padding: '20px',
    },
    card: {
        maxWidth: '400px',
        padding: '30px',
        border: '1px solid #ccc',
        borderRadius: '8px',
        boxShadow: '2px 2px 10px rgba(0,0,0,0.1)',
    },
    error: {
      color: '#b00020',
      marginTop: '12px',
    },
};