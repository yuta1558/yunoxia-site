// Small response helpers shared by the Pages Functions.

export function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...headers,
    },
  });
}

export function error(message, status) {
  return json({ error: message }, status);
}

export async function readJson(request, maxBytes = 512 * 1024) {
  try {
    // Refuse a declared oversize body before reading it; a chunked body has no length and is
    // checked after reading.
    const declared = request.headers.get('Content-Length');
    if (declared !== null && Number(declared) > maxBytes) return { error: 'Request body too large' };
    const text = await request.text();
    if (new TextEncoder().encode(text).length > maxBytes) return { error: 'Request body too large' };
    const value = JSON.parse(text);
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return { error: 'JSON object expected' };
    }
    return { value };
  } catch {
    return { error: 'Invalid JSON' };
  }
}

/**
 * HEAD for a path whose GET a Function answers: the status and headers of that answer, without the body.
 * Pages routes by method, so without it a HEAD goes past the Function to the asset store, which answers
 * 404 where no file exists (a CMS post, sitemap-posts.xml) and, where a Function adds posts to a file,
 * with that file's ETag and length. Use: `export const onRequestHead = headOf(onRequestGet);`
 * The handler runs as a GET, so the file it merges into arrives with its body. Any error leaves the
 * visitor's request to the asset store, as it was before.
 */
export const headOf = (onRequestGet) => async (context) => {
  try {
    const request = new Request(context.request, { method: 'GET' });
    const res = await onRequestGet({ ...context, request });
    // Nobody reads the body: let go of what is behind it
    res.body?.cancel().catch(() => {});
    return new Response(null, { status: res.status, headers: res.headers });
  } catch {
    return context.next(context.request);
  }
};

export function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}
