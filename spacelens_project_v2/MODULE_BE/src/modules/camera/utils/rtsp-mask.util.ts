const SENSITIVE_QUERY_REGEX =
  /([?&](?:password|passwd|pwd|pass|token|secret|auth)=)([^&#]*)/gi;

/**
 * Mask RTSP/HTTP credentials (`scheme://user:pass@host`) and sensitive query params.
 */
export function maskStreamUrl(rawUrl?: string | null, _sourceType?: string): string {
  if (!rawUrl || typeof rawUrl !== 'string') {
    return '';
  }

  let cleaned = rawUrl.trim().replace(/^["']|["']$/g, '');
  cleaned = cleaned.replace(SENSITIVE_QUERY_REGEX, '$1***');

  const schemeIdx = cleaned.indexOf('://');
  if (schemeIdx === -1) {
    return cleaned;
  }

  const scheme = cleaned.slice(0, schemeIdx + 3);
  const rest = cleaned.slice(schemeIdx + 3);

  let authEnd = rest.length;
  for (const sep of ['/', '?', '#']) {
    const idx = rest.indexOf(sep);
    if (idx !== -1 && idx < authEnd) {
      authEnd = idx;
    }
  }

  const authority = rest.slice(0, authEnd);
  const tail = rest.slice(authEnd);
  const atIdx = authority.lastIndexOf('@');

  if (atIdx === -1) {
    return cleaned;
  }

  const userInfo = authority.slice(0, atIdx);
  const hostPart = authority.slice(atIdx + 1);
  const colonIdx = userInfo.indexOf(':');
  const maskedUserInfo =
    colonIdx !== -1 ? `${userInfo.slice(0, colonIdx)}:***` : '***';

  return `${scheme}${maskedUserInfo}@${hostPart}${tail}`;
}

export function hasStreamCredentials(rawUrl?: string | null): boolean {
  if (!rawUrl || typeof rawUrl !== 'string') {
    return false;
  }
  const schemeIdx = rawUrl.indexOf('://');
  if (schemeIdx === -1) {
    return SENSITIVE_QUERY_REGEX.test(rawUrl);
  }
  const rest = rawUrl.slice(schemeIdx + 3);
  let authEnd = rest.length;
  for (const sep of ['/', '?', '#']) {
    const idx = rest.indexOf(sep);
    if (idx !== -1 && idx < authEnd) {
      authEnd = idx;
    }
  }
  const authority = rest.slice(0, authEnd);
  return authority.includes('@') || SENSITIVE_QUERY_REGEX.test(rawUrl);
}

/**
 * Detect when an edit form submits back the previously masked RTSP placeholder unchanged.
 */
export function isMaskedPlaceholder(
  candidateUrl?: string,
  existingRawUrl?: string,
  existingMaskedUrl?: string,
): boolean {
  if (!candidateUrl || typeof candidateUrl !== 'string') {
    return false;
  }
  const trimmed = candidateUrl.trim();
  const computedMask = existingMaskedUrl || maskStreamUrl(existingRawUrl);
  return Boolean(computedMask && trimmed === computedMask && trimmed !== existingRawUrl);
}

/**
 * Strip plaintext RTSP credentials from camera API responses while keeping masked display info.
 */
export function sanitizeCameraResponse<T extends Record<string, any>>(doc: T): T {
  if (!doc || typeof doc !== 'object') {
    return doc;
  }

  const plain: Record<string, any> =
    typeof (doc as any).toObject === 'function' ? (doc as any).toObject() : { ...doc };

  if (typeof plain.url_rtsp === 'string') {
    const masked = maskStreamUrl(plain.url_rtsp, plain.stream_source_type);
    plain.url_rtsp_masked = masked;
    plain.has_credentials = hasStreamCredentials(plain.url_rtsp);
    plain.url_rtsp = masked;
  } else if (typeof plain.url_rtsp_masked === 'string') {
    plain.url_rtsp_masked = maskStreamUrl(plain.url_rtsp_masked, plain.stream_source_type);
  }

  return plain as T;
}
