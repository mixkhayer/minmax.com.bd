import React, { Suspense, lazy, useCallback, useEffect, useState } from 'react';
import {
  Bell,
  Building2,
  Cctv,
  CheckSquare,
  ClipboardList,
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
} from 'lucide-react';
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
  { id: 'settings', icon: Settings },
];

const SUITE_NAV: Array<{ id: ModuleId; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'sales', icon: TrendingUp },
  { id: 'website-cms', icon: Globe },
  { id: 'finance', icon: Wallet },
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

function parseRouteFromPath(pathname: string): { isApp: boolean; moduleId: ModuleId; publicPath: string } {
  const normalized = pathname === '/' ? '/' : pathname.replace(/\/+$/, '');
  if (!normalized.startsWith('/app')) {
    return { isApp: false, moduleId: 'home', publicPath: normalizePublicRoutePath(normalized || '/') };
  }
  const restParts = normalized.replace(/^\/app\/?/, '').split('/').filter(Boolean);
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
  const activeColors = bootstrap?.brandKit.colors ?? siteData?.brandKit.colors ?? DEFAULT_LOGO_PALETTE;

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
      document.title = getTitleForPublicPath(publicPath, siteData?.companyProfile.brandName || 'MinMax Family');
    } else {
      document.title = `ERP Workspace — ${copy.modules[activeModule]} | MinMax Family`;
    }
  }, [isAppRoute, publicPath, activeModule, siteData, copy.modules]);

  useEffect(() => {
    const lightUrl =
      (isAppRoute ? bootstrap?.brandKit.logoFullLightUrl : siteData?.brandKit.logoFullLightUrl) ||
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

  useEffect(() => {
    refreshPublicSite();

    if (storageService.hasSession()) {
      storageService
        .fetchBootstrap(activeCompanyId, consolidatedMode)
        .then((payload) => setBootstrap(payload))
        .catch(() => {
          storageService.clearSession();
          setBootstrap(null);
        })
        .finally(() => setLoadingSession(false));
    } else {
      setLoadingSession(false);
    }
  }, [refreshPublicSite, activeCompanyId, consolidatedMode]);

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
    const nextPath = mod === 'brand-test' ? '/app/brand/test' : `/app/${mod}`;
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
        <PublicConfigurator
          siteData={siteData}
          language={language}
          currency={currency}
          dimUnit={dimUnit}
          weightUnit={weightUnit}
          onNavigate={navigatePublic}
        />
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
    return <BrandedSplash />;
  }

  if (!bootstrap) {
    return (
      <Suspense fallback={<BrandedSplash />}>
        <ErpLogin
          language={language}
          environment={environment}
          onAuthenticated={(payload) => {
            setBootstrap(payload);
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
          <div className="h-16 px-3 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => navigateApp('home')}
              aria-label="MinMax Family – ERP Home"
              className="flex items-center py-1 min-w-0 flex-1 overflow-hidden"
            >
              {sidebarCollapsed ? (
                <BrandLogo
                  variant="auto"
                  lightSrc={bootstrap.brandKit.logoFullLightUrl}
                  darkSrc={bootstrap.brandKit.logoFullDarkUrl}
                  alt="MinMax Family – ERP Home"
                  showBrandText={false}
                  imgClassName="h-5 w-auto max-w-[46px]"
                />
              ) : (
                <BrandLogo
                  variant="auto"
                  lightSrc={bootstrap.brandKit.logoFullLightUrl}
                  darkSrc={bootstrap.brandKit.logoFullDarkUrl}
                  alt="MinMax Family – ERP Home"
                  brandText="MinMax Family"
                  className="gap-2 min-w-0 max-w-full"
                  imgClassName="h-7 w-auto"
                  brandTextClassName="text-[13px]"
                />
              )}
            </button>
            <div className="flex items-center gap-0.5 shrink-0">
              {!sidebarCollapsed && (
                <button
                  type="button"
                  title="Open Public Website"
                  aria-label="Open Public Website"
                  onClick={() => navigatePublic('/')}
                  className="p-1.5 rounded hover:bg-[var(--surface-elevated)] text-[var(--text-secondary)] hover:text-[var(--brand-interactive)] transition-colors"
                >
                  <Globe className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
              <button
                type="button"
                aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                onClick={() => setSidebarCollapsed((c) => !c)}
                className="p-1.5 rounded hover:bg-[var(--surface-elevated)] text-[var(--text-secondary)]"
              >
                {sidebarCollapsed ? <PanelLeftOpen className="w-3.5 h-3.5" /> : <PanelLeftClose className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          <nav aria-label="ERP Modules" className="flex-1 overflow-y-auto no-scrollbar p-3 space-y-5">
            <div>
              {!sidebarCollapsed && (
                <div className="px-2.5 pb-1.5 text-[11px] font-semibold text-slate-400">
                  {copy.common.phase1Foundation}
                </div>
              )}
              <div className="space-y-0.5">
                {PHASE1_NAV.filter((item) => canAccessModule(bootstrap.viewer as any, item.id)).map((item) => {
                  const Icon = item.icon;
                  const active = activeModule === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      title={copy.modules[item.id]}
                      onClick={() => navigateApp(item.id)}
                      className={`w-full flex items-center ${
                        sidebarCollapsed ? 'justify-center px-2' : 'justify-between px-2.5'
                      } py-2 rounded-md text-xs font-medium transition-colors ${
                        active
                          ? 'text-white'
                          : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#181C26]'
                      }`}
                      style={active ? { backgroundColor: 'var(--brand-primary)' } : undefined}
                    >
                      <span className="flex items-center gap-2.5 truncate">
                        <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                        {!sidebarCollapsed && <span className="truncate">{copy.modules[item.id]}</span>}
                      </span>
                      {!sidebarCollapsed && item.id === 'notifications' && unreadCount > 0 && (
                        <span className="font-mono text-[11px] tabular-nums">{unreadCount}</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              {!sidebarCollapsed && (
                <div className="px-2.5 pb-1.5 text-[11px] font-semibold text-slate-400">
                  {copy.common.comingPhase}
                </div>
              )}
              <div className="space-y-0.5">
                {SUITE_NAV.filter((item) => canAccessModule(bootstrap.viewer as any, item.id)).map((item) => {
                  const Icon = item.icon;
                  const active = activeModule === item.id;
                  const isLiveModule =
                    item.id === 'sales' ||
                    item.id === 'website-cms' ||
                    item.id === 'finance' ||
                    item.id === 'quality' ||
                    item.id === 'supply-chain' ||
                    item.id === 'production' ||
                    item.id === 'admin' ||
                    item.id === 'documents' ||
                    item.id === 'hr' ||
                    item.id === 'meetings' ||
                    item.id === 'cctv-monitor' ||
                    item.id === 'chat' ||
                    item.id === 'reports' ||
                    item.id === 'integrations' ||
                    item.id === 'command-monitor';
                  return (
                    <button
                      key={item.id}
                      type="button"
                      title={copy.modules[item.id]}
                      onClick={() => navigateApp(item.id)}
                      className={`w-full flex items-center ${
                        sidebarCollapsed ? 'justify-center px-2' : 'justify-between px-2.5'
                      } gap-2 py-2 rounded-md text-xs font-medium transition-colors ${
                        active
                          ? 'text-white'
                          : isLiveModule
                          ? 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#181C26]'
                          : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#181C26]/70'
                      }`}
                      style={active ? { backgroundColor: 'var(--brand-primary)' } : undefined}
                    >
                      <span className="flex items-center gap-2.5 truncate">
                        <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                        {!sidebarCollapsed && <span className="truncate">{copy.modules[item.id]}</span>}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </nav>

          {/* Active User Footer */}
          <div className="p-3 border-t border-[var(--border-subtle)] space-y-2">
            {!sidebarCollapsed && (
              <div className="text-xs">
                <div className="font-semibold truncate">
                  {language === 'bn' ? bootstrap.viewer.nameBn : bootstrap.viewer.nameEn}
                </div>
                <div className="text-[var(--text-secondary)] truncate">
                  {(bootstrap.viewer as any).accessRole || copy.roles[bootstrap.viewer.role]}
                  {(bootstrap.viewer as any).unit ? ` · ${(bootstrap.viewer as any).unit}` : ''}
                </div>
              </div>
            )}

            <button
              type="button"
              title={copy.common.signOut}
              onClick={async () => {
                await storageService.logout();
                setBootstrap(null);
              }}
              className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 text-xs font-medium rounded-lg border border-[var(--border-subtle)] hover:bg-[var(--surface-elevated)]"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              {!sidebarCollapsed && <span>{copy.common.signOut}</span>}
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
                <label className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs rounded border border-[var(--border-subtle)] bg-[var(--surface-canvas)] cursor-pointer">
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
            {bootstrap.viewer.role !== 'MD' && (
              <NonMdLocationStatusBar
                viewer={bootstrap.viewer}
                language={language}
                onUpdated={handleBootstrapUpdated}
              />
            )}

            <Suspense fallback={<BrandedSplash compact />}>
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
              <ErrorBoundary fallbackTitle="Document Vault & Google Workspace Error">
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
              />
            )}

            {activeModule === 'production' && (
              <ProductionQrView
                data={bootstrap}
                language={language}
                theme={theme}
                onUpdated={handleBootstrapUpdated}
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
              />
            )}

            {activeModule === 'quality' && (
              <QualityControlView
                data={bootstrap}
                language={language}
                theme={theme}
                onUpdated={handleBootstrapUpdated}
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
        <div className="fixed inset-0 z-50 lg:hidden bg-black/60 flex">
          <div className="w-72 bg-[var(--surface-sidebar)] h-full flex flex-col p-4 space-y-4 overflow-y-auto no-scrollbar">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
              <BrandLogo
                variant="auto"
                lightSrc={bootstrap.brandKit.logoFullLightUrl}
                darkSrc={bootstrap.brandKit.logoFullDarkUrl}
                alt="MinMax Rack Industry Ltd."
                imgClassName="h-9 w-auto"
              />
              <button type="button" aria-label="Close navigation menu" onClick={() => setMobileMenuOpen(false)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-1">
              {[...PHASE1_NAV, ...SUITE_NAV]
                .filter((item) => canAccessModule(bootstrap.viewer as any, item.id))
                .map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigateApp(item.id)}
                    className={`w-full text-left px-3 py-2 rounded text-xs font-medium ${
                      activeModule === item.id
                        ? 'text-white'
                        : 'text-slate-700 dark:text-slate-300'
                    }`}
                    style={activeModule === item.id ? { backgroundColor: 'var(--brand-primary)' } : undefined}
                  >
                    {copy.modules[item.id]}
                  </button>
                ))}
            </div>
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
