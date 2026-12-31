import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Building2,
  CheckCircle2,
  Download,
  Edit3,
  FileSpreadsheet,
  FileText,
  Landmark,
  Lock,
  Plus,
  Search,
  ShoppingCart,
  Wallet,
  X,
} from 'lucide-react';
import {
  CurrencyCode,
  FinanceAccount,
  FinanceAccountType,
  FinanceEntry,
  FinanceEntryStatus,
  FinanceEntryType,
  Language,
  ModuleId,
  ThemeMode,
} from '../core/types';
import { formatMoney } from '../core/currency';
import { formatDateDDMMYYYY } from '../core/locale';
import {
  FINANCE_ACCOUNT_TYPE_LABELS,
  FINANCE_ACCOUNT_TYPE_LABELS_BN,
  FinanceCostCenterGroupBy,
  RACK_EXPENSE_CATEGORIES,
  RACK_INCOME_CATEGORIES,
  buildCompanyFinanceBreakdown,
  computeAccountBalances,
  computeFinanceSummary,
  deriveFinanceCostCenter,
  filterFinanceEntriesByDateRange,
  isFinanceEntryPendingMdApproval,
  isFinanceIncomeType,
  isFinanceOutflowType,
  validateFinanceAccountDraft,
  validateFinanceAccountSelection,
  validateFinanceEntryDraft,
  validateFinanceTransferDraft,
} from '../core/financeLogic';
import { logCommandFlow } from '../core/commandMonitor';
import {
  ActionStatusState,
  createDoneStatus,
  createFailedStatus,
  createIdleStatus,
  createProgressStatus,
  mapErrorToActionReason,
  validateActionExecutionContext,
} from '../lib/actionStatus';
import { ActionStatusNotice } from './ActionStatusNotice';
import { AnimatedMoneyCounter } from './AnimatedCounter';
import { generateAndDownloadFinanceLedgerPdf } from '../lib/financePdfExporter';
import {
  buildMonthlySalarySheetCsv,
  canExportCompanySalarySheet,
  getAuthorizedSalaryEmployees,
  normalizeSalaryMonth,
} from '../core/payrollCsv';
import { ErpBootstrapPayload, storageService } from '../services/storageService';

interface FinanceModuleViewProps {
  data: ErpBootstrapPayload;
  language: Language;
  currency: CurrencyCode;
  theme?: ThemeMode;
  onUpdated: (payload: ErpBootstrapPayload) => void;
  onToggleConsolidated?: (next: boolean) => void;
  onNavigate?: (mod: ModuleId) => void;
}

type FinanceTab =
  | 'all'
  | 'money_in'
  | 'money_out'
  | 'customer_bills'
  | 'pending_md'
  | 'intercompany';

type FlowDirection = 'in' | 'out';

export const FinanceModuleView: React.FC<FinanceModuleViewProps> = ({
  data,
  language,
  currency,
  theme = 'light',
  onUpdated,
  onToggleConsolidated,
  onNavigate,
}) => {
  const isBn = language === 'bn';
  const isMd = data.viewer.role === 'MD';
  const canEditFinance =
    !data.roleCapabilities.isReadOnly &&
    (data.viewer.role === 'MD' ||
      data.viewer.role === 'DIRECTOR' ||
      data.viewer.role === 'IT_ADMIN' ||
      data.viewer.departmentId === 'dept-accounts');

  const [tab, setTab] = useState<FinanceTab>('all');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | FinanceEntryStatus>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [pdfGroupBy, setPdfGroupBy] = useState<FinanceCostCenterGroupBy>('cost_center');
  const [salaryMonth, setSalaryMonth] = useState<string>(() => normalizeSalaryMonth());
  const [actionStatus, setActionStatus] = useState<ActionStatusState>(createIdleStatus());
  const [lastRetryAction, setLastRetryAction] = useState<(() => Promise<void>) | null>(null);

  const authorizedSalaryEmployees = useMemo(
    () => getAuthorizedSalaryEmployees(data.employees || []),
    [data.employees]
  );

  const canExportSalaryCsv = useMemo(
    () =>
      canExportCompanySalarySheet(data.viewer, data.roleCapabilities.canExportData) &&
      authorizedSalaryEmployees.length > 0,
    [data.viewer, data.roleCapabilities.canExportData, authorizedSalaryEmployees.length]
  );

  // Modals
  const [showEntryModal, setShowEntryModal] = useState(false);
  const [flowDirection, setFlowDirection] = useState<FlowDirection>('in');
  const [editingEntry, setEditingEntry] = useState<FinanceEntry | null>(null);

  const [showAccountModal, setShowAccountModal] = useState(false);
  const [editingAccount, setEditingAccount] = useState<FinanceAccount | null>(null);

  const [showInterCoModal, setShowInterCoModal] = useState(false);
  const [showTransferModal, setShowTransferModal] = useState(false);
  const [transferDraft, setTransferDraft] = useState({
    fromAccountId: '',
    toAccountId: '',
    amount: 50000,
    referenceNo: '',
    description: '',
    dueDate: new Date().toISOString().slice(0, 10),
  });

  const accounts = data.financeAccounts || [];
  const entries = data.financeEntries || [];
  const interCompanyTxs = data.interCompanyTransactions || [];

  const activeCompanyAccounts = useMemo(
    () => accounts.filter((a) => a.companyId === data.activeCompanyId && a.active),
    [accounts, data.activeCompanyId]
  );

  const defaultBankOrFirstActive = activeCompanyAccounts[0]?.id || '';

  const [draft, setDraft] = useState({
    type: 'collection' as FinanceEntryType,
    accountId: defaultBankOrFirstActive,
    counterpartyName: '',
    category: 'Rack Sales',
    referenceNo: '',
    description: '',
    amount: 150000,
    currency: 'BDT' as CurrencyCode,
    vatBdt: 0,
    status: 'settled' as FinanceEntryStatus,
    dueDate: new Date().toISOString().slice(0, 10),
  });

  const [accountDraft, setAccountDraft] = useState({
    name: '',
    type: 'bank' as FinanceAccountType,
    openingBalanceBdt: 0,
    active: true,
    notes: '',
  });

  const [interCoDraft, setInterCoDraft] = useState({
    fromCompanyId: data.companies[0]?.id || 'comp-rack',
    toCompanyId: data.companies[1]?.id || 'comp-corp',
    amountBdt: 450000,
    description: 'Group steel fabrication & showroom racking transfer',
  });

  const summary = useMemo(
    () => computeFinanceSummary(entries, interCompanyTxs, data.consolidatedMode),
    [entries, interCompanyTxs, data.consolidatedMode]
  );

  const accountBalances = useMemo(
    () => computeAccountBalances(accounts, entries),
    [accounts, entries]
  );

  const accountBalanceMap = useMemo(
    () => new Map(accountBalances.accounts.map((item) => [item.account.id, item])),
    [accountBalances]
  );

  const breakdownData = useMemo(
    () =>
      buildCompanyFinanceBreakdown(entries, data.companies).map((row) => ({
        name: row.companyCode,
        RevenueM: Number((row.revenueBdt / 1_000_000).toFixed(2)),
        OutflowM: Number((row.outflowBdt / 1_000_000).toFixed(2)),
      })),
    [entries, data.companies]
  );

  const companyNameMap = useMemo(
    () => new Map(data.companies.map((c) => [c.id, `${c.code} · ${c.nameEn}`])),
    [data.companies]
  );

  const dateFilterResult = useMemo(
    () => filterFinanceEntriesByDateRange(entries, dateFrom, dateTo),
    [entries, dateFrom, dateTo]
  );

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    const dateScoped = dateFilterResult.ok ? dateFilterResult.entries : [];
    return dateScoped.filter((item) => {
      if (tab === 'money_in' && item.type !== 'collection' && !(item.type === 'invoice_ar' && item.status === 'settled')) {
        return false;
      }
      if (tab === 'money_out' && !isFinanceOutflowType(item.type)) return false;
      if (tab === 'customer_bills' && item.type !== 'invoice_ar') return false;
      if (tab === 'pending_md' && !isFinanceEntryPendingMdApproval(item)) return false;
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (!q) return true;
      return (
        item.entryNumber.toLowerCase().includes(q) ||
        item.counterpartyName.toLowerCase().includes(q) ||
        item.referenceNo.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        String(item.category || '').toLowerCase().includes(q) ||
        String(item.accountName || '').toLowerCase().includes(q) ||
        deriveFinanceCostCenter(item).toLowerCase().includes(q)
      );
    });
  }, [dateFilterResult, tab, statusFilter, search]);

  function openReceiveMoneyModal() {
    setEditingEntry(null);
    setFlowDirection('in');
    const preferredAccount =
      activeCompanyAccounts.find((a) => a.type === 'bank')?.id || activeCompanyAccounts[0]?.id || '';
    setDraft({
      type: 'collection',
      accountId: preferredAccount,
      counterpartyName: '',
      category: RACK_INCOME_CATEGORIES[0],
      referenceNo: `RCV-MM-${new Date().getFullYear()}-${String(entries.length + 11).padStart(3, '0')}`,
      description: '',
      amount: 150000,
      currency: 'BDT',
      vatBdt: 0,
      status: 'settled',
      dueDate: new Date().toISOString().slice(0, 10),
    });
    setShowEntryModal(true);
  }

  function openPayMoneyModal() {
    setEditingEntry(null);
    setFlowDirection('out');
    const preferredAccount =
      activeCompanyAccounts.find((a) => a.type === 'bank' || a.type === 'petty_cash')?.id ||
      activeCompanyAccounts[0]?.id ||
      '';
    setDraft({
      type: 'expense',
      accountId: preferredAccount,
      counterpartyName: '',
      category: RACK_EXPENSE_CATEGORIES[0],
      referenceNo: `PAY-MM-${new Date().getFullYear()}-${String(entries.length + 11).padStart(3, '0')}`,
      description: '',
      amount: 35000,
      currency: 'BDT',
      vatBdt: 0,
      status: isMd ? 'settled' : 'posted',
      dueDate: new Date().toISOString().slice(0, 10),
    });
    setShowEntryModal(true);
  }

  function openEditModal(entry: FinanceEntry) {
    setEditingEntry(entry);
    setFlowDirection(isFinanceOutflowType(entry.type) ? 'out' : 'in');
    setDraft({
      type: entry.type,
      accountId: entry.accountId || defaultBankOrFirstActive,
      counterpartyName: entry.counterpartyName,
      category: entry.category,
      referenceNo: entry.referenceNo,
      description: entry.description,
      amount: entry.amount,
      currency: entry.currency,
      vatBdt: entry.vatBdt,
      status: entry.status,
      dueDate: entry.dueDate,
    });
    setShowEntryModal(true);
  }

  function openCreateAccountModal() {
    setEditingAccount(null);
    setAccountDraft({
      name: '',
      type: 'bank',
      openingBalanceBdt: 0,
      active: true,
      notes: '',
    });
    setShowAccountModal(true);
  }

  function openEditAccountModal(account: FinanceAccount) {
    setEditingAccount(account);
    setAccountDraft({
      name: account.name,
      type: account.type,
      openingBalanceBdt: account.openingBalanceBdt,
      active: account.active,
      notes: account.notes || '',
    });
    setShowAccountModal(true);
  }

  function openTransferModal() {
    const activeAccs = activeCompanyAccounts;
    setTransferDraft({
      fromAccountId: activeAccs[0]?.id || '',
      toAccountId: activeAccs[1]?.id || activeAccs[0]?.id || '',
      amount: 50000,
      referenceNo: `TRF-MM-${new Date().getFullYear()}-${String(entries.length + 11).padStart(3, '0')}`,
      description: 'Internal account transfer',
      dueDate: new Date().toISOString().slice(0, 10),
    });
    setShowTransferModal(true);
  }

  async function runSaveTransfer() {
    const ctxCheck = validateActionExecutionContext({
      authenticated: Boolean(data.viewer?.id),
      hasPermission: canEditFinance,
      isReadOnly: data.roleCapabilities.isReadOnly,
      permissionReason: 'Accounts & Finance or Executive permission required.',
      activeCompanyId: data.activeCompanyId,
      targetCompanyId: data.activeCompanyId,
      consolidatedMode: data.consolidatedMode,
      allowCrossCompany: data.roleCapabilities.canViewConsolidatedGroup,
    });
    if (!ctxCheck.ok) {
      setActionStatus(createFailedStatus(ctxCheck.reason!, ctxCheck.code, false));
      return;
    }

    const currentBalancesMap = new Map(
      accountBalances.accounts.map((s) => [s.account.id, s.currentBalanceBdt])
    );
    const validation = validateFinanceTransferDraft({
      companyId: data.activeCompanyId,
      fromAccountId: transferDraft.fromAccountId,
      toAccountId: transferDraft.toAccountId,
      amount: transferDraft.amount,
      accounts,
      currentBalances: currentBalancesMap,
    });
    if (!validation.ok) {
      setActionStatus(createFailedStatus(validation.reason!, 'VALIDATION_ERROR', false));
      return;
    }

    setActionStatus(createProgressStatus(40, 'Executing internal account transfer...'));
    try {
      const fromAcc = accounts.find((a) => a.id === transferDraft.fromAccountId);
      const toAcc = accounts.find((a) => a.id === transferDraft.toAccountId);
      const res = await storageService.saveFinanceEntry({
        companyId: data.activeCompanyId,
        type: 'transfer',
        accountId: transferDraft.fromAccountId,
        toAccountId: transferDraft.toAccountId,
        counterpartyName: `Transfer: ${fromAcc?.name || 'Source'} -> ${toAcc?.name || 'Destination'}`,
        category: 'Account Transfer',
        referenceNo: transferDraft.referenceNo.trim(),
        description: transferDraft.description.trim(),
        amount: Number(transferDraft.amount),
        currency: currency,
        amountBdt: Number(transferDraft.amount),
        vatBdt: 0,
        status: 'settled',
        dueDate: transferDraft.dueDate,
      });
      onUpdated(res.bootstrap);
      setShowTransferModal(false);
      setActionStatus(
        createDoneStatus(
          `Successfully transferred BDT ${Number(transferDraft.amount).toLocaleString()} from "${fromAcc?.name}" to "${toAcc?.name}".`
        )
      );
      logCommandFlow({
        companyId: data.activeCompanyId,
        module: 'Finance & Accounts',
        command: `Internal Transfer: "${fromAcc?.name}" -> "${toAcc?.name}"`,
        referenceNo: res.entry.entryNumber,
        initiatedBy: `${data.viewer.nameEn} (${data.viewer.role})`,
        routedTo: `${toAcc?.name} (Internal Transfer)`,
        approvedBy: `${data.viewer.nameEn} (${data.viewer.role})`,
        actionTaken: 'Completed Transfer',
        nextUser: 'Accounts & Balances Updated',
        status: 'Approved',
        progressPct: 100,
        reason: `Transferred BDT ${Number(transferDraft.amount).toLocaleString()}.`,
      });
    } catch (err) {
      const mapped = mapErrorToActionReason(err, 'Could not complete internal transfer.');
      setActionStatus(createFailedStatus(mapped.reason, mapped.code, mapped.retryable));
      logCommandFlow({
        companyId: data.activeCompanyId,
        module: 'Finance & Accounts',
        command: `Internal Transfer Failed`,
        initiatedBy: `${data.viewer.nameEn} (${data.viewer.role})`,
        routedTo: 'Finance & Accounts',
        approvedBy: 'System Validator',
        actionTaken: 'Failed',
        nextUser: `Returned to ${data.viewer.nameEn}`,
        status: 'Failed',
        reason: mapped.reason,
      });
    }
  }

  async function runSaveAccount() {
    const targetCompany = editingAccount?.companyId ?? data.activeCompanyId;
    const ctxCheck = validateActionExecutionContext({
      authenticated: Boolean(data.viewer?.id),
      hasPermission: canEditFinance,
      isReadOnly: data.roleCapabilities.isReadOnly,
      permissionReason: 'Accounts & Finance, Director, MD, or IT Admin permission required.',
      activeCompanyId: data.activeCompanyId,
      targetCompanyId: targetCompany,
      consolidatedMode: data.consolidatedMode,
      allowCrossCompany: data.roleCapabilities.canViewConsolidatedGroup,
    });
    if (!ctxCheck.ok) {
      setActionStatus(createFailedStatus(ctxCheck.reason!, ctxCheck.code, false));
      return;
    }

    const check = validateFinanceAccountDraft({
      companyId: targetCompany,
      name: accountDraft.name,
      type: accountDraft.type,
      openingBalanceBdt: Number(accountDraft.openingBalanceBdt || 0),
    });
    if (!check.ok) {
      setActionStatus(createFailedStatus(check.reason!, 'VALIDATION_ERROR', false));
      return;
    }

    setActionStatus(
      createProgressStatus(
        35,
        editingAccount ? `Updating account "${accountDraft.name}"...` : `Creating "${accountDraft.name}"...`
      )
    );
    try {
      const res = await storageService.saveFinanceAccount({
        id: editingAccount?.id,
        companyId: targetCompany,
        name: accountDraft.name.trim(),
        type: accountDraft.type,
        openingBalanceBdt: Number(accountDraft.openingBalanceBdt || 0),
        active: accountDraft.active,
        notes: accountDraft.notes.trim(),
      });
      onUpdated(res.bootstrap);
      setShowAccountModal(false);
      setActionStatus(
        createDoneStatus(
          `Account "${res.account.name}" (${FINANCE_ACCOUNT_TYPE_LABELS[res.account.type]}) saved.`
        )
      );
      logCommandFlow({
        companyId: res.account.companyId,
        module: 'Finance & Accounts',
        command: `${editingAccount ? 'Update' : 'Add'} Account: ${res.account.name}`,
        referenceNo: res.account.id,
        initiatedBy: `${data.viewer.nameEn} (${data.viewer.role})`,
        routedTo: FINANCE_ACCOUNT_TYPE_LABELS[res.account.type],
        approvedBy: `${data.viewer.nameEn} (${data.viewer.role})`,
        actionTaken: editingAccount ? 'Account Updated' : 'Account Created',
        nextUser: res.account.active ? 'Active for Receive/Pay Routing' : 'Inactive',
        status: 'Approved',
        progressPct: 100,
        reason: `Opening balance BDT ${res.account.openingBalanceBdt.toLocaleString()}.`,
      });
    } catch (err) {
      const mapped = mapErrorToActionReason(err, 'Could not save account.');
      setActionStatus(createFailedStatus(mapped.reason, mapped.code, mapped.retryable));
    }
  }

  async function handleToggleAccount(account: FinanceAccount) {
    const exec = async () => {
      const ctxCheck = validateActionExecutionContext({
        authenticated: Boolean(data.viewer?.id),
        hasPermission: canEditFinance,
        isReadOnly: data.roleCapabilities.isReadOnly,
        permissionReason: 'Accounts & Finance or Executive role required.',
        activeCompanyId: data.activeCompanyId,
        targetCompanyId: account.companyId,
        consolidatedMode: data.consolidatedMode,
        allowCrossCompany: data.roleCapabilities.canViewConsolidatedGroup,
      });
      if (!ctxCheck.ok) {
        setActionStatus(createFailedStatus(ctxCheck.reason!, ctxCheck.code, false));
        return;
      }
      setActionStatus(createProgressStatus(45, `Updating ${account.name} status...`));
      try {
        const res = await storageService.saveFinanceAccount({
          id: account.id,
          companyId: account.companyId,
          action: 'toggle',
        });
        onUpdated(res.bootstrap);
        setActionStatus(
          createDoneStatus(
            `"${res.account.name}" is now ${res.account.active ? 'Active' : 'Inactive (Disabled)'}.`
          )
        );
        logCommandFlow({
          companyId: res.account.companyId,
          module: 'Finance & Accounts',
          command: `${res.account.active ? 'Enable' : 'Disable'} Account: ${res.account.name}`,
          referenceNo: res.account.id,
          initiatedBy: `${data.viewer.nameEn} (${data.viewer.role})`,
          routedTo: 'Accounts & Balances',
          approvedBy: `${data.viewer.nameEn} (${data.viewer.role})`,
          actionTaken: res.account.active ? 'Activated Account' : 'Disabled Account',
          nextUser: res.account.active ? 'Ready for Payments & Receipts' : 'Disabled',
          status: 'Approved',
          progressPct: 100,
          reason: `Account status changed to ${res.account.active ? 'Active' : 'Inactive'}.`,
        });
      } catch (err) {
        const mapped = mapErrorToActionReason(err, 'Could not update account status.');
        setActionStatus(createFailedStatus(mapped.reason, mapped.code, mapped.retryable));
      }
    };
    setLastRetryAction(() => exec);
    await exec();
  }

  async function runSaveEntry() {
    const targetCompany = editingEntry?.companyId ?? data.activeCompanyId;
    const ctxCheck = validateActionExecutionContext({
      authenticated: Boolean(data.viewer?.id),
      hasPermission: canEditFinance,
      isReadOnly: data.roleCapabilities.isReadOnly,
      permissionReason: 'Accounts & Finance, Director, MD, or IT Admin permission required.',
      activeCompanyId: data.activeCompanyId,
      targetCompanyId: targetCompany,
      consolidatedMode: data.consolidatedMode,
      allowCrossCompany: data.roleCapabilities.canViewConsolidatedGroup,
    });
    if (!ctxCheck.ok) {
      setActionStatus(createFailedStatus(ctxCheck.reason!, ctxCheck.code, false));
      return;
    }

    const validation = validateFinanceEntryDraft({
      companyId: targetCompany,
      counterpartyName: draft.counterpartyName,
      description: draft.description,
      amount: Number(draft.amount),
      vatBdt: Number(draft.vatBdt || 0),
    });
    if (!validation.ok) {
      setActionStatus(createFailedStatus(validation.reason!, 'VALIDATION_ERROR', false));
      return;
    }

    const accCheck = validateFinanceAccountSelection({
      companyId: targetCompany,
      type: draft.type,
      accountId: draft.accountId,
      accounts,
    });
    if (!accCheck.ok) {
      setActionStatus(createFailedStatus(accCheck.reason!, 'VALIDATION_ERROR', false));
      return;
    }

    const stepLabel =
      flowDirection === 'in'
        ? `Routing incoming money to ${accCheck.account?.name || 'account'}...`
        : `Checking MD approval lock & account routing (${accCheck.account?.name || 'account'})...`;
    setActionStatus(createProgressStatus(35, stepLabel));

    try {
      const res = await storageService.saveFinanceEntry({
        id: editingEntry?.id,
        companyId: targetCompany,
        type: draft.type,
        accountId: accCheck.account?.id || draft.accountId,
        counterpartyName: draft.counterpartyName.trim(),
        category: draft.category.trim(),
        referenceNo: draft.referenceNo.trim(),
        description: draft.description.trim(),
        amount: Number(draft.amount),
        currency: draft.currency,
        vatBdt: Number(draft.vatBdt || 0),
        status: draft.status,
        dueDate: draft.dueDate,
      });
      setActionStatus(createProgressStatus(90, 'Updating account balances & audit trail...'));
      onUpdated(res.bootstrap);
      setShowEntryModal(false);

      const pendingMd = isFinanceEntryPendingMdApproval(res.entry);
      const doneMsg = pendingMd
        ? `${res.entry.entryNumber} saved as Pending MD Approval — balance will deduct from ${res.entry.accountName} after MD approves.`
        : `${res.entry.entryNumber} saved (${res.entry.accountName || 'Account'} updated cleanly).`;
      setActionStatus(createDoneStatus(doneMsg));

      logCommandFlow({
        companyId: res.entry.companyId,
        module: 'Finance & Accounts',
        command: `${flowDirection === 'in' ? 'Receive Money Into' : 'Pay Money From'} (${res.entry.accountName || 'Account'}): ${res.entry.counterpartyName}`,
        referenceNo: res.entry.entryNumber,
        initiatedBy: `${data.viewer.nameEn} (${data.viewer.role})`,
        routedTo: pendingMd ? 'Managing Director (MD Approval Lock)' : res.entry.accountName || 'Finance',
        approvedBy: pendingMd ? 'Awaiting MD Approval' : `${data.viewer.nameEn} (${data.viewer.role})`,
        actionTaken: pendingMd ? 'Submitted · Locked Pending MD' : res.entry.status === 'settled' ? 'Posted & Updated Balance' : 'Recorded Open Bill',
        nextUser: pendingMd ? 'Ruhul Amin Shoayeb (MD)' : 'Accounts & Balances Updated',
        status: pendingMd ? 'Pending' : 'Approved',
        progressPct: pendingMd ? 55 : 100,
        reason: doneMsg,
      });
    } catch (err) {
      const mapped = mapErrorToActionReason(err, 'Could not save transaction.');
      setActionStatus(createFailedStatus(mapped.reason, mapped.code, mapped.retryable));
      logCommandFlow({
        companyId: targetCompany,
        module: 'Finance & Accounts',
        command: `${flowDirection === 'in' ? 'Receive' : 'Pay'} Transaction (${draft.counterpartyName || 'Draft'})`,
        initiatedBy: `${data.viewer.nameEn} (${data.viewer.role})`,
        routedTo: 'Finance & Accounts',
        approvedBy: 'System Validator',
        actionTaken: 'Failed',
        nextUser: `Returned to ${data.viewer.nameEn}`,
        status: 'Failed',
        reason: mapped.reason,
      });
    }
  }

  async function handleQuickEntryAction(
    entry: FinanceEntry,
    action: 'settle' | 'void' | 'post' | 'md_approve_pay' | 'reject'
  ) {
    const exec = async () => {
      const ctxCheck = validateActionExecutionContext({
        authenticated: Boolean(data.viewer?.id),
        hasPermission: canEditFinance,
        isReadOnly: data.roleCapabilities.isReadOnly,
        permissionReason: 'Accounts & Finance or Executive role required to change payment status.',
        activeCompanyId: data.activeCompanyId,
        targetCompanyId: entry.companyId,
        consolidatedMode: data.consolidatedMode,
        allowCrossCompany: data.roleCapabilities.canViewConsolidatedGroup,
      });
      if (!ctxCheck.ok) {
        setActionStatus(createFailedStatus(ctxCheck.reason!, ctxCheck.code, false));
        return;
      }

      if ((action === 'md_approve_pay' || action === 'settle' || action === 'reject') && isFinanceOutflowType(entry.type) && !isMd) {
        const lockReason =
          'MD approval lock active: Only the Managing Director (MD) can approve and deduct payments from Bank, Cash, or Petty Cash accounts.';
        setActionStatus(createFailedStatus(lockReason, 'MD_APPROVAL_LOCKED', false));
        logCommandFlow({
          companyId: entry.companyId,
          module: 'Finance & Accounts',
          command: `Attempt Deduct ${entry.entryNumber} (${entry.accountName || 'Account'})`,
          referenceNo: entry.entryNumber,
          initiatedBy: `${data.viewer.nameEn} (${data.viewer.role})`,
          routedTo: 'Managing Director (MD Approval Lock)',
          approvedBy: 'MD Lock Guard',
          actionTaken: 'Blocked · MD Lock',
          nextUser: 'Ruhul Amin Shoayeb (MD)',
          status: 'Failed',
          reason: lockReason,
        });
        return;
      }

      setActionStatus(
        createProgressStatus(
          45,
          action === 'md_approve_pay'
            ? `Verifying balance & deducting ${entry.entryNumber} from ${entry.accountName || 'account'}...`
            : `Updating ${entry.entryNumber}...`
        )
      );

      try {
        const res = await storageService.saveFinanceEntry({
          id: entry.id,
          companyId: entry.companyId,
          action,
          rejectionReason:
            action === 'reject' ? `Payment declined by ${data.viewer.nameEn} (MD).` : undefined,
        });
        onUpdated(res.bootstrap);
        const message =
          action === 'md_approve_pay'
            ? `Approved & paid ${entry.entryNumber} — deducted from ${res.entry.accountName || 'account'}.`
            : action === 'settle' && isFinanceIncomeType(entry.type)
            ? `Received ${entry.entryNumber} — added to ${res.entry.accountName || 'account'}.`
            : action === 'reject'
            ? `${entry.entryNumber} rejected by MD — account balance untouched.`
            : `${entry.entryNumber} updated to ${res.entry.status}.`;

        setActionStatus(createDoneStatus(message));
        logCommandFlow({
          companyId: entry.companyId,
          module: 'Finance & Accounts',
          command: `${action.toUpperCase()} ${entry.entryNumber}: ${entry.counterpartyName}`,
          referenceNo: entry.entryNumber,
          initiatedBy: `${data.viewer.nameEn} (${data.viewer.role})`,
          routedTo: entry.accountName || deriveFinanceCostCenter(entry),
          approvedBy: `${data.viewer.nameEn} (${data.viewer.role})`,
          actionTaken: action === 'md_approve_pay' ? 'MD Approved & Paid' : `Marked ${res.entry.status}`,
          nextUser: action === 'void' || action === 'reject' ? 'Closed (No Balance Impact)' : 'Account Balance Updated',
          status: action === 'void' || action === 'reject' ? 'Rejected' : 'Approved',
          progressPct: 100,
          reason: message,
        });
      } catch (err) {
        const mapped = mapErrorToActionReason(err, 'Payment action failed.');
        setActionStatus(createFailedStatus(mapped.reason, mapped.code, mapped.retryable));
        logCommandFlow({
          companyId: entry.companyId,
          module: 'Finance & Accounts',
          command: `${action.toUpperCase()} ${entry.entryNumber}`,
          referenceNo: entry.entryNumber,
          initiatedBy: `${data.viewer.nameEn} (${data.viewer.role})`,
          routedTo: entry.accountName || 'Accounts',
          approvedBy: 'System',
          actionTaken: 'Failed',
          nextUser: `Returned to ${data.viewer.nameEn}`,
          status: 'Failed',
          reason: mapped.reason,
        });
      }
    };
    setLastRetryAction(() => exec);
    await exec();
  }

  async function handleSaveInterCompany(e: React.FormEvent) {
    e.preventDefault();
    const exec = async () => {
      setActionStatus(createProgressStatus(45, 'Recording inter-company elimination...'));
      try {
        const res = await storageService.saveInterCompanyTransaction(interCoDraft);
        onUpdated(res.bootstrap);
        setShowInterCoModal(false);
        setActionStatus(createDoneStatus(`Elimination ${res.transaction.referenceNumber} recorded.`));
        logCommandFlow({
          companyId: interCoDraft.fromCompanyId,
          module: 'Finance & Accounts',
          command: `Inter-Company Elimination (${interCoDraft.fromCompanyId} -> ${interCoDraft.toCompanyId})`,
          referenceNo: res.transaction.referenceNumber,
          initiatedBy: `${data.viewer.nameEn} (${data.viewer.role})`,
          routedTo: 'Consolidated Group Elimination Ledger',
          approvedBy: `${data.viewer.nameEn} (${data.viewer.role})`,
          actionTaken: 'Elimination Recorded',
          nextUser: 'Group Consolidation Schedule',
          status: 'Approved',
          progressPct: 100,
          reason: interCoDraft.description,
        });
      } catch (err) {
        const mapped = mapErrorToActionReason(err, 'Could not record inter-company elimination.');
        setActionStatus(createFailedStatus(mapped.reason, mapped.code, mapped.retryable));
      }
    };
    setLastRetryAction(() => exec);
    await exec();
  }

  function exportCsv() {
    const headers = [
      'EntryNo',
      'Company',
      'FlowType',
      'Category',
      'Party',
      'Account',
      'Reference',
      'AmountBDT',
      'VatBDT',
      'ApprovalStatus',
      'Status',
      'DueDate',
    ];
    const rows = filteredEntries.map((f) => [
      f.entryNumber,
      f.companyId,
      f.type,
      `"${String(f.category || '').replace(/"/g, '""')}"`,
      `"${f.counterpartyName.replace(/"/g, '""')}"`,
      `"${String(f.accountName || '').replace(/"/g, '""')}"`,
      `"${f.referenceNo.replace(/"/g, '""')}"`,
      String(f.amountBdt),
      String(f.vatBdt),
      f.approvalStatus || 'not_required',
      f.status,
      f.dueDate,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `minmax-finance-ledger-${data.consolidatedMode ? 'consolidated' : data.activeCompanyId}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function exportSalarySheetCsv() {
    if (!canExportSalaryCsv) {
      setActionStatus(
        createFailedStatus(
          'Salary sheet export is restricted to MD, Internal Audit, authorized External Auditors, or Accounts/HR Department Heads.',
          'RBAC_FORBIDDEN',
          false
        )
      );
      return;
    }

    try {
      const companyRecord = data.companies.find((c) => c.id === data.activeCompanyId);
      const res = buildMonthlySalarySheetCsv({
        month: salaryMonth,
        employees: data.employees || [],
        departments: data.departments || [],
        attendanceRecords: data.attendanceRecords || [],
        companyLabel: data.consolidatedMode
          ? 'MinMax Group (Consolidated)'
          : companyRecord?.nameEn || data.activeCompanyId,
      });

      const blob = new Blob([res.csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = res.filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      const skippedNote =
        res.skippedRedactedCount > 0
          ? ` (${res.skippedRedactedCount} restricted record(s) omitted)`
          : '';
      const msg = isBn
        ? `${res.month} মাসের বেতন শীট ডাউনলোড হয়েছে: ${res.filename} (${res.rowCount} জন · মোট ৳${res.totalGrossSalaryBdt.toLocaleString('en-US')})${skippedNote}`
        : `Exported ${res.filename} (${res.rowCount} authorized employee${res.rowCount === 1 ? '' : 's'} · Total BDT ${res.totalGrossSalaryBdt.toLocaleString('en-US')})${skippedNote}.`;
      setActionStatus(createDoneStatus(msg));

      logCommandFlow({
        companyId: data.activeCompanyId,
        module: 'Finance & Accounts',
        command: `Export Monthly Salary Sheet CSV (${res.month})`,
        initiatedBy: `${data.viewer.nameEn} (${data.viewer.role})`,
        routedTo: 'Payroll CSV Download',
        approvedBy: `${data.viewer.nameEn} (${data.viewer.role})`,
        actionTaken: 'Salary Sheet Exported',
        nextUser: 'Accounts & Payroll',
        status: 'Approved',
        progressPct: 100,
        reason: msg,
      });
    } catch (err) {
      const mapped = mapErrorToActionReason(err, 'Could not export monthly salary sheet CSV.');
      setActionStatus(createFailedStatus(mapped.reason, mapped.code, false));
    }
  }

  function exportPdf() {
    if (!dateFilterResult.ok) {
      setActionStatus(
        createFailedStatus(
          dateFilterResult.error || 'Invalid date range selected.',
          'VALIDATION_ERROR',
          false
        )
      );
      return;
    }

    setActionStatus(createProgressStatus(35, 'Generating Finance PDF report...'));
    try {
      const companyRecord = data.companies.find((c) => c.id === data.activeCompanyId);
      const res = generateAndDownloadFinanceLedgerPdf({
        entries: filteredEntries,
        interCompanyTxs,
        consolidatedMode: data.consolidatedMode,
        activeCompanyId: data.activeCompanyId,
        companyName: companyRecord?.nameEn || data.activeCompanyId,
        companies: data.companies,
        currency,
        exchangeRates: data.exchangeRates,
        dateFrom,
        dateTo,
        groupBy: pdfGroupBy,
      });
      setActionStatus(
        createDoneStatus(
          `Downloaded ${res.fileName} (${res.entryCount} rows · ${res.groupCount} group${res.groupCount > 1 ? 's' : ''} · ${res.dateRangeLabel} · ${res.pageCount} page${res.pageCount > 1 ? 's' : ''}).`
        )
      );
    } catch (err) {
      const mapped = mapErrorToActionReason(err, 'Could not export Finance PDF.');
      setActionStatus(createFailedStatus(mapped.reason, mapped.code, false));
    }
  }

  const isDark = theme === 'dark';

  const modalAccounts = useMemo(() => {
    const targetComp = editingEntry?.companyId ?? data.activeCompanyId;
    return accounts.filter((a) => a.companyId === targetComp && (a.active || a.id === editingEntry?.accountId));
  }, [accounts, editingEntry, data.activeCompanyId]);

  const activeCategoryOptions: readonly string[] =
    flowDirection === 'in' ? RACK_INCOME_CATEGORIES : RACK_EXPENSE_CATEGORIES;

  function formatFriendlyType(item: FinanceEntry): string {
    if (item.type === 'collection') return isBn ? 'টাকা জমা (আয়)' : 'Money Received';
    if (item.type === 'invoice_ar') return isBn ? 'কাস্টমার বিল (পাওনা)' : 'Customer Bill';
    if (item.type === 'expense') return isBn ? 'খরচ / পেমেন্ট' : 'Direct Expense';
    if (item.type === 'bill_ap') return isBn ? 'সাপ্লায়ার বিল (দেনা)' : 'Supplier Bill';
    return 'Adjustment';
  }

  function formatFriendlyStatus(item: FinanceEntry): { text: string; cls: string; sub?: string } {
    if (item.status === 'void') {
      if (item.approvalStatus === 'rejected') {
        return {
          text: isBn ? 'MD দ্বারা প্রত্যাখ্যাত' : 'Rejected by MD',
          cls: 'px-2 py-0.5 rounded-md border border-rose-500/35 bg-rose-500/10 text-rose-600 dark:text-rose-400 font-semibold mm-approval-badge-hover mm-approval-badge-rose',
          sub: item.mdApprovalLockReason || undefined,
        };
      }
      return {
        text: isBn ? 'বাতিল (Void)' : 'Cancelled',
        cls: 'px-2 py-0.5 rounded-md border border-rose-500/25 bg-rose-500/5 text-rose-600 dark:text-rose-400 line-through mm-approval-badge-hover mm-approval-badge-rose',
      };
    }
    if (item.status === 'draft') {
      return {
        text: isBn ? 'খসড়া (Draft)' : 'Draft',
        cls: 'px-2 py-0.5 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-slate-600 dark:text-slate-400 mm-approval-badge-hover mm-approval-badge-slate',
      };
    }
    if (isFinanceIncomeType(item.type)) {
      if (item.status === 'settled') {
        return {
          text: isBn ? 'জমা সম্পন্ন' : 'Received · Balance Added',
          cls: 'px-2 py-0.5 rounded-md border border-emerald-500/35 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-semibold mm-approval-badge-hover mm-approval-badge-emerald',
        };
      }
      return {
        text: isBn ? 'বাকি (পাওনা)' : 'Unpaid Customer Bill',
        cls: 'px-2 py-0.5 rounded-md border border-amber-500/35 bg-amber-500/10 text-amber-600 dark:text-amber-400 font-semibold mm-approval-badge-hover mm-approval-badge-amber',
      };
    }
    if (isFinanceEntryPendingMdApproval(item)) {
      return {
        text: isBn ? 'MD অনুমোদন বাকি · লকড' : 'Pending MD Approval · Locked',
        cls: 'px-2 py-0.5 rounded-md border border-amber-500/45 bg-amber-500/12 text-amber-700 dark:text-amber-300 font-semibold mm-pending-badge-pulse mm-approval-badge-hover mm-approval-badge-amber',
        sub: item.mdApprovalLockReason || 'Waiting MD approval before deducting balance',
      };
    }
    if (item.status === 'settled') {
      return {
        text: isBn ? 'MD অনুমোদিত · পরিশোধিত' : 'MD Approved · Paid',
        cls: 'px-2 py-0.5 rounded-md border border-emerald-500/35 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-semibold mm-approval-badge-hover mm-approval-badge-emerald',
        sub: item.approvedByName ? `Approved by ${item.approvedByName}` : undefined,
      };
    }
    return {
      text: item.status,
      cls: 'px-2 py-0.5 rounded-md border border-[var(--border-subtle)] text-[var(--text-secondary)] mm-approval-badge-hover mm-approval-badge-slate',
    };
  }

  return (
    <div data-testid="finance-module-view" className="space-y-6">
      {/* Header */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-display font-bold tracking-tight text-[var(--text-primary)] flex items-center gap-2">
            <Wallet className="w-5 h-5 text-[var(--brand-interactive)]" aria-hidden="true" />
            <span>{isBn ? 'অর্থ ও হিসাব (ফ্যাক্টরি ও অফিস)' : 'Finance & Accounts'}</span>
          </h1>
          <p className="text-xs text-[var(--text-secondary)] mt-1">
            {isBn
              ? 'ব্যাংক, ক্যাশ ও পেটি ক্যাশ ব্যালেন্স পরিচালনা করুন — টাকা জমা ও MD অনুমোদন সাপেক্ষে খরচ/পেমেন্ট সহজভাবে ট্র্যাক করুন।'
              : 'Simple rack-factory accounts & cashflow: track Bank, Cash & Petty Cash balances, receive sales/advances into accounts, and pay expenses with MD approval lock.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {data.roleCapabilities.canViewConsolidatedGroup && onToggleConsolidated && (
            <button
              type="button"
              onClick={() => onToggleConsolidated(!data.consolidatedMode)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border whitespace-nowrap shrink-0 ${
                data.consolidatedMode
                  ? 'border-[var(--brand-primary)] bg-[var(--brand-tint)] text-[var(--brand-interactive)] font-semibold'
                  : 'border-[var(--border-subtle)] bg-[var(--surface-card)]'
              }`}
            >
              <Building2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{data.consolidatedMode ? 'Consolidated Group: ON' : 'Consolidated View'}</span>
            </button>
          )}

          {canExportSalaryCsv && (
            <div className="inline-flex items-center gap-1.5 rounded-md border border-emerald-500/35 bg-emerald-500/5 px-1.5 py-1 shrink-0">
              <input
                type="month"
                aria-label={isBn ? 'বেতন শীটের মাস নির্বাচন করুন' : 'Select salary sheet month'}
                data-testid="salary-sheet-month-input"
                value={salaryMonth}
                onChange={(e) => setSalaryMonth(e.target.value)}
                className="bg-transparent text-[11px] font-mono text-[var(--text-primary)] px-1 py-0.5 focus:outline-none"
              />
              <button
                type="button"
                data-testid="export-salary-csv-btn"
                onClick={exportSalarySheetCsv}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-semibold rounded bg-emerald-600 hover:bg-emerald-500 text-white whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isBn ? 'বেতন CSV' : 'Export Salary CSV'}</span>
              </button>
            </div>
          )}

          {data.roleCapabilities.canExportData && (
            <>
              <button
                type="button"
                onClick={exportCsv}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-[var(--border-subtle)] bg-[var(--surface-card)] hover:bg-[var(--surface-elevated)] whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Export CSV</span>
              </button>
              <button
                type="button"
                data-testid="finance-export-pdf-btn"
                onClick={exportPdf}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-[var(--border-subtle)] bg-[var(--surface-card)] hover:bg-[var(--surface-elevated)] whitespace-nowrap shrink-0"
              >
                <FileText className="w-3.5 h-3.5 text-[var(--brand-interactive)]" aria-hidden="true" />
                <span>Export PDF</span>
              </button>
            </>
          )}

          {canEditFinance && (
            <>
              <button
                type="button"
                data-testid="finance-add-account-btn"
                onClick={openCreateAccountModal}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md border border-[var(--border-subtle)] bg-[var(--surface-card)] hover:bg-[var(--surface-elevated)] whitespace-nowrap shrink-0"
              >
                <Landmark className="w-3.5 h-3.5 text-[var(--brand-interactive)]" aria-hidden="true" />
                <span>{isBn ? 'অ্যাকাউন্ট যোগ করুন' : 'Add Account'}</span>
              </button>
              <button
                type="button"
                data-testid="finance-pay-money-btn"
                onClick={openPayMoneyModal}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md border border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300 hover:bg-amber-500/20 whitespace-nowrap shrink-0"
              >
                <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Pay Money From</span>
              </button>
              <button
                type="button"
                data-testid="finance-transfer-money-btn"
                onClick={openTransferModal}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md border border-[var(--brand-primary)]/40 bg-[var(--brand-primary)]/10 text-[var(--brand-interactive)] hover:bg-[var(--brand-primary)]/20 whitespace-nowrap shrink-0"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Transfer Money</span>
              </button>
              <button
                type="button"
                data-testid="finance-receive-money-btn"
                onClick={openReceiveMoneyModal}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md text-white whitespace-nowrap shrink-0"
                style={{ backgroundColor: 'var(--brand-primary)' }}
              >
                <ArrowDownLeft className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Receive Money Into</span>
              </button>
            </>
          )}
        </div>
      </div>

      <ActionStatusNotice
        status={actionStatus}
        onRetry={lastRetryAction ? () => void lastRetryAction() : undefined}
        onDismiss={() => setActionStatus(createIdleStatus())}
      />

      {(() => {
        const procPos = data.purchaseOrders || [];
        const procInvoices = data.vendorInvoices || [];
        const committedPoBdt = procPos
          .filter((p) => !['rejected', 'cancelled'].includes(p.status))
          .reduce((s, p) => s + (p.grandTotalBdt || 0), 0);
        const totalInvoicedBdt = procInvoices.reduce((s, i) => s + (i.invoiceAmountBdt || 0), 0);
        const totalPaidBdt = procInvoices.reduce((s, i) => s + (i.paidAmountBdt || 0), 0);
        const payableBdt = Math.max(0, totalInvoicedBdt - totalPaidBdt);
        if (procPos.length === 0 && procInvoices.length === 0) return null;
        return (
          <div
            data-testid="finance-procurement-sync-banner"
            className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-4 py-2.5 text-xs"
          >
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--brand-interactive)]">
                <ShoppingCart className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{isBn ? 'প্রকিউরমেন্ট ও ভেন্ডর বিল সিঙ্ক' : 'Procurement & Vendor Payables Sync'}</span>
              </span>
              <span className="font-mono text-[11px] text-[var(--text-secondary)]">
                Committed POs: <strong className="text-[var(--text-primary)]">{formatMoney(committedPoBdt, currency)}</strong>
              </span>
              <span className="font-mono text-[11px] text-[var(--text-secondary)]">
                Outstanding AP: <strong className="text-rose-600 dark:text-rose-400">{formatMoney(payableBdt, currency)}</strong>
              </span>
              <span className="text-[11px] text-[var(--text-secondary)] hidden md:inline">
                {isBn ? '(ভেন্ডর বিল পেমেন্ট করলে স্বয়ংক্রিয়ভাবে লেজারে যুক্ত হয়)' : '(Paid vendor invoices auto-post into this ledger)'}
              </span>
            </div>
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate('procurement')}
                className="text-xs font-semibold text-[var(--brand-interactive)] hover:underline cursor-pointer shrink-0"
              >
                {isBn ? 'প্রকিউরমেন্ট খুলুন →' : 'Open Procurement →'}
              </button>
            )}
          </div>
        );
      })()}

      {/* Live Balance Summary Cards (Bank, Cash, Petty Cash + Pending MD Approval) */}
      <div
        data-testid="finance-account-summary-cards"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
      >
        <div className="p-4 rounded-lg transition-all duration-300 ease-out hover:shadow-2xl hover:-translate-y-1.5 border border-[var(--border-subtle)] hover:border-[var(--brand-primary)] bg-[var(--surface-card)]">
          <div className="text-xs text-[var(--text-secondary)]">
            Bank Account Balance
          </div>
          <div
            data-testid="balance-card-bank"
            className="mt-1 text-lg sm:text-xl font-mono font-bold tabular-nums text-[var(--brand-interactive)]"
          >
            <AnimatedMoneyCounter
              amountBdt={accountBalances.bankBalanceBdt}
              currency={currency}
              exchangeRates={data.exchangeRates}
            />
          </div>
          <div className="mt-1 text-[11px] text-[var(--text-secondary)] font-mono tabular-nums">
            {accounts.filter((a) => a.type === 'bank' && a.active).length} active bank account(s)
          </div>
        </div>

        <div className="p-4 rounded-lg transition-all duration-300 ease-out hover:shadow-2xl hover:-translate-y-1.5 border border-[var(--border-subtle)] hover:border-[var(--brand-primary)] bg-[var(--surface-card)]">
          <div className="text-xs text-[var(--text-secondary)]">
            Cash Account Balance
          </div>
          <div
            data-testid="balance-card-cash"
            className="mt-1 text-lg sm:text-xl font-mono font-bold tabular-nums text-emerald-600 dark:text-emerald-400"
          >
            <AnimatedMoneyCounter
              amountBdt={accountBalances.cashBalanceBdt}
              currency={currency}
              exchangeRates={data.exchangeRates}
            />
          </div>
          <div className="mt-1 text-[11px] text-[var(--text-secondary)] font-mono tabular-nums">
            {accounts.filter((a) => a.type === 'cash' && a.active).length} active cash account(s)
          </div>
        </div>

        <div className="p-4 rounded-lg transition-all duration-300 ease-out hover:shadow-2xl hover:-translate-y-1.5 border border-[var(--border-subtle)] hover:border-[var(--brand-primary)] bg-[var(--surface-card)]">
          <div className="text-xs text-[var(--text-secondary)]">
            Petty Cash Balance
          </div>
          <div
            data-testid="balance-card-petty"
            className="mt-1 text-lg sm:text-xl font-mono font-bold tabular-nums text-[var(--text-primary)]"
          >
            <AnimatedMoneyCounter
              amountBdt={accountBalances.pettyCashBalanceBdt}
              currency={currency}
              exchangeRates={data.exchangeRates}
            />
          </div>
          <div className="mt-1 text-[11px] text-[var(--text-secondary)] font-mono tabular-nums">
            {accounts.filter((a) => a.type === 'petty_cash' && a.active).length} active petty cash box(es)
          </div>
        </div>

        <div className="p-4 rounded-lg transition-all duration-300 ease-out hover:shadow-2xl hover:-translate-y-1.5 border border-[var(--border-subtle)] hover:border-[var(--brand-primary)] bg-[var(--surface-card)]">
          <div className="text-xs text-[var(--text-secondary)]">
            Pending MD Approval (Locked)
          </div>
          <div
            data-testid="balance-card-pending-md"
            className="mt-1 text-lg sm:text-xl font-mono font-bold tabular-nums text-amber-600 dark:text-amber-400"
          >
            <AnimatedMoneyCounter
              amountBdt={accountBalances.pendingMdApprovalOutflowBdt}
              currency={currency}
              exchangeRates={data.exchangeRates}
            />
          </div>
          <div className="mt-1 text-[11px] text-[var(--text-secondary)] font-mono tabular-nums">
            {accountBalances.pendingMdApprovalCount} payment(s) locked · To collect:{' '}
            {formatMoney(accountBalances.pendingCustomerCollectionsBdt, currency, data.exchangeRates)}
          </div>
        </div>
      </div>

      {/* Accounts & Balances Management Section */}
      <section
        data-testid="finance-accounts-section"
        className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] overflow-hidden"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-[var(--border-subtle)]">
          <div>
            <h2 className="text-sm font-display font-bold">
              {isBn ? 'অ্যাকাউন্ট ও ব্যালেন্স তালিকা' : 'Accounts & Balances'}
            </h2>
            <p className="text-[11px] text-[var(--text-secondary)]">
              {isBn
                ? 'মোট তরল ব্যালেন্স: টাকা জমা হলে বাড়ে এবং শুধুমাত্র MD অনুমোদিত খরচ/পেমেন্টে কমে।'
                : `Total Available Across Accounts: ${formatMoney(accountBalances.totalLiquidBalanceBdt, currency, data.exchangeRates)} · Balances update automatically on received income and MD-approved payments.`}
            </p>
          </div>
          {canEditFinance && (
            <button
              type="button"
              onClick={openCreateAccountModal}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded border border-[var(--border-subtle)] hover:bg-[var(--surface-elevated)] whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{isBn ? 'নতুন অ্যাকাউন্ট' : 'Add Account'}</span>
            </button>
          )}
        </div>

        <div className="overflow-x-auto">
          <table data-testid="finance-accounts-table" className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-secondary)]">
                <th className="py-2.5 px-3 font-semibold">Account Name</th>
                <th className="py-2.5 px-3 font-semibold whitespace-nowrap">Type</th>
                <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">Opening</th>
                <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">In (+)</th>
                <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">Paid (-)</th>
                <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">MD Locked</th>
                <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">Balance</th>
                <th className="py-2.5 px-3 font-semibold whitespace-nowrap">Status</th>
                <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {accountBalances.accounts.map((row) => (
                <tr key={row.account.id} className="hover:bg-[var(--surface-elevated)]/50">
                  <td className="py-2.5 px-3 max-w-[230px]">
                    <div className="font-semibold text-[var(--text-primary)] truncate" title={row.account.name}>
                      {row.account.name}
                    </div>
                    {row.account.notes && (
                      <div className="text-[11px] text-[var(--text-secondary)] truncate" title={row.account.notes}>
                        {row.account.notes}
                      </div>
                    )}
                  </td>
                  <td className="py-2.5 px-3 whitespace-nowrap text-[var(--text-secondary)]">
                    {isBn
                      ? FINANCE_ACCOUNT_TYPE_LABELS_BN[row.account.type]
                      : FINANCE_ACCOUNT_TYPE_LABELS[row.account.type]}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                    {formatMoney(row.openingBalanceBdt, currency, data.exchangeRates)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-emerald-600 dark:text-emerald-400 whitespace-nowrap">
                    +{formatMoney(row.totalInflowBdt, currency, data.exchangeRates)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-rose-600 dark:text-rose-400 whitespace-nowrap">
                    -{formatMoney(row.totalOutflowBdt, currency, data.exchangeRates)}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-amber-600 dark:text-amber-400 whitespace-nowrap">
                    {row.pendingOutflowBdt > 0
                      ? formatMoney(row.pendingOutflowBdt, currency, data.exchangeRates)
                      : '—'}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono font-bold tabular-nums whitespace-nowrap text-[var(--text-primary)]">
                    {formatMoney(row.currentBalanceBdt, currency, data.exchangeRates)}
                  </td>
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    <span
                      className={
                        row.account.active
                          ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                          : 'text-[var(--text-secondary)]'
                      }
                    >
                      {row.account.active ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-right whitespace-nowrap space-x-2">
                    {canEditFinance && (
                      <>
                        <button
                          type="button"
                          aria-label={`Edit ${row.account.name}`}
                          onClick={() => openEditAccountModal(row.account)}
                          className="text-[var(--brand-interactive)] hover:underline font-medium"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          aria-label={`${row.account.active ? 'Disable' : 'Enable'} ${row.account.name}`}
                          onClick={() => void handleToggleAccount(row.account)}
                          className={
                            row.account.active
                              ? 'text-amber-600 dark:text-amber-400 hover:underline'
                              : 'text-emerald-600 dark:text-emerald-400 hover:underline'
                          }
                        >
                          {row.account.active ? 'Disable' : 'Enable'}
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
              {accountBalances.accounts.length === 0 && (
                <tr>
                  <td colSpan={9} className="py-8 text-center text-[var(--text-secondary)]">
                    No bank, cash, or petty cash accounts configured yet. Click &ldquo;Add Account&rdquo; to begin.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Concern Breakdown Chart (Preserved) */}
      <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-display font-bold">
              Concern-Wise Money In vs. Money Out (BDT Millions)
            </h2>
            <p className="text-xs text-[var(--text-secondary)]">
              Toggle &ldquo;Consolidated View&rdquo; to inspect all 4 MinMax Family concerns together with inter-company eliminations.
            </p>
          </div>
          {canEditFinance && data.roleCapabilities.canViewConsolidatedGroup && (
            <button
              type="button"
              onClick={() => setShowInterCoModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded border border-[var(--border-subtle)] hover:bg-[var(--surface-elevated)] whitespace-nowrap shrink-0"
            >
              <ArrowLeftRight className="w-3.5 h-3.5 text-[var(--brand-interactive)]" aria-hidden="true" />
              <span>Record Group Elimination</span>
            </button>
          )}
        </div>

        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height={224}>
            <BarChart data={breakdownData} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={isDark ? '#27272a' : '#e2e8f0'} />
              <XAxis dataKey="name" tick={{ fontSize: 11, fill: isDark ? '#a1a1aa' : '#475569' }} />
              <YAxis tick={{ fontSize: 11, fill: isDark ? '#a1a1aa' : '#475569' }} />
              <Tooltip
                contentStyle={{
                  backgroundColor: isDark ? '#18181b' : '#ffffff',
                  borderColor: isDark ? '#27272a' : '#e2e8f0',
                  fontSize: '12px',
                }}
              />
              <Legend wrapperStyle={{ fontSize: '12px' }} />
              <Bar dataKey="RevenueM" name="Money In / Billed (M BDT)" fill="#375F9C" radius={[3, 3, 0, 0]} />
              <Bar dataKey="OutflowM" name="Expenses & Bills (M BDT)" fill="#F97316" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Tabs & Filters */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5 text-xs">
          {(
            [
              { id: 'all', label: `All Activity (${entries.length})` },
              { id: 'money_in', label: isBn ? 'টাকা জমা (আয়)' : 'Money In (Income)' },
              { id: 'money_out', label: isBn ? 'খরচ ও পেমেন্ট' : 'Money Out (Expenses)' },
              { id: 'customer_bills', label: isBn ? 'কাস্টমার বিল' : 'Customer Bills' },
              {
                id: 'pending_md',
                label: isBn
                  ? `MD অনুমোদন বাকি (${accountBalances.pendingMdApprovalCount})`
                  : `Pending MD Approval (${accountBalances.pendingMdApprovalCount})`,
              },
              { id: 'intercompany', label: `Group Eliminations (${interCompanyTxs.length})` },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              data-testid={`finance-tab-${item.id}`}
              onClick={() => setTab(item.id)}
              className={`px-3 py-1.5 rounded border whitespace-nowrap shrink-0 ${
                tab === item.id
                  ? 'border-[var(--brand-primary)] bg-[var(--brand-primary)] text-white font-semibold'
                  : 'border-[var(--border-subtle)] bg-[var(--surface-card)] hover:bg-[var(--surface-elevated)]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {tab !== 'intercompany' && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-2.5" aria-hidden="true" />
              <input
                type="text"
                aria-label="Search finance activity"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search party, account, ref..."
                className="pl-8 pr-3 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-card)]"
              />
            </div>
            <select
              aria-label="Filter transaction status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | FinanceEntryStatus)}
              className="px-2.5 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-card)]"
            >
              <option value="all">All Statuses</option>
              <option value="posted">Open / Pending Approval</option>
              <option value="settled">Received / Paid</option>
              <option value="draft">Draft</option>
              <option value="void">Cancelled / Rejected</option>
            </select>
          </div>
        )}
      </div>

      {/* Custom PDF Export Date Range & Cost-Center Grouping Controls */}
      {tab !== 'intercompany' && (
        <div
          data-testid="finance-pdf-filter-bar"
          className="flex flex-wrap items-end justify-between gap-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] px-4 py-3 text-xs"
        >
          <div className="flex flex-wrap items-end gap-3">
            <label className="space-y-1">
              <span className="block text-[11px] text-[var(--text-secondary)] font-medium">From Date</span>
              <input
                type="date"
                data-testid="finance-pdf-date-from"
                aria-label="Finance PDF From Date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="px-2.5 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="block text-[11px] text-[var(--text-secondary)] font-medium">To Date</span>
              <input
                type="date"
                data-testid="finance-pdf-date-to"
                aria-label="Finance PDF To Date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="px-2.5 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="block text-[11px] text-[var(--text-secondary)] font-medium">PDF Grouping</span>
              <select
                data-testid="finance-pdf-group-by"
                aria-label="PDF Cost-Center Grouping"
                value={pdfGroupBy}
                onChange={(e) => setPdfGroupBy(e.target.value as FinanceCostCenterGroupBy)}
                className="px-2.5 py-1.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
              >
                <option value="cost_center">Group by Cost Center (CC-100..400)</option>
                <option value="company">Group by Entity / Concern</option>
                <option value="none">None (Chronological)</option>
              </select>
            </label>
            {(dateFrom || dateTo) && (
              <button
                type="button"
                onClick={() => {
                  setDateFrom('');
                  setDateTo('');
                }}
                className="px-2.5 py-1.5 rounded border border-[var(--border-subtle)] hover:bg-[var(--surface-elevated)] text-[11px] whitespace-nowrap shrink-0"
              >
                Clear Dates
              </button>
            )}
          </div>

          <div className="text-[11px] text-[var(--text-secondary)] font-mono tabular-nums">
            {dateFilterResult.ok ? (
              <span>
                PDF Scope: {filteredEntries.length} rows ·{' '}
                {pdfGroupBy === 'cost_center'
                  ? 'Grouped by Cost Center'
                  : pdfGroupBy === 'company'
                  ? 'Grouped by Entity'
                  : 'Ungrouped'}
              </span>
            ) : (
              <span className="text-rose-600 dark:text-rose-400 font-semibold">
                {dateFilterResult.error}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Activity Table OR Inter-Company Table */}
      {tab === 'intercompany' ? (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] overflow-hidden">
          {!data.consolidatedMode ? (
            <div className="p-8 text-center text-xs text-[var(--text-secondary)] space-y-3">
              <div>
                Group inter-company elimination records appear when <strong>Consolidated View</strong> is active (MD / Director / Internal Audit / IT Admin).
              </div>
              {data.roleCapabilities.canViewConsolidatedGroup && onToggleConsolidated && (
                <button
                  type="button"
                  onClick={() => onToggleConsolidated(true)}
                  className="px-3.5 py-2 rounded text-white font-semibold"
                  style={{ backgroundColor: 'var(--brand-primary)' }}
                >
                  Enable Consolidated Group View
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-secondary)]">
                    <th className="py-2.5 px-4 font-semibold">Ref #</th>
                    <th className="py-2.5 px-4 font-semibold">Date</th>
                    <th className="py-2.5 px-4 font-semibold">From Entity</th>
                    <th className="py-2.5 px-4 font-semibold">To Entity</th>
                    <th className="py-2.5 px-4 font-semibold">Description</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Eliminated Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {interCompanyTxs.map((tx) => (
                    <tr key={tx.id}>
                      <td className="py-2.5 px-4 font-mono font-semibold text-[var(--brand-interactive)]">
                        {tx.referenceNumber}
                      </td>
                      <td className="py-2.5 px-4 font-mono">{formatDateDDMMYYYY(tx.transactionDate)}</td>
                      <td className="py-2.5 px-4">{companyNameMap.get(tx.fromCompanyId) || tx.fromCompanyId}</td>
                      <td className="py-2.5 px-4">{companyNameMap.get(tx.toCompanyId) || tx.toCompanyId}</td>
                      <td className="py-2.5 px-4">{tx.description}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                        -{formatMoney(tx.amountBdt, currency, data.exchangeRates)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] overflow-hidden">
          <div className="overflow-x-auto">
            <table data-testid="finance-transactions-table" className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-[var(--text-secondary)]">
                  <th className="py-2.5 px-3 font-semibold whitespace-nowrap">Ref # &amp; Date</th>
                  <th className="py-2.5 px-3 font-semibold">Purpose</th>
                  <th className="py-2.5 px-3 font-semibold">Party</th>
                  <th className="py-2.5 px-3 font-semibold">Account</th>
                  <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">Amount</th>
                  <th className="py-2.5 px-3 font-semibold">Status</th>
                  <th className="py-2.5 px-3 font-semibold text-right whitespace-nowrap">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {filteredEntries.map((item) => {
                  const isIncome = isFinanceIncomeType(item.type);
                  const isOutflow = isFinanceOutflowType(item.type);
                  const pendingMd = isFinanceEntryPendingMdApproval(item);
                  const friendlyStatus = formatFriendlyStatus(item);
                  const accountLabel =
                    item.accountName ||
                    accountBalanceMap.get(item.accountId || '')?.account.name ||
                    'Unassigned Account';

                  return (
                    <tr key={item.id} className="hover:bg-[var(--surface-elevated)]/50 align-top">
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div className="font-mono font-semibold text-[var(--brand-interactive)]">
                          {item.entryNumber}
                        </div>
                        <div className="font-mono text-[11px] text-[var(--text-secondary)]">
                          {formatDateDDMMYYYY(item.dueDate)}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 max-w-[165px]">
                        <div className="font-semibold text-[var(--text-primary)] truncate" title={`${formatFriendlyType(item)} · ${item.category}`}>
                          {formatFriendlyType(item)} · {item.category}
                        </div>
                        <div className="text-[11px] text-[var(--text-secondary)] truncate" title={`${item.referenceNo} · ${item.description}`}>
                          {item.referenceNo} · {item.description}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 font-medium max-w-[135px] truncate" title={item.counterpartyName}>
                        {item.counterpartyName}
                      </td>
                      <td className="py-2.5 px-3 max-w-[155px]">
                        <div className="font-medium text-[var(--text-primary)] truncate" title={accountLabel}>
                          {isIncome ? 'Into: ' : 'From: '}
                          {accountLabel}
                        </div>
                        {item.accountType && (
                          <div className="text-[11px] text-[var(--text-secondary)]">
                            {FINANCE_ACCOUNT_TYPE_LABELS[item.accountType]}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                        <div
                          className={
                            item.status === 'void'
                              ? 'line-through text-[var(--text-secondary)]'
                              : isIncome
                              ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                              : 'text-[var(--text-primary)] font-semibold'
                          }
                        >
                          {isIncome ? '+' : '-'}
                          {formatMoney(item.amountBdt, currency, data.exchangeRates)}
                        </div>
                        {item.vatBdt > 0 && (
                          <div className="text-[10px] text-[var(--text-secondary)]">
                            VAT: {formatMoney(item.vatBdt, currency, data.exchangeRates)}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 max-w-[165px]">
                        <div className={friendlyStatus.cls}>{friendlyStatus.text}</div>
                        {friendlyStatus.sub && (
                          <div className="text-[11px] text-[var(--text-secondary)] mt-0.5 truncate" title={friendlyStatus.sub}>
                            {friendlyStatus.sub}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <div className="flex flex-wrap justify-end items-center gap-x-2.5 gap-y-1">
                          {canEditFinance && isIncome && item.status === 'posted' && (
                            <button
                              type="button"
                              onClick={() => void handleQuickEntryAction(item, 'settle')}
                              className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 hover:underline font-medium whitespace-nowrap shrink-0"
                            >
                              <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                              <span>Mark Received</span>
                            </button>
                          )}
                          {canEditFinance && isOutflow && pendingMd && (
                            isMd ? (
                              <>
                                <button
                                  type="button"
                                  data-testid={`finance-md-approve-${item.id}`}
                                  onClick={() => void handleQuickEntryAction(item, 'md_approve_pay')}
                                  className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 hover:underline font-semibold whitespace-nowrap shrink-0"
                                >
                                  <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                                  <span>MD Approve &amp; Pay</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleQuickEntryAction(item, 'reject')}
                                  className="text-rose-600 dark:text-rose-400 hover:underline whitespace-nowrap shrink-0"
                                >
                                  Reject
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={() => void handleQuickEntryAction(item, 'md_approve_pay')}
                                title="Locked until Managing Director (MD) approves this payment"
                                className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 hover:underline font-medium whitespace-nowrap shrink-0"
                              >
                                <Lock className="w-3 h-3" aria-hidden="true" />
                                <span>MD Locked</span>
                              </button>
                            )
                          )}
                          {canEditFinance && (
                            <button
                              type="button"
                              onClick={() => openEditModal(item)}
                              className="inline-flex items-center gap-1 text-[var(--brand-interactive)] hover:underline font-medium whitespace-nowrap shrink-0"
                            >
                              <Edit3 className="w-3 h-3" aria-hidden="true" />
                              <span>Edit</span>
                            </button>
                          )}
                          {canEditFinance && item.status !== 'void' && (
                            <button
                              type="button"
                              onClick={() => void handleQuickEntryAction(item, 'void')}
                              className="text-rose-600 dark:text-rose-400 hover:underline whitespace-nowrap shrink-0"
                            >
                              Cancel
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}

                {filteredEntries.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-[var(--text-secondary)]">
                      No transactions match the current tab, search query, or date filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Receive Money Into / Pay Money From Modal */}
      {showEntryModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Record Money Movement"
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-lg rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-6 space-y-4 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
              <div>
                <h2 className="text-base font-display font-bold">
                  {editingEntry
                    ? `Edit ${editingEntry.entryNumber}`
                    : flowDirection === 'in'
                    ? isBn
                      ? 'টাকা জমা নিন (Receive Money Into)'
                      : 'Receive Money Into Account'
                    : isBn
                    ? 'খরচ / পেমেন্ট করুন (Pay Money From)'
                    : 'Pay Money From Account'}
                </h2>
                <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                  {flowDirection === 'in'
                    ? 'টাকা কোন অ্যাকাউন্টে ঢুকবে · Select the Bank, Cash, or Petty Cash account receiving money.'
                    : 'টাকা কোন অ্যাকাউন্ট থেকে যাবে · Select the account paying this expense (MD approval lock applies).'}
                </p>
              </div>
              <button type="button" onClick={() => setShowEntryModal(false)} aria-label="Close modal">
                <X className="w-4 h-4" />
              </button>
            </div>

            {!editingEntry && (
              <div className="grid grid-cols-2 gap-2 p-1 rounded-md border border-[var(--border-subtle)] bg-[var(--surface-canvas)] text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setFlowDirection('in');
                    setDraft((prev) => ({
                      ...prev,
                      type: 'collection',
                      status: 'settled',
                      category: RACK_INCOME_CATEGORIES[0],
                    }));
                  }}
                  className={`py-1.5 px-3 rounded font-medium ${
                    flowDirection === 'in'
                      ? 'bg-emerald-600 text-white'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  Receive Money Into
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFlowDirection('out');
                    setDraft((prev) => ({
                      ...prev,
                      type: 'expense',
                      status: isMd ? 'settled' : 'posted',
                      category: RACK_EXPENSE_CATEGORIES[0],
                    }));
                  }}
                  className={`py-1.5 px-3 rounded font-medium ${
                    flowDirection === 'out'
                      ? 'bg-amber-600 text-white'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  Pay Money From
                </button>
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                setLastRetryAction(() => runSaveEntry);
                void runSaveEntry();
              }}
              className="space-y-3 text-xs"
            >
              {/* Required Account Routing Select */}
              <label className="block space-y-1">
                <span className="font-semibold text-[var(--text-primary)]">
                  {flowDirection === 'in'
                    ? 'Receive Money Into (টাকা কোন অ্যাকাউন্টে ঢুকবে) *'
                    : 'Pay Money From (টাকা কোন অ্যাকাউন্ট থেকে যাবে) *'}
                </span>
                <select
                  required
                  data-testid="finance-entry-account-select"
                  value={draft.accountId}
                  onChange={(e) => setDraft({ ...draft, accountId: e.target.value })}
                  className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] font-medium"
                >
                  <option value="">-- Select Active Account --</option>
                  {modalAccounts.map((acc) => {
                    const bal = accountBalanceMap.get(acc.id)?.currentBalanceBdt ?? acc.openingBalanceBdt;
                    return (
                      <option key={acc.id} value={acc.id}>
                        {acc.name} ({FINANCE_ACCOUNT_TYPE_LABELS[acc.type]}) · Bal:{' '}
                        {formatMoney(bal, currency, data.exchangeRates)}
                        {!acc.active ? ' [INACTIVE]' : ''}
                      </option>
                    );
                  })}
                </select>
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-[var(--text-secondary)]">Transaction Type</span>
                  <select
                    value={draft.type}
                    onChange={(e) => {
                      const nextType = e.target.value as FinanceEntryType;
                      const nextFlow: FlowDirection = isFinanceOutflowType(nextType) ? 'out' : 'in';
                      setFlowDirection(nextFlow);
                      setDraft({
                        ...draft,
                        type: nextType,
                        status:
                          nextType === 'collection'
                            ? 'settled'
                            : nextType === 'invoice_ar'
                            ? 'posted'
                            : isMd
                            ? 'settled'
                            : 'posted',
                      });
                    }}
                    className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
                  >
                    {flowDirection === 'in' ? (
                      <>
                        <option value="collection">Money Received Now (Adds to Balance)</option>
                        <option value="invoice_ar">Customer Bill (Collect Later)</option>
                      </>
                    ) : (
                      <>
                        <option value="expense">Direct Expense / Payment</option>
                        <option value="bill_ap">Supplier Bill / Payable</option>
                      </>
                    )}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-[var(--text-secondary)]">
                    {flowDirection === 'in' ? 'Income Purpose' : 'Expense Purpose'}
                  </span>
                  <select
                    value={
                      activeCategoryOptions.includes(draft.category as any)
                        ? draft.category
                        : 'custom'
                    }
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        category: e.target.value === 'custom' ? '' : e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
                  >
                    {activeCategoryOptions.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                    <option value="custom">Custom Category...</option>
                  </select>
                </label>
              </div>

              {!activeCategoryOptions.includes(draft.category as any) && (
                <label className="block space-y-1">
                  <span className="text-[var(--text-secondary)]">Custom Category Name</span>
                  <input
                    required
                    value={draft.category}
                    onChange={(e) => setDraft({ ...draft, category: e.target.value })}
                    placeholder="Enter purpose/category..."
                    className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
                  />
                </label>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-[var(--text-secondary)]">
                    {flowDirection === 'in' ? 'Client / Customer Name *' : 'Supplier / Payee Name *'}
                  </span>
                  <input
                    required
                    data-testid="finance-entry-party-input"
                    value={draft.counterpartyName}
                    onChange={(e) => setDraft({ ...draft, counterpartyName: e.target.value })}
                    placeholder={
                      flowDirection === 'in'
                        ? 'e.g., Walton Hi-Tech or Beximco Logistics'
                        : 'e.g., Abul Khair Steel or Gazipur Transport'
                    }
                    className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-[var(--text-secondary)]">Voucher / Challan / Invoice #</span>
                  <input
                    value={draft.referenceNo}
                    onChange={(e) => setDraft({ ...draft, referenceNo: e.target.value })}
                    className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] font-mono"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="space-y-1">
                  <span className="text-[var(--text-secondary)]">Amount *</span>
                  <input
                    required
                    data-testid="finance-entry-amount-input"
                    type="number"
                    min={1}
                    value={draft.amount}
                    onChange={(e) => setDraft({ ...draft, amount: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[var(--text-secondary)]">Currency</span>
                  <select
                    value={draft.currency}
                    onChange={(e) => setDraft({ ...draft, currency: e.target.value as CurrencyCode })}
                    className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
                  >
                    <option value="BDT">BDT</option>
                    <option value="USD">USD</option>
                    <option value="EUR">EUR</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-[var(--text-secondary)]">Date</span>
                  <input
                    type="date"
                    value={draft.dueDate}
                    onChange={(e) => setDraft({ ...draft, dueDate: e.target.value })}
                    className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] font-mono"
                  />
                </label>
              </div>

              {flowDirection === 'out' && (
                <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--surface-canvas)] p-3 space-y-2">
                  {isMd ? (
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={draft.status === 'settled'}
                        onChange={(e) =>
                          setDraft({ ...draft, status: e.target.checked ? 'settled' : 'posted' })
                        }
                      />
                      <span className="font-medium text-[var(--text-primary)]">
                        MD Approve &amp; Pay Immediately (Deducts from selected account now)
                      </span>
                    </label>
                  ) : (
                    <div className="flex items-start gap-2 text-amber-700 dark:text-amber-300">
                      <Lock className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>
                        <strong>MD Approval Lock:</strong> This payment will be saved as{' '}
                        <em>Pending MD Approval</em>. Balance will only deduct once the Managing Director approves it.
                      </span>
                    </div>
                  )}
                </div>
              )}

              {draft.accountId && (
                <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--surface-canvas)] p-3 space-y-1 font-mono text-xs">
                  <div className="text-[var(--text-secondary)] font-sans font-semibold">Live Balance Visualization:</div>
                  <div className="flex justify-between text-[var(--text-primary)]">
                    <span>Current Balance:</span>
                    <span className="font-bold">{formatMoney(accountBalanceMap.get(draft.accountId)?.currentBalanceBdt ?? 0, currency, data.exchangeRates)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>{flowDirection === 'in' ? 'Incoming Credit (+):' : 'Payment Outflow (-):'}</span>
                    <span className={flowDirection === 'in' ? 'text-emerald-600 dark:text-emerald-400 font-bold' : 'text-amber-600 dark:text-amber-400 font-bold'}>
                      {flowDirection === 'in' ? '+' : '-'}{formatMoney(Number(draft.amount || 0), currency, data.exchangeRates)}
                    </span>
                  </div>
                  <div className="border-t border-[var(--border-subtle)] pt-1 flex justify-between font-bold">
                    <span>Projected Balance:</span>
                    <span className={flowDirection === 'in' ? 'text-emerald-600 dark:text-emerald-400' : (accountBalanceMap.get(draft.accountId)?.currentBalanceBdt ?? 0) - Number(draft.amount || 0) < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-[var(--brand-interactive)]'}>
                      {formatMoney(
                        flowDirection === 'in'
                          ? (accountBalanceMap.get(draft.accountId)?.currentBalanceBdt ?? 0) + Number(draft.amount || 0)
                          : (accountBalanceMap.get(draft.accountId)?.currentBalanceBdt ?? 0) - Number(draft.amount || 0),
                        currency,
                        data.exchangeRates
                      )}
                    </span>
                  </div>
                </div>
              )}

              <label className="block space-y-1">
                <span className="text-[var(--text-secondary)]">Note / Work Details *</span>
                <textarea
                  required
                  data-testid="finance-entry-desc-input"
                  rows={2}
                  value={draft.description}
                  onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                  placeholder="Describe rack order, steel coil lot, or factory expense..."
                  className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
                />
              </label>

              <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
                <button
                  type="button"
                  onClick={() => setShowEntryModal(false)}
                  className="px-4 py-2 rounded border border-[var(--border-subtle)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  data-testid="finance-entry-submit-btn"
                  className="px-4 py-2 rounded text-white font-semibold"
                  style={{ backgroundColor: 'var(--brand-primary)' }}
                >
                  {editingEntry
                    ? 'Save Changes'
                    : flowDirection === 'in'
                    ? draft.type === 'collection'
                      ? 'Receive & Add Balance'
                      : 'Save Customer Bill'
                    : isMd && draft.status === 'settled'
                    ? 'Approve & Deduct Balance'
                    : 'Submit for MD Approval'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Transfer Money Modal */}
      {showTransferModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Transfer Money Between Accounts"
          data-testid="finance-transfer-modal"
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-lg rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-6 space-y-4 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
              <div>
                <h2 className="text-base font-display font-bold">Transfer Money Between Accounts</h2>
                <p className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                  Move funds instantly between active bank, cash, or petty cash accounts without inflating revenue or expenses.
                </p>
              </div>
              <button type="button" onClick={() => setShowTransferModal(false)} aria-label="Close modal">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                setLastRetryAction(() => runSaveTransfer);
                void runSaveTransfer();
              }}
              className="space-y-3 text-xs"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="font-semibold text-[var(--text-primary)]">From Account (Source) *</span>
                  <select
                    required
                    data-testid="transfer-from-account-select"
                    value={transferDraft.fromAccountId}
                    onChange={(e) => setTransferDraft({ ...transferDraft, fromAccountId: e.target.value })}
                    className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] font-medium"
                  >
                    <option value="">-- Select Source Account --</option>
                    {activeCompanyAccounts.map((acc) => {
                      const bal = accountBalanceMap.get(acc.id)?.currentBalanceBdt ?? acc.openingBalanceBdt;
                      return (
                        <option key={acc.id} value={acc.id}>
                          {acc.name} ({FINANCE_ACCOUNT_TYPE_LABELS[acc.type]}) · Bal: {formatMoney(bal, currency, data.exchangeRates)}
                        </option>
                      );
                    })}
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="font-semibold text-[var(--text-primary)]">To Account (Destination) *</span>
                  <select
                    required
                    data-testid="transfer-to-account-select"
                    value={transferDraft.toAccountId}
                    onChange={(e) => setTransferDraft({ ...transferDraft, toAccountId: e.target.value })}
                    className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] font-medium"
                  >
                    <option value="">-- Select Destination Account --</option>
                    {activeCompanyAccounts
                      .filter((acc) => acc.id !== transferDraft.fromAccountId)
                      .map((acc) => {
                        const bal = accountBalanceMap.get(acc.id)?.currentBalanceBdt ?? acc.openingBalanceBdt;
                        return (
                          <option key={acc.id} value={acc.id}>
                            {acc.name} ({FINANCE_ACCOUNT_TYPE_LABELS[acc.type]}) · Bal: {formatMoney(bal, currency, data.exchangeRates)}
                          </option>
                        );
                      })}
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-[var(--text-secondary)]">Transfer Amount (BDT) *</span>
                  <input
                    required
                    data-testid="transfer-amount-input"
                    type="number"
                    min={1}
                    value={transferDraft.amount}
                    onChange={(e) => setTransferDraft({ ...transferDraft, amount: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] font-mono"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[var(--text-secondary)]">Transfer Date</span>
                  <input
                    type="date"
                    value={transferDraft.dueDate}
                    onChange={(e) => setTransferDraft({ ...transferDraft, dueDate: e.target.value })}
                    className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] font-mono"
                  />
                </label>
              </div>

              {transferDraft.fromAccountId && transferDraft.toAccountId && (
                <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--surface-canvas)] p-3 space-y-1.5 font-mono text-xs">
                  <div className="text-[var(--text-secondary)] font-sans font-semibold">Transfer Live Visual Impact:</div>
                  <div className="flex justify-between text-amber-600 dark:text-amber-400">
                    <span>From ({accounts.find(a => a.id === transferDraft.fromAccountId)?.name}):</span>
                    <span>-{formatMoney(Number(transferDraft.amount || 0), currency, data.exchangeRates)} to New Bal: {formatMoney((accountBalanceMap.get(transferDraft.fromAccountId)?.currentBalanceBdt ?? 0) - Number(transferDraft.amount || 0), currency, data.exchangeRates)}</span>
                  </div>
                  <div className="flex justify-between text-emerald-600 dark:text-emerald-400">
                    <span>To ({accounts.find(a => a.id === transferDraft.toAccountId)?.name}):</span>
                    <span>+{formatMoney(Number(transferDraft.amount || 0), currency, data.exchangeRates)} to New Bal: {formatMoney((accountBalanceMap.get(transferDraft.toAccountId)?.currentBalanceBdt ?? 0) + Number(transferDraft.amount || 0), currency, data.exchangeRates)}</span>
                  </div>
                </div>
              )}

              <label className="block space-y-1">
                <span className="text-[var(--text-secondary)]">Reference / Note *</span>
                <input
                  required
                  value={transferDraft.description}
                  onChange={(e) => setTransferDraft({ ...transferDraft, description: e.target.value })}
                  placeholder="e.g., Bank cash withdrawal for petty box top-up"
                  className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
                />
              </label>

              <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
                <button
                  type="button"
                  onClick={() => setShowTransferModal(false)}
                  className="px-4 py-2 rounded border border-[var(--border-subtle)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  data-testid="transfer-submit-btn"
                  className="px-4 py-2 rounded text-white font-semibold"
                  style={{ backgroundColor: 'var(--brand-primary)' }}
                >
                  Execute Transfer
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add / Edit Custom Account Modal */}
      {showAccountModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Manage Finance Account"
          data-testid="finance-account-modal"
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
              <h2 className="text-base font-display font-bold">
                {editingAccount
                  ? `Edit Account: ${editingAccount.name}`
                  : isBn
                  ? 'নতুন অ্যাকাউন্ট যোগ করুন'
                  : 'Add Bank / Cash / Petty Cash Account'}
              </h2>
              <button type="button" onClick={() => setShowAccountModal(false)} aria-label="Close modal">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                setLastRetryAction(() => runSaveAccount);
                void runSaveAccount();
              }}
              className="space-y-3 text-xs"
            >
              <label className="block space-y-1">
                <span className="text-[var(--text-secondary)]">Account Name *</span>
                <input
                  required
                  data-testid="finance-account-name-input"
                  value={accountDraft.name}
                  onChange={(e) => setAccountDraft({ ...accountDraft, name: e.target.value })}
                  placeholder="e.g., Main Bank Account, Office Cash, Factory Petty Cash"
                  className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-[var(--text-secondary)]">Account Type *</span>
                  <select
                    data-testid="finance-account-type-select"
                    value={accountDraft.type}
                    onChange={(e) =>
                      setAccountDraft({ ...accountDraft, type: e.target.value as FinanceAccountType })
                    }
                    className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
                  >
                    <option value="bank">Bank Account</option>
                    <option value="cash">Cash Account</option>
                    <option value="petty_cash">Petty Cash</option>
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-[var(--text-secondary)]">Opening Balance (BDT) *</span>
                  <input
                    required
                    data-testid="finance-account-opening-input"
                    type="number"
                    min={0}
                    value={accountDraft.openingBalanceBdt}
                    onChange={(e) =>
                      setAccountDraft({
                        ...accountDraft,
                        openingBalanceBdt: Number(e.target.value || 0),
                      })
                    }
                    className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] font-mono"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-[var(--text-secondary)]">Notes (Optional)</span>
                <input
                  value={accountDraft.notes}
                  onChange={(e) => setAccountDraft({ ...accountDraft, notes: e.target.value })}
                  placeholder="e.g., Gazipur factory daily expenses & coil bills"
                  className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
                />
              </label>

              <label className="flex items-center gap-2 pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  data-testid="finance-account-active-checkbox"
                  checked={accountDraft.active}
                  onChange={(e) => setAccountDraft({ ...accountDraft, active: e.target.checked })}
                />
                <span>Active (Allow Receive Money Into &amp; Pay Money From this account)</span>
              </label>

              <div className="flex justify-end gap-2 pt-2 border-t border-[var(--border-subtle)]">
                <button
                  type="button"
                  onClick={() => setShowAccountModal(false)}
                  className="px-4 py-2 rounded border border-[var(--border-subtle)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  data-testid="finance-account-submit-btn"
                  className="px-4 py-2 rounded text-white font-semibold"
                  style={{ backgroundColor: 'var(--brand-primary)' }}
                >
                  {editingAccount ? 'Save Account' : 'Create Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Inter-Company Elimination Modal */}
      {showInterCoModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Record Inter-Company Elimination"
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
              <h2 className="text-base font-display font-bold">Record Group Elimination</h2>
              <button type="button" onClick={() => setShowInterCoModal(false)} aria-label="Close modal">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveInterCompany} className="space-y-3 text-xs">
              <label className="block space-y-1">
                <span className="text-[var(--text-secondary)]">Billing Entity</span>
                <select
                  value={interCoDraft.fromCompanyId}
                  onChange={(e) => setInterCoDraft({ ...interCoDraft, fromCompanyId: e.target.value })}
                  className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
                >
                  {data.companies.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nameEn}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-[var(--text-secondary)]">Counterparty MinMax Entity</span>
                <select
                  value={interCoDraft.toCompanyId}
                  onChange={(e) => setInterCoDraft({ ...interCoDraft, toCompanyId: e.target.value })}
                  className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
                >
                  {data.companies.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nameEn}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-[var(--text-secondary)]">Elimination Amount (BDT)</span>
                <input
                  required
                  type="number"
                  min={1}
                  value={interCoDraft.amountBdt}
                  onChange={(e) => setInterCoDraft({ ...interCoDraft, amountBdt: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] font-mono"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[var(--text-secondary)]">Description</span>
                <textarea
                  required
                  rows={2}
                  value={interCoDraft.description}
                  onChange={(e) => setInterCoDraft({ ...interCoDraft, description: e.target.value })}
                  className="w-full px-3 py-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)]"
                />
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowInterCoModal(false)}
                  className="px-4 py-2 rounded border border-[var(--border-subtle)]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded text-white font-semibold"
                  style={{ backgroundColor: 'var(--brand-primary)' }}
                >
                  Record Elimination
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
