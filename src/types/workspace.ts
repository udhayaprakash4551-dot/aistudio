import type { DocumentCollection } from './document';

export interface Workspace {
  id: string;
  name: string;
  description: string;
  createdAt: string;
  updatedAt: string;
  collections: DocumentCollection[];
  documentCount: number;
}

export interface CreateWorkspaceInput {
  name: string;
  description: string;
}

export interface UpdateWorkspaceInput {
  name?: string;
  description?: string;
}
