import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import {
  Bell,
  Building2,
  Cctv,
  CheckSquare,
  ClipboardList,
  DraftingCompass,
  Factory,
  FileText,
  Globe,
  Home,
  Languages,
  LogOut,
  MapPin,
  Menu,
  Moon,
  Network,
  Package,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Sun,
  Terminal,
  TrendingUp,
  Users,
  Wallet,
  X,
  Calendar,
  MessageSquare,
  BarChart3,
  Radio,
  UserCog,
  Maximize2,
  Minimize2,
  KeyRound,
  Mail,
  Sparkles,
  CloudOff,
  Fingerprint,
} from 'lucide-react';
import {
  clearOfflineVault,
  enqueueMutation,
  getOfflinePinVaultMeta,
  getPendingMutationCount,
  isPasskeySupported,
  listMutations,
  refreshOfflineSessionTimestamp,
  registerOptionalOfflinePasskey,
  saveOfflinePinVault,
  saveOfflineSnapshot,
  updateMutationStatus,
} from './lib/offlineAuthCache';
import { PasswordInput } from './components/PasswordInput';
import {
  CurrencyCode,
  DimensionUnit,
  Language,
  ModuleId,
  PublicSitePayload,
  ThemeMode,
  WeightUnit,
} from './core/types';
import { t } from './core/i18n';
import { canAccessModule } from './core/rbac';
import { normalizePublicRoutePath } from './core/publicPortal';
import {
  ENABLE_COMMAND_MONITOR,
  buildApprovalRequestFlowEntry,
  inferCommandModuleFromRequest,
  logCommandFlow,
} from './core/commandMonitor';
import { applyBrandCssVariables, DEFAULT_LOGO_PALETTE, LOGO_BRAND_ASSETS } from './config/brand';
import { ErpBootstrapPayload, storageService } from './services/storageService';
import { BrandLogo } from './components/BrandLogo';
import { BrandedSplash } from './components/BrandedSplash';
import { ErpDashboardSkeleton } from './components/ErpDashboardSkeleton';
import { PublicLayout } from './components/public/PublicLayout';
import { PublicHome } from './components/public/PublicHome';
import { CommandPalette } from './components/CommandPalette';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ScrollUpDownControl } from './components/ScrollUpDownControl';
import { NonMdLocationStatusBar } from './components/LocationTrackerView';

// Code-split secondary public routes & full ERP modules so the landing page loads ultra-fast
const PublicCatalog = lazy(() =>
  import('./components/public/PublicCatalog').then((m) => ({ default: m.PublicCatalog }))
);
const PublicConfigurator = lazy(() =>
  import('./components/public/PublicTools').then((m) => ({ default: m.PublicConfigurator }))
);
const PublicLayoutPlanner = lazy(() =>
  import('./components/public/PublicTools').then((m) => ({ default: m.PublicLayoutPlanner }))
);
const SafeWorkingLoadCalculator = lazy(() =>
  import('./components/public/SafeWorkingLoadCalculator').then((m) => ({
    default: m.SafeWorkingLoadCalculator,
  }))
);
const PublicQuoteTracker = lazy(() =>
  import('./components/public/PublicTools').then((m) => ({ default: m.PublicQuoteTracker }))
);
const PublicSecondaryPages = lazy(() =>
  import('./components/public/PublicSecondaryPages').then((m) => ({ default: m.PublicSecondaryPages }))
);
const ErpLogin = lazy(() => import('./components/ErpLogin').then((m) => ({ default: m.ErpLogin })));
const EmployeeHome = lazy(() =>
  import('./components/EmployeeHome').then((m) => ({ default: m.EmployeeHome }))
);
const OrgChartView = lazy(() =>
  import('./components/OrgChartView').then((m) => ({ default: m.OrgChartView }))
);
const EmployeeDirectory = lazy(() =>
  import('./components/EmployeeDirectory').then((m) => ({ default: m.EmployeeDirectory }))
);
const RequestsWorkflowView = lazy(() =>
  import('./components/RequestsWorkflowView').then((m) => ({ default: m.RequestsWorkflowView }))
);
const AuditLogView = lazy(() =>
  import('./components/AuditLogView').then((m) => ({ default: m.AuditLogView }))
);
const NotificationsView = lazy(() =>
  import('./components/NotificationsAndSettings').then((m) => ({ default: m.NotificationsView }))
);
const SettingsView = lazy(() =>
  import('./components/NotificationsAndSettings').then((m) => ({ default: m.SettingsView }))
);
const BrandKitAdmin = lazy(() =>
  import('./components/BrandKitAdmin').then((m) => ({ default: m.BrandKitAdmin }))
);
const LogoTestSheet = lazy(() =>
  import('./components/LogoTestSheet').then((m) => ({ default: m.LogoTestSheet }))
);
const ClientShowcaseManager = lazy(() =>
  import('./components/ClientShowcaseManager').then((m) => ({ default: m.ClientShowcaseManager }))
);
const WebsiteCmsView = lazy(() =>
  import('./components/WebsiteCmsView').then((m) => ({ default: m.WebsiteCmsView }))
);
const FinanceModuleView = lazy(() =>
  import('./components/FinanceModuleView').then((m) => ({ default: m.FinanceModuleView }))
);
const QualityControlView = lazy(() =>
  import('./components/QualityControlView').then((m) => ({ default: m.QualityControlView }))
);
const WorkspaceHubView = lazy(() =>
  import('./components/WorkspaceHubView').then((m) => ({ default: m.WorkspaceHubView }))
);
const AdminModuleView = lazy(() =>
  import('./components/AdminModuleView').then((m) => ({ default: m.AdminModuleView }))
);
const LocationTrackerView = lazy(() =>
  import('./components/LocationTrackerView').then((m) => ({ default: m.LocationTrackerView }))
);
const HrCareersModuleView = lazy(() =>
  import('./components/HrCareersModuleView').then((m) => ({ default: m.HrCareersModuleView }))
);
const SupplyChainQrView = lazy(() =>
  import('./components/SupplyChainQrView').then((m) => ({ default: m.SupplyChainQrView }))
);
const ProductionQrView = lazy(() =>
  import('./components/ProductionQrView').then((m) => ({ default: m.ProductionQrView }))
);
const CommandMonitorView = lazy(() =>
  import('./components/CommandMonitorView').then((m) => ({ default: m.CommandMonitorView }))
);
const MeetingsModuleView = lazy(() =>
  import('./components/MeetingsModuleView').then((m) => ({ default: m.MeetingsModuleView }))
);
const LiveChatModuleView = lazy(() =>
  import('./components/LiveChatModuleView').then((m) => ({ default: m.LiveChatModuleView }))
);
const ReportsModuleView = lazy(() =>
  import('./components/ReportsModuleView').then((m) => ({ default: m.ReportsModuleView }))
);
const AntigravityBridgeView = lazy(() =>
  import('./components/AntigravityBridgeView').then((m) => ({ default: m.AntigravityBridgeView }))
);
const BottomLiveChat = lazy(() =>
  import('./components/BottomLiveChat').then((m) => ({ default: m.BottomLiveChat }))
);
const UsersRbacView = lazy(() =>
  import('./components/UsersRbacView').then((m) => ({ default: m.UsersRbacView }))
);
const CctvMonitorView = lazy(() =>
  import('./components/cctv/CctvMonitorView').then((m) => ({ default: m.CctvMonitorView }))
);
const GrowthQueueView = lazy(() =>
  import('./components/GrowthQueueView').then((m) => ({ default: m.GrowthQueueView }))
);
const MailBridgeView = lazy(() =>
  import('./components/MailBridgeView').then((m) => ({ default: m.MailBridgeView }))
);
const DesignStudioView = lazy(() =>
  import('./components/DesignStudioView').then((m) => ({ default: m.DesignStudioView }))
);
const ProcurementStudioView = lazy(() =>
  import('./components/ProcurementStudioView').then((m) => ({ default: m.ProcurementStudioView }))
);
const PublicDesignReview = lazy(() =>
  import('./components/public/PublicDesignReview').then((m) => ({ default: m.PublicDesignReview }))
);
const PublicVendorRfq = lazy(() =>
  import('./components/public/PublicVendorRfq').then((m) => ({ default: m.PublicVendorRfq }))
);

const PHASE1_NAV: Array<{ id: ModuleId; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'home', icon: Home },
  { id: 'org-chart', icon: Network },
  { id: 'employees', icon: Users },
  { id: 'location-tracker', icon: MapPin },
  { id: 'requests', icon: ClipboardList },
  { id: 'brand-kit', icon: Palette },
  { id: 'brand-test', icon: ShieldCheck },
  { id: 'audit-log', icon: ShieldCheck },
  { id: 'users-rbac', icon: UserCog },
  { id: 'notifications', icon: Bell },
  { id: 'growth-queue', icon: Sparkles },
  { id: 'mail-bridge', icon: Mail },
  { id: 'settings', icon: Settings },
];

const SUITE_NAV: Array<{ id: ModuleId; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'design-studio', icon: DraftingCompass },
  { id: 'sales', icon: TrendingUp },
  { id: 'website-cms', icon: Globe },
  { id: 'finance', icon: Wallet },
  { id: 'procurement', icon: ShoppingCart },
  { id: 'supply-chain', icon: Package },
  { id: 'production', icon: Factory },
  { id: 'quality', icon: CheckSquare },
  { id: 'hr', icon: Building2 },
  { id: 'admin', icon: FileText },
  { id: 'documents', icon: FileText },
  { id: 'meetings', icon: Calendar },
  { id: 'cctv-monitor', icon: Cctv },
  { id: 'chat', icon: MessageSquare },
  { id: 'reports', icon: BarChart3 },
  { id: 'integrations', icon: Radio },
  ...(ENABLE_COMMAND_MONITOR ? [{ id: 'command-monitor' as ModuleId, icon: Terminal }] : []),
];

const ERP_OFFICE_GROUPS: Array<{
  id: string;
  labelEn: string;
  labelBn: string;
  items: Array<{ id: ModuleId; icon: React.ComponentType<{ className?: string }> }>;
}> = [
  {
    id: 'desk',
    labelEn: 'My Desk & Comms',
    labelBn: 'আমার ডেস্ক ও যোগাযোগ',
    items: [
      { id: 'home', icon: Home },
      { id: 'requests', icon: ClipboardList },
      { id: 'notifications', icon: Bell },
      { id: 'meetings', icon: Calendar },
      { id: 'chat', icon: MessageSquare },
      { id: 'growth-queue', icon: Sparkles },
      { id: 'mail-bridge', icon: Mail },
    ],
  },
  {
    id: 'people',
    labelEn: 'People & HR',
    labelBn: 'মানবসম্পদ ও টিম',
    items: [
      { id: 'hr', icon: Building2 },
      { id: 'employees', icon: Users },
      { id: 'org-chart', icon: Network },
      { id: 'location-tracker', icon: MapPin },
    ],
  },
  {
    id: 'commercial',
    labelEn: 'Commercial & Brand',
    labelBn: 'বিক্রয়, সিআরএম ও ব্র্যান্ড',
    items: [
      { id: 'design-studio', icon: DraftingCompass },
      { id: 'sales', icon: TrendingUp },
      { id: 'website-cms', icon: Globe },
      { id: 'brand-kit', icon: Palette },
      { id: 'brand-test', icon: ShieldCheck },
    ],
  },
  {
    id: 'finance-supply',
    labelEn: 'Finance, Store & Admin',
    labelBn: 'অর্থ, গুদাম ও প্রশাসন',
    items: [
      { id: 'finance', icon: Wallet },
      { id: 'procurement', icon: ShoppingCart },
      { id: 'supply-chain', icon: Package },
      { id: 'admin', icon: FileText },
      { id: 'documents', icon: FileText },
    ],
  },
  {
    id: 'plant',
    labelEn: 'Plant, QC & Security',
    labelBn: 'কারখানা, মান ও নিরাপত্তা',
    items: [
      { id: 'production', icon: Factory },
      { id: 'quality', icon: CheckSquare },
      { id: 'cctv-monitor', icon: Cctv },
    ],
  },
  {
    id: 'systems',
    labelEn: 'Reports, IT & Audit',
    labelBn: 'রিপোর্ট, আইটি ও অডিট',
    items: [
      { id: 'reports', icon: BarChart3 },
      { id: 'users-rbac', icon: UserCog },
      { id: 'audit-log', icon: ShieldCheck },
      { id: 'integrations', icon: Radio },
      ...(ENABLE_COMMAND_MONITOR ? [{ id: 'command-monitor' as ModuleId, icon: Terminal }] : []),
      { id: 'settings', icon: Settings },
    ],
  },
];

function parseRouteFromPath(pathname: string): { isApp: boolean; moduleId: ModuleId; publicPath: string } {
  const normalized = pathname === '/' ? '/' : pathname.replace(/\/+$/, '');
  const erpMatch = normalized.match(/^\/(?:core|app)(?=\/|$)/);
  if (!erpMatch) {
    return { isApp: false, moduleId: 'home', publicPath: normalizePublicRoutePath(normalized || '/') };
  }
  const restParts = normalized.replace(/^\/(?:core|app)\/?/, '').split('/').filter(Boolean);
  if (restParts[0] === 'brand' && restParts[1] === 'test') {
    return { isApp: true, moduleId: 'brand-test', publicPath: '/' };
  }
  const rest = restParts[0] as ModuleId;
  const allIds = [...PHASE1_NAV, ...SUITE_NAV].map((i) => i.id);
  return {
    isApp: true,
    moduleId: allIds.includes(rest) ? rest : 'home',
    publicPath: '/',
  };
}

function getTitleForPublicPath(path: string, brand: string): string {
  if (path === '/') return `${brand} — Leading Warehouse Rack & Industrial Storage Manufacturer in Bangladesh`;
  if (path.startsWith('/products/')) return `Product Specification | ${brand}`;
  if (path === '/products') return `Products Catalog | ${brand}`;
  if (path === '/about') return `About Us | ${brand}`;
  if (path === '/company') return `Our Company | ${brand}`;
  if (path === '/leadership') return `Leadership | ${brand}`;
  if (path === '/team') return `Leadership & Team | ${brand}`;
  if (path === '/career') return `Careers | ${brand}`;
  if (path === '/news') return `News & Updates | ${brand}`;
  if (path === '/solutions') return `Storage Solutions | ${brand}`;
  if (path === '/industries') return `Industries We Serve | ${brand}`;
  if (path === '/factory') return `Our Factory | ${brand}`;
  if (path === '/process') return `Manufacturing Process | ${brand}`;
  if (path === '/engineering') return `Engineering & Design | ${brand}`;
  if (path === '/configurator') return `Interactive Rack Configurator | ${brand}`;
  if (path === '/layout-planner') return `Warehouse Layout Planner & ROI | ${brand}`;
  if (path === '/quote-tracker') return `Customer Quote & Order Tracker | ${brand}`;
  if (path.startsWith('/design-review/')) return `Client Design Review Portal | ${brand}`;
  if (path === '/vendor-rfq' || path.startsWith('/vendor-rfq/')) return `Vendor RFQ Submission Portal | ${brand}`;
  if (path === '/clients') return `Clients & Partners | ${brand}`;
  if (path === '/projects') return `Projects Portfolio | ${brand}`;
  if (path === '/case-studies') return `Case Studies | ${brand}`;
  if (path === '/quality') return `Quality Assurance | ${brand}`;
  if (path === '/blog') return `Blog & Insights | ${brand}`;
  if (path === '/brochures') return `Download Brochure | ${brand}`;
  if (path === '/consultation') return `Book a Consultation | ${brand}`;
  if (path === '/complaints') return `Customer Complaints | ${brand}`;
  if (path === '/contact') return `Contact Us | ${brand}`;
  return `${brand} — Warehouse Racks & Industrial Systems`;
}

export default function App() {
  const initialPrefs = storageService.getPreferences();
  const [language, setLanguage] = useState<Language>(initialPrefs.language);
  const [currency, setCurrency] = useState<CurrencyCode>(initialPrefs.currency);
  const [theme, setTheme] = useState<ThemeMode>(initialPrefs.theme);
  const [activeCompanyId, setActiveCompanyId] = useState<string>(initialPrefs.activeCompanyId);
  const [consolidatedMode, setConsolidatedMode] = useState<boolean>(initialPrefs.consolidatedMode);
  const [dimUnit, setDimUnit] = useState<DimensionUnit>('mm');
  const [weightUnit, setWeightUnit] = useState<WeightUnit>('kg');

  const initialRoute = parseRouteFromPath(window.location.pathname);
  const [isAppRoute, setIsAppRoute] = useState<boolean>(initialRoute.isApp);
  const [activeModule, setActiveModule] = useState<ModuleId>(initialRoute.moduleId);
  const [pendingDesignLeadId, setPendingDesignLeadId] = useState<string | null>(null);
  const [pendingProcurementDesignJobId, setPendingProcurementDesignJobId] = useState<string | null>(null);
  const [publicPath, setPublicPath] = useState<string>(initialRoute.publicPath);

  const [siteData, setSiteData] = useState<PublicSitePayload | null>(null);
  const [bootstrap, setBootstrap] = useState<ErpBootstrapPayload | null>(null);
  const [loadingSession, setLoadingSession] = useState<boolean>(storageService.hasSession());
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [focusMode, setFocusMode] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [showNewRequestModal, setShowNewRequestModal] = useState(false);
  const [forceCurPwd, setForceCurPwd] = useState('');
  const [forceNewPwd, setForceNewPwd] = useState('');
  const [forceConfirmPwd, setForceConfirmPwd] = useState('');
  const [forcePwdErr, setForcePwdErr] = useState<string | null>(null);
  const [forcePwdBusy, setForcePwdBusy] = useState(false);
  const [environment, setEnvironment] = useState<string>('production');
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);

  // Offline-First Auth & Sync Queue state
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [isOfflineMode, setIsOfflineMode] = useState<boolean>(false);
  const [pendingSyncCount, setPendingSyncCount] = useState<number>(0);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [showPinSetupModal, setShowPinSetupModal] = useState<boolean>(false);
  const [setupPin, setSetupPin] = useState<string>('');
  const [setupPinConfirm, setSetupPinConfirm] = useState<string>('');
  const [setupPinBusy, setSetupPinBusy] = useState<boolean>(false);
  const [setupPinErr, setSetupPinErr] = useState<string | null>(null);
  const [passkeyAvailable, setPasskeyAvailable] = useState<boolean>(false);
  const [enrollPasskeyChecked, setEnrollPasskeyChecked] = useState<boolean>(false);

  useEffect(() => {
    const onQuotaExceeded = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  const gmpQuotaBanner = gmpQuotaExceeded ? (
    <div
      role="alert"
      data-testid="gmp-quota-banner"
      className="sticky top-0 z-50 bg-amber-50 dark:bg-amber-950/95 border-b border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-100 text-xs px-4 py-2 flex items-center justify-between gap-3 no-print"
    >
      <span>
        Google Maps demo quota exceeded or authentication failed.{' '}
        <a
          href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
          target="_blank"
          rel="noopener noreferrer"
          className="underline font-semibold"
        >
          Configure your Maps API key &amp; quota →
        </a>
      </span>
      <button
        type="button"
        onClick={() => setGmpQuotaExceeded(false)}
        aria-label="Dismiss Google Maps quota banner"
        className="px-2 py-0.5 rounded border border-amber-400/60 hover:bg-amber-200/40 shrink-0"
      >
        Dismiss
      </button>
    </div>
  ) : null;

  const copy = t(language);
  const activeColors = bootstrap?.brandKit?.colors ?? siteData?.brandKit?.colors ?? DEFAULT_LOGO_PALETTE;

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
      root.style.colorScheme = 'dark';
    } else {
      root.classList.remove('dark');
      root.style.colorScheme = 'light';
    }
    applyBrandCssVariables(activeColors, theme);
    storageService.savePreferences({
      language,
      currency,
      theme,
      activeCompanyId,
      consolidatedMode,
    });
  }, [theme, language, currency, activeCompanyId, consolidatedMode, activeColors]);

  useEffect(() => {
    const onPop = () => {
      const parsed = parseRouteFromPath(window.location.pathname);
      setIsAppRoute(parsed.isApp);
      setActiveModule(parsed.moduleId);
      setPublicPath(parsed.publicPath);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => {
    if (!isAppRoute) {
      document.title = getTitleForPublicPath(publicPath, siteData?.companyProfile?.brandName || 'MinMax Family');
    } else {
      document.title = `ERP Workspace — ${copy.modules[activeModule]} | MinMax Family`;
    }
  }, [isAppRoute, publicPath, activeModule, siteData, copy.modules]);

  useEffect(() => {
    const lightUrl =
      (isAppRoute ? bootstrap?.brandKit?.logoFullLightUrl : siteData?.brandKit?.logoFullLightUrl) ||
      LOGO_BRAND_ASSETS.lightFullSvg;
    const syncedFaviconHref =
      lightUrl === LOGO_BRAND_ASSETS.lightFullSvg ? LOGO_BRAND_ASSETS.faviconSvg : lightUrl;

    const links = document.querySelectorAll<HTMLLinkElement>('link[rel*="icon"]');
    if (links.length === 0) {
      const link = document.createElement('link');
      link.rel = 'icon';
      link.href = syncedFaviconHref;
      document.head.appendChild(link);
    } else {
      links.forEach((lnk) => {
        lnk.href = syncedFaviconHref;
      });
    }
  }, [isAppRoute, bootstrap?.brandKit.logoFullLightUrl, siteData?.brandKit.logoFullLightUrl]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k' && isAppRoute && bootstrap) {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isAppRoute, bootstrap]);

  const refreshPublicSite = useCallback(() => {
    storageService
      .fetchPublicSiteData()
      .then((payload) => {
        setSiteData(payload);
        if (payload?.environment) setEnvironment(payload.environment);
      })
      .catch(() => {});
  }, []);

  const handleForceRevoke = useCallback((reason: string) => {
    void clearOfflineVault();
    storageService.clearSession();
    setIsOfflineMode(false);
    setPendingSyncCount(0);
    setShowPinSetupModal(false);
    setBootstrap(null);
    setAuthNotice(reason || 'Your session was revoked. Please sign in online.');
    try {
      logCommandFlow({
        companyId: activeCompanyId,
        module: 'Users & RBAC',
        command: 'Offline Session Revoked (401/403)',
        initiatedBy: 'Server Auth Guard',
        routedTo: 'Client Offline Vault',
        approvedBy: 'Zero-Trust Policy',
        actionTaken: 'Cleared IndexedDB Vault & Redirected',
        nextUser: 'Online Login Required',
        status: 'Rejected',
        reason: reason || 'Account revoked or session expired.',
      });
    } catch {
      // non-blocking
    }
  }, [activeCompanyId]);

  const replayPendingOfflineQueue = useCallback(async (currentBootstrap?: ErpBootstrapPayload | null) => {
    await storageService.runWithOfflineReplayMutex(async () => {
      const queue = await listMutations();
      const pending = queue.filter((item) => item.status === 'PENDING_SYNC');
      if (pending.length === 0) {
        setPendingSyncCount(0);
        return;
      }
      let conflicts = 0;
      for (const item of pending) {
        const res = await storageService.replayOfflineMutation(item);
        if (res.status === 'REVOKED') {
          handleForceRevoke(res.error || 'Account revoked during offline sync.');
          return;
        }
        await updateMutationStatus(item.client_event_id, res.status, res.error);
        if (res.status === 'CONFLICT') {
          conflicts += 1;
          try {
            logCommandFlow({
              companyId: currentBootstrap?.activeCompanyId || activeCompanyId,
              module: 'Requests & Approvals',
              command: `Sync Conflict: ${item.label}`,
              referenceNo: item.client_event_id,
              initiatedBy: currentBootstrap?.viewer.nameEn || 'Staff',
              routedTo: 'Worker Sync Endpoint',
              approvedBy: 'System',
              actionTaken: 'CONFLICT',
              nextUser: 'Review Required',
              status: 'Failed',
              reason: res.error || 'Conflict during replay.',
            });
          } catch {
            // non-blocking
          }
        }
      }
      const left = await getPendingMutationCount();
      setPendingSyncCount(left);
      if (conflicts === 0 && left === 0) {
        try {
          const refreshed = await storageService.fetchBootstrap(activeCompanyId, consolidatedMode);
          setBootstrap(refreshed);
          await saveOfflineSnapshot(refreshed.viewer.id, refreshed);
        } catch {
          // non-blocking
        }
      }
    });
  }, [activeCompanyId, consolidatedMode, handleForceRevoke]);

  useEffect(() => {
    storageService.setAuthRevokedListener((reason) => {
      handleForceRevoke(reason);
    });
    return () => {
      storageService.setAuthRevokedListener(null);
    };
  }, [handleForceRevoke]);

  useEffect(() => {
    void isPasskeySupported().then(setPasskeyAvailable);
    void getPendingMutationCount().then(setPendingSyncCount);
  }, [bootstrap]);

  useEffect(() => {
    const onOffline = () => {
      setIsOnline(false);
    };
    const onOnline = () => {
      setIsOnline(true);
      if (!bootstrap) return;
      void (async () => {
        const check = await storageService.checkSession(activeCompanyId, consolidatedMode);
        if (check.status === 'revoked') {
          handleForceRevoke(check.reason);
          return;
        }
        if (check.status === 'ok') {
          setIsOfflineMode(false);
          setBootstrap(check.bootstrap);
          await saveOfflineSnapshot(check.bootstrap.viewer.id, check.bootstrap);
          await refreshOfflineSessionTimestamp(check.bootstrap.viewer.email);
          await replayPendingOfflineQueue(check.bootstrap);
        }
      })();
    };
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
    };
  }, [activeCompanyId, bootstrap, consolidatedMode, handleForceRevoke, replayPendingOfflineQueue]);

  useEffect(() => {
    if (!isAppRoute) {
      refreshPublicSite();
      setLoadingSession(false);
      return;
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setIsOnline(false);
      setLoadingSession(false);
      return;
    }

    setLoadingSession(true);
    storageService
      .checkSession(activeCompanyId, consolidatedMode)
      .then(async (res) => {
        if (res.status === 'ok') {
          setIsOfflineMode(false);
          setBootstrap(res.bootstrap);
          await saveOfflineSnapshot(res.bootstrap.viewer.id, res.bootstrap);
          await refreshOfflineSessionTimestamp(res.bootstrap.viewer.email);
          await replayPendingOfflineQueue(res.bootstrap);
        } else {
          setBootstrap(null);
        }
      })
      .finally(() => setLoadingSession(false));
  }, [refreshPublicSite, isAppRoute, activeCompanyId, consolidatedMode, replayPendingOfflineQueue]);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === 'minmax_public_site_updated') {
        refreshPublicSite();
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [refreshPublicSite]);

  const navigatePublic = useCallback((pathWithQuery: string) => {
    const cleanUrl = pathWithQuery.startsWith('/') ? pathWithQuery : `/${pathWithQuery}`;
    const [pathnameOnly] = cleanUrl.split('?');
    const normalizedPath = normalizePublicRoutePath(pathnameOnly === '/' ? '/' : pathnameOnly.replace(/\/+$/, ''));
    const querySuffix = cleanUrl.includes('?') ? `?${cleanUrl.split('?')[1]}` : '';
    const finalUrl = `${normalizedPath}${querySuffix}`;
    if (window.location.pathname + window.location.search !== finalUrl) {
      window.history.pushState({}, '', finalUrl);
    }
    setIsAppRoute(false);
    setPublicPath(normalizedPath);
    refreshPublicSite();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [refreshPublicSite]);

  const navigateApp = useCallback((mod: ModuleId = 'home') => {
    const nextPath = mod === 'brand-test' ? '/core/brand/test' : mod === 'home' ? '/core' : `/core/${mod}`;
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
    setIsAppRoute(true);
    setActiveModule(mod);
    setMobileMenuOpen(false);
  }, []);

  const handleBootstrapUpdated = useCallback(
    (payload: ErpBootstrapPayload) => {
      setBootstrap(payload);
      void saveOfflineSnapshot(payload.viewer.id, payload);
      refreshPublicSite();
      try {
        window.localStorage.setItem('minmax_public_site_updated', String(Date.now()));
      } catch {
        // ignore storage quota restrictions
      }
    },
    [refreshPublicSite]
  );

  // Public Website Router
  if (!isAppRoute) {
    if (!siteData) {
      return <BrandedSplash />;
    }

    const queryCat = new URLSearchParams(window.location.search).get('category') || '';
    const isProductDetail = publicPath.startsWith('/products/');
    const productSlug = isProductDetail ? publicPath.replace('/products/', '') : undefined;

    let pageNode: React.ReactNode;
    if (publicPath === '/' || publicPath === '') {
      pageNode = (
        <PublicHome
          siteData={siteData}
          language={language}
          currency={currency}
          dimUnit={dimUnit}
          weightUnit={weightUnit}
          onNavigate={navigatePublic}
          onChangeCurrency={setCurrency}
          onToggleUnits={() => {
            setDimUnit((u) => (u === 'mm' ? 'in' : 'mm'));
            setWeightUnit((u) => (u === 'kg' ? 'lb' : 'kg'));
          }}
        />
      );
    } else if (publicPath === '/products' || isProductDetail) {
      pageNode = (
        <PublicCatalog
          siteData={siteData}
          language={language}
          dimUnit={dimUnit}
          weightUnit={weightUnit}
          slug={productSlug}
          initialCategorySlug={queryCat}
          onNavigate={navigatePublic}
        />
      );
    } else if (publicPath === '/configurator') {
      pageNode = (
        <>
          <PublicConfigurator
            siteData={siteData}
            language={language}
            currency={currency}
            dimUnit={dimUnit}
            weightUnit={weightUnit}
            onNavigate={navigatePublic}
            onChangeCurrency={setCurrency}
            onToggleUnits={() => {
              setDimUnit((u) => (u === 'mm' ? 'in' : 'mm'));
              setWeightUnit((u) => (u === 'kg' ? 'lb' : 'kg'));
            }}
          />
          <SafeWorkingLoadCalculator
            embedded
            language={language}
            onNavigate={navigatePublic}
          />
        </>
      );
    } else if (publicPath === '/layout-planner') {
      pageNode = (
        <PublicLayoutPlanner
          siteData={siteData}
          language={language}
          currency={currency}
          dimUnit={dimUnit}
          weightUnit={weightUnit}
          onNavigate={navigatePublic}
        />
      );
    } else if (publicPath === '/quote-tracker') {
      pageNode = <PublicQuoteTracker language={language} />;
    } else if (publicPath.startsWith('/design-review/')) {
      const reviewToken = decodeURIComponent(publicPath.replace('/design-review/', '').split('/')[0] || '');
      pageNode = (
        <PublicDesignReview
          token={reviewToken}
          language={language}
          onNavigateHome={() => navigatePublic('/')}
        />
      );
    } else if (publicPath === '/vendor-rfq' || publicPath.startsWith('/vendor-rfq/')) {
      const code = publicPath.startsWith('/vendor-rfq/')
        ? decodeURIComponent(publicPath.replace('/vendor-rfq/', '').split('/')[0] || '')
        : undefined;
      pageNode = (
        <PublicVendorRfq
          initialRfqCode={code}
          language={language}
          onNavigateHome={() => navigatePublic('/')}
        />
      );
    } else {
      pageNode = (
        <PublicSecondaryPages
          route={publicPath}
          siteData={siteData}
          language={language}
          onNavigate={navigatePublic}
        />
      );
    }

    return (
      <>
        {gmpQuotaBanner}
        <PublicLayout
          siteData={siteData}
          currentPath={publicPath}
          language={language}
          currency={currency}
          theme={theme}
          dimUnit={dimUnit}
          weightUnit={weightUnit}
          onNavigate={navigatePublic}
          onEnterErp={() => navigateApp('home')}
          onToggleLanguage={() => setLanguage((l) => (l === 'en' ? 'bn' : 'en'))}
          onChangeCurrency={setCurrency}
          onToggleTheme={() => setTheme((th) => (th === 'dark' ? 'light' : 'dark'))}
          onToggleUnits={() => {
            setDimUnit((u) => (u === 'mm' ? 'in' : 'mm'));
            setWeightUnit((u) => (u === 'kg' ? 'lb' : 'kg'));
          }}
        >
          <Suspense fallback={<BrandedSplash compact />}>{pageNode}</Suspense>
        </PublicLayout>
      </>
    );
  }

  // ERP Loading / Login Gates
  if (loadingSession) {
    return <ErpDashboardSkeleton />;
  }

  if (!bootstrap) {
    return (
      <Suspense fallback={<BrandedSplash />}>
        <ErpLogin
          language={language}
          environment={environment}
          initialNotice={authNotice}
          onAuthenticated={(payload) => {
            setAuthNotice(null);
            setIsOfflineMode(false);
            setIsOnline(true);
            setBootstrap(payload);
            void saveOfflineSnapshot(payload.viewer.id, payload);
            void getOfflinePinVaultMeta(payload.viewer.email).then((meta) => {
              if (!meta) {
                setSetupPin('');
                setSetupPinConfirm('');
                setSetupPinErr(null);
                setShowPinSetupModal(true);
              } else {
                void refreshOfflineSessionTimestamp(payload.viewer.email);
              }
            });
            void replayPendingOfflineQueue(payload);
            navigateApp(activeModule);
          }}
          onOfflineUnlocked={(cachedPayload) => {
            setAuthNotice(null);
            setIsOfflineMode(true);
            setIsOnline(false);
            setBootstrap(cachedPayload);
            void getPendingMutationCount().then(setPendingSyncCount);
            navigateApp(activeModule);
          }}
          onBackToWebsite={() => navigatePublic('/')}
        />
      </Suspense>
    );
  }

  // Zero Trust forced first-login password rotation gate
  if ((bootstrap.viewer as any).mustChangePassword === true) {
    const handleForcePasswordSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      setForcePwdErr(null);
      if (forceNewPwd.length < 10) {
        setForcePwdErr('New password must be at least 10 characters long.');
        return;
      }
      if (forceNewPwd !== forceConfirmPwd) {
        setForcePwdErr('New passwords do not match.');
        return;
      }
      setForcePwdBusy(true);
      try {
        const updated = await storageService.changePassword(forceCurPwd, forceNewPwd);
        setBootstrap(updated);
        setForceCurPwd('');
        setForceNewPwd('');
        setForceConfirmPwd('');
      } catch (err: any) {
        setForcePwdErr(err?.message || 'Could not update password.');
      } finally {
        setForcePwdBusy(false);
      }
    };

    return (
      <div className="min-h-screen bg-[var(--surface-canvas)] flex items-center justify-center p-4">
        <form
          onSubmit={handleForcePasswordSubmit}
          className="w-full max-w-md rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-8 shadow-xl space-y-5 mm-view-enter"
        >
          <div className="flex items-center gap-3">
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center text-white shrink-0"
              style={{ backgroundColor: 'var(--brand-primary)' }}
            >
              <KeyRound className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-display font-bold text-[var(--text-primary)]">
                Set Your Personal Password
              </h1>
              <p className="text-xs text-[var(--text-secondary)]">
                First-time security requirement for {bootstrap.viewer.email}
              </p>
            </div>
          </div>

          {forcePwdErr && (
            <div
              role="alert"
              className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-700 dark:text-red-300"
            >
              {forcePwdErr}
            </div>
          )}

          <div className="space-y-3.5 text-xs">
            <label className="block space-y-1.5">
              <span className="font-medium text-[var(--text-secondary)]">Temporary Password</span>
              <PasswordInput
                required
                value={forceCurPwd}
                onChange={(e) => setForceCurPwd(e.target.value)}
                autoComplete="current-password"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-canvas)] text-[var(--text-primary)]"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="font-medium text-[var(--text-secondary)]">New Password (min 10 chars)</span>
              <PasswordInput
                required
                minLength={10}
                value={forceNewPwd}
                onChange={(e) => setForceNewPwd(e.target.value)}
                autoComplete="new-password"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-canvas)] text-[var(--text-primary)]"
              />
            </label>
            <label className="block space-y-1.5">
              <span className="font-medium text-[var(--text-secondary)]">Confirm New Password</span>
              <PasswordInput
                required
                minLength={10}
                value={forceConfirmPwd}
                onChange={(e) => setForceConfirmPwd(e.target.value)}
                autoComplete="new-password"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-canvas)] text-[var(--text-primary)]"
              />
            </label>
          </div>

          <div className="flex items-center justify-between gap-2 pt-2">
            <button
              type="button"
              onClick={async () => {
                await storageService.logout();
                setBootstrap(null);
              }}
              className="px-4 py-2.5 rounded-xl border border-[var(--border-subtle)] text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              Sign Out
            </button>
            <button
              type="submit"
              disabled={forcePwdBusy}
              className="px-5 py-2.5 rounded-xl text-xs font-semibold text-white disabled:opacity-50"
              style={{ backgroundColor: 'var(--brand-primary)' }}
            >
              {forcePwdBusy ? 'Updating...' : 'Save Password & Enter ERP'}
            </button>
          </div>
        </form>
      </div>
    );
  }

  const unreadCount = bootstrap.notifications.filter((n) => !n.read).length;

  async function handleSwitchCompany(nextCompanyId: string, nextConsolidated: boolean) {
    storageService.savePreferences({
      language,
      currency,
      theme,
      activeCompanyId: nextCompanyId,
      consolidatedMode: nextConsolidated,
    });
    setActiveCompanyId(nextCompanyId);
    setConsolidatedMode(nextConsolidated);
    try {
      const updated = await storageService.fetchBootstrap(nextCompanyId, nextConsolidated);
      setBootstrap(updated);
    } catch {
      // keep state
    }
  }

  return (
    <div className="min-h-screen bg-[var(--surface-canvas)] text-[var(--text-primary)] flex flex-col">
      {gmpQuotaBanner}

      <div className="flex-1 flex min-h-0">
        {/* Desktop Sidebar: strictly neutral #F8FAFC / #0B0D12 so blue logo stands out without extra shadows */}
        {!focusMode && (
        <aside
          className={`hidden lg:flex ${
            sidebarCollapsed ? 'lg:w-20' : 'lg:w-64'
          } lg:flex-col border-r border-[var(--border-subtle)] bg-[var(--surface-sidebar)] shrink-0 transition-all no-print print:hidden lg:sticky lg:top-0 lg:h-screen`}
        >
          <div
            className={`border-b border-[var(--border-subtle)] ${
              sidebarCollapsed
                ? 'py-2.5 px-2 flex flex-col items-center justify-center gap-2'
                : 'h-16 px-3 flex items-center justify-between gap-2'
            }`}
          >
            <button
              type="button"
              onClick={() => navigateApp('home')}
              aria-label="MinMax Family – ERP Home"
              className={`flex items-center py-1 rounded-md focus-visible:outline-2 focus-visible:outline-[var(--brand-primary)] ${
                sidebarCollapsed ? 'justify-center w-full' : 'min-w-0 flex-1 overflow-hidden'
              }`}
            >
              {sidebarCollapsed ? (
                <BrandLogo
                  variant="auto"
                  lightSrc={bootstrap.brandKit.logoFullLightUrl}
                  darkSrc={bootstrap.brandKit.logoFullDarkUrl}
                  alt="MinMax Family – ERP Home"
                  showBrandText={false}
                  imgClassName="h-5 w-auto max-w-[52px]"
                />
              ) : (
                <BrandLogo
                  variant="auto"
                  lightSrc={bootstrap.brandKit.logoFullLightUrl}
                  darkSrc={bootstrap.brandKit.logoFullDarkUrl}
                  alt="MinMax Family – ERP Home"
                  brandText="MinMax Family"
                  className="gap-2 min-w-0 max-w-full"
                  imgClassName="h-7 w-auto shrink-0"
                  brandTextClassName="text-[13px] truncate"
                />
              )}
            </button>
            <div className={`flex items-center shrink-0 ${sidebarCollapsed ? 'justify-center' : 'gap-0.5'}`}>
              {!sidebarCollapsed && (
                <button
                  type="button"
                  title="Open Public Website"
                  aria-label="Open Public Website"
                  onClick={() => navigatePublic('/')}
                  className="w-7 h-7 inline-flex items-center justify-center rounded-md hover:bg-[var(--surface-elevated)] text-[var(--text-secondary)] hover:text-[var(--brand-interactive)] transition-colors"
                >
                  <Globe className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                </button>
              )}
              <button
                type="button"
                aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                onClick={() => setSidebarCollapsed((c) => !c)}
                className="w-7 h-7 inline-flex items-center justify-center rounded-md hover:bg-[var(--surface-elevated)] text-[var(--text-secondary)] transition-colors"
              >
                {sidebarCollapsed ? (
                  <PanelLeftOpen className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                ) : (
                  <PanelLeftClose className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          <nav aria-label="ERP Modules" className="flex-1 overflow-y-auto no-scrollbar p-3 space-y-4">
            {ERP_OFFICE_GROUPS.map((group) => {
              const accessibleItems = group.items.filter((item) =>
                canAccessModule(bootstrap.viewer as any, item.id)
              );
              if (accessibleItems.length === 0) return null;
              return (
                <div key={group.id}>
                  {!sidebarCollapsed && (
                    <div className="px-3 pb-1 text-[11px] font-semibold tracking-wide text-slate-400">
                      {language === 'bn' ? group.labelBn : group.labelEn}
                    </div>
                  )}
                  <div className="space-y-0.5">
                    {accessibleItems.map((item) => {
                      const Icon = item.icon;
                      const active = activeModule === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          title={copy.modules[item.id]}
                          aria-label={copy.modules[item.id]}
                          aria-current={active ? 'page' : undefined}
                          onClick={() => navigateApp(item.id)}
                          className={`h-9 w-full flex items-center ${
                            sidebarCollapsed ? 'justify-center px-0' : 'justify-between gap-2 px-3'
                          } rounded-md text-xs font-medium transition-colors ${
                            active
                              ? 'text-white'
                              : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#181C26]'
                          }`}
                          style={active ? { backgroundColor: 'var(--brand-primary)' } : undefined}
                        >
                          {sidebarCollapsed ? (
                            <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                          ) : (
                            <span className="flex items-center gap-2.5 min-w-0 flex-1">
                              <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                              <span className="truncate leading-none">{copy.modules[item.id]}</span>
                            </span>
                          )}
                          {!sidebarCollapsed && item.id === 'notifications' && unreadCount > 0 && (
                            <span className="font-mono text-[11px] tabular-nums leading-none shrink-0">
                              {unreadCount}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </nav>

          {/* Active User Footer */}
          <div className="p-3 border-t border-[var(--border-subtle)] space-y-2">
            {(() => {
              const avatarUrl =
                bootstrap.viewer.photoDataUrl ||
                (bootstrap.viewer.role === 'MD'
                  ? bootstrap.siteSettings?.commanderProfile?.photoDataUrl
                  : null);
              if (sidebarCollapsed) {
                return avatarUrl ? (
                  <div className="flex justify-center">
                    <img
                      src={avatarUrl}
                      alt={language === 'bn' ? bootstrap.viewer.nameBn : bootstrap.viewer.nameEn}
                      className="w-8 h-8 rounded-full object-cover object-[center_14%] border border-[var(--border-subtle)]"
                    />
                  </div>
                ) : null;
              }
              return (
                <div className="px-1 text-xs min-w-0 flex items-center gap-2.5">
                  {avatarUrl && (
                    <img
                      src={avatarUrl}
                      alt={language === 'bn' ? bootstrap.viewer.nameBn : bootstrap.viewer.nameEn}
                      className="w-9 h-9 rounded-full object-cover object-[center_14%] border border-[var(--border-subtle)] shrink-0 shadow-xs"
                    />
                  )}
                  <div className="min-w-0">
                    <div className="font-semibold truncate">
                      {language === 'bn' ? bootstrap.viewer.nameBn : bootstrap.viewer.nameEn}
                    </div>
                    <div className="text-[var(--text-secondary)] truncate">
                      {(bootstrap.viewer as any).accessRole || copy.roles[bootstrap.viewer.role]}
                      {(bootstrap.viewer as any).unit ? ` · ${(bootstrap.viewer as any).unit}` : ''}
                    </div>
                  </div>
                </div>
              );
            })()}

            <button
              type="button"
              title={copy.common.signOut}
              aria-label={copy.common.signOut}
              onClick={async () => {
                await storageService.logout();
                setBootstrap(null);
              }}
              className={`h-9 w-full inline-flex items-center justify-center gap-2 ${
                sidebarCollapsed ? 'px-0' : 'px-3'
              } text-xs font-medium rounded-md border border-[var(--border-subtle)] hover:bg-[var(--surface-elevated)] transition-colors`}
            >
              <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
              {!sidebarCollapsed && <span className="truncate leading-none">{copy.common.signOut}</span>}
            </button>
          </div>
        </aside>
        )}

        {/* Main Workspace Column */}
        <div className="flex-1 flex flex-col min-w-0">
          {/* Workspace Header */}
          <header className="min-h-14 px-4 sm:px-6 py-2 border-b border-[var(--border-subtle)] bg-[var(--surface-card)] flex flex-wrap items-center justify-between gap-3 no-print print:hidden">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                aria-label="Open navigation menu"
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden p-1.5 rounded border border-[var(--border-subtle)]"
              >
                <Menu className="w-4 h-4" />
              </button>
              <div className="lg:hidden shrink-0">
                <BrandLogo
                  variant="auto"
                  lightSrc={bootstrap.brandKit.logoFullLightUrl}
                  darkSrc={bootstrap.brandKit.logoFullDarkUrl}
                  alt="MinMax Family"
                  brandText="MinMax Family"
                  brandTextClassName="text-sm"
                  imgClassName="h-7 w-auto"
                />
              </div>
              <div className="text-xs text-[var(--text-secondary)] truncate">
                <span>ERP</span>
                <span aria-hidden="true"> / </span>
                <span className="font-semibold text-[var(--text-primary)]">
                  {copy.modules[activeModule]}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {/* Group Company Switcher */}
              <select
                aria-label="Switch MinMax Family concern"
                value={bootstrap.activeCompanyId}
                onChange={(e) => handleSwitchCompany(e.target.value, consolidatedMode)}
                className="px-2.5 py-1.5 text-xs rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] max-w-[190px]"
              >
                {bootstrap.companies.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nameEn}
                  </option>
                ))}
              </select>

              {bootstrap.roleCapabilities.canViewConsolidatedGroup && (
                <label className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] cursor-pointer whitespace-nowrap shrink-0">
                  <input
                    type="checkbox"
                    checked={consolidatedMode}
                    onChange={(e) => handleSwitchCompany(activeCompanyId, e.target.checked)}
                  />
                  <span>Consolidated</span>
                </label>
              )}

              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                aria-label="Open global search"
                className="inline-flex items-center gap-2 px-3 py-1.5 text-xs rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] text-[var(--text-secondary)] hover:bg-[var(--surface-elevated)] whitespace-nowrap"
              >
                <Search className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Search</span>
                <span className="font-mono text-[10px] text-slate-400">⌘K</span>
              </button>

              <button
                type="button"
                onClick={() => setFocusMode((prev) => !prev)}
                title={focusMode ? 'Exit Focus Mode' : 'Enter Focus Mode'}
                aria-label={focusMode ? 'Exit Focus Mode' : 'Enter Focus Mode'}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs rounded-lg border transition-colors whitespace-nowrap ${
                  focusMode
                    ? 'border-[var(--brand-primary)] bg-[var(--brand-primary)] text-white'
                    : 'border-[var(--border-subtle)] hover:bg-[var(--surface-elevated)] text-[var(--text-secondary)]'
                }`}
              >
                {focusMode ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                <span className="hidden md:inline">{focusMode ? 'Exit Focus' : 'Focus'}</span>
              </button>

              <button
                type="button"
                onClick={() => setLanguage((l) => (l === 'en' ? 'bn' : 'en'))}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--surface-elevated)] whitespace-nowrap"
              >
                <Languages className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{language === 'en' ? 'বাংলা' : 'EN'}</span>
              </button>

              <button
                type="button"
                aria-label="Toggle dark or light theme"
                onClick={() => setTheme((th) => (th === 'dark' ? 'light' : 'dark'))}
                className="p-1.5 rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--surface-elevated)]"
              >
                {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
            </div>
          </header>

          {/* Main Viewport */}
          <main className="flex-1 p-4 sm:p-6 lg:p-8 pb-16 print:pb-0 max-w-7xl w-full mx-auto">
            {(isOfflineMode || !isOnline || pendingSyncCount > 0) && (
              <div
                data-testid="offline-pending-sync-banner"
                className="mb-4 rounded-2xl border border-amber-500/35 bg-amber-500/10 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-800 dark:text-amber-200 print:hidden"
              >
                <div className="inline-flex items-center gap-2 font-semibold">
                  <CloudOff className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>
                    {pendingSyncCount > 0
                      ? `Saved Offline (Pending Sync) · ${pendingSyncCount} item${pendingSyncCount === 1 ? '' : 's'} queued`
                      : 'Offline Mode — Viewing last-synced workspace snapshot'}
                  </span>
                </div>
                {isOnline && pendingSyncCount > 0 && (
                  <button
                    type="button"
                    onClick={() => void replayPendingOfflineQueue(bootstrap)}
                    className="px-3 py-1 rounded-xl bg-amber-600 text-white text-[11px] font-semibold hover:bg-amber-700 cursor-pointer"
                  >
                    Sync Now
                  </button>
                )}
              </div>
            )}

            {showPinSetupModal && !isOfflineMode && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 print:hidden">
                <div className="w-full max-w-md rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-6 shadow-2xl space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h2 className="text-base font-bold text-[var(--text-primary)]">
                        Set Up Offline PIN Vault
                      </h2>
                      <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                        Create a 4–6 digit PIN to unlock your cached workspace snapshot if the internet drops. Only a salted PBKDF2 hash is stored (7-day validity, 5-attempt lockout).
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowPinSetupModal(false)}
                      className="p-1.5 rounded-lg hover:bg-[var(--surface-elevated)] text-[var(--text-secondary)]"
                      aria-label="Skip Offline PIN setup"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {setupPinErr && (
                    <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
                      {setupPinErr}
                    </div>
                  )}

                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      setSetupPinErr(null);
                      if (!/^\d{4,6}$/.test(setupPin)) {
                        setSetupPinErr('Enter a 4 to 6 digit numeric PIN.');
                        return;
                      }
                      if (setupPin !== setupPinConfirm) {
                        setSetupPinErr('PIN entries do not match.');
                        return;
                      }
                      setSetupPinBusy(true);
                      try {
                        const profile = {
                          userId: bootstrap.viewer.id,
                          name: bootstrap.viewer.nameEn,
                          email: bootstrap.viewer.email,
                          role: bootstrap.viewer.role,
                          department: bootstrap.viewer.departmentId || bootstrap.viewer.unit || 'HQ',
                          permissions: [],
                        };
                        let passkeyCredId: string | undefined;
                        if (enrollPasskeyChecked && passkeyAvailable) {
                          passkeyCredId = (await registerOptionalOfflinePasskey(profile)) || undefined;
                        }
                        await saveOfflinePinVault({
                          profile,
                          pin: setupPin,
                          passkeyCredentialId: passkeyCredId,
                        });
                        await saveOfflineSnapshot(bootstrap.viewer.id, bootstrap);
                        setShowPinSetupModal(false);
                        setSetupPin('');
                        setSetupPinConfirm('');
                      } catch (err) {
                        setSetupPinErr((err as Error).message || 'Could not configure Offline PIN.');
                      } finally {
                        setSetupPinBusy(false);
                      }
                    }}
                    className="space-y-3"
                  >
                    <label className="block space-y-1 text-xs">
                      <span className="font-medium text-[var(--text-secondary)]">New Offline PIN (4–6 digits)</span>
                      <input
                        type="password"
                        inputMode="numeric"
                        maxLength={6}
                        required
                        value={setupPin}
                        onChange={(e) => setSetupPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="••••"
                        className="w-full px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-canvas)] font-mono tracking-widest text-sm text-[var(--text-primary)]"
                      />
                    </label>
                    <label className="block space-y-1 text-xs">
                      <span className="font-medium text-[var(--text-secondary)]">Confirm Offline PIN</span>
                      <input
                        type="password"
                        inputMode="numeric"
                        maxLength={6}
                        required
                        value={setupPinConfirm}
                        onChange={(e) => setSetupPinConfirm(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="••••"
                        className="w-full px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-canvas)] font-mono tracking-widest text-sm text-[var(--text-primary)]"
                      />
                    </label>
                    {passkeyAvailable && (
                      <label className="inline-flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={enrollPasskeyChecked}
                          onChange={(e) => setEnrollPasskeyChecked(e.target.checked)}
                        />
                        <Fingerprint className="w-3.5 h-3.5 text-[var(--brand-bright)]" />
                        <span>Also enroll device Passkey for offline unlock</span>
                      </label>
                    )}
                    <div className="flex items-center justify-end gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setShowPinSetupModal(false)}
                        className="px-3.5 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-elevated)] text-xs font-semibold text-[var(--text-secondary)]"
                      >
                        Skip for Now
                      </button>
                      <button
                        type="submit"
                        disabled={setupPinBusy || setupPin.length < 4}
                        className="px-4 py-2 rounded-xl bg-[var(--brand-primary)] text-white text-xs font-semibold disabled:opacity-60 cursor-pointer"
                      >
                        {setupPinBusy ? 'Securing…' : 'Enable Offline PIN'}
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}

            {bootstrap.viewer.role !== 'MD' && (
              <NonMdLocationStatusBar
                viewer={bootstrap.viewer}
                language={language}
                onUpdated={handleBootstrapUpdated}
              />
            )}

            <Suspense fallback={<ErpDashboardSkeleton contentOnly />}>
            {activeModule === 'home' && (
              <EmployeeHome
                data={bootstrap}
                language={language}
                currency={currency}
                onNavigate={(mod) => navigateApp(mod)}
                onUpdated={handleBootstrapUpdated}
                onOpenNewRequest={() => {
                  setShowNewRequestModal(true);
                  navigateApp('requests');
                }}
              />
            )}

            {activeModule === 'org-chart' && (
              <OrgChartView
                data={bootstrap}
                language={language}
                onCreateDepartment={async (p) =>
                  handleBootstrapUpdated(await storageService.createDepartment({ ...p, companyId: bootstrap.activeCompanyId }))
                }
                onCreateSubDepartment={async (p) =>
                  handleBootstrapUpdated(await storageService.createSubDepartment({ ...p, companyId: bootstrap.activeCompanyId }))
                }
                onReassignSupervisor={async (p) =>
                  handleBootstrapUpdated(await storageService.reassignSupervisor(p))
                }
                onToggleLeave={async (p) =>
                  handleBootstrapUpdated(await storageService.toggleLeaveDelegation(p))
                }
              />
            )}

            {activeModule === 'employees' && (
              <EmployeeDirectory
                data={bootstrap}
                language={language}
                currency={currency}
                onUpdated={handleBootstrapUpdated}
              />
            )}

            {activeModule === 'requests' && (
              <RequestsWorkflowView
                data={bootstrap}
                language={language}
                currency={currency}
                showNewModal={showNewRequestModal}
                onSetShowNewModal={setShowNewRequestModal}
                onCreateRequest={async (p) => {
                  if (isOfflineMode || !navigator.onLine) {
                    const queued = await enqueueMutation({
                      kind: 'request',
                      label: `${p.type}: ${p.title}`,
                      payload: p as unknown as Record<string, unknown>,
                    });
                    const count = await getPendingMutationCount();
                    setPendingSyncCount(count);
                    setAuthNotice(null);
                    try {
                      logCommandFlow({
                        companyId: bootstrap.activeCompanyId,
                        module: inferCommandModuleFromRequest({
                          type: p.type,
                          title: p.title,
                          description: p.description,
                          priority: p.priority,
                        }),
                        command: p.title || p.type,
                        referenceNo: queued.client_event_id,
                        initiatedBy: `${bootstrap.viewer.nameEn} (${bootstrap.viewer.role})`,
                        routedTo: 'Offline Mutation Queue',
                        approvedBy: 'Pending Reconnect',
                        actionTaken: 'Saved Offline (Pending Sync)',
                        nextUser: 'Auto-Sync on Online Event',
                        status: 'Pending',
                        progressPct: 10,
                        reason: 'Queued in IndexedDB with unique event ID.',
                      });
                    } catch {
                      // non-blocking
                    }
                    return;
                  }
                  try {
                    const nextBootstrap = await storageService.createRequest(p);
                    handleBootstrapUpdated(nextBootstrap);
                    try {
                      const newest = nextBootstrap.requests[0];
                      if (newest) {
                        const flow = buildApprovalRequestFlowEntry(
                          newest,
                          nextBootstrap.orgNodes as any,
                          nextBootstrap.departments
                        );
                        logCommandFlow({
                          companyId: newest.companyId,
                          module: flow.module,
                          command: flow.command,
                          referenceNo: flow.referenceNo,
                          initiatedBy: flow.initiatedBy,
                          routedTo: flow.routedTo,
                          approvedBy: flow.approvedBy,
                          actionTaken: 'Submitted',
                          nextUser: flow.nextUser,
                          status: flow.status,
                          progressPct: flow.progressPct,
                          reason: flow.reason,
                          history: flow.history,
                        });
                      }
                    } catch {
                      // never block ERP request creation
                    }
                  } catch (err) {
                    try {
                      logCommandFlow({
                        companyId: bootstrap.activeCompanyId,
                        module: inferCommandModuleFromRequest({
                          type: p.type,
                          title: p.title,
                          description: p.description,
                          priority: p.priority,
                        }),
                        command: p.title || p.type,
                        initiatedBy: `${bootstrap.viewer.nameEn} (${bootstrap.viewer.role})`,
                        routedTo: 'Approval Engine',
                        approvedBy: 'System',
                        actionTaken: 'Failed',
                        nextUser: `Returned to ${bootstrap.viewer.nameEn}`,
                        status: 'Failed',
                        reason: (err as Error).message || 'Request submission failed',
                      });
                    } catch {
                      // non-blocking
                    }
                    throw err;
                  }
                }}
                onActOnRequest={async (id, action, comment) => {
                  const prevReq = bootstrap.requests.find((r) => r.id === id);
                  try {
                    const nextBootstrap = await storageService.actOnRequest(id, action, comment);
                    handleBootstrapUpdated(nextBootstrap);
                    try {
                      const updatedReq = nextBootstrap.requests.find((r) => r.id === id);
                      if (updatedReq) {
                        const flow = buildApprovalRequestFlowEntry(
                          updatedReq,
                          nextBootstrap.orgNodes as any,
                          nextBootstrap.departments
                        );
                        logCommandFlow({
                          companyId: updatedReq.companyId,
                          module: flow.module,
                          command: flow.command,
                          referenceNo: flow.referenceNo,
                          initiatedBy: flow.initiatedBy,
                          routedTo: flow.routedTo,
                          approvedBy: `${bootstrap.viewer.nameEn} (${bootstrap.viewer.role})`,
                          actionTaken: flow.actionTaken,
                          nextUser: flow.nextUser,
                          status: flow.status,
                          progressPct: flow.progressPct,
                          reason: comment.trim() || flow.reason,
                          history: flow.history,
                        });
                      }
                    } catch {
                      // never block approval workflow
                    }
                  } catch (err) {
                    try {
                      if (prevReq) {
                        logCommandFlow({
                          companyId: prevReq.companyId,
                          module: inferCommandModuleFromRequest(prevReq),
                          command: prevReq.title,
                          referenceNo: prevReq.requestNumber,
                          initiatedBy: `${bootstrap.viewer.nameEn} (${bootstrap.viewer.role})`,
                          routedTo: 'Approval Stage Check',
                          approvedBy: `${bootstrap.viewer.nameEn} (${bootstrap.viewer.role})`,
                          actionTaken: `Failed (${action})`,
                          nextUser: 'Unchanged (Blocked)',
                          status: 'Failed',
                          reason: (err as Error).message || 'Approval action failed',
                        });
                      }
                    } catch {
                      // non-blocking
                    }
                    throw err;
                  }
                }}
                onEscalateSla={async () => {
                  const res = await storageService.triggerSlaEscalation();
                  handleBootstrapUpdated(res.bootstrap);
                  try {
                    if (res.escalatedCount > 0) {
                      logCommandFlow({
                        companyId: bootstrap.activeCompanyId,
                        module: 'Urgent Operational & HR',
                        command: `SLA Escalation Sweep (${res.escalatedCount} overdue requests)`,
                        initiatedBy: `${bootstrap.viewer.nameEn} (${bootstrap.viewer.role})`,
                        routedTo: 'Next Authority in Chain of Command',
                        approvedBy: 'SLA Escalation Engine',
                        actionTaken: 'Escalated',
                        nextUser: 'Managing Director / Supervisor',
                        status: 'Pending',
                        progressPct: 70,
                        reason: `Auto-escalated ${res.escalatedCount} overdue approval step(s).`,
                      });
                    }
                  } catch {
                    // non-blocking
                  }
                  return res.escalatedCount;
                }}
                onSaveRule={async (r) => handleBootstrapUpdated(await storageService.saveApprovalRule(r))}
              />
            )}

            {activeModule === 'brand-kit' && (
              <BrandKitAdmin
                data={bootstrap}
                language={language}
                onUpdated={handleBootstrapUpdated}
                onOpenLogoTestSheet={() => navigateApp('brand-test')}
              />
            )}

            {activeModule === 'brand-test' && (
              <LogoTestSheet
                data={bootstrap}
                onBackToBrandKit={() => navigateApp('brand-kit')}
              />
            )}

            {activeModule === 'sales' && (
              <ClientShowcaseManager
                data={bootstrap}
                language={language}
                onUpdated={handleBootstrapUpdated}
                onSendLeadToDesignStudio={(leadId) => {
                  setPendingDesignLeadId(leadId);
                  navigateApp('design-studio');
                }}
              />
            )}

            {activeModule === 'website-cms' && (
              <WebsiteCmsView
                data={bootstrap}
                language={language}
                onUpdated={handleBootstrapUpdated}
              />
            )}

            {activeModule === 'audit-log' && (
              <AuditLogView
                data={bootstrap}
                language={language}
                onVerifyChain={() => storageService.verifyAuditChainIntegrity()}
              />
            )}

            {activeModule === 'users-rbac' && (
              <UsersRbacView data={bootstrap} language={language} />
            )}

            {activeModule === 'notifications' && (
              <NotificationsView
                data={bootstrap}
                language={language}
                onMarkRead={async (id) => handleBootstrapUpdated(await storageService.markNotificationRead(id))}
                onNavigate={(mod) => navigateApp(mod)}
              />
            )}

            {activeModule === 'settings' && (
              <SettingsView
                data={bootstrap}
                language={language}
                currency={currency}
                theme={theme}
                onChangeLanguage={setLanguage}
                onChangeCurrency={setCurrency}
                onChangeTheme={setTheme}
                onExportBackup={async () => {
                  const payload = await storageService.exportBackupJson();
                  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `minmax-erp-backup-${new Date().toISOString().slice(0, 10)}.json`;
                  a.click();
                  URL.revokeObjectURL(url);
                }}
                onImportBackup={async (json) => handleBootstrapUpdated(await storageService.importBackupJson(json))}
                onResetDemo={async () => handleBootstrapUpdated(await storageService.resetDemoData())}
                onOpenWorkspaceHub={() => navigateApp('documents')}
              />
            )}

            {activeModule === 'documents' && (
              <ErrorBoundary fallbackTitle="Document Vault Error">
                <WorkspaceHubView data={bootstrap} language={language} />
              </ErrorBoundary>
            )}

            {activeModule === 'admin' && (
              <ErrorBoundary fallbackTitle="Admin & Facilities Email Inbox Error">
                <AdminModuleView
                  data={bootstrap}
                  language={language}
                  onOpenWorkspaces={() => navigateApp('documents')}
                />
              </ErrorBoundary>
            )}

            {activeModule === 'location-tracker' && (
              <LocationTrackerView data={bootstrap} language={language} />
            )}

            {activeModule === 'hr' && (
              <HrCareersModuleView
                data={bootstrap}
                language={language}
                theme={theme}
                onUpdated={handleBootstrapUpdated}
              />
            )}

            {activeModule === 'supply-chain' && (
              <SupplyChainQrView
                data={bootstrap}
                language={language}
                theme={theme}
                onUpdated={handleBootstrapUpdated}
                onOpenNotifications={() => navigateApp('notifications')}
                onNavigate={navigateApp}
              />
            )}

            {activeModule === 'production' && (
              <ProductionQrView
                data={bootstrap}
                language={language}
                theme={theme}
                onUpdated={handleBootstrapUpdated}
                onNavigate={navigateApp}
              />
            )}

            {activeModule === 'finance' && (
              <FinanceModuleView
                data={bootstrap}
                language={language}
                currency={currency}
                theme={theme}
                onUpdated={handleBootstrapUpdated}
                onToggleConsolidated={(next) => handleSwitchCompany(activeCompanyId, next)}
                onNavigate={navigateApp}
              />
            )}

            {activeModule === 'quality' && (
              <QualityControlView
                data={bootstrap}
                language={language}
                theme={theme}
                onUpdated={handleBootstrapUpdated}
                onNavigate={navigateApp}
              />
            )}

            {ENABLE_COMMAND_MONITOR && activeModule === 'command-monitor' && (
              <CommandMonitorView data={bootstrap} />
            )}

            {activeModule === 'meetings' && (
              <MeetingsModuleView data={bootstrap} language={language} onUpdate={handleBootstrapUpdated} />
            )}

            {activeModule === 'cctv-monitor' && (
              <ErrorBoundary fallbackTitle="CCTV Live Bridge Error">
                <CctvMonitorView data={bootstrap} language={language} onUpdated={handleBootstrapUpdated} />
              </ErrorBoundary>
            )}

            {activeModule === 'chat' && (
              <LiveChatModuleView data={bootstrap} language={language} onUpdate={handleBootstrapUpdated} />
            )}

            {activeModule === 'reports' && (
              <ReportsModuleView data={bootstrap} language={language} onUpdate={handleBootstrapUpdated} />
            )}

            {activeModule === 'integrations' && (
              <AntigravityBridgeView data={bootstrap} language={language} onUpdate={handleBootstrapUpdated} />
            )}

            {activeModule === 'growth-queue' && (
              <GrowthQueueView language={language} />
            )}

            {activeModule === 'mail-bridge' && (
              <MailBridgeView
                language={language}
                data={bootstrap}
                onBootstrapUpdated={handleBootstrapUpdated}
              />
            )}

            {activeModule === 'design-studio' && (
              <ErrorBoundary fallbackTitle="Rack Design & Release Error">
                <DesignStudioView
                  data={bootstrap}
                  language={language}
                  onUpdate={handleBootstrapUpdated}
                  onNavigate={navigateApp}
                  onOpenPublicPreview={(p) => navigatePublic(p)}
                  initialLeadId={pendingDesignLeadId}
                  onClearInitialLead={() => setPendingDesignLeadId(null)}
                  onCreateProcurementPr={(designJobId) => {
                    setPendingProcurementDesignJobId(designJobId);
                    navigateApp('procurement');
                  }}
                />
              </ErrorBoundary>
            )}

            {activeModule === 'procurement' && (
              <ErrorBoundary fallbackTitle="Procurement & Vendor Error">
                <ProcurementStudioView
                  data={bootstrap}
                  language={language}
                  onUpdate={handleBootstrapUpdated}
                  onNavigate={navigateApp}
                  initialDesignJobId={pendingProcurementDesignJobId}
                  onClearInitialDesignJob={() => setPendingProcurementDesignJobId(null)}
                />
              </ErrorBoundary>
            )}
            </Suspense>
          </main>
        </div>
      </div>

      <Suspense fallback={null}>
        <BottomLiveChat
          data={bootstrap}
          language={language}
          sidebarOffsetClass={focusMode ? 'left-0' : sidebarCollapsed ? 'lg:left-20' : 'lg:left-64'}
        />
      </Suspense>

      <ScrollUpDownControl routeKey={`erp-${activeModule}`} />

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden bg-black/60 flex"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileMenuOpen(false);
          }}
        >
          <div className="w-72 bg-[var(--surface-sidebar)] h-full flex flex-col p-4 space-y-4 overflow-y-auto no-scrollbar">
            <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
              <BrandLogo
                variant="auto"
                lightSrc={bootstrap.brandKit.logoFullLightUrl}
                darkSrc={bootstrap.brandKit.logoFullDarkUrl}
                alt="MinMax Rack Industry Ltd."
                imgClassName="h-9 w-auto"
              />
              <button
                type="button"
                aria-label="Close navigation menu"
                onClick={() => setMobileMenuOpen(false)}
                className="w-8 h-8 inline-flex items-center justify-center rounded-md hover:bg-[var(--surface-elevated)] text-[var(--text-secondary)] shrink-0"
              >
                <X className="w-4 h-4 shrink-0" aria-hidden="true" />
              </button>
            </div>
            <nav aria-label="ERP Mobile Modules" className="space-y-4 flex-1">
              {ERP_OFFICE_GROUPS.map((group) => {
                const accessibleItems = group.items.filter((item) =>
                  canAccessModule(bootstrap.viewer as any, item.id)
                );
                if (accessibleItems.length === 0) return null;
                return (
                  <div key={group.id} className="space-y-1">
                    <div className="px-3 pb-0.5 text-[11px] font-semibold tracking-wide text-slate-400">
                      {language === 'bn' ? group.labelBn : group.labelEn}
                    </div>
                    {accessibleItems.map((item) => {
                      const Icon = item.icon;
                      const active = activeModule === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          aria-current={active ? 'page' : undefined}
                          onClick={() => navigateApp(item.id)}
                          className={`h-9 w-full flex items-center justify-between gap-2 px-3 rounded-md text-xs font-medium transition-colors ${
                            active
                              ? 'text-white'
                              : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#181C26]'
                          }`}
                          style={active ? { backgroundColor: 'var(--brand-primary)' } : undefined}
                        >
                          <span className="flex items-center gap-2.5 min-w-0 flex-1">
                            <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                            <span className="truncate leading-none">{copy.modules[item.id]}</span>
                          </span>
                          {item.id === 'notifications' && unreadCount > 0 && (
                            <span className="font-mono text-[11px] tabular-nums leading-none shrink-0">
                              {unreadCount}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </nav>
            <button
              type="button"
              onClick={async () => {
                setMobileMenuOpen(false);
                await storageService.logout();
                setBootstrap(null);
              }}
              className="h-9 w-full inline-flex items-center justify-center gap-2 px-3 text-xs font-medium rounded-md border border-[var(--border-subtle)] hover:bg-[var(--surface-elevated)] transition-colors shrink-0"
            >
              <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="truncate leading-none">{copy.common.signOut}</span>
            </button>
          </div>
        </div>
      )}

      <CommandPalette
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        data={bootstrap}
        language={language}
        onNavigate={(mod) => navigateApp(mod)}
        onOpenNewRequest={() => {
          setShowNewRequestModal(true);
          navigateApp('requests');
        }}
        focusMode={focusMode}
        onToggleFocusMode={() => setFocusMode((prev) => !prev)}
      />
    </div>
  );
}
