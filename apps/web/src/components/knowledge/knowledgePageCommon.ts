// Tipos e constantes da KnowledgePage usados por mais de uma parte (issue 662).
import type { KnowledgeAttachment } from './KnowledgeArticleAttachments';

export type ArticleVisibility = 'PUBLIC' | 'PRIVATE';

export interface Article {
  id: string;
  title: string;
  content: string;
  visibility: ArticleVisibility;
  autoShareWithNewOrganizations?: boolean;
  tags: string[];
  author?: { id: string; name: string } | null;
  updatedAt?: string;
  attachments?: KnowledgeAttachment[];
  allowedAgentGroups?: { id: string; name: string }[];
  allowedOrganizations?: { id: string; name: string }[];
  serviceCatalogItems?: { id: string; name: string }[];
}

export interface OrganizationAgentGroup {
  id: string;
  name: string;
  active: boolean;
}

export interface OrganizationWithAgentGroups {
  id: string;
  name: string;
  agentGroups?: OrganizationAgentGroup[];
}

export interface ServiceCatalogItem {
  id: string;
  name: string;
  description?: string | null;
}

export type ArticleSort = 'updated_desc' | 'title_asc' | 'title_desc';
export type ViewMode = 'list' | 'grid';

export const PAGE_SIZE = 10;
export const SEARCH_DEBOUNCE_MS = 300;
export const NOTICE_MS = 5000;

export const SORT_VALUES: ArticleSort[] = [
  'updated_desc',
  'title_asc',
  'title_desc',
];
