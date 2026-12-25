export function validationMessage(error: unknown) {
  const response = error as { data?: {error?:unknown}; status?: number };
  if (response?.status === 413) return 'Document is too large. Use a smaller file.';
  if (response?.status === 401) return 'Sign in again before retrying.';
  const detail = response?.data?.error;
  return typeof detail === 'string' && detail ? detail : 'Request failed. Check your connection and retry.';
}
