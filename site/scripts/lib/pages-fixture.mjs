// The local D1 rows of `npm run test:pages` (scripts/test-pages.mjs) from tests/fixtures/posts.json.

const quote = (value) => (value == null ? 'NULL' : `'${String(value).replaceAll("'", "''")}'`);

/** INSERT statements for the posts table of migrations/0001_create_posts.sql */
export function seedSql(posts) {
  return posts
    .map((p, i) => {
      // A post that was never published has no published_at; its other dates only have to be valid
      const at = p.published_at || '2026-11-03T03:00:00.000Z';
      const values = [`fixture-${i + 1}`, p.slug, p.title, p.content, p.excerpt || '', JSON.stringify(p.tags || []), p.status, p.featured_image || '', at, at, p.published_at];
      return `INSERT INTO posts (id, slug, title, content, excerpt, tags, status, featured_image, created_at, updated_at, published_at) VALUES (${values.map(quote).join(', ')});`;
    })
    .join('\n') + '\n';
}
