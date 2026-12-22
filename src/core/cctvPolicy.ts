import {
  CctvBridgeType,
  CctvCamera,
  CctvCameraStatus,
  CctvLocation,
  CctvProtocol,
  Employee,
  RoleLevel,
} from './types';

export const CCTV_ADMIN_ROLES: RoleLevel[] = ['MD', 'IT_ADMIN'];

export const CCTV_DEFAULT_VIEWER_ROLES: RoleLevel[] = [
  'MD',
  'DIRECTOR',
  'IT_ADMIN',
  'INTERNAL_AUDIT',
];

export const CCTV_AUTHORIZED_DEPT_HEAD_DEPTS = new Set<string>([
  'dept-hr',
  'dept-admin',
  'dept-prod',
  'dept-qc',
]);

export function canAccessCctvModule(
  viewer: Pick<Employee, 'role' | 'departmentId'>
): boolean {
  if (CCTV_DEFAULT_VIEWER_ROLES.includes(viewer.role)) return true;
  if (viewer.role === 'DEPT_HEAD' && CCTV_AUTHORIZED_DEPT_HEAD_DEPTS.has(viewer.departmentId)) {
    return true;
  }
  return false;
}

export function canManageCctvBridge(
  viewer: Pick<Employee, 'role'>
): boolean {
  return CCTV_ADMIN_ROLES.includes(viewer.role);
}

export function canUserViewCamera(
  viewer: Pick<Employee, 'id' | 'role' | 'departmentId'>,
  camera: Pick<CctvCamera, 'allowedRoles' | 'allowedDepartmentIds' | 'allowedEmployeeIds'>
): boolean {
  if (viewer.role === 'MD' || viewer.role === 'IT_ADMIN') return true;
  if (!canAccessCctvModule(viewer)) return false;
  if (Array.isArray(camera.allowedEmployeeIds) && camera.allowedEmployeeIds.includes(viewer.id)) {
    return true;
  }
  if (Array.isArray(camera.allowedRoles) && camera.allowedRoles.includes(viewer.role)) {
    return true;
  }
  if (
    Array.isArray(camera.allowedDepartmentIds) &&
    camera.allowedDepartmentIds.includes(viewer.departmentId)
  ) {
    return true;
  }
  return false;
}

/**
 * Validates a browser-playable CCTV stream URL (HLS, WebRTC WHEP, MJPEG, or snapshot).
 * Strictly permits only http: and https: schemes and rejects javascript:/data:/file:/rtsp: in browser fields.
 */
export function validateSafePlaybackUrl(raw: string): {
  valid: boolean;
  normalized?: string;
  error?: string;
} {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return { valid: true, normalized: '' };

  if (/^(javascript|data|vbscript|file|rtsp|rtsps):/i.test(trimmed)) {
    if (/^rtsps?:/i.test(trimmed)) {
      return {
        valid: false,
        error:
          'Browsers cannot play raw RTSP directly. Route the camera through your HQ/Factory relay (MediaMTX / go2rtc) and provide its HLS/WebRTC/MJPEG http(s) URL.',
      };
    }
    return {
      valid: false,
      error: 'Unsafe stream URL scheme rejected. Use http:// or https:// only.',
    };
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, error: 'Stream URL must be a valid http:// or https:// URL.' };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { valid: false, error: 'Only http:// and https:// playback URLs are supported.' };
  }

  // Reject embedded username/password inside browser playback URLs to keep credentials off the client.
  if (parsed.username || parsed.password) {
    return {
      valid: false,
      error: 'Do not embed credentials inside the playback URL. Store credentials in your local relay bridge instead.',
    };
  }

  return { valid: true, normalized: parsed.toString() };
}

/**
 * Masks any embedded username/password credentials in an RTSP reference before saving or displaying.
 */
export function maskRtspReference(raw: string): string {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return '';
  try {
    const u = new URL(trimmed);
    if (u.username || u.password) {
      u.username = '****';
      u.password = '****';
      return u.toString();
    }
    return u.toString();
  } catch {
    return trimmed.replace(/(rtsps?:\/\/)[^/@\s]+@/i, '$1****:****@').slice(0, 180);
  }
}

export function resolveCctvCameraHealth(
  camera: Pick<CctvCamera, 'status' | 'lastHeartbeatAt' | 'lastLatencyMs'>,
  nowMs: number = Date.now()
): { state: CctvCameraStatus; secondsSinceHeartbeat: number | null } {
  if (camera.status === 'offline') {
    const hb = camera.lastHeartbeatAt ? Date.parse(camera.lastHeartbeatAt) : NaN;
    return {
      state: 'offline',
      secondsSinceHeartbeat:
        Number.isFinite(hb) && hb <= nowMs + 60_000 ? Math.max(0, Math.floor((nowMs - hb) / 1000)) : null,
    };
  }
  const hbMs = camera.lastHeartbeatAt ? Date.parse(camera.lastHeartbeatAt) : NaN;
  const secondsSinceHeartbeat =
    Number.isFinite(hbMs) && hbMs <= nowMs + 60_000
      ? Math.max(0, Math.floor((nowMs - hbMs) / 1000))
      : null;

  if (secondsSinceHeartbeat === null || secondsSinceHeartbeat > 24 * 60 * 60) {
    return { state: 'offline', secondsSinceHeartbeat };
  }
  if (
    camera.status === 'intermittent' ||
    secondsSinceHeartbeat > 15 * 60 ||
    (typeof camera.lastLatencyMs === 'number' && camera.lastLatencyMs > 500)
  ) {
    return { state: 'intermittent', secondsSinceHeartbeat };
  }
  return { state: 'online', secondsSinceHeartbeat };
}

export function sanitizeCameraForResponse(camera: CctvCamera): CctvCamera {
  return {
    ...camera,
    maskedRtspRef: camera.maskedRtspRef ? maskRtspReference(camera.maskedRtspRef) : undefined,
  };
}

export function createDefaultCctvCameras(companyId: string = 'comp-rack'): CctvCamera[] {
  const now = new Date().toISOString();
  const base = {
    companyId,
    createdAt: now,
    updatedAt: now,
    syncStatus: 'synced' as const,
  };

  return [
    {
      ...base,
      id: 'cam-hq-01',
      code: 'HQ-CAM-01',
      name: 'HQ Reception & Biometric Gate',
      location: 'HQ',
      zoneLabel: 'Ground Floor Main Lobby · Turnstile',
      nvrBrand: 'Hikvision DS-7616NI',
      bridgeType: 'mediamtx',
      channelNo: 1,
      protocol: 'preview',
      maskedRtspRef: 'rtsp://****:****@192.168.10.21:554/Streaming/Channels/101',
      previewImageUrl: '/src/assets/images/cctv_hq_entrance_1797947265449.jpg',
      resolution: '2560×1440 (2K)',
      fps: 25,
      audioEnabled: false,
      ptzSupported: false,
      recording: true,
      motionDetection: true,
      status: 'online',
      lastHeartbeatAt: now,
      lastLatencyMs: 28,
      allowedRoles: ['MD', 'DIRECTOR', 'IT_ADMIN', 'INTERNAL_AUDIT', 'DEPT_HEAD'],
      allowedDepartmentIds: ['dept-hr', 'dept-admin'],
      allowedEmployeeIds: [],
    },
    {
      ...base,
      id: 'cam-hq-02',
      code: 'HQ-CAM-02',
      name: 'HQ Executive Corridor & Boardroom',
      location: 'HQ',
      zoneLabel: 'Level 4 · Management Wing',
      nvrBrand: 'Hikvision DS-7616NI',
      bridgeType: 'mediamtx',
      channelNo: 2,
      protocol: 'preview',
      maskedRtspRef: 'rtsp://****:****@192.168.10.21:554/Streaming/Channels/201',
      previewImageUrl: '/src/assets/images/cctv_hq_corridor_1797947263625.jpg',
      resolution: '1920×1080 (FHD)',
      fps: 20,
      audioEnabled: false,
      ptzSupported: false,
      recording: true,
      motionDetection: true,
      status: 'online',
      lastHeartbeatAt: now,
      lastLatencyMs: 34,
      allowedRoles: ['MD', 'DIRECTOR', 'IT_ADMIN'],
      allowedDepartmentIds: [],
      allowedEmployeeIds: [],
    },
    {
      ...base,
      id: 'cam-fac-01',
      code: 'FAC-CAM-01',
      name: 'Gazipur Plant Fabrication Bay',
      location: 'FACTORY',
      zoneLabel: 'Unit A · Roll-Forming & Welding Line',
      nvrBrand: 'Dahua NVR5216-4KS2',
      bridgeType: 'go2rtc',
      channelNo: 1,
      protocol: 'preview',
      maskedRtspRef: 'rtsp://****:****@192.168.20.15:554/cam/realmonitor?channel=1&subtype=0',
      previewImageUrl: '/src/assets/images/cctv_factory_floor_1797947265320.jpg',
      resolution: '3840×2160 (4K)',
      fps: 25,
      audioEnabled: false,
      ptzSupported: true,
      recording: true,
      motionDetection: true,
      status: 'online',
      lastHeartbeatAt: now,
      lastLatencyMs: 52,
      allowedRoles: ['MD', 'DIRECTOR', 'IT_ADMIN', 'INTERNAL_AUDIT', 'DEPT_HEAD'],
      allowedDepartmentIds: ['dept-prod', 'dept-qc', 'dept-hr', 'dept-admin'],
      allowedEmployeeIds: [],
    },
    {
      ...base,
      id: 'cam-fac-02',
      code: 'FAC-CAM-02',
      name: 'Factory Dispatch Gate & Loading Bay',
      location: 'FACTORY',
      zoneLabel: 'Gate A · Finished Goods Apron',
      nvrBrand: 'Dahua NVR5216-4KS2',
      bridgeType: 'go2rtc',
      channelNo: 4,
      protocol: 'preview',
      maskedRtspRef: 'rtsp://****:****@192.168.20.15:554/cam/realmonitor?channel=4&subtype=0',
      previewImageUrl: '/src/assets/images/cctv_factory_dispatch_1797947266006.jpg',
      resolution: '2560×1440 (2K)',
      fps: 25,
      audioEnabled: false,
      ptzSupported: true,
      recording: true,
      motionDetection: true,
      status: 'online',
      lastHeartbeatAt: now,
      lastLatencyMs: 61,
      allowedRoles: ['MD', 'DIRECTOR', 'IT_ADMIN', 'INTERNAL_AUDIT', 'DEPT_HEAD'],
      allowedDepartmentIds: ['dept-prod', 'dept-admin', 'dept-qc'],
      allowedEmployeeIds: [],
    },
  ];
}

export function buildRelayConfigSnippet(params: {
  bridgeType: CctvBridgeType;
  cameraCode: string;
  location: CctvLocation;
  protocol: CctvProtocol;
  channelNo: number;
  heartbeatWebhookUrl: string;
}): string {
  const safeCode = params.cameraCode.toLowerCase().replace(/[^a-z0-9_-]/g, '_') || 'cam_01';
  if (params.bridgeType === 'go2rtc') {
    return `# go2rtc.yaml — ${params.location} CCTV Bridge (${params.cameraCode})
streams:
  ${safeCode}:
    - rtsp://<NVR_USER>:<NVR_PASSWORD>@<NVR_LAN_IP>:554/Streaming/Channels/${params.channelNo}01

# Browser Playback URL (via Cloudflare Tunnel / Reverse Proxy TLS):
# HLS:    https://cctv-relay.yourdomain.com/api/stream.m3u8?src=${safeCode}
# WebRTC: https://cctv-relay.yourdomain.com/api/webrtc?src=${safeCode}
# Heartbeat Webhook: POST ${params.heartbeatWebhookUrl}
# Header: x-cctv-bridge-token: <YOUR_SERVER_TOKEN>`;
  }

  if (params.bridgeType === 'ffmpeg_relay') {
    return `# FFmpeg RTSP -> Low-Latency HLS Relay (${params.cameraCode})
ffmpeg -rtsp_transport tcp -i "rtsp://<NVR_USER>:<NVR_PASSWORD>@<NVR_LAN_IP>:554/Streaming/Channels/${params.channelNo}01" \\
  -c:v copy -an -f hls -hls_time 2 -hls_list_size 4 -hls_flags delete_segments \\
  /var/www/hls/${safeCode}/index.m3u8

# Heartbeat check (cron every 60s):
curl -sS -X POST "${params.heartbeatWebhookUrl}" \\
  -H "Content-Type: application/json" \\
  -H "x-cctv-bridge-token: <YOUR_SERVER_TOKEN>" \\
  -d '{"cameraCode":"${params.cameraCode}","status":"online","latencyMs":35}'`;
  }

  return `# mediamtx.yml — ${params.location} NVR Relay (${params.cameraCode})
hls: yes
hlsAddress: :8888
webrtc: yes
webrtcAddress: :8889

paths:
  ${safeCode}:
    source: rtsp://<NVR_USER>:<NVR_PASSWORD>@<NVR_LAN_IP>:554/Streaming/Channels/${params.channelNo}01
    sourceOnDemand: yes

# Paste into ERP Stream URL after putting TLS proxy in front:
# HLS:    https://cctv-relay.yourdomain.com/${safeCode}/index.m3u8
# WebRTC: https://cctv-relay.yourdomain.com/${safeCode}/whep
# Heartbeat Webhook: POST ${params.heartbeatWebhookUrl}
# Header: x-cctv-bridge-token: <YOUR_SERVER_TOKEN>`;
}
