// A link out of the app, such as to its pages on GitHub.

/** A link that opens in a new tab. */
export const OutLink = ({ href, children }: { href: string; children: React.ReactNode }) =>
  <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>;
