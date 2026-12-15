export function getSafeIconClass(icon) {
  if (typeof icon !== 'string') {
    return null;
  }

  if (/^fi-[a-z0-9-]+$/.test(icon)) {
    return icon;
  }

  const legacyIcon = /^<i class="fi (fi-[a-z0-9-]+)"><\/i>$/.exec(icon);
  return legacyIcon ? legacyIcon[1] : null;
}

export function getSafeExternalUrl(value) {
  if (typeof value !== 'string') {
    return null;
  }

  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
  } catch {
    return null;
  }
}
