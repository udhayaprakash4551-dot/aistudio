import { apiRequest } from '@/src/services/api/httpClient';
import type {
  CreateWorkspaceInput,
  DocumentCollection,
  UpdateWorkspaceInput,
  Workspace,
} from '@/src/types';

export const workspaceService = {
  async listWorkspaces(): Promise<Workspace[]> {
    const data = await apiRequest<{ workspaces?: Workspace[] }>('/workspaces');
    return Array.isArray(data?.workspaces)
      ? data.workspaces.map((ws) => ({
          ...ws,
          collections: Array.isArray(ws?.collections) ? ws.collections : [],
          documentCount:
            typeof ws?.documentCount === 'number' ? ws.documentCount : 0,
        }))
      : [];
  },

  async createWorkspace(
    input: CreateWorkspaceInput & { id?: string }
  ): Promise<Workspace> {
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
