import { PublicSitePayload } from './types';

export type PublicClientItem = PublicSitePayload['clients'][number];

export interface ClientFilterCriteria {
  industry?: string;
  country?: string;
  projectType?: string;
  sheetNumber?: number | null;
  search?: string;
  featuredOnly?: boolean;
}

export function extractClientFilterOptions(clients: PublicClientItem[]): {
  industries: string[];
  countries: string[];
  projectTypes: string[];
} {
  const industries = Array.from(new Set(clients.map((c) => c.industry).filter(Boolean))).sort((a, b) =>
    a.localeCompare(b)
  );
  const countries = Array.from(new Set(clients.map((c) => c.country).filter(Boolean))).sort((a, b) =>
    a.localeCompare(b)
  );
  const projectTypes = Array.from(new Set(clients.map((c) => c.projectType).filter(Boolean))).sort((a, b) =>
    a.localeCompare(b)
  );
  return { industries, countries, projectTypes };
}

export function filterPublicClients(
  clients: PublicClientItem[],
  criteria: ClientFilterCriteria
): PublicClientItem[] {
  const q = (criteria.search ?? '').trim().toLowerCase();
  return clients.filter((client) => {
    if (criteria.industry && client.industry !== criteria.industry) return false;
    if (criteria.country && client.country !== criteria.country) return false;
    if (criteria.projectType && client.projectType !== criteria.projectType) return false;
    if (criteria.sheetNumber && client.logoSheetNumber !== criteria.sheetNumber) return false;
    if (criteria.featuredOnly && !client.featured) return false;
    if (q) {
      const haystack = [
        client.displayName,
        client.industry,
        client.country,
        client.projectType,
        client.logoSheet ?? '',
        String(client.firstProjectYear),
        client.testimonial?.quoteEn ?? '',
        client.testimonial?.quoteBn ?? '',
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });
}

/**
 * Repeats the base client list enough times to ensure one half of the marquee track
 * exceeds typical desktop viewport width so -50% infinite translation remains seamless.
 */
export function buildMarqueeHalfTrack(clients: PublicClientItem[], minItems = 6): PublicClientItem[] {
  if (clients.length === 0) return [];
  if (clients.length >= minItems) return clients;
  const repeated: PublicClientItem[] = [];
  while (repeated.length < minItems) {
    for (const item of clients) {
      repeated.push(item);
      if (repeated.length >= minItems && repeated.length % clients.length === 0) break;
    }
  }
  return repeated;
}

export interface ClientActivityFilter {
  clientId?: string | null;
  search?: string;
}

/**
 * Filters ERP immutable audit log entries to client showcase events, newest first.
 */
export function filterClientActivityLogs<
  T extends { action: string; entityType: string; entityId: string; summary: string; actorName: string; timestamp: string }
>(logs: T[], filter: ClientActivityFilter = {}): T[] {
  const q = (filter.search ?? '').trim().toLowerCase();
  return [...logs]
    .filter((entry) => {
      const isShowcase = entry.action === 'CLIENT_SHOWCASE' || entry.entityType === 'ClientShowcase';
      if (!isShowcase) return false;
      if (filter.clientId) {
        const entityMatches =
          entry.entityId === filter.clientId ||
          entry.entityId.split(',').map((s) => s.trim()).includes(filter.clientId);
        if (!entityMatches) return false;
      }
      if (q) {
        const text = `${entry.summary} ${entry.actorName} ${entry.entityId}`.toLowerCase();
        if (!text.includes(q)) return false;
      }
      return true;
    })
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
}

