import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  PhoneOff,
  MonitorUp,
  MonitorOff,
  Users,
  ShieldCheck,
  Radio,
  Lock,
  AlertTriangle,
  RefreshCw,
  Volume2,
  X,
  Headphones,
  Square,
  CheckCircle2,
} from 'lucide-react';
import { Language, MeetingRecord } from '../core/types';
import { SanitizedEmployee } from '../core/rbac';
import { storageService } from '../services/storageService';

export interface MeetingCallRoomProps {
  meeting: MeetingRecord;
  viewer: SanitizedEmployee;
  language: Language;
  onLeave: () => void;
  onMeetingEnded: () => void;
}

interface RoomParticipant {
  employeeId: string;
  name: string;
  role: string;
  position: string;
  audioMuted: boolean;
  videoMuted: boolean;
  screenSharing: boolean;
  joinedAt: string;
}

interface RemotePeerMedia {
  employeeId: string;
  stream: MediaStream;
}

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

function getInitials(name: string): string {
  const parts = String(name || 'MM')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'MM';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function formatDuration(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${String(remMins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${String(remMins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

interface RemoteTileProps {
  participant: RoomParticipant;
  stream: MediaStream | null;
  isBn: boolean;
}

const RemoteParticipantTile: React.FC<RemoteTileProps> = ({ participant, stream, isBn }) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const hasLiveVideo = useMemo(() => {
    if (!stream || participant.videoMuted) return false;
    return stream.getVideoTracks().some((t) => t.readyState === 'live' && t.enabled);
  }, [stream, participant.videoMuted, participant.screenSharing]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.srcObject = hasLiveVideo ? stream : null;
    }
    if (audioRef.current) {
      audioRef.current.srcObject = stream;
    }
  }, [stream, hasLiveVideo]);

  return (
    <div className="relative bg-slate-900 border border-slate-700/70 rounded-2xl overflow-hidden flex items-center justify-center min-h-[220px] shadow-lg">
      {/* Always keep audio element mounted so peer voice continues when video is muted */}
      <audio ref={audioRef} autoPlay playsInline />

      {hasLiveVideo ? (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          className="w-full h-full object-cover min-h-[220px]"
        />
      ) : (
        <div className="flex flex-col items-center justify-center gap-3 p-6 text-center">
          <div className="relative">
            <div
              className={`w-20 h-20 rounded-full flex items-center justify-center text-2xl font-bold tracking-tight text-white shadow-inner border-2 ${
                participant.audioMuted
                  ? 'bg-slate-800 border-slate-600'
                  : 'bg-emerald-600/80 border-emerald-400/70'
              }`}
            >
              {getInitials(participant.name)}
            </div>
            {participant.videoMuted && (
              <span
                title={isBn ? 'ভিডিও প্রাইভেসির জন্য বন্ধ' : 'Camera off for privacy'}
                className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-slate-950 border border-slate-700 flex items-center justify-center text-amber-400"
              >
                <VideoOff className="w-3.5 h-3.5" />
              </span>
            )}
          </div>
          <div>
            <p className="text-sm font-semibold text-white">{participant.name}</p>
            <p className="text-[11px] text-slate-400 mt-0.5">{participant.position}</p>
          </div>
        </div>
      )}

      {/* Top role & sharing badges */}
      <div className="absolute top-3 left-3 flex items-center gap-2">
        <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-md bg-slate-950/75 text-sky-300 border border-slate-700/80 backdrop-blur-sm">
          {participant.role}
        </span>
        {participant.screenSharing && (
          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-indigo-600/90 text-white flex items-center gap-1">
            <MonitorUp className="w-3 h-3" />
            {isBn ? 'স্ক্রিন শেয়ার' : 'Sharing'}
          </span>
        )}
      </div>

      {/* Bottom identity & mute badges */}
      <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2">
        <div className="bg-slate-950/80 backdrop-blur-sm border border-slate-700/70 rounded-lg px-2.5 py-1 flex items-center gap-2 min-w-0">
          <span className="text-xs font-medium text-white truncate">{participant.name}</span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <span
            className={`w-7 h-7 rounded-lg flex items-center justify-center backdrop-blur-sm border ${
              participant.audioMuted
                ? 'bg-red-600/90 border-red-400/60 text-white'
                : 'bg-emerald-600/80 border-emerald-400/50 text-white'
            }`}
            title={
              participant.audioMuted
                ? isBn
                  ? 'অডিও মিউট করা'
                  : 'Audio Muted'
                : isBn
                ? 'অডিও চালু'
                : 'Audio Active'
            }
          >
            {participant.audioMuted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
          </span>
          <span
            className={`w-7 h-7 rounded-lg flex items-center justify-center backdrop-blur-sm border ${
              participant.videoMuted
                ? 'bg-amber-600/90 border-amber-400/60 text-white'
                : 'bg-slate-900/80 border-slate-600/60 text-emerald-300'
            }`}
            title={
              participant.videoMuted
                ? isBn
                  ? 'ভিডিও মিউট (ক্যামেরা বন্ধ)'
                  : 'Video Muted (Camera Off)'
                : isBn
                ? 'ভিডিও চালু'
                : 'Video Active'
            }
          >
            {participant.videoMuted ? <VideoOff className="w-3.5 h-3.5" /> : <Video className="w-3.5 h-3.5" />}
          </span>
        </div>
      </div>
    </div>
  );
};

export const MeetingCallRoom: React.FC<MeetingCallRoomProps> = ({
  meeting,
  viewer,
  language,
  onLeave,
  onMeetingEnded,
}) => {
  const isBn = language === 'bn';
  const isMd = viewer.role === 'MD';

  // Phase: 'lobby' (privacy pre-join screen) -> 'in-call' -> 'ended'
  const [phase, setPhase] = useState<'lobby' | 'in-call' | 'ended'>('lobby');
  const [callMode, setCallMode] = useState<'audio' | 'video'>(
    meeting.meetingMode === 'audio' ? 'audio' : 'video'
  );

  // Privacy-first defaults: mic starts muted; camera starts off for audio calls
  const [joinWithAudioMuted, setJoinWithAudioMuted] = useState(true);
  const [joinWithVideoMuted, setJoinWithVideoMuted] = useState(meeting.meetingMode === 'audio');

  // Active in-call states
  const [audioMuted, setAudioMuted] = useState(true);
  const [videoMuted, setVideoMuted] = useState(meeting.meetingMode === 'audio');
  const [screenSharing, setScreenSharing] = useState(false);
  const [showParticipants, setShowParticipants] = useState(false);
  const [wsStatus, setWsStatus] = useState<'connecting' | 'connected' | 'reconnecting' | 'disconnected'>(
    'disconnected'
  );
  const [participants, setParticipants] = useState<RoomParticipant[]>([]);
  const [remoteStreams, setRemoteStreams] = useState<Map<string, RemotePeerMedia>>(new Map());
  const [mediaNotice, setMediaNotice] = useState<string | null>(null);
  const [endedReason, setEndedReason] = useState<string | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [localVideoVersion, setLocalVideoVersion] = useState(0);
  const [endingBusy, setEndingBusy] = useState(false);

  // Media & Signaling refs
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const peersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const videoSendersRef = useRef<Map<string, RTCRtpSender>>(new Map());
  const audioSendersRef = useRef<Map<string, RTCRtpSender>>(new Map());
  const pendingIceRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
  const reconnectTimerRef = useRef<number | null>(null);
  const intentionalCloseRef = useRef(false);
  const mediaStateRef = useRef({
    audioMuted: true,
    videoMuted: meeting.meetingMode === 'audio',
    screenSharing: false,
  });

  useEffect(() => {
    mediaStateRef.current = { audioMuted, videoMuted, screenSharing };
  }, [audioMuted, videoMuted, screenSharing]);

  const syncLocalPreview = useCallback(() => {
    const el = localVideoRef.current;
    if (!el) return;
    if (screenStreamRef.current) {
      el.srcObject = screenStreamRef.current;
      return;
    }
    const stream = localStreamRef.current;
    const liveVideoTrack = stream?.getVideoTracks().find((t) => t.readyState === 'live');
    if (stream && liveVideoTrack && !mediaStateRef.current.videoMuted) {
      el.srcObject = stream;
    } else {
      el.srcObject = null;
    }
  }, []);

  useEffect(() => {
    if (phase === 'in-call') {
      syncLocalPreview();
    }
  }, [phase, videoMuted, screenSharing, localVideoVersion, syncLocalPreview]);

  // Call duration timer
  useEffect(() => {
    if (phase !== 'in-call') return;
    const timer = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [phase]);

  const sendWs = useCallback((payload: Record<string, unknown>) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(payload));
    }
  }, []);

  const broadcastMediaState = useCallback(
    (next: { audioMuted: boolean; videoMuted: boolean; screenSharing: boolean }) => {
      mediaStateRef.current = next;
      sendWs({
        type: 'room:media-state',
        audioMuted: next.audioMuted,
        videoMuted: next.videoMuted,
        screenSharing: next.screenSharing,
      });
    },
    [sendWs]
  );

  const stopStreamTracks = useCallback((stream: MediaStream | null) => {
    if (!stream) return;
    stream.getTracks().forEach((t) => {
      try {
        t.stop();
      } catch {
        // ignore stop errors
      }
    });
  }, []);

  const closePeerConnection = useCallback((peerId: string) => {
    const pc = peersRef.current.get(peerId);
    if (pc) {
      try {
        pc.close();
      } catch {
        // ignore
      }
      peersRef.current.delete(peerId);
    }
    videoSendersRef.current.delete(peerId);
    audioSendersRef.current.delete(peerId);
    pendingIceRef.current.delete(peerId);
    setRemoteStreams((prev) => {
      const next = new Map(prev);
      next.delete(peerId);
      return next;
    });
  }, []);

  const teardownAll = useCallback(() => {
    intentionalCloseRef.current = true;
    if (reconnectTimerRef.current !== null) {
      window.clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    if (wsRef.current) {
      try {
        wsRef.current.close(1000, 'Left meeting');
      } catch {
        // ignore
      }
      wsRef.current = null;
    }
    for (const peerId of Array.from(peersRef.current.keys())) {
      closePeerConnection(peerId);
    }
    stopStreamTracks(screenStreamRef.current);
    screenStreamRef.current = null;
    stopStreamTracks(localStreamRef.current);
    localStreamRef.current = null;
    setWsStatus('disconnected');
  }, [closePeerConnection, stopStreamTracks]);

  // Cleanup all hardware tracks & sockets on unmount
  useEffect(() => {
    return () => {
      teardownAll();
    };
  }, [teardownAll]);

  const sendOfferToPeer = useCallback(
    async (peerId: string, pc: RTCPeerConnection) => {
      try {
        const offer = await pc.createOffer({
          offerToReceiveAudio: true,
          offerToReceiveVideo: true,
        });
        await pc.setLocalDescription(offer);
        sendWs({
          type: 'webrtc:offer',
          targetEmployeeId: peerId,
          sdp: pc.localDescription,
        });
      } catch {
        // ignore transient negotiation errors
      }
    },
    [sendWs]
  );

  const ensurePeerConnection = useCallback(
    (peerId: string): RTCPeerConnection => {
      const existing = peersRef.current.get(peerId);
      if (existing) return existing;

      const pc = new RTCPeerConnection(RTC_CONFIG);
      peersRef.current.set(peerId, pc);

      // Attach any existing local tracks
      const localStream = localStreamRef.current;
      const activeScreenTrack = screenStreamRef.current?.getVideoTracks()[0] || null;
      const localAudioTrack = localStream?.getAudioTracks().find((t) => t.readyState === 'live') || null;
      const localVideoTrack =
        activeScreenTrack ||
        localStream?.getVideoTracks().find((t) => t.readyState === 'live') ||
        null;

      if (localAudioTrack && localStream) {
        const audioSender = pc.addTrack(localAudioTrack, localStream);
        audioSendersRef.current.set(peerId, audioSender);
      } else {
        const transceiver = pc.addTransceiver('audio', { direction: 'sendrecv' });
        audioSendersRef.current.set(peerId, transceiver.sender);
      }

      if (localVideoTrack) {
        const videoSender = pc.addTrack(
          localVideoTrack,
          activeScreenTrack && screenStreamRef.current ? screenStreamRef.current : localStream!
        );
        videoSendersRef.current.set(peerId, videoSender);
      } else {
        const transceiver = pc.addTransceiver('video', { direction: 'sendrecv' });
        videoSendersRef.current.set(peerId, transceiver.sender);
      }

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          sendWs({
            type: 'webrtc:ice-candidate',
            targetEmployeeId: peerId,
            candidate: event.candidate,
          });
        }
      };

      pc.ontrack = (event) => {
        const stream = event.streams[0] || new MediaStream([event.track]);
        setRemoteStreams((prev) => {
          const next = new Map(prev);
          next.set(peerId, { employeeId: peerId, stream });
          return next;
        });
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
          if (pc.connectionState === 'closed') {
            closePeerConnection(peerId);
          }
        }
      };

      return pc;
    },
    [closePeerConnection, sendWs]
  );

  const flushPendingIce = useCallback(async (peerId: string, pc: RTCPeerConnection) => {
    const queue = pendingIceRef.current.get(peerId);
    if (!queue || queue.length === 0) return;
    pendingIceRef.current.delete(peerId);
    for (const candidate of queue) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch {
        // ignore stale ICE candidate
      }
    }
  }, []);

  const connectWebSocket = useCallback(() => {
    const token = storageService.getSessionToken() || '';
    const protocol = window.location.protocol === 'https:' ? 'wss' : 'ws';
    const url = `${protocol}://${window.location.host}/ws/meetings?meetingId=${encodeURIComponent(
      meeting.id
    )}&token=${encodeURIComponent(token)}`;

    setWsStatus((prev) => (prev === 'disconnected' ? 'connecting' : 'reconnecting'));
    const ws = new WebSocket(url);
    wsRef.current = ws;

    ws.onopen = () => {
      setWsStatus('connected');
      broadcastMediaState(mediaStateRef.current);
    };

    ws.onmessage = async (event) => {
      let msg: any;
      try {
        msg = JSON.parse(String(event.data));
      } catch {
        return;
      }
      if (!msg || typeof msg.type !== 'string') return;

      if (msg.type === 'room:participants') {
        const list: RoomParticipant[] = Array.isArray(msg.participants) ? msg.participants : [];
        setParticipants(list);
        for (const p of list) {
          if (p.employeeId === viewer.id) continue;
          const pc = ensurePeerConnection(p.employeeId);
          // Deterministic tie-break avoids WebRTC glare
          if (viewer.id < p.employeeId) {
            await sendOfferToPeer(p.employeeId, pc);
          }
        }
        return;
      }

      if (msg.type === 'room:user-joined') {
        const list: RoomParticipant[] = Array.isArray(msg.participants) ? msg.participants : [];
        setParticipants(list);
        const joined: RoomParticipant | undefined = msg.participant;
        if (joined && joined.employeeId !== viewer.id) {
          const pc = ensurePeerConnection(joined.employeeId);
          if (viewer.id < joined.employeeId) {
            await sendOfferToPeer(joined.employeeId, pc);
          }
        }
        return;
      }

      if (msg.type === 'room:media-state') {
        const list: RoomParticipant[] = Array.isArray(msg.participants) ? msg.participants : [];
        setParticipants(list);
        return;
      }

      if (msg.type === 'room:user-left') {
        const list: RoomParticipant[] = Array.isArray(msg.participants) ? msg.participants : [];
        setParticipants(list);
        if (msg.employeeId) {
          closePeerConnection(String(msg.employeeId));
        }
        return;
      }

      if (msg.type === 'webrtc:offer' && msg.fromEmployeeId && msg.sdp) {
        const fromId = String(msg.fromEmployeeId);
        const pc = ensurePeerConnection(fromId);
        try {
          await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
          await flushPendingIce(fromId, pc);
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          sendWs({
            type: 'webrtc:answer',
            targetEmployeeId: fromId,
            sdp: pc.localDescription,
          });
        } catch {
          // ignore negotiation race
        }
        return;
      }

      if (msg.type === 'webrtc:answer' && msg.fromEmployeeId && msg.sdp) {
        const fromId = String(msg.fromEmployeeId);
        const pc = peersRef.current.get(fromId);
        if (pc) {
          try {
            await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
            await flushPendingIce(fromId, pc);
          } catch {
            // ignore
          }
        }
        return;
      }

      if (msg.type === 'webrtc:ice-candidate' && msg.fromEmployeeId && msg.candidate) {
        const fromId = String(msg.fromEmployeeId);
        const pc = peersRef.current.get(fromId);
        if (pc && pc.remoteDescription) {
          try {
            await pc.addIceCandidate(new RTCIceCandidate(msg.candidate));
          } catch {
            // ignore
          }
        } else {
          const queue = pendingIceRef.current.get(fromId) || [];
          queue.push(msg.candidate);
          pendingIceRef.current.set(fromId, queue);
        }
        return;
      }

      if (msg.type === 'room:ended') {
        setEndedReason(
          isBn
            ? `${msg.endedBy || 'MD'} এই মিটিংটি সবার জন্য সমাপ্ত করেছেন।`
            : `${msg.endedBy || 'MD'} ended this meeting for all participants.`
        );
        teardownAll();
        setPhase('ended');
      }
    };

    ws.onclose = () => {
      if (intentionalCloseRef.current) return;
      setWsStatus('reconnecting');
      reconnectTimerRef.current = window.setTimeout(() => {
        if (!intentionalCloseRef.current) {
          connectWebSocket();
        }
      }, 2500);
    };
  }, [
    broadcastMediaState,
    closePeerConnection,
    ensurePeerConnection,
    flushPendingIce,
    isBn,
    meeting.id,
    sendOfferToPeer,
    sendWs,
    teardownAll,
    viewer.id,
  ]);

  const handleJoinRoom = async () => {
    setMediaNotice(null);
    intentionalCloseRef.current = false;

    const wantAudio = true;
    const wantVideo = callMode === 'video' && !joinWithVideoMuted;

    let finalAudioMuted = joinWithAudioMuted;
    let finalVideoMuted = !wantVideo;

    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
      const stream = new MediaStream();
      try {
        const audioStream = await navigator.mediaDevices.getUserMedia({ audio: wantAudio, video: false });
        const audioTrack = audioStream.getAudioTracks()[0];
        if (audioTrack) {
          audioTrack.enabled = !joinWithAudioMuted;
          stream.addTrack(audioTrack);
        }
      } catch {
        finalAudioMuted = true;
        setMediaNotice(
          isBn
            ? 'মাইক্রোফোন অ্যাক্সেস পাওয়া যায়নি — আপনি শুধু শ্রবণ (Listen-only) মোডে যুক্ত হয়েছেন।'
            : 'Microphone access unavailable — you joined in listen-only privacy mode.'
        );
      }

      if (wantVideo) {
        try {
          const videoStream = await navigator.mediaDevices.getUserMedia({
            video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' },
            audio: false,
          });
          const videoTrack = videoStream.getVideoTracks()[0];
          if (videoTrack) {
            stream.addTrack(videoTrack);
            finalVideoMuted = false;
          }
        } catch {
          finalVideoMuted = true;
          setMediaNotice(
            isBn
              ? 'ক্যামেরা অ্যাক্সেস পাওয়া যায়নি — ভিডিও বন্ধ রেখেই যুক্ত হয়েছেন।'
              : 'Camera access unavailable — joined with Video Muted (Camera Off).'
          );
        }
      }

      localStreamRef.current = stream;
    } else {
      finalAudioMuted = true;
      finalVideoMuted = true;
      setMediaNotice(
        isBn
          ? 'এই ব্রাউজারে ক্যামেরা/মাইক্রোফোন সাপোর্ট নেই — আপনি মিটিংটি দেখতে ও শুনতে পারবেন।'
          : 'Media devices unavailable in this browser — joined in view/listen-only mode.'
      );
    }

    setAudioMuted(finalAudioMuted);
    setVideoMuted(finalVideoMuted);
    setScreenSharing(false);
    mediaStateRef.current = {
      audioMuted: finalAudioMuted,
      videoMuted: finalVideoMuted,
      screenSharing: false,
    };

    try {
      await storageService.attendMeeting(meeting.id);
    } catch {
      // Non-blocking attendance confirmation
    }

    setPhase('in-call');
    setLocalVideoVersion((v) => v + 1);
    connectWebSocket();
  };

  // Instant Audio Mute / Unmute
  const handleToggleAudioMute = async () => {
    setMediaNotice(null);
    const nextMuted = !audioMuted;

    if (!nextMuted) {
      let stream = localStreamRef.current;
      if (!stream) {
        stream = new MediaStream();
        localStreamRef.current = stream;
      }
      let audioTrack = stream.getAudioTracks().find((t) => t.readyState === 'live');
      if (!audioTrack) {
        try {
          const fresh = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
          audioTrack = fresh.getAudioTracks()[0];
          if (audioTrack) {
            stream.addTrack(audioTrack);
            for (const [peerId, pc] of peersRef.current.entries()) {
              const sender = audioSendersRef.current.get(peerId);
              if (sender) {
                await sender.replaceTrack(audioTrack);
              } else {
                const newSender = pc.addTrack(audioTrack, stream);
                audioSendersRef.current.set(peerId, newSender);
                await sendOfferToPeer(peerId, pc);
              }
            }
          }
        } catch {
          setMediaNotice(
            isBn
              ? 'মাইক্রোফোন চালু করা যায়নি। ব্রাউজার পারমিশন চেক করুন।'
              : 'Unable to access microphone. Check browser permissions.'
          );
          return;
        }
      }
      audioTrack.enabled = true;
    } else {
      localStreamRef.current?.getAudioTracks().forEach((t) => {
        t.enabled = false;
      });
    }

    setAudioMuted(nextMuted);
    broadcastMediaState({
      audioMuted: nextMuted,
      videoMuted,
      screenSharing,
    });
  };

  // Instant Privacy-First Video Mute: stops hardware camera track so camera LED turns OFF
  const releaseLocalCameraHardware = useCallback(async () => {
    const stream = localStreamRef.current;
    if (stream) {
      for (const track of stream.getVideoTracks()) {
        try {
          track.stop();
        } catch {
          // ignore
        }
        stream.removeTrack(track);
      }
    }
    if (!screenStreamRef.current) {
      for (const sender of videoSendersRef.current.values()) {
        try {
          await sender.replaceTrack(null);
        } catch {
          // ignore
        }
      }
    }
    setLocalVideoVersion((v) => v + 1);
  }, []);

  const handleToggleVideoMute = async () => {
    setMediaNotice(null);
    const nextMuted = !videoMuted;

    if (nextMuted) {
      // Truly release camera hardware for privacy
      await releaseLocalCameraHardware();
      setVideoMuted(true);
      broadcastMediaState({
        audioMuted,
        videoMuted: true,
        screenSharing,
      });
      return;
    }

    // Re-acquire camera hardware track on unmute
    try {
      const videoStream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' },
        audio: false,
      });
      const newVideoTrack = videoStream.getVideoTracks()[0];
      if (!newVideoTrack) throw new Error('No video track');

      let stream = localStreamRef.current;
      if (!stream) {
        stream = new MediaStream();
        localStreamRef.current = stream;
      }
      for (const old of stream.getVideoTracks()) {
        try {
          old.stop();
        } catch {
          // ignore
        }
        stream.removeTrack(old);
      }
      stream.addTrack(newVideoTrack);

      if (!screenStreamRef.current) {
        for (const [peerId, pc] of peersRef.current.entries()) {
          const sender = videoSendersRef.current.get(peerId);
          if (sender) {
            await sender.replaceTrack(newVideoTrack);
          } else {
            const newSender = pc.addTrack(newVideoTrack, stream);
            videoSendersRef.current.set(peerId, newSender);
            await sendOfferToPeer(peerId, pc);
          }
        }
      }

      if (callMode === 'audio') {
        setCallMode('video');
      }
      setVideoMuted(false);
      setLocalVideoVersion((v) => v + 1);
      broadcastMediaState({
        audioMuted,
        videoMuted: false,
        screenSharing,
      });
    } catch {
      setMediaNotice(
        isBn
          ? 'ক্যামেরা চালু করা যায়নি। ব্রাউজার পারমিশন অথবা ডিভাইস চেক করুন।'
          : 'Unable to turn camera on. Please verify camera permissions or device availability.'
      );
    }
  };

  // Switch between Audio-Only & Video Mode inside the live room
  const handleSwitchCallMode = async (nextMode: 'audio' | 'video') => {
    if (nextMode === callMode) return;
    setCallMode(nextMode);
    if (nextMode === 'audio') {
      await releaseLocalCameraHardware();
      setVideoMuted(true);
      broadcastMediaState({
        audioMuted,
        videoMuted: true,
        screenSharing,
      });
    } else if (videoMuted) {
      await handleToggleVideoMute();
    }
  };

  const stopScreenShare = useCallback(async () => {
    if (screenStreamRef.current) {
      stopStreamTracks(screenStreamRef.current);
      screenStreamRef.current = null;
    }
    const camTrack =
      !mediaStateRef.current.videoMuted
        ? localStreamRef.current?.getVideoTracks().find((t) => t.readyState === 'live') || null
        : null;
    for (const sender of videoSendersRef.current.values()) {
      try {
        await sender.replaceTrack(camTrack);
      } catch {
        // ignore
      }
    }
    setScreenSharing(false);
    setLocalVideoVersion((v) => v + 1);
    broadcastMediaState({
      audioMuted: mediaStateRef.current.audioMuted,
      videoMuted: mediaStateRef.current.videoMuted,
      screenSharing: false,
    });
  }, [broadcastMediaState, stopStreamTracks]);

  const handleToggleScreenShare = async () => {
    setMediaNotice(null);
    if (screenSharing) {
      await stopScreenShare();
      return;
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
      setMediaNotice(
        isBn
          ? 'এই ব্রাউজারে স্ক্রিন শেয়ারিং সাপোর্ট নেই।'
          : 'Screen sharing is not supported in this browser.'
      );
      return;
    }
    try {
      const displayStream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: false,
      });
      const screenTrack = displayStream.getVideoTracks()[0];
      if (!screenTrack) return;

      screenStreamRef.current = displayStream;
      screenTrack.onended = () => {
        void stopScreenShare();
      };

      for (const [peerId, pc] of peersRef.current.entries()) {
        const sender = videoSendersRef.current.get(peerId);
        if (sender) {
          await sender.replaceTrack(screenTrack);
        } else {
          const newSender = pc.addTrack(screenTrack, displayStream);
          videoSendersRef.current.set(peerId, newSender);
          await sendOfferToPeer(peerId, pc);
        }
      }

      setScreenSharing(true);
      setLocalVideoVersion((v) => v + 1);
      broadcastMediaState({
        audioMuted,
        videoMuted,
        screenSharing: true,
      });
    } catch {
      // User cancelled display capture
    }
  };

  const handleLeaveCall = () => {
    teardownAll();
    onLeave();
  };

  const handleEndForEveryone = async () => {
    if (!isMd || endingBusy) return;
    setEndingBusy(true);
    try {
      sendWs({ type: 'room:end' });
      await storageService.endMeeting(meeting.id);
    } catch {
      // Even if REST fails, room:end already notified connected peers
    } finally {
      teardownAll();
      setEndingBusy(false);
      onMeetingEnded();
    }
  };

  const remoteParticipants = participants.filter((p) => p.employeeId !== viewer.id);
  const totalCount = Math.max(1, remoteParticipants.length + 1);
  const gridColsClass =
    totalCount === 1
      ? 'grid-cols-1 max-w-2xl mx-auto'
      : totalCount === 2
      ? 'grid-cols-1 md:grid-cols-2'
      : totalCount <= 4
      ? 'grid-cols-1 sm:grid-cols-2'
      : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3';

  // --- PRE-JOIN PRIVACY LOBBY ---
  if (phase === 'lobby') {
    return (
      <div className="bg-[#0B1220] border border-slate-800 rounded-3xl p-6 md:p-8 text-white shadow-2xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-5 mb-6">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider px-2.5 py-1 rounded-md bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                <Lock className="w-3.5 h-3.5" />
                {isBn ? 'আমন্ত্রিত ও সুরক্ষিত কক্ষ' : 'Invite-Only Encrypted Room'}
              </span>
              {meeting.roomCode && (
                <span className="text-[11px] font-mono px-2.5 py-1 rounded-md bg-slate-800 text-slate-200 border border-slate-700">
                  {meeting.roomCode}
                </span>
              )}
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase px-2.5 py-1 rounded-md bg-sky-500/15 text-sky-300 border border-sky-500/30">
                {callMode === 'video' ? <Video className="w-3.5 h-3.5" /> : <Headphones className="w-3.5 h-3.5" />}
                {callMode === 'video'
                  ? isBn
                    ? 'ভিডিও মিটিং'
                    : 'Video Meeting'
                  : isBn
                  ? 'অডিও কল'
                  : 'Audio Call'}
              </span>
            </div>
            <h2 className="text-xl md:text-2xl font-display font-bold tracking-tight text-white">
              {meeting.title}
            </h2>
            {meeting.agenda && (
              <p className="text-sm text-slate-400 mt-1 max-w-2xl">{meeting.agenda}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onLeave}
            className="self-start sm:self-center inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold text-slate-300 bg-slate-800/80 hover:bg-slate-700 border border-slate-700 transition"
          >
            <X className="w-4 h-4" />
            {isBn ? 'ফিরে যান' : 'Back'}
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6 items-start">
          {/* Privacy Preview Card */}
          <div className="lg:col-span-3 bg-slate-900/90 border border-slate-800 rounded-2xl p-6 flex flex-col items-center justify-center min-h-[260px] text-center">
            <div className="relative mb-4">
              <div className="w-24 h-24 rounded-full bg-gradient-to-br from-sky-600 to-indigo-700 border-2 border-slate-700 flex items-center justify-center text-3xl font-bold text-white shadow-lg">
                {getInitials(viewer.nameEn)}
              </div>
              <div className="absolute -bottom-1 -right-1 flex items-center gap-1">
                <span
                  className={`w-8 h-8 rounded-full border-2 border-slate-900 flex items-center justify-center ${
                    joinWithAudioMuted ? 'bg-red-600 text-white' : 'bg-emerald-600 text-white'
                  }`}
                >
                  {joinWithAudioMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                </span>
                <span
                  className={`w-8 h-8 rounded-full border-2 border-slate-900 flex items-center justify-center ${
                    joinWithVideoMuted ? 'bg-amber-600 text-white' : 'bg-sky-600 text-white'
                  }`}
                >
                  {joinWithVideoMuted ? (
                    <VideoOff className="w-4 h-4" />
                  ) : (
                    <Video className="w-4 h-4" />
                  )}
                </span>
              </div>
            </div>
            <p className="text-base font-semibold text-white">{viewer.nameEn}</p>
            <p className="text-xs text-slate-400 mt-0.5">
              {viewer.positionTitleEn} ({viewer.role})
            </p>
            <p className="text-xs text-emerald-300 mt-4 flex items-center gap-1.5 bg-emerald-500/10 border border-emerald-500/25 px-3 py-1.5 rounded-lg">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              {isBn
                ? 'প্রাইভেসি সুরক্ষা: ভিডিও বন্ধ রাখলে ক্যামেরা হার্ডওয়্যার সম্পূর্ণ বন্ধ থাকবে।'
                : 'Privacy guard: Camera hardware stays completely OFF when Video Mute is enabled.'}
            </p>
          </div>

          {/* Pre-join Mode & Privacy Toggles */}
          <div className="lg:col-span-2 bg-slate-900/90 border border-slate-800 rounded-2xl p-5 space-y-5">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2.5">
                {isBn ? 'মিটিং মোড নির্বাচন' : 'Select Call Mode'}
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setCallMode('audio');
                    setJoinWithVideoMuted(true);
                  }}
                  className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-semibold border transition ${
                    callMode === 'audio'
                      ? 'bg-sky-600 border-sky-400 text-white shadow'
                      : 'bg-slate-800/70 border-slate-700 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <Headphones className="w-4 h-4" />
                  {isBn ? 'অডিও কল' : 'Audio Call'}
                </button>
                <button
                  type="button"
                  onClick={() => setCallMode('video')}
                  className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl text-xs font-semibold border transition ${
                    callMode === 'video'
                      ? 'bg-sky-600 border-sky-400 text-white shadow'
                      : 'bg-slate-800/70 border-slate-700 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <Video className="w-4 h-4" />
                  {isBn ? 'ভিডিও মিটিং' : 'Video Meeting'}
                </button>
              </div>
            </div>

            <div className="space-y-2.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                {isBn ? 'প্রাইভেসি মিউট সেটিংস' : 'Privacy Mute Preferences'}
              </p>

              <button
                type="button"
                onClick={() => setJoinWithAudioMuted((prev) => !prev)}
                className={`w-full flex items-center justify-between gap-3 p-3.5 rounded-xl border text-left transition ${
                  joinWithAudioMuted
                    ? 'bg-red-500/10 border-red-500/40 text-red-100'
                    : 'bg-emerald-500/10 border-emerald-500/40 text-emerald-100'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {joinWithAudioMuted ? (
                    <MicOff className="w-4 h-4 text-red-400 shrink-0" />
                  ) : (
                    <Mic className="w-4 h-4 text-emerald-400 shrink-0" />
                  )}
                  <div>
                    <p className="text-xs font-semibold">
                      {joinWithAudioMuted
                        ? isBn
                          ? 'অডিও মিউট রেখে যোগ দিন'
                          : 'Join with Audio Muted'
                        : isBn
                        ? 'মাইক্রোফোন চালু রেখে যোগ দিন'
                        : 'Join with Microphone On'}
                    </p>
                    <p className="text-[11px] opacity-80">
                      {isBn ? 'মিটিংয়ে যেকোনো সময় পরিবর্তনযোগ্য' : 'Toggle anytime inside the room'}
                    </p>
                  </div>
                </div>
                <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-slate-950/60 shrink-0">
                  {joinWithAudioMuted ? 'MUTED' : 'LIVE'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setJoinWithVideoMuted((prev) => !prev)}
                className={`w-full flex items-center justify-between gap-3 p-3.5 rounded-xl border text-left transition ${
                  joinWithVideoMuted
                    ? 'bg-amber-500/10 border-amber-500/40 text-amber-100'
                    : 'bg-sky-500/10 border-sky-500/40 text-sky-100'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {joinWithVideoMuted ? (
                    <VideoOff className="w-4 h-4 text-amber-400 shrink-0" />
                  ) : (
                    <Video className="w-4 h-4 text-sky-400 shrink-0" />
                  )}
                  <div>
                    <p className="text-xs font-semibold">
                      {joinWithVideoMuted
                        ? isBn
                          ? 'ভিডিও মিউট (ক্যামেরা বন্ধ)'
                          : 'Join with Video Muted (Camera Off)'
                        : isBn
                        ? 'ক্যামেরা চালু রেখে যোগ দিন'
                        : 'Join with Camera On'}
                    </p>
                    <p className="text-[11px] opacity-80">
                      {isBn
                        ? 'বন্ধ থাকলে ক্যামেরা লাইট ও ফিড বন্ধ থাকে'
                        : 'Hardware camera stays off when muted'}
                    </p>
                  </div>
                </div>
                <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-slate-950/60 shrink-0">
                  {joinWithVideoMuted ? 'OFF' : 'ON'}
                </span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleJoinRoom}
              className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold shadow-lg transition flex items-center justify-center gap-2"
            >
              {callMode === 'video' ? <Video className="w-4 h-4" /> : <Headphones className="w-4 h-4" />}
              {callMode === 'video'
                ? isBn
                  ? 'ভিডিও রুমে যোগ দিন'
                  : 'Join Video Room'
                : isBn
                ? 'অডিও রুমে যোগ দিন'
                : 'Join Audio Room'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // --- ENDED SCREEN ---
  if (phase === 'ended') {
    return (
      <div className="bg-[#0B1220] border border-slate-800 rounded-3xl p-10 text-center text-white shadow-2xl space-y-4">
        <div className="w-16 h-16 rounded-full bg-slate-800 border border-slate-700 mx-auto flex items-center justify-center text-emerald-400">
          <CheckCircle2 className="w-8 h-8" />
        </div>
        <h2 className="text-xl font-bold">{isBn ? 'মিটিং সমাপ্ত হয়েছে' : 'Meeting Ended'}</h2>
        <p className="text-sm text-slate-400 max-w-md mx-auto">
          {endedReason ||
            (isBn
              ? 'সব ক্যামেরা ও মাইক্রোফোন ট্র্যাক নিরাপদে বন্ধ করা হয়েছে।'
              : 'All camera and microphone hardware tracks have been safely released.')}
        </p>
        <p className="text-xs text-slate-500 tabular-nums">
          {isBn ? 'মোট সময়কাল:' : 'Session Duration:'} {formatDuration(elapsedSeconds)}
        </p>
        <button
          type="button"
          onClick={onMeetingEnded}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold transition"
        >
          {isBn ? 'মিটিং তালিকায় ফিরে যান' : 'Return to Meetings'}
        </button>
      </div>
    );
  }

  // --- LIVE CONFERENCE STAGE ---
  return (
    <div className="bg-[#0B1220] border border-slate-800 rounded-3xl overflow-hidden text-white shadow-2xl">
      {/* Top Executive Status Header */}
      <div className="px-5 py-4 border-b border-slate-800 bg-slate-950/70 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-red-500/20 text-red-300 border border-red-500/40">
              <Radio className="w-3 h-3 animate-pulse" />
              {isBn ? 'লাইভ' : 'LIVE'}
            </span>
            {meeting.roomCode && (
              <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
                {meeting.roomCode}
              </span>
            )}
            <span className="text-[11px] font-mono tabular-nums text-emerald-300 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/25">
              {formatDuration(elapsedSeconds)}
            </span>
            <span className="text-[11px] text-slate-400 flex items-center gap-1">
              <span
                className={`w-2 h-2 rounded-full ${
                  wsStatus === 'connected'
                    ? 'bg-emerald-400'
                    : wsStatus === 'connecting' || wsStatus === 'reconnecting'
                    ? 'bg-amber-400 animate-pulse'
                    : 'bg-red-400'
                }`}
              />
              {wsStatus === 'connected'
                ? isBn
                  ? 'সুরক্ষিত সংযুক্ত'
                  : 'Connected'
                : wsStatus === 'reconnecting'
                ? isBn
                  ? 'পুনঃসংযোগ হচ্ছে...'
                  : 'Reconnecting...'
                : isBn
                ? 'সংযোগ হচ্ছে...'
                : 'Connecting...'}
            </span>
          </div>
          <h2 className="text-base md:text-lg font-bold truncate">{meeting.title}</h2>
        </div>

        {/* Audio <-> Video Mode Switch */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="inline-flex bg-slate-900 border border-slate-700/80 rounded-xl p-1">
            <button
              type="button"
              onClick={() => void handleSwitchCallMode('audio')}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 transition ${
                callMode === 'audio'
                  ? 'bg-sky-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Headphones className="w-3.5 h-3.5" />
              {isBn ? 'অডিও' : 'Audio'}
            </button>
            <button
              type="button"
              onClick={() => void handleSwitchCallMode('video')}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold flex items-center gap-1.5 transition ${
                callMode === 'video'
                  ? 'bg-sky-600 text-white'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Video className="w-3.5 h-3.5" />
              {isBn ? 'ভিডিও' : 'Video'}
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowParticipants((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition ${
              showParticipants
                ? 'bg-slate-700 border-slate-500 text-white'
                : 'bg-slate-900 border-slate-700 text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Users className="w-4 h-4" />
            <span className="tabular-nums">{totalCount}</span>
          </button>
        </div>
      </div>

      {/* Media permission / hardware notice */}
      {mediaNotice && (
        <div className="mx-5 mt-4 bg-amber-500/10 border border-amber-500/35 text-amber-200 px-4 py-2.5 rounded-xl flex items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            <span>{mediaNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setMediaNotice(null)}
            className="text-amber-300 hover:text-white"
            aria-label="Dismiss notice"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Stage & Optional Participants Drawer */}
      <div className="p-5 grid grid-cols-1 lg:grid-cols-4 gap-5 items-start">
        <div className={showParticipants ? 'lg:col-span-3' : 'lg:col-span-4'}>
          <div className={`grid ${gridColsClass} gap-4`}>
            {/* Local User Tile */}
            <div className="relative bg-slate-900 border border-sky-500/40 rounded-2xl overflow-hidden flex items-center justify-center min-h-[240px] shadow-lg">
              {(!videoMuted || screenSharing) ? (
                <video
                  ref={localVideoRef}
                  autoPlay
                  muted
                  playsInline
                  className={`w-full h-full object-cover min-h-[240px] ${
                    screenSharing ? '' : '-scale-x-100'
                  }`}
                />
              ) : (
                <div className="flex flex-col items-center justify-center gap-3 p-6 text-center">
                  <div className="relative">
                    <div
                      className={`w-24 h-24 rounded-full flex items-center justify-center text-3xl font-bold text-white border-2 ${
                        audioMuted
                          ? 'bg-slate-800 border-slate-600'
                          : 'bg-emerald-600/80 border-emerald-400/70'
                      }`}
                    >
                      {getInitials(viewer.nameEn)}
                    </div>
                    <span className="absolute -bottom-1 -right-1 w-8 h-8 rounded-full bg-slate-950 border border-slate-700 flex items-center justify-center text-amber-400">
                      <VideoOff className="w-4 h-4" />
                    </span>
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-white">
                      {viewer.nameEn} ({isBn ? 'আপনি' : 'You'})
                    </p>
                    <p className="text-[11px] text-amber-300 mt-1 flex items-center justify-center gap-1">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      {isBn
                        ? 'প্রাইভেসি: ক্যামেরা হার্ডওয়্যার বন্ধ'
                        : 'Privacy: Camera hardware OFF'}
                    </p>
                  </div>
                </div>
              )}

              <div className="absolute top-3 left-3 flex items-center gap-2">
                <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-md bg-slate-950/80 text-sky-300 border border-sky-500/40">
                  {viewer.role} • {isBn ? 'আপনি' : 'YOU'}
                </span>
                {screenSharing && (
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-indigo-600 text-white flex items-center gap-1">
                    <MonitorUp className="w-3 h-3" />
                    {isBn ? 'স্ক্রিন শেয়ারিং' : 'Screen'}
                  </span>
                )}
              </div>

              <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-white bg-slate-950/80 backdrop-blur-sm border border-slate-700/70 rounded-lg px-2.5 py-1 truncate">
                  {viewer.nameEn}
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span
                    className={`w-7 h-7 rounded-lg flex items-center justify-center border ${
                      audioMuted
                        ? 'bg-red-600/90 border-red-400/60 text-white'
                        : 'bg-emerald-600/80 border-emerald-400/50 text-white'
                    }`}
                  >
                    {audioMuted ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                  </span>
                  <span
                    className={`w-7 h-7 rounded-lg flex items-center justify-center border ${
                      videoMuted
                        ? 'bg-amber-600/90 border-amber-400/60 text-white'
                        : 'bg-slate-900/80 border-slate-600/60 text-emerald-300'
                    }`}
                  >
                    {videoMuted ? (
                      <VideoOff className="w-3.5 h-3.5" />
                    ) : (
                      <Video className="w-3.5 h-3.5" />
                    )}
                  </span>
                </div>
              </div>
            </div>

            {/* Remote Peer Tiles */}
            {remoteParticipants.map((p) => (
              <RemoteParticipantTile
                key={p.employeeId}
                participant={p}
                stream={remoteStreams.get(p.employeeId)?.stream || null}
                isBn={isBn}
              />
            ))}
          </div>

          {remoteParticipants.length === 0 && (
            <div className="mt-4 bg-slate-900/60 border border-slate-800 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-300">
              <div className="flex items-center gap-2.5">
                <Volume2 className="w-4 h-4 text-sky-400 shrink-0" />
                <span>
                  {isBn
                    ? 'আমন্ত্রিত সদস্যদের যুক্ত হওয়ার অপেক্ষায়। এই মিটিংয়ে শুধুমাত্র আমন্ত্রিত সদস্যরাই প্রবেশ করতে পারবেন।'
                    : 'Waiting for invited team members to join. Only authorized invitees can enter this encrypted room.'}
                </span>
              </div>
              {wsStatus !== 'connected' && (
                <button
                  type="button"
                  onClick={connectWebSocket}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-300 border border-slate-700 shrink-0"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  {isBn ? 'পুনরায় সংযুক্ত করুন' : 'Reconnect'}
                </button>
              )}
            </div>
          )}
        </div>

        {/* Participants Privacy Status Panel */}
        {showParticipants && (
          <div className="lg:col-span-1 bg-slate-900/90 border border-slate-800 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
                {isBn ? 'উপস্থিত সদস্যরা' : 'Participants'} ({totalCount})
              </h3>
              <button
                type="button"
                onClick={() => setShowParticipants(false)}
                className="text-slate-400 hover:text-white"
                aria-label="Close participants"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              {/* Self row */}
              <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-800/70 border border-slate-700/60">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-white truncate">
                    {viewer.nameEn} ({isBn ? 'আপনি' : 'You'})
                  </p>
                  <p className="text-[10px] text-slate-400">{viewer.role}</p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {audioMuted ? (
                    <MicOff className="w-3.5 h-3.5 text-red-400" />
                  ) : (
                    <Mic className="w-3.5 h-3.5 text-emerald-400" />
                  )}
                  {videoMuted ? (
                    <VideoOff className="w-3.5 h-3.5 text-amber-400" />
                  ) : (
                    <Video className="w-3.5 h-3.5 text-sky-400" />
                  )}
                </div>
              </div>

              {remoteParticipants.map((p) => (
                <div
                  key={p.employeeId}
                  className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-800/40 border border-slate-800"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-white truncate">{p.name}</p>
                    <p className="text-[10px] text-slate-400">{p.role}</p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {p.audioMuted ? (
                      <MicOff className="w-3.5 h-3.5 text-red-400" />
                    ) : (
                      <Mic className="w-3.5 h-3.5 text-emerald-400" />
                    )}
                    {p.videoMuted ? (
                      <VideoOff className="w-3.5 h-3.5 text-amber-400" />
                    ) : (
                      <Video className="w-3.5 h-3.5 text-sky-400" />
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Bottom Privacy & Call Control Bar */}
      <div className="px-5 py-4 border-t border-slate-800 bg-slate-950/90 flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => void handleToggleAudioMute()}
          className={`px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 border transition ${
            audioMuted
              ? 'bg-red-600/90 hover:bg-red-500 border-red-400/60 text-white'
              : 'bg-slate-800 hover:bg-slate-700 border-slate-600 text-white'
          }`}
        >
          {audioMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          {audioMuted
            ? isBn
              ? 'অডিও আনমিউট'
              : 'Unmute Audio'
            : isBn
            ? 'অডিও মিউট'
            : 'Mute Audio'}
        </button>

        <button
          type="button"
          onClick={() => void handleToggleVideoMute()}
          className={`px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 border transition ${
            videoMuted
              ? 'bg-amber-600/90 hover:bg-amber-500 border-amber-400/60 text-white'
              : 'bg-slate-800 hover:bg-slate-700 border-slate-600 text-white'
          }`}
        >
          {videoMuted ? <VideoOff className="w-4 h-4" /> : <Video className="w-4 h-4" />}
          {videoMuted
            ? isBn
              ? 'ভিডিও চালু করুন'
              : 'Turn Video On'
            : isBn
            ? 'ভিডিও মিউট (ক্যামেরা বন্ধ)'
            : 'Mute Video (Cam Off)'}
        </button>

        <button
          type="button"
          onClick={() => void handleToggleScreenShare()}
          className={`px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 border transition ${
            screenSharing
              ? 'bg-indigo-600 hover:bg-indigo-500 border-indigo-400/60 text-white'
              : 'bg-slate-800 hover:bg-slate-700 border-slate-600 text-white'
          }`}
        >
          {screenSharing ? <MonitorOff className="w-4 h-4" /> : <MonitorUp className="w-4 h-4" />}
          {screenSharing
            ? isBn
              ? 'শেয়ার বন্ধ করুন'
              : 'Stop Sharing'
            : isBn
            ? 'স্ক্রিন শেয়ার'
            : 'Share Screen'}
        </button>

        <button
          type="button"
          onClick={handleLeaveCall}
          className="px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 bg-slate-800 hover:bg-slate-700 border border-slate-600 text-red-300 transition"
        >
          <PhoneOff className="w-4 h-4" />
          {isBn ? 'বের হন' : 'Leave'}
        </button>

        {isMd && (
          <button
            type="button"
            disabled={endingBusy}
            onClick={() => void handleEndForEveryone()}
            className="px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 bg-red-700 hover:bg-red-600 disabled:opacity-60 border border-red-500/70 text-white transition"
          >
            <Square className="w-3.5 h-3.5 fill-current" />
            {endingBusy
              ? isBn
                ? 'সমাপ্ত হচ্ছে...'
                : 'Ending...'
              : isBn
              ? 'সবার জন্য মিটিং শেষ'
              : 'End for All'}
          </button>
        )}
      </div>
    </div>
  );
};
