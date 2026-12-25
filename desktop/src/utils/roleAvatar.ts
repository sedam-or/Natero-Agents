import type { Agent } from '../types';

export type RoleAvatarSlug =
  | 'lead'
  | 'architect'
  | 'frontend'
  | 'backend'
  | 'security'
  | 'qa'
  | 'growth'
  | 'default';

const ROLE_KEYWORDS: Array<[RoleAvatarSlug, RegExp]> = [
  ['lead', /\b(lead|ceo|coordinator|manager|boss|director|chief|founder|pm)\b/i],
  ['architect', /\b(architect|system|principal|staff|tech\s*lead|designer|ux|ui)\b/i],
  ['security', /\b(security|sec|appsec|devsecops|red\s*team|pentest|audit|compliance)\b/i],
  ['qa', /\b(qa|test|tester|sdet|quality|verifier|review|evaluator)\b/i],
  ['frontend', /\b(frontend|front-end|web|react|vue|css|mobile|flutter|android|ios)\b/i],
  ['backend', /\b(backend|back-end|api|server|db|database|infra|devops|sre|data|ml)\b/i],
  ['growth', /\b(growth|marketing|ads|seo|copy|content|sales|brand|social)\b/i],
];

export function resolveRoleAvatarSlug(agent: Pick<Agent, 'name' | 'role' | 'coordinator'>): RoleAvatarSlug {
  if (agent.coordinator) return 'lead';
  const hay = `${agent.role || ''} ${agent.name || ''}`;
  for (const [slug, re] of ROLE_KEYWORDS) {
    if (re.test(hay)) return slug;
  }
  return 'default';
}

export function getRoleAvatarUrl(agent: Pick<Agent, 'name' | 'role' | 'coordinator'>): string {
  const slug = resolveRoleAvatarSlug(agent);
  return `./assets/avatars/${slug}.png`;
}
