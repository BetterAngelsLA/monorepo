/**
 * Clarity serves profile photos from the same web host as `/api1`. The old
 * shared photo hook built these from a stored `hmis_api_url` that login no
 * longer writes, so the app rendered `null/clients/...`.
 */
export const getClientPhotoUrisHmis = (
  baseUrl: string | null,
  clientId: string | number | null | undefined,
  version: number,
  hasPhoto = true,
) => {
  if (!baseUrl || !clientId || !hasPhoto) {
    return { contentUri: null, thumbnailUri: null };
  }

  const cacheBuster = version > 0 ? `?t=${version}` : '';
  const root = `${baseUrl}/api1/clients/${encodeURIComponent(String(clientId))}`;

  return {
    contentUri: `${root}/photo${cacheBuster}`,
    thumbnailUri: `${root}/photo/thumb${cacheBuster}`,
  };
};
