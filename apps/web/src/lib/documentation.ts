const sources = import.meta.glob('../../../../docs/**/*.md', {
  query: '?raw',
  import: 'default',
  eager: true,
});

export const docSections = [
  'Getting started',
  'Guides',
  'Reference',
  'Contributing',
  'Advanced',
  'Project',
] as const;
export type DocSection = (typeof docSections)[number];
export type DocPage = {
  slug: string;
  file: string;
  title: string;
  description: string;
  section: DocSection;
  content: string;
  minutes: number;
};
const entries: Array<[string, string, string, string, DocSection]> = [
  [
    'quickstart',
    'getting-started/quickstart.md',
    'Quickstart',
    'From your first sign-in to a contribution you can follow through to merge.',
    'Getting started',
  ],
  [
    'profile',
    'getting-started/profile.md',
    'Your profile',
    'Choose languages, experience, and preferences that shape your recommendations.',
    'Getting started',
  ],
  [
    'find-issues',
    'guides/find-issues.md',
    'Find an issue',
    'Compare opportunities, understand relevance, and build a thoughtful shortlist.',
    'Guides',
  ],
  [
    'manage-contributions',
    'guides/manage-contributions.md',
    'Manage contributions',
    'Track requests, assignments, pull requests, and the work you have completed.',
    'Guides',
  ],
  [
    'troubleshooting',
    'guides/troubleshooting.md',
    'Troubleshooting',
    'Recover from sign-in problems, uncertain requests, and stale progress.',
    'Guides',
  ],
  [
    'privacy-and-permissions',
    'guides/privacy-and-permissions.md',
    'Privacy & permissions',
    'Understand GitHub access, private records, and actions that post publicly.',
    'Guides',
  ],
  [
    'architecture',
    'reference/architecture.md',
    'Architecture',
    'How the browser, Supabase, GitHub, and optional local companion fit together.',
    'Reference',
  ],
  [
    'api',
    'reference/api.md',
    'API reference',
    'Authentication, request examples, responses, and recovery contracts.',
    'Reference',
  ],
  [
    'database',
    'reference/database.md',
    'Database',
    'Canonical records, ownership policies, transactional updates, and archives.',
    'Reference',
  ],
  [
    'contribution-lifecycle',
    'reference/contribution-lifecycle.md',
    'Contribution lifecycle',
    'How visible stages map to persisted state and verified GitHub evidence.',
    'Reference',
  ],
  [
    'security',
    'reference/security.md',
    'Security model',
    'Authentication, external-write safety, and operational trust boundaries.',
    'Reference',
  ],
  [
    'local-development',
    'contributing/local-development.md',
    'Local development',
    'Set up the repository and find the modules relevant to your change.',
    'Contributing',
  ],
  [
    'testing',
    'contributing/testing.md',
    'Testing',
    'Choose useful checks and understand what each kind of verification proves.',
    'Contributing',
  ],
  [
    'releases',
    'contributing/releases.md',
    'Releases',
    'Deploy to Dev, verify a PR, and publish Production on GitHub Pages.',
    'Contributing',
  ],
  [
    'interface-guidelines',
    'contributing/interface-guidelines.md',
    'Interface guidelines',
    'Interaction, evidence, accessibility, and layout conventions for GitPick.',
    'Contributing',
  ],
  [
    'own-backend',
    'advanced/own-backend.md',
    'Your own backend',
    'Connect an independently maintained Supabase project to the browser app.',
    'Advanced',
  ],
  [
    'local-mcp',
    'advanced/local-mcp.md',
    'Local MCP companion',
    'Use optional repository tools with your IDE and understand their boundaries.',
    'Advanced',
  ],
  [
    'roadmap',
    'project/roadmap.md',
    'Roadmap',
    'What is available today and the outcomes that guide the next improvements.',
    'Project',
  ],
];
export const documents: DocPage[] = entries.map(([slug, file, title, description, section]) => {
  const content = sources[`../../../../docs/${file}`];
  if (typeof content !== 'string') throw new Error(`Missing documentation: ${file}`);
  return {
    slug,
    file,
    title,
    description,
    section,
    content,
    minutes: Math.max(1, Math.ceil(content.split(/\s+/).length / 220)),
  };
});
export const docAliases: Record<string, string> = {
  '01_welcome_to_scout': 'quickstart',
  '01_getting_started/01_welcome': 'quickstart',
  '01_getting_started/02_core_concepts': 'quickstart',
  '01_getting_started/02_profile': 'profile',
  '01_getting_started/03_profile_setup': 'profile',
  '02_contributing/01_discovery': 'find-issues',
  '02_contributing/02_your_pipeline': 'manage-contributions',
  '03_help/01_troubleshooting': 'troubleshooting',
  '03_help/02_privacy_and_permissions': 'privacy-and-permissions',
  '04_advanced/01_your_own_backend': 'own-backend',
  '04_advanced/02_local_mcp': 'local-mcp',
  '03_v1_cloud_dashboard/01_deploying_byob': 'own-backend',
  '03_v1_cloud_dashboard/02_issue_scanner': 'find-issues',
  '03_v1_cloud_dashboard/03_ai_evaluator': 'find-issues',
  '03_v1_cloud_dashboard/04_pipeline_management': 'manage-contributions',
  '03_v1_cloud_dashboard/05_relevance_scoring_engine': 'find-issues',
  '04_advanced_reference/01_security_and_guardrails': 'security',
  '04_advanced_reference/02_troubleshooting': 'troubleshooting',
  '05_interview_defense/01_interview_defense_guide': 'manage-contributions',
};
for (const name of [
  '01_what_is_scout_mcp',
  '02_universal_configuration',
  '03_execution_and_isolation',
  '04_repository_intelligence',
  '05_crash_recovery',
]) {
  docAliases[`02_v2_local_mcp_engine/${name}`] = 'local-mcp';
}
export function documentationLink(href: string, file: string): string {
  if (/^(?:[a-z][a-z\d+.-]*:|\/\/|#)/i.test(href)) return href;
  const url = new URL(href, `https://docs.local/docs/${file}`);
  const target = url.pathname.replace(/^\/docs\//, '');
  if (url.pathname === '/docs/README.md') return `/docs${url.hash}`;
  const page = documents.find((doc) => doc.file === target);
  return page
    ? `/docs/${page.slug}${url.hash}`
    : `https://github.com/Rahul-pamula/gitpick/blob/main${url.pathname}${url.hash}`;
}
