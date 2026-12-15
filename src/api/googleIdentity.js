const GOOGLE_IDENTITY_SCRIPT_URL = 'https://accounts.google.com/gsi/client';

let googleIdentityPromise;

export function loadGoogleIdentity() {
  if (window.google?.accounts?.oauth2) {
    return Promise.resolve(window.google);
  }

  if (!googleIdentityPromise) {
    googleIdentityPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = GOOGLE_IDENTITY_SCRIPT_URL;
      script.async = true;
      script.defer = true;
      script.onload = () => {
        if (window.google?.accounts?.oauth2) {
          resolve(window.google);
        } else {
          script.remove();
          reject(new Error('Google SDK failed to initialize.'));
        }
      };
      script.onerror = () => {
        script.remove();
        reject(new Error('Google SDK failed to load.'));
      };
      document.head.appendChild(script);
    }).catch((error) => {
      googleIdentityPromise = null;
      throw error;
    });
  }

  return googleIdentityPromise;
}
