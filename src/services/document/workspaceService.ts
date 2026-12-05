import { apiRequest } from '@/src/services/api/httpClient';
import type {
  CreateWorkspaceInput,
  DocumentCollection,
  UpdateWorkspaceInput,
  Workspace,
} from '@/src/types';

export const workspaceService = {
  async listWorkspaces(): Promise<Workspace[]> {
    const data = await apiRequest<{ workspaces: Workspace[] }>('/workspaces');
    return data.workspaces;
  },

  async createWorkspace(input: CreateWorkspaceInput): Promise<Workspace> {
    const data = await apiRequest<{ workspace: Workspace }>('/workspaces', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    return data.workspace;
  },

  async updateWorkspace(
    workspaceId: string,
    input: UpdateWorkspaceInput
  ): Promise<Workspace> {
    const data = await apiRequest<{ workspace: Workspace }>(
      `/workspaces/${encodeURIComponent(workspaceId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(input),
      }
    );
    return data.workspace;
  },

  async deleteWorkspace(workspaceId: string): Promise<void> {
    await apiRequest<{ deleted: boolean }>(
      `/workspaces/${encodeURIComponent(workspaceId)}`,
      {
        method: 'DELETE',
      }
    );
  },

  async createCollection(
    workspaceId: string,
    name: string,
    description: string
  ): Promise<DocumentCollection> {
    const data = await apiRequest<{ collection: DocumentCollection }>(
      `/workspaces/${encodeURIComponent(workspaceId)}/collections`,
      {
        method: 'POST',
        body: JSON.stringify({ name, description }),
      }
    );
    return data.collection;
  },

  async deleteCollection(
    workspaceId: string,
    collectionId: string
  ): Promise<void> {
    await apiRequest<{ deleted: boolean }>(
      `/workspaces/${encodeURIComponent(workspaceId)}/collections/${encodeURIComponent(collectionId)}`,
      {
        method: 'DELETE',
      }
    );
  },
};
