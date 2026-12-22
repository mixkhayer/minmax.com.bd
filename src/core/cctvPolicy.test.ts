import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canAccessCctvModule,
  canManageCctvBridge,
  canUserViewCamera,
  createDefaultCctvCameras,
  maskRtspReference,
  resolveCctvCameraHealth,
  validateSafePlaybackUrl,
} from './cctvPolicy';

test('canAccessCctvModule allows authorized leadership/audit/IT roles and denies general staff', () => {
  assert.equal(canAccessCctvModule({ role: 'MD', departmentId: 'dept-mgmt' }), true);
  assert.equal(canAccessCctvModule({ role: 'DIRECTOR', departmentId: 'dept-ops' }), true);
  assert.equal(canAccessCctvModule({ role: 'IT_ADMIN', departmentId: 'dept-it' }), true);
  assert.equal(canAccessCctvModule({ role: 'INTERNAL_AUDIT', departmentId: 'dept-audit' }), true);
  assert.equal(canAccessCctvModule({ role: 'DEPT_HEAD', departmentId: 'dept-prod' }), true);
  assert.equal(canAccessCctvModule({ role: 'STAFF', departmentId: 'dept-sales' }), false);
  assert.equal(canAccessCctvModule({ role: 'EXTERNAL_AUDITOR', departmentId: 'dept-ext' }), false);
});

test('canManageCctvBridge restricts bridge writes to MD and IT_ADMIN only', () => {
  assert.equal(canManageCctvBridge({ role: 'MD' }), true);
  assert.equal(canManageCctvBridge({ role: 'IT_ADMIN' }), true);
  assert.equal(canManageCctvBridge({ role: 'DIRECTOR' }), false);
  assert.equal(canManageCctvBridge({ role: 'DEPT_HEAD' }), false);
  assert.equal(canManageCctvBridge({ role: 'STAFF' }), false);
});

test('canUserViewCamera enforces per-camera ACL for HQ executive camera vs factory camera', () => {
  const cameras = createDefaultCctvCameras('comp-rack');
  const execCam = cameras.find((c) => c.code === 'HQ-CAM-02')!;
  const facCam = cameras.find((c) => c.code === 'FAC-CAM-01')!;

  assert.equal(canUserViewCamera({ id: 'u1', role: 'MD', departmentId: 'dept-mgmt' }, execCam), true);
  assert.equal(canUserViewCamera({ id: 'u2', role: 'INTERNAL_AUDIT', departmentId: 'dept-audit' }, execCam), false);
  assert.equal(canUserViewCamera({ id: 'u2', role: 'INTERNAL_AUDIT', departmentId: 'dept-audit' }, facCam), true);
  assert.equal(canUserViewCamera({ id: 'u3', role: 'DEPT_HEAD', departmentId: 'dept-prod' }, facCam), true);
  assert.equal(canUserViewCamera({ id: 'u3', role: 'DEPT_HEAD', departmentId: 'dept-prod' }, execCam), false);
});

test('validateSafePlaybackUrl blocks unsafe schemes, raw RTSP, and embedded credentials', () => {
  assert.equal(validateSafePlaybackUrl('').valid, true);
  assert.equal(validateSafePlaybackUrl('https://relay.minmax.com.bd/hq01/index.m3u8').valid, true);
  assert.equal(validateSafePlaybackUrl('http://192.168.10.50:8888/hq01/index.m3u8').valid, true);
  assert.equal(validateSafePlaybackUrl('javascript:alert(1)').valid, false);
  assert.equal(validateSafePlaybackUrl('data:text/html,<script>x</script>').valid, false);
  assert.equal(validateSafePlaybackUrl('rtsp://admin:secret@192.168.10.20:554/stream').valid, false);
  assert.equal(validateSafePlaybackUrl('https://user:pass@relay.minmax.com.bd/cam.m3u8').valid, false);
});

test('maskRtspReference strips credentials from RTSP strings', () => {
  const masked = maskRtspReference('rtsp://admin:MySecret123@192.168.10.21:554/Streaming/Channels/101');
  assert.equal(masked.includes('MySecret123'), false);
  assert.equal(masked.includes('admin'), false);
  assert.equal(masked.includes('****:****@192.168.10.21:554'), true);
});

test('resolveCctvCameraHealth classifies online, intermittent, and offline correctly', () => {
  const now = Date.parse('2026-12-22T12:00:00Z');
  assert.equal(
    resolveCctvCameraHealth({ status: 'online', lastHeartbeatAt: '2026-12-22T11:58:00Z', lastLatencyMs: 30 }, now).state,
    'online'
  );
  assert.equal(
    resolveCctvCameraHealth({ status: 'online', lastHeartbeatAt: '2026-12-22T11:30:00Z', lastLatencyMs: 30 }, now).state,
    'intermittent'
  );
  assert.equal(
    resolveCctvCameraHealth({ status: 'online', lastHeartbeatAt: '2026-12-20T11:30:00Z', lastLatencyMs: 30 }, now).state,
    'offline'
  );
  assert.equal(
    resolveCctvCameraHealth({ status: 'offline', lastHeartbeatAt: '2026-12-22T11:59:00Z', lastLatencyMs: 30 }, now).state,
    'offline'
  );
});
