import { useState } from 'react';
import {
  AlertCircle,
  BookMarked,
  BookOpen,
  ListTree,
  Loader2,
  Tags,
} from 'lucide-react';
import { StructuredAIOutput } from '@/src/components/chat/StructuredAIOutput';
import { Button } from '@/src/components/common/Button';
import { ApiClientError } from '@/src/services/api/httpClient';
import { geminiClientService } from '@/src/services/gemini/geminiClientService';
import type {
  AIContextMetadata,
  Document,
  NotesFormatOption,
  SourceReference,
  StructuredAIResult,
  SummaryLengthOption,
} from '@/src/types';

interface DocumentAIInsightsPanelProps {
  document: Document;
}

type InsightTab = 'summary' | 'topics' | 'notes' | 'definitions';

interface CachedInsight {
  result: StructuredAIResult;
  sources: SourceReference[];
  contextMetadata?: AIContextMetadata;
  model: string;
}

export function DocumentAIInsightsPanel({
  document,
}: DocumentAIInsightsPanelProps) {
  const [activeTool, setActiveTool] = useState<InsightTab>('summary');
  const [summaryLength, setSummaryLength] =
    useState<SummaryLengthOption>('standard');
  const [notesFormat, setNotesFormat] = useState<NotesFormatOption>('outline');
  const [insights, setInsights] = useState<Partial<Record<InsightTab, CachedInsight>>>({});
  const [loadingTool, setLoadingTool] = useState<InsightTab | null>(null);
  const [error, setError] = useState<string | null>(null);

  const runTool = async (tool: InsightTab) => {
    setActiveTool(tool);
    setLoadingTool(tool);
    setError(null);

    try {
      if (tool === 'summary') {
        const res = await geminiClientService.requestSummary(
          [document.id],
          summaryLength
        );
        if (!res.data) {
          throw new Error('Summary payload was empty.');
        }
        setInsights((prev) => ({
          ...prev,
          summary: {
            result: { operation: 'summarizeDocument', data: res.data! },
            sources: res.sources ?? [],
            contextMetadata: res.contextMetadata,
            model: res.model,
          },
        }));
      } else if (tool === 'topics') {
        const res = await geminiClientService.requestTopics([document.id], 8);
        if (!res.data) {
          throw new Error('Topics payload was empty.');
        }
        setInsights((prev) => ({
          ...prev,
          topics: {
            result: { operation: 'extractTopics', data: res.data! },
            sources: res.sources ?? [],
            contextMetadata: res.contextMetadata,
            model: res.model,
          },
        }));
      } else if (tool === 'notes') {
        const res = await geminiClientService.requestStructuredNotes(
          [document.id],
          notesFormat
        );
        if (!res.data) {
          throw new Error('Structured notes payload was empty.');
        }
        setInsights((prev) => ({
          ...prev,
          notes: {
            result: { operation: 'generateStructuredNotes', data: res.data! },
            sources: res.sources ?? [],
            contextMetadata: res.contextMetadata,
            model: res.model,
          },
        }));
      } else {
        const res = await geminiClientService.requestDefinitions(
          [document.id],
          12
        );
        if (!res.data) {
          throw new Error('Definitions payload was empty.');
        }
        setInsights((prev) => ({
          ...prev,
          definitions: {
            result: { operation: 'extractDefinitions', data: res.data! },
            sources: res.sources ?? [],
            contextMetadata: res.contextMetadata,
            model: res.model,
          },
        }));
      }
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'Unable to generate AI insights for this document.'
      );
    } finally {
      setLoadingTool(null);
    }
  };

  const activeInsight = insights[activeTool];

  return (
    <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 divide-y divide-slate-200 dark:divide-slate-800">
      <div className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant={activeTool === 'summary' ? 'primary' : 'secondary'}
            size="sm"
            icon={<BookOpen className="w-3.5 h-3.5" />}
            disabled={loadingTool !== null}
            onClick={() => void runTool('summary')}
          >
            Summary &amp; chapters
          </Button>
          <Button
            variant={activeTool === 'topics' ? 'primary' : 'secondary'}
            size="sm"
            icon={<Tags className="w-3.5 h-3.5" />}
            disabled={loadingTool !== null}
            onClick={() => void runTool('topics')}
          >
            Topics &amp; key points
          </Button>
          <Button
            variant={activeTool === 'notes' ? 'primary' : 'secondary'}
            size="sm"
            icon={<ListTree className="w-3.5 h-3.5" />}
            disabled={loadingTool !== null}
            onClick={() => void runTool('notes')}
          >
            Structured notes
          </Button>
          <Button
            variant={activeTool === 'definitions' ? 'primary' : 'secondary'}
            size="sm"
            icon={<BookMarked className="w-3.5 h-3.5" />}
            disabled={loadingTool !== null}
            onClick={() => void runTool('definitions')}
          >
            Definitions
          </Button>
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          {activeTool === 'summary' && (
            <select
              aria-label="Summary length"
              value={summaryLength}
              onChange={(e) =>
                setSummaryLength(e.target.value as SummaryLengthOption)
              }
              disabled={loadingTool !== null}
              className="h-8 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-700 dark:text-slate-200"
            >
              <option value="brief">Brief summary</option>
              <option value="standard">Standard summary</option>
              <option value="detailed">Detailed summary</option>
            </select>
          )}
          {activeTool === 'notes' && (
            <select
              aria-label="Notes format"
              value={notesFormat}
              onChange={(e) =>
                setNotesFormat(e.target.value as NotesFormatOption)
              }
              disabled={loadingTool !== null}
              className="h-8 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-700 dark:text-slate-200"
            >
              <option value="outline">Outline</option>
              <option value="study_guide">Study guide</option>
              <option value="executive_brief">Executive brief</option>
            </select>
          )}
        </div>
      </div>

      <div className="p-5 sm:p-6">
        {loadingTool !== null ? (
          <div className="py-10 flex items-center justify-center gap-2.5 text-sm text-slate-500 dark:text-slate-400">
            <Loader2
              className="w-4 h-4 animate-spin text-blue-600"
              aria-hidden="true"
            />
            <span>Analyzing “{document.name}” with Gemini...</span>
          </div>
        ) : error ? (
          <div
            role="alert"
            className="rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 p-4 flex items-start gap-2.5 text-sm text-red-700 dark:text-red-300"
          >
            <AlertCircle
              className="w-4 h-4 shrink-0 mt-0.5 text-red-600 dark:text-red-400"
              aria-hidden="true"
            />
            <span>{error}</span>
          </div>
        ) : activeInsight ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>Grounded in extracted content of {document.name}</span>
              <span className="font-mono">{activeInsight.model}</span>
            </div>
            <StructuredAIOutput
              result={activeInsight.result}
              sources={activeInsight.sources}
              contextMetadata={activeInsight.contextMetadata}
            />
          </div>
        ) : (
          <div className="py-10 text-center max-w-md mx-auto space-y-2">
            <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
              Generate grounded AI insights for this document
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Select an analysis mode above to produce an executive summary with
              chapter breakdowns, key topics, structured study notes, or
              important definitions using the extracted document text.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
