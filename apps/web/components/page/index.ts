/**
 * Page-level layout — the level between the shell and a feature's screen.
 *
 * `components/shell` owns the chrome a route sits inside (the sidebar, the top
 * bar, `PageContainer`'s header and width). `components/page` owns the
 * composition of the screen itself: its vertical rhythm, its named bands, and
 * its desktop column split. §6.3 allows `components/` at the app level only
 * for things "genuinely shared across features", and these are the three
 * pieces every one of the 104 screens needs and none of them should own.
 *
 * Read `PageSections.tsx` first — it carries the argument for all three.
 */

export { PageSections, PAGE_SECTION_GAP } from './PageSections';
export type { PageSectionsProps } from './PageSections';
export { PageSection } from './PageSection';
export type { PageSectionProps } from './PageSection';
export { PageColumns } from './PageColumns';
export type { PageColumnsProps } from './PageColumns';
export { SectionLinks, type SectionLink } from './SectionLinks';
