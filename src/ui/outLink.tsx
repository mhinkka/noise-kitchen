// A link out of the app, such as to its pages on GitHub.
import { REPO_URL } from '../buildInfo';

/** A link that opens in a new tab. */
export const OutLink = ({ href, children }: { href: string; children: React.ReactNode }) =>
  <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>;

/** Where to say what is wrong or missing: the issues of the project on GitHub. */
export const FeedbackLink = () => <OutLink href={`${REPO_URL}/issues`}>Report a problem or suggest an idea</OutLink>;
