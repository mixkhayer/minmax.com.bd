import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FilePlus2,
  MessageSquare,
  RotateCcw,
  ShieldAlert,
  SlidersHorizontal,
  XCircle,
} from 'lucide-react';
import {
  ApprovalRequest,
  ApprovalRule,
  CurrencyCode,
  Language,
  RequestType,
} from '../core/types';
import { t } from '../core/i18n';
import { canActOnApprovalStep } from '../core/rbac';
import { formatMoney } from '../core/currency';
import { ErpBootstrapPayload } from '../services/storageService';

interface RequestsWorkflowViewProps {
  data: ErpBootstrapPayload;
  language: Language;
  currency: CurrencyCode;
  showNewModal: boolean;
  onSetShowNewModal: (open: boolean) => void;
  onCreateRequest: (payload: {
    type: RequestType;
    title: string;
    description: string;
    amount: number;
    currency: CurrencyCode;
    priority: 'normal' | 'high' | 'urgent';
    attachmentNames: string[];
  }) => Promise<void>;
  onActOnRequest: (
    requestId: string,
    action: 'approve' | 'reject' | 'return' | 'comment',
    comment: string
  ) => Promise<void>;
  onEscalateSla: () => Promise<number>;
  onSaveRule: (rule: ApprovalRule) => Promise<void>;
}

export const RequestsWorkflowView: React.FC<RequestsWorkflowViewProps> = ({
  data,
  language,
  currency,
  showNewModal,
  onSetShowNewModal,
  onCreateRequest,
  onActOnRequest,
  onEscalateSla,
  onSaveRule,
}) => {
  const copy = t(language);
  const [tab, setTab] = useState<'inbox' | 'mine' | 'all' | 'rules'>('inbox');
  const [selectedReqId, setSelectedReqId] = useState<string>(data.requests[0]?.id ?? '');
  const [actionComment, setActionComment] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // New request form
  const [newForm, setNewForm] = useState({
    type: 'purchase_requisition' as RequestType,
    title: '',
    description: '',
    amount: '12000',
    currency: 'BDT' as CurrencyCode,
    priority: 'normal' as 'normal' | 'high' | 'urgent',
    attachmentName: 'Vendor-Quote.pdf',
  });

  const nodeMap = useMemo(() => new Map(data.orgNodes.map((n) => [n.id, n])), [data.orgNodes]);

  const inboxRequests = useMemo(
    () =>
      data.requests.filter(
        (req) =>
          req.status === 'pending' &&
          req.steps.some((step) => canActOnApprovalStep(data.viewer as any, req, step, data.orgNodes as any).allowed)
      ),
    [data.requests, data.viewer, data.orgNodes]
  );

  const myRequests = useMemo(
    () => data.requests.filter((r) => r.requesterId === data.viewer.id),
    [data.requests, data.viewer.id]
  );

  const listToDisplay = tab === 'inbox' ? inboxRequests : tab === 'mine' ? myRequests : data.requests;
  const selectedRequest: ApprovalRequest | undefined =
    data.requests.find((r) => r.id === selectedReqId) ?? listToDisplay[0] ?? data.requests[0];

  const activeStepForViewer = selectedRequest?.steps.find(
    (s) => canActOnApprovalStep(data.viewer as any, selectedRequest, s, data.orgNodes as any).allowed
  );

  async function handleAction(action: 'approve' | 'reject' | 'return' | 'comment') {
    if (!selectedRequest) return;
    setErrorMsg(null);
    setStatusBanner(null);
    setBusy(true);
    try {
      await onActOnRequest(selectedRequest.id, action, actionComment);
      setActionComment('');
      setStatusBanner(`Action "${action}" recorded in immutable audit trail.`);
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleSubmitNewRequest(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setBusy(true);
    try {
      await onCreateRequest({
        type: newForm.type,
        title: newForm.title,
        description: newForm.description,
        amount: Number(newForm.amount || 0),
        currency: newForm.currency,
        priority: newForm.priority,
        attachmentNames: newForm.attachmentName.trim() ? [newForm.attachmentName.trim()] : [],
      });
      onSetShowNewModal(false);
      setNewForm({
        type: 'purchase_requisition',
        title: '',
        description: '',
        amount: '12000',
        currency: 'BDT',
        priority: 'normal',
        attachmentName: 'Vendor-Quote.pdf',
      });
      setTab('mine');
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleRunSlaSweep() {
    setErrorMsg(null);
    setBusy(true);
    try {
      const count = await onEscalateSla();
      setStatusBanner(
        count > 0
          ? `SLA sweep escalated ${count} overdue request(s) to higher authority.`
          : 'No overdue pending stages found.'
      );
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-4">
        <div>
          <h1 className="text-xl font-display font-bold text-zinc-900 dark:text-zinc-50">
            {copy.modules.requests}
          </h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1">
            Chain-of-command approval engine with threshold routing, leave delegation, SLA escalation, and immutable timeline.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!data.roleCapabilities.isReadOnly && (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={handleRunSlaSweep}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-zinc-50 dark:hover:bg-zinc-800 whitespace-nowrap"
              >
                <Clock className="w-3.5 h-3.5 text-orange-500" aria-hidden="true" />
                <span>Run SLA Escalation</span>
              </button>
              <button
                type="button"
                onClick={() => onSetShowNewModal(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md bg-[var(--brand-primary)] hover:bg-[var(--brand-primary-hover)] text-white whitespace-nowrap"
              >
                <FilePlus2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Raise Request</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Segmented Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-zinc-200/70 dark:bg-zinc-900 w-fit">
        <button
          type="button"
          onClick={() => setTab('inbox')}
          className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
            tab === 'inbox'
              ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 shadow-xs'
              : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
          }`}
        >
          Action Required ({inboxRequests.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('mine')}
          className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
            tab === 'mine'
              ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 shadow-xs'
              : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
          }`}
        >
          My Requests ({myRequests.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('all')}
          className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
            tab === 'all'
              ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 shadow-xs'
              : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
          }`}
        >
          All Visible ({data.requests.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('rules')}
          className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
            tab === 'rules'
              ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 shadow-xs'
              : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100'
          }`}
        >
          Approval Chains ({data.approvalRules.length})
        </button>
      </div>

      {errorMsg && (
        <div role="alert" className="p-3 rounded-md border border-red-500/40 bg-red-500/10 text-red-600 dark:text-red-400 text-xs">
          {errorMsg}
        </div>
      )}
      {statusBanner && (
        <div className="p-3 rounded-md border border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 text-xs">
          {statusBanner}
        </div>
      )}

      {tab === 'rules' ? (
        <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] overflow-hidden">
          <div className="px-5 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-display font-semibold">
              <SlidersHorizontal className="w-4 h-4 text-[var(--brand-interactive)]" aria-hidden="true" />
              <span>Configured Approval Chain Policies</span>
            </div>
            <span className="text-xs text-zinc-500">
              {data.roleCapabilities.canConfigureApprovalRules ? 'Editable by MD / IT Admin' : 'Read-only policy view'}
            </span>
          </div>
          <div className="divide-y divide-zinc-200 dark:divide-zinc-800">
            {data.approvalRules.map((rule) => (
              <div key={rule.id} className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <div className="text-xs text-zinc-500 dark:text-zinc-400">
                    <span>{copy.requestTypes[rule.requestType]}</span>
                    <span aria-hidden="true"> · </span>
                    <span className="font-mono">
                      {rule.minAmountBdt.toLocaleString()} – {rule.maxAmountBdt ? rule.maxAmountBdt.toLocaleString() : '∞'} BDT
                    </span>
                  </div>
                  <div className="mt-1 text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    {language === 'bn' ? rule.labelBn : rule.labelEn}
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400">
                    {rule.stages.map((st, idx) => (
                      <span key={`${rule.id}-${idx}`} className="font-mono">
                        Stage {st.stageOrder}: {st.approverType} ({st.mode}, {st.slaHours}h SLA)
                        {idx < rule.stages.length - 1 ? ' → ' : ''}
                      </span>
                    ))}
                  </div>
                </div>
                {data.roleCapabilities.canConfigureApprovalRules && (
                  <button
                    type="button"
                    onClick={() => onSaveRule({ ...rule, active: !rule.active })}
                    className="px-3 py-1.5 text-xs font-medium rounded border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 shrink-0"
                  >
                    {rule.active ? 'Disable Rule' : 'Enable Rule'}
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Request List */}
          <div className="lg:col-span-5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] divide-y divide-zinc-200 dark:divide-zinc-800 max-h-[680px] overflow-y-auto">
            {listToDisplay.map((req) => {
              const requester = nodeMap.get(req.requesterId);
              const isSelected = selectedRequest?.id === req.id;
              return (
                <button
                  key={req.id}
                  type="button"
                  onClick={() => setSelectedReqId(req.id)}
                  className={`w-full text-left p-4 transition-colors ${
                    isSelected
                      ? 'bg-[#375F9C]/10'
                      : 'hover:bg-zinc-50 dark:hover:bg-zinc-900/50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                    <span className="font-mono">{req.requestNumber}</span>
                    <span className="capitalize font-medium text-zinc-700 dark:text-zinc-300">{req.status}</span>
                  </div>
                  <div className="mt-1 text-sm font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                    {req.title}
                  </div>
                  <div className="mt-1 flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
                    <span>{requester?.nameEn ?? 'Employee'} · {copy.requestTypes[req.type]}</span>
                    <span className="font-mono tabular-nums">
                      {req.amountBdt > 0 ? formatMoney(req.amountBdt, currency, data.exchangeRates) : '—'}
                    </span>
                  </div>
                </button>
              );
            })}
            {listToDisplay.length === 0 && (
              <div className="p-8 text-center text-xs text-zinc-500 dark:text-zinc-400">
                No requests in this view.
              </div>
            )}
          </div>

          {/* Delivery Tracker & Decision Panel */}
          <div className="lg:col-span-7">
            {selectedRequest ? (
              <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] p-6 space-y-6">
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-zinc-200 dark:border-zinc-800 pb-4">
                  <div>
                    <div className="text-xs font-mono text-[var(--brand-interactive)]">
                      {selectedRequest.requestNumber} · {copy.requestTypes[selectedRequest.type]}
                    </div>
                    <h2 className="mt-1 text-lg font-display font-bold text-zinc-900 dark:text-zinc-50">
                      {selectedRequest.title}
                    </h2>
                    <div className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                      Requested by {nodeMap.get(selectedRequest.requesterId)?.nameEn} · Priority: {selectedRequest.priority}
                    </div>
                  </div>

                  <div className="text-right">
                    <div className="text-lg font-mono font-bold tabular-nums text-zinc-900 dark:text-zinc-50">
                      {selectedRequest.amountBdt > 0
                        ? formatMoney(selectedRequest.amountBdt, currency, data.exchangeRates)
                        : 'Non-Financial'}
                    </div>
                    <div className="text-xs text-zinc-500 capitalize">Status: {selectedRequest.status}</div>
                  </div>
                </div>

                {selectedRequest.description && (
                  <p className="text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed">
                    {selectedRequest.description}
                  </p>
                )}

                {selectedRequest.attachmentNames.length > 0 && (
                  <div className="text-xs text-zinc-500 dark:text-zinc-400">
                    Attachments: <span className="font-mono text-zinc-800 dark:text-zinc-200">{selectedRequest.attachmentNames.join(', ')}</span>
                  </div>
                )}

                {/* Delivery Tracker Steps */}
                <div>
                  <h3 className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-3">
                    Approval Delivery Tracker
                  </h3>
                  <div className="space-y-2.5">
                    {selectedRequest.steps.map((step) => {
                      const approver = nodeMap.get(step.assignedApproverId);
                      const delegatedFrom = step.delegatedFromId ? nodeMap.get(step.delegatedFromId) : null;
                      return (
                        <div
                          key={step.id}
                          className={`p-3 rounded-md border text-xs flex items-start justify-between gap-3 ${
                            step.status === 'pending'
                              ? 'border-orange-500/50 bg-orange-500/5'
                              : step.status === 'approved'
                              ? 'border-emerald-500/30 bg-emerald-500/5'
                              : 'border-zinc-200 dark:border-zinc-800'
                          }`}
                        >
                          <div>
                            <div className="font-semibold text-zinc-900 dark:text-zinc-100">
                              Stage {step.stageOrder}: {step.roleLabel}
                            </div>
                            <div className="text-zinc-500 dark:text-zinc-400 mt-0.5">
                              Approver: {approver?.nameEn ?? step.assignedApproverId}
                              {delegatedFrom ? ` (Delegated from ${delegatedFrom.nameEn})` : ''}
                              {' · '}
                              <span className="font-mono">{step.mode}</span>
                            </div>
                            {step.comment && (
                              <div className="mt-1 text-zinc-700 dark:text-zinc-300 italic">
                                "{step.comment}"
                              </div>
                            )}
                          </div>
                          <div className="text-right shrink-0">
                            <div className="font-mono capitalize font-semibold">
                              {step.status === 'approved' && <span className="text-emerald-600 dark:text-emerald-400">Approved</span>}
                              {step.status === 'pending' && <span className="text-orange-600 dark:text-orange-400">Pending</span>}
                              {step.status === 'waiting' && <span className="text-zinc-400">Waiting</span>}
                              {step.status === 'rejected' && <span className="text-red-500">Rejected</span>}
                              {step.status === 'returned' && <span className="text-amber-500">Returned</span>}
                              {step.status === 'skipped' && <span className="text-zinc-400">Skipped</span>}
                            </div>
                            <div className="text-[11px] font-mono text-zinc-400 mt-0.5">
                              SLA {new Date(step.slaDeadline).toLocaleDateString()}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Segregation of Duties Guard Notice */}
                {selectedRequest.requesterId === data.viewer.id && selectedRequest.status === 'pending' && (
                  <div className="p-3 rounded-md border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900/50 text-xs text-zinc-600 dark:text-zinc-400 flex items-center gap-2">
                    <ShieldAlert className="w-4 h-4 text-orange-500 shrink-0" aria-hidden="true" />
                    <span>
                      Segregation of Duties enforced: You raised this request, so approval buttons are locked for your account.
                    </span>
                  </div>
                )}

                {/* Action Controls */}
                {!data.roleCapabilities.isReadOnly && (
                  <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800 space-y-3">
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      Decision Comment / Audit Note (mandatory for Reject or Return)
                      <textarea
                        rows={2}
                        value={actionComment}
                        onChange={(e) => setActionComment(e.target.value)}
                        placeholder="Add approval remarks, budget verification, or return instructions..."
                        className="mt-1.5 w-full px-3 py-2 text-sm rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900"
                      />
                    </label>

                    <div className="flex flex-wrap items-center gap-2">
                      {activeStepForViewer && (
                        <>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleAction('approve')}
                            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-md bg-emerald-600 hover:bg-emerald-500 text-white"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>{copy.common.approve}</span>
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleAction('return')}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md border border-amber-500/50 text-amber-600 dark:text-amber-400 hover:bg-amber-500/10"
                          >
                            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>{copy.common.returnBtn}</span>
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleAction('reject')}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md border border-red-500/50 text-red-600 dark:text-red-400 hover:bg-red-500/10"
                          >
                            <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>{copy.common.reject}</span>
                          </button>
                        </>
                      )}

                      <button
                        type="button"
                        disabled={busy || !actionComment.trim()}
                        onClick={() => handleAction('comment')}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md border border-zinc-300 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40"
                      >
                        <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Post Comment</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Immutable History Timeline */}
                <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800">
                  <h3 className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-3">
                    Immutable Action Log ({selectedRequest.timeline.length} events)
                  </h3>
                  <div className="space-y-2.5 text-xs">
                    {selectedRequest.timeline.map((ev) => (
                      <div key={ev.id} className="flex items-start justify-between gap-3">
                        <div>
                          <span className="font-semibold text-zinc-900 dark:text-zinc-100">{ev.actorName}</span>
                          <span className="text-zinc-500"> ({ev.action}) — </span>
                          <span className="text-zinc-700 dark:text-zinc-300">{ev.comment}</span>
                        </div>
                        <span className="font-mono text-zinc-400 shrink-0">
                          {new Date(ev.timestamp).toLocaleString()}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] p-12 text-center text-sm text-zinc-500">
                Select a request to view its approval tracker and audit timeline.
              </div>
            )}
          </div>
        </div>
      )}

      {/* Raise Request Modal */}
      {showNewModal && (
        <div role="dialog" aria-modal="true" aria-label="Raise New Request" className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form onSubmit={handleSubmitNewRequest} className="w-full max-w-lg rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#18181b] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-display font-bold">Submit New Request</h2>
              <span className="text-xs text-zinc-500">Auto-routed via Chain of Command</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="text-xs">
                Request Type
                <select
                  value={newForm.type}
                  onChange={(e) => setNewForm({ ...newForm, type: e.target.value as RequestType })}
                  className="mt-1 w-full px-3 py-2 text-sm rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900"
                >
                  {(Object.keys(copy.requestTypes) as RequestType[]).map((rt) => (
                    <option key={rt} value={rt}>{copy.requestTypes[rt]}</option>
                  ))}
                </select>
              </label>

              <label className="text-xs">
                Priority
                <select
                  value={newForm.priority}
                  onChange={(e) => setNewForm({ ...newForm, priority: e.target.value as any })}
                  className="mt-1 w-full px-3 py-2 text-sm rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900"
                >
                  <option value="normal">Normal</option>
                  <option value="high">High</option>
                  <option value="urgent">Urgent</option>
                </select>
              </label>
            </div>

            <label className="block text-xs">
              Title
              <input
                required
                value={newForm.title}
                onChange={(e) => setNewForm({ ...newForm, title: e.target.value })}
                placeholder="e.g., 2.0mm Galvanized Sheet Batch / Leave Application"
                className="mt-1 w-full px-3 py-2 text-sm rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900"
              />
            </label>

            {['advance', 'expense_claim', 'purchase_requisition', 'transfer'].includes(newForm.type) && (
              <div className="grid grid-cols-2 gap-3 animate-fadeIn">
                <label className="text-xs">
                  Financial Amount *
                  <input
                    type="number"
                    min={1}
                    value={newForm.amount}
                    onChange={(e) => setNewForm({ ...newForm, amount: e.target.value })}
                    className="mt-1 w-full px-3 py-2 text-sm rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 font-mono"
                    placeholder="Enter amount"
                  />
                </label>

                <label className="text-xs">
                  Currency
                  <select
                    value={newForm.currency}
                    onChange={(e) => setNewForm({ ...newForm, currency: e.target.value as CurrencyCode })}
                    className="mt-1 w-full px-3 py-2 text-sm rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900"
                  >
                    <option value="BDT">BDT (৳)</option>
                    <option value="USD">USD ($)</option>
                    <option value="EUR">EUR (€)</option>
                    <option value="GBP">GBP (£)</option>
                    <option value="AED">AED (د.إ)</option>
                  </select>
                </label>
              </div>
            )}

            <label className="block text-xs">
              Description &amp; Justification
              <textarea
                rows={3}
                value={newForm.description}
                onChange={(e) => setNewForm({ ...newForm, description: e.target.value })}
                className="mt-1 w-full px-3 py-2 text-sm rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900"
              />
            </label>

            <label className="block text-xs">
              Supporting Document Reference
              <input
                value={newForm.attachmentName}
                onChange={(e) => setNewForm({ ...newForm, attachmentName: e.target.value })}
                className="mt-1 w-full px-3 py-2 text-sm rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 font-mono"
              />
            </label>

            {Number(newForm.amount || 0) > 50000 && newForm.type === 'purchase_requisition' && (
              <div className="p-2.5 rounded border border-amber-500/40 bg-amber-500/10 text-xs text-amber-700 dark:text-amber-300 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Amount exceeds 50,000 BDT threshold: will route through Dept Head → Accounts Head → MD.</span>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => onSetShowNewModal(false)} className="px-4 py-2 text-xs rounded border border-zinc-300 dark:border-zinc-700">
                {copy.common.cancel}
              </button>
              <button type="submit" disabled={busy} className="px-4 py-2 text-xs font-semibold rounded bg-[var(--brand-primary)] text-white">
                {copy.common.submit}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
