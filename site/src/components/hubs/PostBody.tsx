'use client';
/** The written article, drawn with the site's reading style. Bind Html to $ctx.postPage.bodyHtml (already cleaned on the server). */
export default function PostBody({ html = '', className = '' }: { html?: string; className?: string }) {
  if (!html) return null;
  return <div className={`prose-lkc ${className}`} dangerouslySetInnerHTML={{ __html: html }} />;
}
