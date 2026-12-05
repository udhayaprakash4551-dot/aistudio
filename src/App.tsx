import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthGate } from '@/src/components/auth/AuthGate';
import { ErrorBoundary } from '@/src/components/common/ErrorBoundary';
import { AppLayout } from '@/src/components/layout/AppLayout';
import { AppProvider } from '@/src/contexts/AppContext';
import { AssistantPage } from '@/src/pages/Assistant/AssistantPage';
import { DashboardPage } from '@/src/pages/Dashboard/DashboardPage';
import { DocumentPreviewPage } from '@/src/pages/Documents/DocumentPreviewPage';
import { DocumentsPage } from '@/src/pages/Documents/DocumentsPage';
import { KnowledgePage } from '@/src/pages/Knowledge/KnowledgePage';
import { ProactivePage } from '@/src/pages/Proactive/ProactivePage';
import { SettingsPage } from '@/src/pages/Settings/SettingsPage';
import { WorkspacePage } from '@/src/pages/Workspace/WorkspacePage';

export default function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <AppProvider>
          <AuthGate>
            <AppLayout>
              <Routes>
                <Route path="/" element={<DashboardPage />} />
                <Route path="/documents" element={<DocumentsPage />} />
                <Route
                  path="/documents/:documentId"
                  element={<DocumentPreviewPage />}
                />
                <Route path="/workspaces" element={<WorkspacePage />} />
                <Route
                  path="/workspaces/:workspaceId"
                  element={<WorkspacePage />}
                />
                <Route path="/knowledge" element={<KnowledgePage />} />
                <Route path="/proactive" element={<ProactivePage />} />
                <Route path="/assistant" element={<AssistantPage />} />
                <Route path="/settings" element={<SettingsPage />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </AppLayout>
          </AuthGate>
        </AppProvider>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
