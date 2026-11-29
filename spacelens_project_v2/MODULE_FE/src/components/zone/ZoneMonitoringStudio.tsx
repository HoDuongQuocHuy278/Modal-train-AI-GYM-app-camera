import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  Trash2,
  Bot,
  User,
  Lock,
  Grid3X3,
  Undo2,
  Check,
  X,
  ChevronDown,
} from 'lucide-react';
import { useAppDispatch, useAppSelector } from '@/store';
import { fetchCameras, startCameraAi, stopCameraAi } from '@/store/thunks/camera.thunk';
import { Camera } from '@/types/camera.types';
import {
  getCameraLiveProxyUrl,
  getCameraSnapshotProxyUrl,
  isCameraAiActive,
} from '@/utils/cameraStatus';
import {
  Zone,
  ZonePoint,
  LiveTrackingData,
  ZoneOccupancyState,
  ZoneEventLog,
} from '@/types/zone.types';
import { PersonProfile } from '@/types/person.types';
import {
  fetchZonesByCamera,
  saveBatchZones,
  fetchLiveTracking,
  fetchAnalyticsEvents,
} from '@/services/zoneService';
import { fetchPersons, upsertPerson } from '@/services/personService';
import {
  bboxToViewBoxRect,
  clientToNormalizedPoint,
  isTrackInZone,
} from '@/utils/geometry';
import PersonDetailModal from '@/components/person/PersonDetailModal';
import { DEMO_REFERENCE_CAMERAS } from '@/components/camera/CameraManagementStudio';

type ToolMode = 'SELECT' | 'DRAW_POLYGON' | 'DRAW_RECT' | 'EDIT_VERTEX';

interface ZoneMonitoringStudioProps {
  initialCameraId?: string;
  onBackToDevices?: () => void;
  onNotify?: (message: string) => void;
  eyebrowText?: string;
}

interface DraftCacheEntry {
  zones: Zone[];
  selectedZoneIndex: number;
  dirty: boolean;
}

const DEFAULT_ACTIVITY_GROUP = 'Tạ & sức mạnh';
const DEFAULT_ZONE_CAPACITY = 45;
const DEFAULT_ZONE_THRESHOLD = 80;
const DEFAULT_DWELL_THRESHOLD_MIN = 45;

const ZONE_COLOR_SWATCHES = [
  '#0d7480',
  '#0e8ac8',
  '#156245',
  '#d97706',
  '#b42318',
] as const;

const SNAP_CLOSE_DIST = 0.042;
const DRAG_DEADZONE_PX = 3.5;
const LOCAL_ZONES_STORAGE_PREFIX = 'spacelens_zones_v1_';

function loadLocalZones(camCode: string): Zone[] | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(`${LOCAL_ZONES_STORAGE_PREFIX}${camCode}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    return parsed.map((z) => withZoneDefaults(z, camCode));
  } catch {
    return null;
  }
}

function persistLocalZones(camCode: string, zonesList: Zone[]): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(
      `${LOCAL_ZONES_STORAGE_PREFIX}${camCode}`,
      JSON.stringify(zonesList),
    );
  } catch {
    // Ignore storage quota / private mode errors
  }
}

function clearLocalZones(camCode: string): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.removeItem(`${LOCAL_ZONES_STORAGE_PREFIX}${camCode}`);
  } catch {
    // Ignore storage errors
  }
}

const DEFAULT_DEMO_ZONE_POINTS: ZonePoint[] = [
  [0.106, 0.37],
  [0.537, 0.208],
  [0.62, 0.778],
  [0.07, 0.893],
];

function sanitizeZoneColor(color?: string): string {
  if (!color) return '#0d7480';
  const lower = color.toLowerCase();
  if (
    lower.includes('7061c9') ||
    lower.includes('8271cf') ||
    lower.includes('8b5cf6') ||
    lower.includes('c9c3ff')
  ) {
    return '#0d7480';
  }
  return color;
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = sanitizeZoneColor(hex).replace('#', '');
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }
  }
  return `rgba(13, 116, 128, ${alpha})`;
}

const COMPACT_PILL_HEIGHT = 24;

function truncateZoneLabel(name: string, maxChars = 20): string {
  const trimmed = (name || 'Vùng quan sát').trim();
  if (trimmed.length <= maxChars) return trimmed;
  return `${trimmed.slice(0, maxChars - 1).trimEnd()}…`;
}

function estimateCompactPillWidth(labelText: string, countText: string): number {
  const full = `${labelText} · ${countText}`;
  let width = 0;
  for (const ch of full) {
    if ('ilI1.,· :;!|/íìỉĩịÍÌỈĨỊ'.includes(ch)) {
      width += 4.3;
    } else if ('WMmwGOQDĐÔƠÂĂABCHKNUVX'.includes(ch)) {
      width += 7.9;
    } else if (ch >= '0' && ch <= '9') {
      width += 7.0;
    } else if (ch !== ch.toLowerCase() && ch === ch.toUpperCase()) {
      width += 7.3;
    } else {
      width += 6.5;
    }
  }
  return Math.max(86, Math.min(264, Math.ceil(22 + width + 12)));
}

function computeZonePillAnchor(
  points: ZonePoint[],
  viewW: number,
  viewH: number,
  pillW: number,
  pillH = COMPACT_PILL_HEIGHT,
): { x: number; y: number } {
  let minY = Infinity;
  for (const p of points) {
    const py = p[1] * viewH;
    if (py < minY) minY = py;
  }

  let topMinX = Infinity;
  let topMaxX = -Infinity;
  for (const p of points) {
    const px = p[0] * viewW;
    const py = p[1] * viewH;
    if (py <= minY + 24) {
      if (px < topMinX) topMinX = px;
      if (px > topMaxX) topMaxX = px;
    }
  }

  const anchorX =
    Number.isFinite(topMinX) && Number.isFinite(topMaxX)
      ? (topMinX + topMaxX) / 2
      : points[0][0] * viewW;

  const preferredY = minY >= pillH + 20 ? minY - pillH - 12 : minY + 14;

  const x = Math.max(
    8,
    Math.min(viewW - pillW - 8, Math.round(anchorX - pillW / 2)),
  );
  const y = Math.max(8, Math.min(viewH - 30, Math.round(preferredY)));

  return { x, y };
}

function withZoneDefaults(raw: Partial<Zone>, camCode: string): Zone {
  return {
    id:
      raw.id ||
      raw._id ||
      raw.zone_id ||
      `zone-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    _id: raw._id,
    zone_id: raw.zone_id || raw._id || raw.id,
    name: raw.name || 'Vùng quan sát mới',
    camera_id: raw.camera_id || camCode,
    type: raw.type || 'POLYGON',
    points: raw.points || [],
    color: sanitizeZoneColor(raw.color),
    is_active: raw.is_active !== false,
    description: raw.description,
    activity_group: raw.activity_group || DEFAULT_ACTIVITY_GROUP,
    zone_capacity:
      typeof raw.zone_capacity === 'number' && raw.zone_capacity >= 1
        ? raw.zone_capacity
        : DEFAULT_ZONE_CAPACITY,
    zone_threshold:
      typeof raw.zone_threshold === 'number' &&
      raw.zone_threshold >= 1 &&
      raw.zone_threshold <= 100
        ? raw.zone_threshold
        : DEFAULT_ZONE_THRESHOLD,
    dwell_threshold_min:
      typeof raw.dwell_threshold_min === 'number' && raw.dwell_threshold_min >= 1
        ? raw.dwell_threshold_min
        : DEFAULT_DWELL_THRESHOLD_MIN,
  };
}

export default function ZoneMonitoringStudio({
  initialCameraId,
  onNotify,
}: ZoneMonitoringStudioProps): React.JSX.Element {
  const dispatch = useAppDispatch();
  const { items: reduxCameras = [] } = useAppSelector((state) => state.camera);

  const cameras: Camera[] =
    reduxCameras.length > 0 ? reduxCameras : DEMO_REFERENCE_CAMERAS;

  useEffect(() => {
    if (reduxCameras.length === 0) {
      dispatch(fetchCameras({ page: 1, limit: 100 }));
    }
  }, [dispatch, reduxCameras.length]);

  const [selectedCameraId, setSelectedCameraId] = useState<string>(
    initialCameraId || '',
  );

  useEffect(() => {
    if (initialCameraId) {
      setSelectedCameraId(initialCameraId);
    }
  }, [initialCameraId]);

  const activeCamera: Camera | undefined = useMemo(() => {
    if (!cameras || cameras.length === 0) return undefined;
    return (
      cameras.find(
        (c) => c._id === selectedCameraId || c.camera_code === selectedCameraId,
      ) || cameras[0]
    );
  }, [cameras, selectedCameraId]);

  const isRealCamera = Boolean(
    activeCamera &&
      !(activeCamera as any).isDemoReference &&
      !activeCamera._id.startsWith('demo-'),
  );
  const activeCamCode = activeCamera?.camera_code || activeCamera?._id || 'CAM-01';

  // Canvas & image aspect state (default 16:9, updated dynamically on image load or camera metadata)
  const [stageDims, setStageDims] = useState<{ w: number; h: number }>({
    w: 1600,
    h: 900,
  });

  useEffect(() => {
    const rw = activeCamera?.resolution?.width;
    const rh = activeCamera?.resolution?.height;
    if (rw && rh && rw > 0 && rh > 0) {
      setStageDims({ w: rw, h: rh });
    } else {
      setStageDims({ w: 1600, h: 900 });
    }
  }, [activeCamera?._id, activeCamera?.resolution?.width, activeCamera?.resolution?.height]);

  const stageAspect = stageDims.w / (stageDims.h || 1);
  const viewW = 1000;
  const viewH = Math.max(400, Math.round(viewW / stageAspect));

  // Per-camera draft buffer so switching cameras never discards unsaved edits
  const draftZonesByCameraRef = useRef<Record<string, DraftCacheEntry>>({});

  const [toolMode, setToolMode] = useState<ToolMode>('SELECT');
  const [zones, setZones] = useState<Zone[]>([]);
  const [selectedZoneIndex, setSelectedZoneIndex] = useState<number>(0);
  const [zoneSaveState, setZoneSaveState] = useState<
    'Bản nháp' | 'Đã lưu' | 'Đang lưu...'
  >('Bản nháp');
  const [localToast, setLocalToast] = useState<string | null>(null);
  const [showGridLines, setShowGridLines] = useState<boolean>(true);
  const [hoverPoint, setHoverPoint] = useState<ZonePoint | null>(null);

  const notify = useCallback(
    (msg: string) => {
      if (onNotify) {
        onNotify(msg);
      } else {
        setLocalToast(msg);
        setTimeout(() => setLocalToast(null), 3500);
      }
    },
    [onNotify],
  );

  const commitZones = useCallback(
    (
      updater: Zone[] | ((prev: Zone[]) => Zone[]),
      options?: { dirty?: boolean; nextSelectedIdx?: number },
    ) => {
      setZones((prev) => {
        const nextZones =
          typeof updater === 'function' ? updater(prev) : updater;
        const dirty = options?.dirty !== undefined ? options.dirty : true;
        const nextIdx =
          options?.nextSelectedIdx !== undefined
            ? options.nextSelectedIdx
            : Math.min(selectedZoneIndex, Math.max(0, nextZones.length - 1));

        draftZonesByCameraRef.current[activeCamCode] = {
          zones: nextZones,
          selectedZoneIndex: nextIdx,
          dirty,
        };
        if (!isRealCamera) {
          persistLocalZones(activeCamCode, nextZones);
        }
        if (options?.nextSelectedIdx !== undefined) {
          setSelectedZoneIndex(nextIdx);
        }
        return nextZones;
      });
      if (options?.dirty !== false) {
        setZoneSaveState(isRealCamera ? 'Bản nháp' : 'Đã lưu');
      }
    },
    [activeCamCode, selectedZoneIndex, isRealCamera],
  );

  // Smooth 60fps Dragging & Drawing state
  interface DragSession {
    type: 'VERTEX' | 'ZONE';
    zoneIdx: number;
    vertexIdx?: number;
    startX: number;
    startY: number;
    startClientX: number;
    startClientY: number;
    movedBeyondDeadzone: boolean;
    origPoints: ZonePoint[];
  }
  const dragRef = useRef<DragSession | null>(null);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [activeDragVertex, setActiveDragVertex] = useState<{
    zoneIdx: number;
    vertexIdx: number;
  } | null>(null);
  const [draftPolygonPoints, setDraftPolygonPoints] = useState<ZonePoint[]>([]);
  const [isDrawingRect, setIsDrawingRect] = useState<boolean>(false);
  const [rectStartPoint, setRectStartPoint] = useState<ZonePoint | null>(null);
  const [rectCurrentPoint, setRectCurrentPoint] = useState<ZonePoint | null>(null);
  const rectStartRef = useRef<ZonePoint | null>(null);

  // Refs used to pause background timers while actively dragging/drawing at 60fps
  const isInteractingRef = useRef<boolean>(false);
  isInteractingRef.current = isDragging || isDrawingRect;
  const hoverRafRef = useRef<number | null>(null);

  // AI, Tracking & Person Dossier state
  const [aiTrackingData, setAiTrackingData] = useState<LiveTrackingData | null>(null);
  const [isAiToggling, setIsAiToggling] = useState<boolean>(false);
  const [showLiveStage, setShowLiveStage] = useState<boolean>(false);
  const [useRefImageFallback, setUseRefImageFallback] = useState<boolean>(false);
  const [eventLogs, setEventLogs] = useState<ZoneEventLog[]>([]);
  const [dwellTimers, setDwellTimers] = useState<Record<string, number>>({});
  const [personProfiles, setPersonProfiles] = useState<PersonProfile[]>([]);
  const [selectedPersonForModal, setSelectedPersonForModal] =
    useState<PersonProfile | null>(null);
  const [isPersonModalOpen, setIsPersonModalOpen] = useState<boolean>(false);
  const [isSimulating, setIsSimulating] = useState<boolean>(false);
  const [, setSimStep] = useState<number>(0);

  const svgRef = useRef<SVGSVGElement>(null);
  const lastPersonSyncRef = useRef<
    Record<string, { syncedAt: number; zoneName: string }>
  >({});
  const inFlightPersonIdsRef = useRef<Set<string>>(new Set());
  const prevZoneOccupantsRef = useRef<Record<string, Set<string>>>({});
  const dwellAlertFiredRef = useRef<Record<string, boolean>>({});
  const seenAnalyticsKeysRef = useRef<Set<string>>(new Set());
  const prevStreamStatusRef = useRef<string | undefined>(undefined);

  const appendEventLog = useCallback((entry: ZoneEventLog) => {
    setEventLogs((prev) => {
      if (prev.some((item) => item.id === entry.id)) return prev;
      return [entry, ...prev.slice(0, 29)];
    });
  }, []);

  // Load Persons for active camera
  const loadPersons = useCallback(() => {
    if (!activeCamera || !isRealCamera) {
      setPersonProfiles([]);
      return;
    }
    fetchPersons(activeCamCode)
      .then((data) => {
        if (Array.isArray(data)) {
          const deduped = Array.from(
            new Map(data.map((p) => [p.person_id, p])).values(),
          );
          setPersonProfiles(deduped);
        }
      })
      .catch(() => {});
  }, [activeCamera, activeCamCode, isRealCamera]);

  useEffect(() => {
    loadPersons();
  }, [loadPersons]);

  useEffect(() => {
    if (cameras.length > 0 && !selectedCameraId) {
      const match = initialCameraId
        ? cameras.find(
            (c) => c._id === initialCameraId || c.camera_code === initialCameraId,
          )
        : cameras[0];
      setSelectedCameraId(match?._id || cameras[0]._id);
    }
  }, [cameras, initialCameraId, selectedCameraId]);

  // Load zones when active camera switches, preserving unsaved drafts
  useEffect(() => {
    if (!activeCamera) return;

    setUseRefImageFallback(!isRealCamera);
    setAiTrackingData(null);
    setDwellTimers({});
    setEventLogs([]);
    setDraftPolygonPoints([]);
    setIsDrawingRect(false);
    setRectStartPoint(null);
    setRectCurrentPoint(null);
    prevZoneOccupantsRef.current = {};
    dwellAlertFiredRef.current = {};
    seenAnalyticsKeysRef.current.clear();
    lastPersonSyncRef.current = {};
    prevStreamStatusRef.current = undefined;

    const cached = draftZonesByCameraRef.current[activeCamCode];
    if (cached && cached.dirty) {
      setZones(cached.zones);
      setSelectedZoneIndex(
        Math.min(cached.selectedZoneIndex, Math.max(0, cached.zones.length - 1)),
      );
      setZoneSaveState('Bản nháp');
      return;
    }

    if (!isRealCamera) {
      const savedLocal = loadLocalZones(activeCamCode);
      if (savedLocal) {
        draftZonesByCameraRef.current[activeCamCode] = {
          zones: savedLocal,
          selectedZoneIndex: 0,
          dirty: false,
        };
        setZones(savedLocal);
        setSelectedZoneIndex(0);
        setZoneSaveState('Đã lưu');
        return;
      }

      const demoZone = withZoneDefaults(
        {
          id: 'zone-demo-01',
          zone_id: 'zone-demo-01',
          name: 'Khu tạ tự do A',
          camera_id: activeCamCode,
          type: 'POLYGON',
          points: DEFAULT_DEMO_ZONE_POINTS,
          color: '#0d7480',
          is_active: true,
        },
        activeCamCode,
      );
      setZones([demoZone]);
      setSelectedZoneIndex(0);
      setZoneSaveState('Đã lưu');
      return;
    }

    let cancelled = false;
    fetchZonesByCamera(activeCamCode)
      .then((data) => {
        if (cancelled) return;
        const normalized = Array.isArray(data)
          ? data.map((z) => withZoneDefaults(z, activeCamCode))
          : [];
        draftZonesByCameraRef.current[activeCamCode] = {
          zones: normalized,
          selectedZoneIndex: 0,
          dirty: false,
        };
        setZones(normalized);
        setSelectedZoneIndex(0);
        setZoneSaveState('Đã lưu');
      })
      .catch(() => {
        if (cancelled) return;
        if (cached) {
          setZones(cached.zones);
        } else {
          const fallbackLocal = loadLocalZones(activeCamCode);
          if (fallbackLocal) {
            setZones(fallbackLocal);
          }
        }
      });

    return () => {
      cancelled = true;
    };
  }, [activeCamera, activeCamCode, isRealCamera]);

  // Keep refs of latest zones for polling sync & keyboard shortcuts
  const zonesRef = useRef<Zone[]>(zones);
  zonesRef.current = zones;

  // Real-Time AI Tracking + Person Auto-Sync + Redis Analytics Events Poller
  useEffect(() => {
    if (!activeCamera || !isRealCamera) return;

    let cancelled = false;

    const poll = async () => {
      if (isSimulating || cancelled || isInteractingRef.current) return;
      try {
        const [liveRes, evtRes] = await Promise.allSettled([
          fetchLiveTracking(activeCamCode),
          fetchAnalyticsEvents(activeCamCode, 20),
        ]);
        if (cancelled || isInteractingRef.current) return;

        if (liveRes.status === 'fulfilled' && liveRes.value) {
          const liveData = liveRes.value;
          setAiTrackingData(liveData);

          if (
            liveData.status === 'disconnected' &&
            prevStreamStatusRef.current !== 'disconnected'
          ) {
            notify(`Luồng camera ${activeCamCode} bị mất kết nối trong khi tracking.`);
          }
          prevStreamStatusRef.current = liveData.status;

          if (Array.isArray(liveData.tracks) && liveData.tracks.length > 0) {
            const fw = liveData.frame_width || stageDims.w;
            const fh = liveData.frame_height || stageDims.h;
            const nowMs = Date.now();
            const currentZones = zonesRef.current;

            for (const track of liveData.tracks) {
              const pid = track.person_id || track.id;
              if (!pid) continue;

              const hitZone = currentZones.find(
                (z) =>
                  z.is_active !== false &&
                  isTrackInZone(track.bbox, fw, fh, z.points),
              );
              const currentZoneName = hitZone?.name || 'Ngoài vùng';

              const prevSync = lastPersonSyncRef.current[pid];
              const zoneChanged = prevSync && prevSync.zoneName !== currentZoneName;
              const elapsedSinceSync = prevSync ? nowMs - prevSync.syncedAt : Infinity;

              if (
                (!prevSync || zoneChanged || elapsedSinceSync >= 5000) &&
                !inFlightPersonIdsRef.current.has(pid)
              ) {
                inFlightPersonIdsRef.current.add(pid);
                lastPersonSyncRef.current[pid] = {
                  syncedAt: nowMs,
                  zoneName: currentZoneName,
                };

                upsertPerson({
                  person_id: pid,
                  camera_id: activeCamCode,
                  confidence: track.confidence ?? 95,
                  dominant_color: track.dominant_color,
                  avatar_url: track.avatar || undefined,
                  body_attributes: track.body_attributes,
                  current_zone: currentZoneName,
                  is_present: true,
                })
                  .then((saved) => {
                    if (!saved || cancelled) return;
                    setPersonProfiles((prev) => {
                      const idx = prev.findIndex((p) => p.person_id === saved.person_id);
                      if (idx !== -1) {
                        const copy = [...prev];
                        copy[idx] = saved;
                        return copy;
                      }
                      return [saved, ...prev];
                    });
                  })
                  .catch(() => {})
                  .finally(() => {
                    inFlightPersonIdsRef.current.delete(pid);
                  });
              }
            }
          }
        }

        if (evtRes.status === 'fulfilled' && Array.isArray(evtRes.value)) {
          for (const evt of evtRes.value) {
            const dedupKey = `redis:${evt.event_type}:${evt.track_id}:${evt.timestamp}`;
            if (seenAnalyticsKeysRef.current.has(dedupKey)) continue;
            seenAnalyticsKeysRef.current.add(dedupKey);

            const matchedZone = zonesRef.current.find(
              (z) =>
                z.zone_id === evt.zone_id ||
                z._id === evt.zone_id ||
                z.id === evt.zone_id ||
                z.name === evt.zone_id,
            );
            const zoneLabel = matchedZone?.name || evt.zone_id || 'Vùng quan sát';
            const mappedType: ZoneEventLog['event_type'] =
              evt.event_type === 'zone_entry'
                ? 'ENTRY'
                : evt.event_type === 'zone_exit'
                ? 'EXIT'
                : evt.event_type === 'zone_transition'
                ? 'TRANSITION'
                : 'DWELL_ALERT';

            const message =
              evt.event_type === 'zone_entry'
                ? `${evt.track_id} đi vào ${zoneLabel}`
                : evt.event_type === 'zone_exit'
                ? `${evt.track_id} rời khỏi ${zoneLabel}`
                : evt.event_type === 'zone_transition'
                ? `${evt.track_id} di chuyển sang ${evt.to_zone_id || zoneLabel}`
                : evt.event_type === 'dwell_ping'
                ? `Cảnh báo lưu lại: ${evt.track_id} dừng ${Math.round(evt.dwell_time || 0)}s tại ${zoneLabel}`
                : `${evt.track_id} kết thúc dừng (${Math.round(evt.dwell_time || 0)}s) tại ${zoneLabel}`;

            appendEventLog({
              id: dedupKey,
              timestamp: new Date(
                (evt.timestamp || Date.now() / 1000) * 1000,
              ).toLocaleTimeString('vi-VN'),
              zone_id: evt.zone_id || zoneLabel,
              zone_name: zoneLabel,
              camera_code: activeCamCode,
              event_type: mappedType,
              message,
              person_id: evt.track_id,
            });
          }
        }
      } catch {
        // AI service temporarily unavailable; retry on next poll
      }
    };

    poll();
    const interval = setInterval(poll, 1000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [
    activeCamera,
    activeCamCode,
    isRealCamera,
    isSimulating,
    notify,
    appendEventLog,
    stageDims.w,
    stageDims.h,
  ]);

  // Simulation Test Mode (isolated in memory — never mutates production MongoDB persons/zones)
  useEffect(() => {
    if (!isSimulating) return;

    const simTimer = setInterval(() => {
      if (isInteractingRef.current) return;
      setSimStep((prev) => {
        const next = (prev + 1) % 4;
        const bboxes: [number, number, number, number][] = [
          [420, 260, 580, 620],
          [560, 280, 720, 640],
          [690, 300, 850, 650],
          [1150, 270, 1310, 630],
        ];
        const simulatedTracks = [
          {
            id: 'SIM-PERSON-001',
            person_id: 'SIM-PERSON-001',
            bbox: bboxes[next],
            confidence: 96.2,
            dominant_color: '#0d7480',
            avatar: activeCamera?.snapshot_url || '/camera-reference.png',
          },
        ];

        setAiTrackingData({
          camera_id: activeCamCode,
          timestamp: Date.now() / 1000,
          frame_width: 1600,
          frame_height: 900,
          coordinate_space: 'original',
          tracks: simulatedTracks,
          count: simulatedTracks.length,
          status: 'simulating',
        });

        return next;
      });
    }, 1800);

    return () => clearInterval(simTimer);
  }, [isSimulating, activeCamera, activeCamCode]);

  // Real-Time Zone Occupancy calculation in matching original frame coordinate space
  const zoneOccupancyStates: ZoneOccupancyState[] = useMemo(() => {
    if (!aiTrackingData || !aiTrackingData.tracks) {
      return zones.map((z) => ({
        zone: z,
        status: 'VACANT',
        occupied_count: 0,
        occupant_ids: [],
        dwell_time_sec: dwellTimers[z.id || z.zone_id || z.name] || 0,
      }));
    }

    const { tracks, frame_width, frame_height } = aiTrackingData;
    const fw = frame_width || stageDims.w;
    const fh = frame_height || stageDims.h;

    return zones.map((zone) => {
      const occupants: string[] = [];
      if (zone.is_active !== false && tracks.length > 0) {
        for (const track of tracks) {
          if (isTrackInZone(track.bbox, fw, fh, zone.points)) {
            occupants.push(track.person_id || track.id);
          }
        }
      }
      const isOccupied = occupants.length > 0;
      const zoneKey = zone.id || zone.zone_id || zone.name;
      return {
        zone,
        status: isOccupied ? 'OCCUPIED' : 'VACANT',
        occupied_count: occupants.length,
        occupant_ids: occupants,
        dwell_time_sec: dwellTimers[zoneKey] || 0,
      };
    });
  }, [zones, aiTrackingData, dwellTimers, stageDims.w, stageDims.h]);

  // Update dwell timers cleanly (paused during active pointer drag so 60fps gestures never stutter)
  const zoneOccupancyRef = useRef<ZoneOccupancyState[]>(zoneOccupancyStates);
  zoneOccupancyRef.current = zoneOccupancyStates;

  useEffect(() => {
    const timer = setInterval(() => {
      if (isInteractingRef.current) return;
      const anyOccupied = zoneOccupancyRef.current.some(
        (os) => os.status === 'OCCUPIED',
      );
      setDwellTimers((prev) => {
        if (!anyOccupied && Object.values(prev).every((v) => v === 0)) {
          return prev;
        }
        const next = { ...prev };
        for (const os of zoneOccupancyRef.current) {
          const key = os.zone.id || os.zone.zone_id || os.zone.name;
          if (os.status === 'OCCUPIED') {
            next[key] = (next[key] || 0) + 1;
          } else {
            next[key] = 0;
            dwellAlertFiredRef.current[key] = false;
          }
        }
        return next;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Derive real ENTRY / EXIT / DWELL_ALERT logs from occupancy & dwell threshold
  useEffect(() => {
    for (const os of zoneOccupancyStates) {
      const key = os.zone.id || os.zone.zone_id || os.zone.name;
      const prevSet = prevZoneOccupantsRef.current[key];
      const currSet = new Set(os.occupant_ids);
      const nowStr = new Date().toLocaleTimeString('vi-VN');

      if (prevSet !== undefined) {
        const entered = os.occupant_ids.filter((id) => !prevSet.has(id));
        const exited = Array.from(prevSet).filter((id) => !currSet.has(id));

        if (entered.length > 0) {
          appendEventLog({
            id: `entry-${key}-${entered.join(',')}-${Date.now()}`,
            timestamp: nowStr,
            zone_id: key,
            zone_name: os.zone.name,
            camera_code: activeCamCode,
            event_type: 'ENTRY',
            message: `${entered.join(', ')} vào ${os.zone.name} (${os.occupied_count} người)`,
            person_id: entered.join(', '),
          });
        }

        if (exited.length > 0) {
          appendEventLog({
            id: `exit-${key}-${exited.join(',')}-${Date.now()}`,
            timestamp: nowStr,
            zone_id: key,
            zone_name: os.zone.name,
            camera_code: activeCamCode,
            event_type: 'EXIT',
            message:
              os.occupied_count === 0
                ? `${os.zone.name} hiện đang trống (${exited.join(', ')} đã rời đi)`
                : `${exited.join(', ')} rời ${os.zone.name} (còn ${os.occupied_count} người)`,
            person_id: exited.join(', '),
          });
        }
      }

      prevZoneOccupantsRef.current[key] = currSet;

      const dwellLimitSec =
        (os.zone.dwell_threshold_min ?? DEFAULT_DWELL_THRESHOLD_MIN) * 60;
      if (
        os.status === 'OCCUPIED' &&
        os.dwell_time_sec >= dwellLimitSec &&
        !dwellAlertFiredRef.current[key]
      ) {
        dwellAlertFiredRef.current[key] = true;
        appendEventLog({
          id: `dwell-${key}-${Date.now()}`,
          timestamp: nowStr,
          zone_id: key,
          zone_name: os.zone.name,
          camera_code: activeCamCode,
          event_type: 'DWELL_ALERT',
          message: `${os.zone.name} vượt ngưỡng lưu lại (${os.dwell_time_sec}s / ${os.zone.dwell_threshold_min ?? DEFAULT_DWELL_THRESHOLD_MIN} phút)`,
          person_id: os.occupant_ids.join(', '),
        });
      }
    }
  }, [zoneOccupancyStates, activeCamCode, appendEventLog]);

  const currentZone = zones[selectedZoneIndex] || zones[0];
  const currentCapacity = currentZone?.zone_capacity ?? DEFAULT_ZONE_CAPACITY;
  const currentThreshold = currentZone?.zone_threshold ?? DEFAULT_ZONE_THRESHOLD;
  const currentDwellMin =
    currentZone?.dwell_threshold_min ?? DEFAULT_DWELL_THRESHOLD_MIN;
  const currentActivityGroup =
    currentZone?.activity_group ?? DEFAULT_ACTIVITY_GROUP;
  const currentZoneColor = sanitizeZoneColor(currentZone?.color);

  const computedThresholdCount = useMemo(() => {
    const n = Math.ceil((Number(currentCapacity) * Number(currentThreshold)) / 100);
    return Number.isFinite(n) && n > 0 ? n : '—';
  }, [currentCapacity, currentThreshold]);

  // Update individual zone attribute cleanly without sharing state across zones
  const updateSelectedZone = useCallback(
    (patch: Partial<Zone>) => {
      if (selectedZoneIndex < 0 || selectedZoneIndex >= zones.length) return;
      commitZones((prev) =>
        prev.map((z, idx) => (idx === selectedZoneIndex ? { ...z, ...patch } : z)),
      );
    },
    [selectedZoneIndex, zones.length, commitZones],
  );

  // Save Zones atomically to Backend (or persist locally in preview mode)
  const handleSaveZoneConfig = async () => {
    let zonesToSave = zones;

    // Auto-close any pending polygon draft with >= 3 vertices so user's drawn shape is never lost
    if (toolMode === 'DRAW_POLYGON' && draftPolygonPoints.length >= 3) {
      const swatch =
        ZONE_COLOR_SWATCHES[zones.length % ZONE_COLOR_SWATCHES.length];
      const pendingZone = withZoneDefaults(
        {
          name: `Vùng quan sát ${zones.length + 1}`,
          camera_id: activeCamCode,
          type: 'POLYGON',
          points: draftPolygonPoints,
          color: swatch,
          is_active: true,
        },
        activeCamCode,
      );
      zonesToSave = [...zones, pendingZone];
      setZones(zonesToSave);
      setSelectedZoneIndex(zonesToSave.length - 1);
      setDraftPolygonPoints([]);
      setToolMode('SELECT');
    }

    for (let i = 0; i < zonesToSave.length; i++) {
      const z = zonesToSave[i];
      const cap = Number(z.zone_capacity ?? DEFAULT_ZONE_CAPACITY);
      const thr = Number(z.zone_threshold ?? DEFAULT_ZONE_THRESHOLD);
      const dwell = Number(z.dwell_threshold_min ?? DEFAULT_DWELL_THRESHOLD_MIN);

      if (!z.name?.trim()) {
        setSelectedZoneIndex(i);
        notify(`Vùng #${i + 1}: Tên vùng không được để trống.`);
        return;
      }
      if (!Array.isArray(z.points) || z.points.length < 3) {
        setSelectedZoneIndex(i);
        notify(`Vùng "${z.name}": Phải có ít nhất 3 đỉnh tọa độ.`);
        return;
      }
      if (!Number.isFinite(cap) || cap < 1 || thr < 1 || thr > 100 || dwell < 1) {
        setSelectedZoneIndex(i);
        notify(
          `Vùng "${z.name}": Sức chứa >= 1, ngưỡng cảnh báo 1–100%, ngưỡng lưu lại >= 1 phút.`,
        );
        return;
      }
    }

    if (!activeCamera || !isRealCamera) {
      persistLocalZones(activeCamCode, zonesToSave);
      draftZonesByCameraRef.current[activeCamCode] = {
        zones: zonesToSave,
        selectedZoneIndex: Math.min(
          selectedZoneIndex,
          Math.max(0, zonesToSave.length - 1),
        ),
        dirty: false,
      };
      setZoneSaveState('Đã lưu');
      notify(
        `Đã lưu ${zonesToSave.length} vùng quan sát cục bộ cho ${activeCamCode} (giữ nguyên khi tải lại trang).`,
      );
      return;
    }

    setZoneSaveState('Đang lưu...');
    try {
      const saved = await saveBatchZones(activeCamCode, zonesToSave);
      const normalized = Array.isArray(saved)
        ? saved.map((z) => withZoneDefaults(z, activeCamCode))
        : [];
      persistLocalZones(activeCamCode, normalized);
      draftZonesByCameraRef.current[activeCamCode] = {
        zones: normalized,
        selectedZoneIndex: Math.min(
          selectedZoneIndex,
          Math.max(0, normalized.length - 1),
        ),
        dirty: false,
      };
      setZones(normalized);
      setSelectedZoneIndex((idx) =>
        Math.min(idx, Math.max(0, normalized.length - 1)),
      );
      setZoneSaveState('Đã lưu');
      notify(`Đã lưu ${normalized.length} vùng quan sát cho ${activeCamCode}.`);
    } catch (err: any) {
      persistLocalZones(activeCamCode, zonesToSave);
      setZoneSaveState('Bản nháp');
      const msg =
        err?.response?.data?.message ||
        err?.message ||
        'Không thể lưu cấu hình vùng lên máy chủ Backend (đã lưu bản dự phòng trên trình duyệt).';
      notify(msg);
    }
  };

  const handleResetZone = async () => {
    setDraftPolygonPoints([]);
    setIsDrawingRect(false);
    setRectStartPoint(null);
    setRectCurrentPoint(null);
    setToolMode('SELECT');

    if (!isRealCamera) {
      clearLocalZones(activeCamCode);
      const resetDemo = withZoneDefaults(
        {
          id: 'zone-demo-01',
          zone_id: 'zone-demo-01',
          name: 'Khu tạ tự do A',
          camera_id: activeCamCode,
          type: 'POLYGON',
          points: DEFAULT_DEMO_ZONE_POINTS,
          color: '#0d7480',
          is_active: true,
        },
        activeCamCode,
      );
      commitZones([resetDemo], { dirty: false, nextSelectedIdx: 0 });
      setZoneSaveState('Đã lưu');
      notify('Đã đặt lại vùng minh họa mặc định.');
      return;
    }

    try {
      const data = await fetchZonesByCamera(activeCamCode);
      const normalized = Array.isArray(data)
        ? data.map((z) => withZoneDefaults(z, activeCamCode))
        : [];
      draftZonesByCameraRef.current[activeCamCode] = {
        zones: normalized,
        selectedZoneIndex: 0,
        dirty: false,
      };
      setZones(normalized);
      setSelectedZoneIndex(0);
      setZoneSaveState('Đã lưu');
      notify('Đã khôi phục cấu hình vùng đã lưu từ máy chủ.');
    } catch {
      notify('Không thể tải lại cấu hình từ máy chủ.');
    }
  };

  const handleRemoveSpecificVertex = useCallback(
    (zoneIdx: number, vertexIdx: number) => {
      const target = zonesRef.current[zoneIdx];
      if (!target || target.points.length <= 3) {
        notify('Vùng quan sát phải giữ tối thiểu 3 đỉnh.');
        return;
      }
      commitZones((prev) =>
        prev.map((z, i) => {
          if (i !== zoneIdx) return z;
          const next = z.points.filter((_, idx) => idx !== vertexIdx);
          return { ...z, type: 'POLYGON', points: next };
        }),
      );
      notify(`Đã xóa góc #${vertexIdx + 1}.`);
    },
    [commitZones, notify],
  );

  const handleDeleteZone = (idxToDelete: number) => {
    if (idxToDelete < 0 || idxToDelete >= zones.length) return;
    const nextZones = zones.filter((_, i) => i !== idxToDelete);
    const nextIdx = Math.max(0, Math.min(idxToDelete, nextZones.length - 1));
    commitZones(nextZones, { dirty: true, nextSelectedIdx: nextIdx });
    notify('Đã xóa vùng khỏi bản nháp. Nhấn "Lưu cấu hình vùng" để đồng bộ.');
  };

  // Sub-pixel SVG hardware matrix coordinate conversion with tested container fallback
  const getNormalizedCoords = useCallback(
    (clientX: number, clientY: number): ZonePoint => {
      const svg = svgRef.current;
      if (!svg) return [0.5, 0.5];
      const ctm =
        typeof svg.getScreenCTM === 'function' ? svg.getScreenCTM() : null;
      if (ctm) {
        const pt = svg.createSVGPoint();
        pt.x = clientX;
        pt.y = clientY;
        const loc = pt.matrixTransform(ctm.inverse());
        const nx = Math.max(0.005, Math.min(0.995, loc.x / viewW));
        const ny = Math.max(0.005, Math.min(0.995, loc.y / viewH));
        return [
          Math.round(nx * 10000) / 10000,
          Math.round(ny * 10000) / 10000,
        ];
      }
      const rect = svg.getBoundingClientRect();
      return clientToNormalizedPoint(clientX, clientY, rect, stageAspect);
    },
    [stageAspect, viewW, viewH],
  );

  // Finish active polygon draft cleanly
  const finalizeDraftPolygon = useCallback(
    (pointsToCommit: ZonePoint[]) => {
      if (pointsToCommit.length < 3) {
        notify('Cần ít nhất 3 điểm để khép thành vùng đa giác.');
        return;
      }
      const curZones = zonesRef.current;
      const swatch =
        ZONE_COLOR_SWATCHES[curZones.length % ZONE_COLOR_SWATCHES.length];
      const newZone = withZoneDefaults(
        {
          name: `Vùng quan sát ${curZones.length + 1}`,
          camera_id: activeCamCode,
          type: 'POLYGON',
          points: pointsToCommit,
          color: swatch,
          is_active: true,
        },
        activeCamCode,
      );
      commitZones([...curZones, newZone], {
        dirty: true,
        nextSelectedIdx: curZones.length,
      });
      setDraftPolygonPoints([]);
      setToolMode('SELECT');
      notify(`Đã tạo "${newZone.name}" (${pointsToCommit.length} góc).`);
    },
    [activeCamCode, commitZones, notify],
  );

  // Keyboard shortcuts while drawing polygon or rectangle (Enter, Backspace, Escape)
  useEffect(() => {
    if (toolMode !== 'DRAW_POLYGON' && toolMode !== 'DRAW_RECT') return;

    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.key === 'Escape') {
        e.preventDefault();
        setDraftPolygonPoints([]);
        setIsDrawingRect(false);
        setRectStartPoint(null);
        setRectCurrentPoint(null);
        rectStartRef.current = null;
        setToolMode('SELECT');
        notify('Đã hủy thao tác vẽ khung.');
      } else if (
        toolMode === 'DRAW_POLYGON' &&
        (e.key === 'Backspace' || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z'))
      ) {
        if (draftPolygonPoints.length > 0) {
          e.preventDefault();
          setDraftPolygonPoints((prev) => prev.slice(0, -1));
        }
      } else if (toolMode === 'DRAW_POLYGON' && e.key === 'Enter') {
        if (draftPolygonPoints.length >= 3) {
          e.preventDefault();
          finalizeDraftPolygon(draftPolygonPoints);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [toolMode, draftPolygonPoints, finalizeDraftPolygon, notify]);

  // Cleanup hover rAF on unmount
  useEffect(() => {
    return () => {
      if (hoverRafRef.current !== null) {
        cancelAnimationFrame(hoverRafRef.current);
      }
    };
  }, []);

  const handleSvgPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const clientX = e.clientX;
    const clientY = e.clientY;
    if (hoverRafRef.current !== null) return;
    hoverRafRef.current = requestAnimationFrame(() => {
      hoverRafRef.current = null;
      setHoverPoint(getNormalizedCoords(clientX, clientY));
    });
  };

  const handleSvgPointerLeave = () => {
    if (hoverRafRef.current !== null) {
      cancelAnimationFrame(hoverRafRef.current);
      hoverRafRef.current = null;
    }
    setHoverPoint(null);
  };

  const handleSvgClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (isDragging || toolMode !== 'DRAW_POLYGON') return;
    const point = getNormalizedCoords(e.clientX, e.clientY);

    if (draftPolygonPoints.length >= 3) {
      const first = draftPolygonPoints[0];
      const dist = Math.hypot(first[0] - point[0], first[1] - point[1]);
      if (dist < SNAP_CLOSE_DIST) {
        finalizeDraftPolygon(draftPolygonPoints);
        return;
      }
    }

    setDraftPolygonPoints((prev) => {
      if (prev.length > 0) {
        const last = prev[prev.length - 1];
        if (Math.hypot(last[0] - point[0], last[1] - point[1]) < 0.008) {
          return prev;
        }
      }
      return [...prev, point];
    });
  };

  const handleSvgDoubleClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (toolMode === 'DRAW_POLYGON' && draftPolygonPoints.length >= 3) {
      e.preventDefault();
      e.stopPropagation();
      finalizeDraftPolygon(draftPolygonPoints);
    }
  };

  // Start smooth rectangle drag with global window pointer tracking
  const handleSvgPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    if (toolMode === 'DRAW_RECT') {
      e.preventDefault();
      const start = getNormalizedCoords(e.clientX, e.clientY);
      rectStartRef.current = start;
      setRectStartPoint(start);
      setRectCurrentPoint(start);
      setIsDrawingRect(true);
    }
  };

  // Global 60fps rAF Rectangle Drawing lifecycle (never drops drag if pointer leaves SVG)
  useEffect(() => {
    if (!isDrawingRect) return;

    let rafId: number | null = null;
    let latestClient: { x: number; y: number } | null = null;

    const flushRectMove = () => {
      rafId = null;
      if (!latestClient) return;
      const pt = getNormalizedCoords(latestClient.x, latestClient.y);
      setRectCurrentPoint(pt);
    };

    const onWinPointerMove = (e: PointerEvent) => {
      latestClient = { x: e.clientX, y: e.clientY };
      if (rafId === null) {
        rafId = requestAnimationFrame(flushRectMove);
      }
    };

    const onWinPointerUp = (e: PointerEvent) => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      const start = rectStartRef.current;
      if (start) {
        const end = getNormalizedCoords(e.clientX, e.clientY);
        const minX = Math.min(start[0], end[0]);
        const maxX = Math.max(start[0], end[0]);
        const minY = Math.min(start[1], end[1]);
        const maxY = Math.max(start[1], end[1]);

        if (maxX - minX >= 0.018 && maxY - minY >= 0.018) {
          const curZones = zonesRef.current;
          const swatch =
            ZONE_COLOR_SWATCHES[curZones.length % ZONE_COLOR_SWATCHES.length];
          const newZone = withZoneDefaults(
            {
              name: `Khung chữ nhật ${curZones.length + 1}`,
              camera_id: activeCamCode,
              type: 'RECTANGLE',
              points: [
                [minX, minY],
                [maxX, minY],
                [maxX, maxY],
                [minX, maxY],
              ],
              color: swatch,
              is_active: true,
            },
            activeCamCode,
          );
          commitZones([...curZones, newZone], {
            dirty: true,
            nextSelectedIdx: curZones.length,
          });
          notify(`Đã tạo và lưu "${newZone.name}" — kéo các góc trắng để tinh chỉnh.`);
          setToolMode('SELECT');
        } else {
          notify('Hãy nhấn giữ chuột và kéo rộng hơn một chút để tạo khung chữ nhật.');
        }
      }
      rectStartRef.current = null;
      setIsDrawingRect(false);
      setRectStartPoint(null);
      setRectCurrentPoint(null);
    };

    window.addEventListener('pointermove', onWinPointerMove, { passive: true });
    window.addEventListener('pointerup', onWinPointerUp);
    window.addEventListener('pointercancel', onWinPointerUp);
    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onWinPointerMove);
      window.removeEventListener('pointerup', onWinPointerUp);
      window.removeEventListener('pointercancel', onWinPointerUp);
    };
  }, [isDrawingRect, activeCamCode, getNormalizedCoords, commitZones, notify]);

  const handleVertexPointerDown = (
    e: React.PointerEvent<SVGCircleElement>,
    zoneIdx: number,
    vertexIdx: number,
  ) => {
    if (toolMode === 'DRAW_POLYGON' || toolMode === 'DRAW_RECT') return;
    e.stopPropagation();
    e.preventDefault();
    setSelectedZoneIndex(zoneIdx);
    const targetZone = zones[zoneIdx];
    if (!targetZone) return;
    const [curX, curY] = getNormalizedCoords(e.clientX, e.clientY);
    dragRef.current = {
      type: 'VERTEX',
      zoneIdx,
      vertexIdx,
      startX: curX,
      startY: curY,
      startClientX: e.clientX,
      startClientY: e.clientY,
      movedBeyondDeadzone: true,
      origPoints: targetZone.points.map((p) => [p[0], p[1]]),
    };
    setActiveDragVertex({ zoneIdx, vertexIdx });
    setIsDragging(true);
  };

  // One-motion Midpoint '+' Split & Drag: inserts new vertex on pointerdown and immediately drags it!
  const handleMidpointPointerDown = (
    e: React.PointerEvent<SVGGElement>,
    zoneIdx: number,
    edgeIdx: number,
    midPoint: ZonePoint,
  ) => {
    if (toolMode === 'DRAW_POLYGON' || toolMode === 'DRAW_RECT') return;
    e.stopPropagation();
    e.preventDefault();
    const targetZone = zones[zoneIdx];
    if (!targetZone) return;

    const insertedIdx = edgeIdx + 1;
    const nextPoints: ZonePoint[] = [...targetZone.points];
    nextPoints.splice(insertedIdx, 0, midPoint);

    commitZones(
      (prev) =>
        prev.map((z, i) =>
          i === zoneIdx ? { ...z, type: 'POLYGON', points: nextPoints } : z,
        ),
      { dirty: true, nextSelectedIdx: zoneIdx },
    );

    const [curX, curY] = getNormalizedCoords(e.clientX, e.clientY);
    dragRef.current = {
      type: 'VERTEX',
      zoneIdx,
      vertexIdx: insertedIdx,
      startX: curX,
      startY: curY,
      startClientX: e.clientX,
      startClientY: e.clientY,
      movedBeyondDeadzone: true,
      origPoints: nextPoints.map((p) => [p[0], p[1]]),
    };
    setActiveDragVertex({ zoneIdx, vertexIdx: insertedIdx });
    setIsDragging(true);
  };

  const handleZonePointerDown = (
    e: React.PointerEvent<SVGPolygonElement>,
    zoneIdx: number,
  ) => {
    if (toolMode === 'DRAW_POLYGON' || toolMode === 'DRAW_RECT') return;
    e.stopPropagation();
    e.preventDefault();
    setSelectedZoneIndex(zoneIdx);
    const targetZone = zones[zoneIdx];
    if (!targetZone) return;
    const [curX, curY] = getNormalizedCoords(e.clientX, e.clientY);
    dragRef.current = {
      type: 'ZONE',
      zoneIdx,
      startX: curX,
      startY: curY,
      startClientX: e.clientX,
      startClientY: e.clientY,
      movedBeyondDeadzone: false,
      origPoints: targetZone.points.map((p) => [p[0], p[1]]),
    };
    setIsDragging(true);
  };

  // Global 60fps rAF-batched Vertex & Whole-Polygon Dragging with 3.5px click deadzone
  useEffect(() => {
    if (!isDragging) return;

    let rafId: number | null = null;
    let latestClient: { x: number; y: number } | null = null;

    const applyDragAt = (clientX: number, clientY: number) => {
      const session = dragRef.current;
      if (!session || !svgRef.current) return;

      if (!session.movedBeyondDeadzone) {
        const pixelDist = Math.hypot(
          clientX - session.startClientX,
          clientY - session.startClientY,
        );
        if (pixelDist < DRAG_DEADZONE_PX) return;
        session.movedBeyondDeadzone = true;
      }

      const [curX, curY] = getNormalizedCoords(clientX, clientY);
      const { type, zoneIdx, vertexIdx, startX, startY, origPoints } = session;
      const dx = curX - startX;
      const dy = curY - startY;

      if (type === 'VERTEX' && typeof vertexIdx === 'number') {
        const orig = origPoints[vertexIdx];
        if (!orig) return;
        const targetX = Math.max(0.005, Math.min(0.995, orig[0] + dx));
        const targetY = Math.max(0.005, Math.min(0.995, orig[1] + dy));
        const roundedPt: ZonePoint = [
          Math.round(targetX * 10000) / 10000,
          Math.round(targetY * 10000) / 10000,
        ];
        commitZones((prev) =>
          prev.map((z, idx) => {
            if (idx !== zoneIdx) return z;
            const nextPts = [...z.points];
            nextPts[vertexIdx] = roundedPt;
            return { ...z, points: nextPts };
          }),
        );
      } else if (type === 'ZONE') {
        let clampedDx = dx;
        let clampedDy = dy;
        for (const [ox, oy] of origPoints) {
          if (ox + clampedDx < 0.005) clampedDx = 0.005 - ox;
          if (ox + clampedDx > 0.995) clampedDx = 0.995 - ox;
          if (oy + clampedDy < 0.005) clampedDy = 0.005 - oy;
          if (oy + clampedDy > 0.995) clampedDy = 0.995 - oy;
        }
        commitZones((prev) =>
          prev.map((z, idx) => {
            if (idx !== zoneIdx) return z;
            const nextPts: ZonePoint[] = origPoints.map(([ox, oy]) => [
              Math.round((ox + clampedDx) * 10000) / 10000,
              Math.round((oy + clampedDy) * 10000) / 10000,
            ]);
            return { ...z, points: nextPts };
          }),
        );
      }
    };

    const flushDragFrame = () => {
      rafId = null;
      if (!latestClient) return;
      applyDragAt(latestClient.x, latestClient.y);
    };

    const handleGlobalPointerMove = (e: PointerEvent) => {
      latestClient = { x: e.clientX, y: e.clientY };
      if (rafId === null) {
        rafId = requestAnimationFrame(flushDragFrame);
      }
    };

    const handleGlobalPointerUp = () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
        if (latestClient) {
          applyDragAt(latestClient.x, latestClient.y);
        }
      }
      dragRef.current = null;
      setActiveDragVertex(null);
      setIsDragging(false);
    };

    window.addEventListener('pointermove', handleGlobalPointerMove, {
      passive: true,
    });
    window.addEventListener('pointerup', handleGlobalPointerUp);
    window.addEventListener('pointercancel', handleGlobalPointerUp);
    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', handleGlobalPointerMove);
      window.removeEventListener('pointerup', handleGlobalPointerUp);
      window.removeEventListener('pointercancel', handleGlobalPointerUp);
    };
  }, [isDragging, getNormalizedCoords, commitZones]);

  const handleOpenPersonDossier = async (personId: string) => {
    if (isSimulating || !isRealCamera) {
      notify('Hồ sơ chi tiết chỉ khả dụng khi theo dõi camera thực.');
      return;
    }

    let found = personProfiles.find((p) => p.person_id === personId);
    if (!found) {
      const liveTrack = aiTrackingData?.tracks?.find(
        (t) => (t.person_id || t.id) === personId,
      );
      const newDossier: PersonProfile = {
        person_id: personId,
        name: `Người #${personId.replace('PERSON-', '')}`,
        camera_id: activeCamCode,
        avatar_url: liveTrack?.avatar || activeCamera?.snapshot_url || '',
        dominant_color: sanitizeZoneColor(liveTrack?.dominant_color),
        confidence: liveTrack?.confidence ?? 95,
        first_seen_at: new Date().toISOString(),
        last_seen_at: new Date().toISOString(),
        current_zone: currentZone?.name || 'Khu vực giám sát',
        is_present: true,
        is_locked: false,
        total_dwell_seconds: 0,
        body_attributes: liveTrack?.body_attributes,
        timeline: [
          {
            timestamp: new Date().toISOString(),
            event: 'ENTRY',
            zone_name: currentZone?.name || 'Khu vực giám sát',
            camera_code: activeCamCode,
            description: 'Phát hiện trong vùng quan sát',
          },
        ],
      };
      try {
        const saved = await upsertPerson(newDossier);
        if (saved) {
          found = saved;
          setPersonProfiles((prev) => [
            saved,
            ...prev.filter((p) => p.person_id !== saved.person_id),
          ]);
        }
      } catch {
        found = newDossier;
      }
    }
    if (found) {
      setSelectedPersonForModal(found);
      setIsPersonModalOpen(true);
    }
  };

  const handleToggleAi = async () => {
    if (!activeCamera || isAiToggling) return;
    if (!isRealCamera) {
      notify(
        'Vui lòng kết nối camera thật trong quản lý thiết bị trước khi bật AI Tracking.',
      );
      return;
    }

    setIsAiToggling(true);
    const currentlyActive = isCameraAiActive(activeCamera);

    try {
      const updated = await dispatch(
        currentlyActive
          ? stopCameraAi(activeCamera._id)
          : startCameraAi(activeCamera._id),
      ).unwrap();

      if (currentlyActive) {
        notify(`Đã tắt AI Tracking cho ${updated.camera_code}.`);
      } else {
        notify(
          `Đã bật AI Tracking cho ${updated.camera_code} (PID: ${updated.ai_process_info?.process_id}).`,
        );
      }
    } catch (err: any) {
      notify(
        typeof err === 'string'
          ? err
          : `Không thể ${currentlyActive ? 'tắt' : 'bật'} AI Tracking cho ${activeCamera.camera_code}.`,
      );
    } finally {
      setIsAiToggling(false);
    }
  };

  const stageImageUrl = useMemo(() => {
    if (useRefImageFallback || !activeCamera || !isRealCamera) {
      return '/camera-reference.png';
    }
    if (showLiveStage) {
      return getCameraLiveProxyUrl(activeCamera._id);
    }
    if (activeCamera.snapshot_url) return activeCamera.snapshot_url;
    return getCameraSnapshotProxyUrl(activeCamera._id);
  }, [activeCamera, isRealCamera, useRefImageFallback, showLiveStage]);

  // Derived snap & rubber-band state while drawing a polygon
  const isSnappingFirstVertex = useMemo(() => {
    if (
      toolMode !== 'DRAW_POLYGON' ||
      draftPolygonPoints.length < 3 ||
      !hoverPoint
    ) {
      return false;
    }
    const first = draftPolygonPoints[0];
    return (
      Math.hypot(first[0] - hoverPoint[0], first[1] - hoverPoint[1]) <
      SNAP_CLOSE_DIST
    );
  }, [toolMode, draftPolygonPoints, hoverPoint]);

  const effectiveDraftCursor: ZonePoint | null = useMemo(() => {
    if (toolMode !== 'DRAW_POLYGON' || !hoverPoint) return null;
    if (isSnappingFirstVertex && draftPolygonPoints.length >= 3) {
      return draftPolygonPoints[0];
    }
    return hoverPoint;
  }, [toolMode, hoverPoint, isSnappingFirstVertex, draftPolygonPoints]);

  const isSelectMode = toolMode === 'SELECT' || toolMode === 'EDIT_VERTEX';
  const isDrawingTool = toolMode === 'DRAW_POLYGON' || toolMode === 'DRAW_RECT';
  const hideZoneLabels = isDrawingTool || isDragging || isDrawingRect;

  return (
    <div>
      {localToast && (
        <div className="toast" role="status">
          {localToast}
        </div>
      )}

      {/* Minimalist Single-Row Action & Tool Bar */}
      <section className="su-zone-bar">
        <div className="su-zone-bar-group">
          {cameras.length > 1 && (
            <select
              aria-label="Chọn camera thiết lập vùng"
              className="su-select"
              style={{ width: 'auto', height: 34, padding: '0 10px', fontSize: 13 }}
              value={activeCamera?._id || ''}
              onChange={(e) => setSelectedCameraId(e.target.value)}
            >
              {cameras.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.camera_code} · {c.name}
                </option>
              ))}
            </select>
          )}

          <div className="su-zone-tools" role="group" aria-label="Công cụ vẽ vùng">
            <button
              type="button"
              className={`su-tab ${isSelectMode ? 'active' : ''}`}
              aria-pressed={isSelectMode}
              onClick={() => {
                if (toolMode === 'DRAW_POLYGON' && draftPolygonPoints.length >= 3) {
                  finalizeDraftPolygon(draftPolygonPoints);
                  return;
                }
                setToolMode('SELECT');
                setDraftPolygonPoints([]);
                setIsDrawingRect(false);
              }}
              title="Chọn vùng, kéo di chuyển cả khung hoặc kéo từng góc"
            >
              ↖ Chọn
            </button>

            <button
              type="button"
              className={`su-tab ${toolMode === 'DRAW_RECT' ? 'active' : ''}`}
              aria-pressed={toolMode === 'DRAW_RECT'}
              onClick={() => {
                setToolMode('DRAW_RECT');
                setDraftPolygonPoints([]);
                setIsDrawingRect(false);
              }}
              title="Nhấn giữ và kéo chuột để tạo nhanh khung chữ nhật"
            >
              □ Chữ nhật
            </button>

            <button
              type="button"
              className={`su-tab ${toolMode === 'DRAW_POLYGON' ? 'active' : ''}`}
              aria-pressed={toolMode === 'DRAW_POLYGON'}
              onClick={() => {
                setToolMode('DRAW_POLYGON');
                setDraftPolygonPoints([]);
                setIsDrawingRect(false);
              }}
              title="Chấm từng đỉnh đa giác, nhấp điểm đầu hoặc Enter để khép"
            >
              ◇ Đa giác
            </button>
          </div>

          {toolMode === 'DRAW_POLYGON' && draftPolygonPoints.length > 0 && (
            <>
              {draftPolygonPoints.length >= 3 && (
                <button
                  type="button"
                  className="su-btn xs primary"
                  onClick={() => finalizeDraftPolygon(draftPolygonPoints)}
                  title="Hoàn tất đa giác đang vẽ (Enter hoặc nhấp đúp)"
                >
                  <Check size={13} /> Xong ({draftPolygonPoints.length})
                </button>
              )}
              <button
                type="button"
                className="su-btn xs"
                onClick={() =>
                  setDraftPolygonPoints((prev) => prev.slice(0, -1))
                }
                title="Hoàn tác đỉnh vừa chấm (Backspace)"
              >
                <Undo2 size={13} />
              </button>
              <button
                type="button"
                className="su-btn xs"
                onClick={() => {
                  setDraftPolygonPoints([]);
                  setToolMode('SELECT');
                }}
                title="Hủy vẽ (Esc)"
              >
                <X size={13} />
              </button>
            </>
          )}
        </div>

        <div className="su-zone-bar-group">
          <button
            type="button"
            className={`su-toggle-chip ${showGridLines ? 'active' : ''}`}
            aria-pressed={showGridLines}
            onClick={() => setShowGridLines((prev) => !prev)}
            title="Bật/tắt lưới căn chỉnh 3×3"
          >
            <Grid3X3 size={13} /> Lưới
          </button>

          <button
            type="button"
            className={`su-toggle-chip ${isSimulating ? 'active' : ''}`}
            aria-pressed={isSimulating}
            onClick={() => setIsSimulating((prev) => !prev)}
            title="Mô phỏng kiểm tra hình học vùng"
          >
            <Bot size={13} /> {isSimulating ? 'Dừng thử' : 'Kiểm thử'}
          </button>

          <button
            type="button"
            disabled={isAiToggling}
            className={`su-toggle-chip ${isCameraAiActive(activeCamera) ? 'active' : ''}`}
            onClick={handleToggleAi}
          >
            {isAiToggling
              ? 'Đang xử lý...'
              : isCameraAiActive(activeCamera)
              ? 'AI Bật'
              : 'AI Tắt'}
          </button>

          {isRealCamera && (
            <button
              type="button"
              className={`su-toggle-chip ${showLiveStage ? 'active' : ''}`}
              onClick={() => {
                setUseRefImageFallback(false);
                setShowLiveStage((prev) => !prev);
              }}
            >
              {showLiveStage ? 'Ảnh chụp' : 'Trực tiếp'}
            </button>
          )}

          <button type="button" className="su-btn sm" onClick={handleResetZone}>
            Khôi phục
          </button>

          <button
            type="button"
            className="su-btn primary sm"
            disabled={zoneSaveState === 'Đang lưu...'}
            onClick={handleSaveZoneConfig}
          >
            {zoneSaveState === 'Đang lưu...' ? 'Đang lưu...' : 'Lưu cấu hình'}
          </button>
        </div>
      </section>

      {/* Main Split View: Left Stage Canvas & Right Minimalist Inspector */}
      <div className="su-zone-layout">
        {/* Left Panel: Clean Camera Stage & 60fps Polygon/Rect Editor */}
        <section className="panel" style={{ padding: 16 }}>
          <div className="panelhead" style={{ marginBottom: 10 }}>
            <div>
              <h2>
                {activeCamCode} · {activeCamera?.name || currentZone?.name || 'Camera'}
              </h2>
            </div>

            <div className="flex items-center gap-2">
              {hoverPoint && (
                <span
                  className="mono"
                  style={{
                    fontSize: 12,
                    color: 'var(--muted)',
                    fontVariantNumeric: 'tabular-nums',
                  }}
                >
                  X: {(hoverPoint[0] * 100).toFixed(1)}% · Y:{' '}
                  {(hoverPoint[1] * 100).toFixed(1)}%
                </span>
              )}
              {aiTrackingData?.status === 'disconnected' && (
                <span className="tag bad">Mất luồng</span>
              )}
            </div>
          </div>

          {/* Aspect-locked Responsive Editor Stage */}
          <div className="editor-stage">
            <div
              className="editor-canvas-frame"
              style={{
                aspectRatio: `${stageDims.w} / ${stageDims.h}`,
                maxWidth: `calc(540px * ${stageAspect})`,
                userSelect: 'none',
                WebkitUserSelect: 'none',
                touchAction: 'none',
              }}
            >
              <img
                src={stageImageUrl}
                alt={`Khung hình camera ${activeCamCode}`}
                draggable={false}
                style={{ userSelect: 'none', pointerEvents: 'none' }}
                onLoad={(e) => {
                  const iw = e.currentTarget.naturalWidth;
                  const ih = e.currentTarget.naturalHeight;
                  if (iw > 0 && ih > 0) {
                    setStageDims({ w: iw, h: ih });
                  }
                }}
                onError={() => setUseRefImageFallback(true)}
              />

              <svg
                ref={svgRef}
                viewBox={`0 0 ${viewW} ${viewH}`}
                preserveAspectRatio="xMidYMid meet"
                onClick={handleSvgClick}
                onDoubleClick={handleSvgDoubleClick}
                onPointerDown={handleSvgPointerDown}
                onPointerMove={handleSvgPointerMove}
                onPointerLeave={handleSvgPointerLeave}
                style={{
                  userSelect: 'none',
                  touchAction: 'none',
                  cursor:
                    toolMode === 'DRAW_POLYGON' || toolMode === 'DRAW_RECT'
                      ? 'crosshair'
                      : isDragging
                      ? 'grabbing'
                      : 'default',
                }}
              >
                {/* Optional 3x3 Rule-of-Thirds & Center Alignment Grid */}
                {showGridLines && (
                  <g style={{ pointerEvents: 'none' }}>
                    <line
                      x1={viewW / 3}
                      y1={0}
                      x2={viewW / 3}
                      y2={viewH}
                      stroke="rgba(255, 255, 255, 0.28)"
                      strokeWidth="1"
                      strokeDasharray="6 6"
                    />
                    <line
                      x1={(viewW * 2) / 3}
                      y1={0}
                      x2={(viewW * 2) / 3}
                      y2={viewH}
                      stroke="rgba(255, 255, 255, 0.28)"
                      strokeWidth="1"
                      strokeDasharray="6 6"
                    />
                    <line
                      x1={0}
                      y1={viewH / 3}
                      x2={viewW}
                      y2={viewH / 3}
                      stroke="rgba(255, 255, 255, 0.28)"
                      strokeWidth="1"
                      strokeDasharray="6 6"
                    />
                    <line
                      x1={0}
                      y1={(viewH * 2) / 3}
                      x2={viewW}
                      y2={(viewH * 2) / 3}
                      stroke="rgba(255, 255, 255, 0.28)"
                      strokeWidth="1"
                      strokeDasharray="6 6"
                    />
                  </g>
                )}

                {/* Subtle Crosshair Guide while in Drawing Tools */}
                {(toolMode === 'DRAW_POLYGON' || toolMode === 'DRAW_RECT') &&
                  hoverPoint && (
                    <g style={{ pointerEvents: 'none' }}>
                      <line
                        x1={hoverPoint[0] * viewW}
                        y1={0}
                        x2={hoverPoint[0] * viewW}
                        y2={viewH}
                        stroke="rgba(255, 255, 255, 0.42)"
                        strokeWidth="1"
                        strokeDasharray="3 5"
                      />
                      <line
                        x1={0}
                        y1={hoverPoint[1] * viewH}
                        x2={viewW}
                        y2={hoverPoint[1] * viewH}
                        stroke="rgba(255, 255, 255, 0.42)"
                        strokeWidth="1"
                        strokeDasharray="3 5"
                      />
                    </g>
                  )}

                {/* Pass 1A: Render All Zone Polygons */}
                <g
                  data-layer="zone-polygons"
                  style={{ pointerEvents: isDrawingTool ? 'none' : 'auto' }}
                >
                  {zoneOccupancyStates.map((os, zIdx) => {
                    const { zone, status } = os;
                    if (!zone.points || zone.points.length < 3) return null;

                    const isSelected = zIdx === selectedZoneIndex;
                    const isOccupied = status === 'OCCUPIED';
                    const zColor = sanitizeZoneColor(zone.color);

                    const ptsStr = zone.points
                      .map(
                        (p) =>
                          `${(p[0] * viewW).toFixed(1)},${(p[1] * viewH).toFixed(1)}`,
                      )
                      .join(' ');

                    return (
                      <polygon
                        key={`poly-${zone.id || zone._id || zIdx}`}
                        points={ptsStr}
                        fill={
                          isOccupied
                            ? 'rgba(220, 38, 38, 0.26)'
                            : hexToRgba(zColor, isSelected ? 0.25 : 0.14)
                        }
                        stroke={isOccupied ? '#ef4444' : zColor}
                        strokeWidth={isSelected ? '3' : '2'}
                        strokeLinejoin="round"
                        onPointerDown={(e) => handleZonePointerDown(e, zIdx)}
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedZoneIndex(zIdx);
                        }}
                        style={{ cursor: isDragging ? 'grabbing' : 'move' }}
                      />
                    );
                  })}
                </g>

                {/* Pass 1B: Compact Non-Intrusive Zone Info Pills (hidden during drawing & dragging) */}
                {!hideZoneLabels && (
                  <g data-layer="zone-labels" style={{ pointerEvents: 'none' }}>
                    {zoneOccupancyStates.map((os, zIdx) => {
                      const { zone, status, occupied_count } = os;
                      if (!zone.points || zone.points.length < 3) return null;

                      const isSelected = zIdx === selectedZoneIndex;
                      const isOccupied = status === 'OCCUPIED';
                      const zCap = zone.zone_capacity ?? DEFAULT_ZONE_CAPACITY;
                      const zColor = sanitizeZoneColor(zone.color);
                      const displayName = truncateZoneLabel(zone.name, 20);
                      const countText = `${occupied_count}/${zCap}`;
                      const pillW = estimateCompactPillWidth(
                        displayName,
                        countText,
                      );
                      const { x: pillX, y: pillY } = computeZonePillAnchor(
                        zone.points,
                        viewW,
                        viewH,
                        pillW,
                        COMPACT_PILL_HEIGHT,
                      );

                      return (
                        <g
                          key={`label-${zone.id || zone._id || zIdx}`}
                          style={{ pointerEvents: 'none' }}
                        >
                          <rect
                            x={pillX}
                            y={pillY}
                            width={pillW}
                            height={COMPACT_PILL_HEIGHT}
                            rx="12"
                            fill="rgba(19, 32, 38, 0.80)"
                            stroke={
                              isSelected
                                ? hexToRgba(zColor, 0.9)
                                : 'rgba(255, 255, 255, 0.16)'
                            }
                            strokeWidth={isSelected ? '1.35' : '1'}
                          />
                          <circle
                            cx={pillX + 12}
                            cy={pillY + COMPACT_PILL_HEIGHT / 2}
                            r="4"
                            fill={isOccupied ? '#ef4444' : zColor}
                            stroke="rgba(255, 255, 255, 0.72)"
                            strokeWidth="0.85"
                          />
                          <text
                            x={pillX + 22}
                            y={pillY + 16}
                            fill="#ffffff"
                            fontSize="11.5"
                            fontFamily="Plus Jakarta Sans, Segoe UI, sans-serif"
                            fontWeight="600"
                          >
                            {displayName}
                            <tspan
                              fill={
                                isOccupied
                                  ? '#fca5a5'
                                  : 'rgba(226, 232, 240, 0.84)'
                              }
                              fontWeight="500"
                            >
                              {' '}
                              · {countText}
                            </tspan>
                          </text>
                        </g>
                      );
                    })}
                  </g>
                )}

                {/* AI Person Bounding Boxes mapped cleanly from original frame coords */}
                {aiTrackingData?.tracks?.map((track) => {
                  const fw = aiTrackingData.frame_width || stageDims.w;
                  const fh = aiTrackingData.frame_height || stageDims.h;
                  const rect = bboxToViewBoxRect(
                    track.bbox,
                    fw,
                    fh,
                    viewW,
                    viewH,
                  );
                  const pid = track.person_id || track.id;

                  return (
                    <g
                      key={pid}
                      style={{
                        cursor: isDrawingTool ? 'crosshair' : 'pointer',
                        pointerEvents:
                          isDrawingTool || isDragging ? 'none' : 'auto',
                      }}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleOpenPersonDossier(pid);
                      }}
                    >
                      <rect
                        x={rect.x}
                        y={rect.y}
                        width={rect.width}
                        height={rect.height}
                        fill="rgba(13, 116, 128, 0.18)"
                        stroke="#0e8ac8"
                        strokeWidth="2.5"
                        rx="4"
                      />
                      <rect
                        x={rect.x}
                        y={Math.max(0, rect.y - 22)}
                        width={Math.max(120, rect.width)}
                        height="20"
                        fill="#132026"
                        rx="4"
                      />
                      <text
                        x={rect.x + 6}
                        y={Math.max(14, rect.y - 8)}
                        fill="#ffffff"
                        fontSize="11"
                        fontFamily="Plus Jakarta Sans, Segoe UI, sans-serif"
                        fontWeight="600"
                      >
                        {pid}
                        {track.confidence
                          ? ` · ${Math.round(track.confidence)}%`
                          : ''}
                      </text>
                    </g>
                  );
                })}

                {/* Pass 2 (TOP LAYER): All Midpoint '+' Handles & Draggable Corner Vertices */}
                {isSelectMode && (
                  <g data-layer="zone-handles">
                    {/* Midpoint '+' Split-and-Drag Handles for Selected Zone */}
                    {!isDragging &&
                      zoneOccupancyStates.map((os, zIdx) => {
                        const { zone } = os;
                        if (
                          zIdx !== selectedZoneIndex ||
                          !zone.points ||
                          zone.points.length < 3
                        ) {
                          return null;
                        }
                        const zColor = sanitizeZoneColor(zone.color);

                        return zone.points.map((pt, vIdx) => {
                          const nextPt =
                            zone.points[(vIdx + 1) % zone.points.length];
                          const edgeLenPx = Math.hypot(
                            (nextPt[0] - pt[0]) * viewW,
                            (nextPt[1] - pt[1]) * viewH,
                          );
                          if (edgeLenPx < 48) return null;

                          const midX =
                            Math.round(((pt[0] + nextPt[0]) / 2) * 10000) /
                            10000;
                          const midY =
                            Math.round(((pt[1] + nextPt[1]) / 2) * 10000) /
                            10000;
                          const mcx = midX * viewW;
                          const mcy = midY * viewH;

                          return (
                            <g
                              key={`mid-${zIdx}-${vIdx}`}
                              style={{ cursor: 'copy' }}
                              onPointerDown={(e) =>
                                handleMidpointPointerDown(e, zIdx, vIdx, [
                                  midX,
                                  midY,
                                ])
                              }
                            >
                              <circle
                                cx={mcx}
                                cy={mcy}
                                r="13"
                                fill="transparent"
                              />
                              <circle
                                cx={mcx}
                                cy={mcy}
                                r="7.5"
                                fill="rgba(255, 255, 255, 0.96)"
                                stroke={zColor}
                                strokeWidth="1.75"
                              />
                              <text
                                x={mcx}
                                y={mcy + 3.6}
                                textAnchor="middle"
                                fill={zColor}
                                fontSize="11"
                                fontWeight="700"
                                style={{ pointerEvents: 'none' }}
                              >
                                +
                              </text>
                            </g>
                          );
                        });
                      })}

                    {/* Draggable Corner Vertices (unselected zones first, selected zone topmost) */}
                    {zoneOccupancyStates
                      .map((os, zIdx) => ({ os, zIdx }))
                      .sort((a, b) =>
                        a.zIdx === selectedZoneIndex
                          ? 1
                          : b.zIdx === selectedZoneIndex
                          ? -1
                          : a.zIdx - b.zIdx,
                      )
                      .map(({ os, zIdx }) => {
                        const { zone } = os;
                        if (!zone.points || zone.points.length < 3) return null;

                        const isSelected = zIdx === selectedZoneIndex;
                        const zColor = sanitizeZoneColor(zone.color);

                        return zone.points.map((pt, vIdx) => {
                          const cx = pt[0] * viewW;
                          const cy = pt[1] * viewH;
                          const isBeingDragged =
                            activeDragVertex?.zoneIdx === zIdx &&
                            activeDragVertex?.vertexIdx === vIdx;

                          return (
                            <g key={`v-${zIdx}-${vIdx}`}>
                              {isSelected && (
                                <circle
                                  cx={cx}
                                  cy={cy}
                                  r={isBeingDragged ? '13' : '10'}
                                  fill={hexToRgba(
                                    zColor,
                                    isBeingDragged ? 0.32 : 0.18,
                                  )}
                                  style={{ pointerEvents: 'none' }}
                                />
                              )}
                              <circle
                                cx={cx}
                                cy={cy}
                                r="16"
                                fill="transparent"
                                style={{
                                  cursor: isBeingDragged ? 'grabbing' : 'grab',
                                }}
                                onPointerDown={(e) =>
                                  handleVertexPointerDown(e, zIdx, vIdx)
                                }
                                onDoubleClick={(e) => {
                                  e.stopPropagation();
                                  e.preventDefault();
                                  handleRemoveSpecificVertex(zIdx, vIdx);
                                }}
                              />
                              <circle
                                cx={cx}
                                cy={cy}
                                r={
                                  isBeingDragged ? '7' : isSelected ? '6' : '4.5'
                                }
                                fill="#ffffff"
                                stroke={zColor}
                                strokeWidth={isSelected ? '2.5' : '2'}
                                style={{ pointerEvents: 'none' }}
                              />
                            </g>
                          );
                        });
                      })}
                  </g>
                )}

                {/* Live Smooth Polygon Draft with Rubber-Band & Snap-to-Close Halo */}
                {toolMode === 'DRAW_POLYGON' && draftPolygonPoints.length > 0 && (
                  <g style={{ pointerEvents: 'none' }}>
                    {/* Live translucent polygon area preview before clicking */}
                    {draftPolygonPoints.length >= 2 && effectiveDraftCursor && (
                      <polygon
                        points={[...draftPolygonPoints, effectiveDraftCursor]
                          .map((p) => `${p[0] * viewW},${p[1] * viewH}`)
                          .join(' ')}
                        fill="rgba(13, 116, 128, 0.18)"
                        stroke="none"
                      />
                    )}

                    {/* Confirmed draft segments */}
                    {draftPolygonPoints.length >= 2 && (
                      <polyline
                        points={draftPolygonPoints
                          .map((p) => `${p[0] * viewW},${p[1] * viewH}`)
                          .join(' ')}
                        fill="none"
                        stroke="#0d7480"
                        strokeWidth="2.75"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    )}

                    {/* Live rubber-band line from last vertex to cursor */}
                    {effectiveDraftCursor && (
                      <line
                        x1={
                          draftPolygonPoints[draftPolygonPoints.length - 1][0] *
                          viewW
                        }
                        y1={
                          draftPolygonPoints[draftPolygonPoints.length - 1][1] *
                          viewH
                        }
                        x2={effectiveDraftCursor[0] * viewW}
                        y2={effectiveDraftCursor[1] * viewH}
                        stroke={isSnappingFirstVertex ? '#156245' : '#0e8ac8'}
                        strokeWidth="2.25"
                        strokeDasharray="6 5"
                      />
                    )}

                    {/* Magnetic green snap halo on first vertex when ready to close */}
                    {isSnappingFirstVertex && draftPolygonPoints.length >= 3 && (
                      <g>
                        <circle
                          cx={draftPolygonPoints[0][0] * viewW}
                          cy={draftPolygonPoints[0][1] * viewH}
                          r="16"
                          fill="rgba(21, 98, 69, 0.24)"
                          stroke="#156245"
                          strokeWidth="2"
                        />
                        <rect
                          x={Math.min(
                            viewW - 172,
                            Math.max(12, draftPolygonPoints[0][0] * viewW + 14),
                          )}
                          y={Math.max(12, draftPolygonPoints[0][1] * viewH - 32)}
                          width="156"
                          height="24"
                          rx="6"
                          fill="rgba(19, 32, 38, 0.92)"
                        />
                        <text
                          x={
                            Math.min(
                              viewW - 172,
                              Math.max(
                                12,
                                draftPolygonPoints[0][0] * viewW + 14,
                              ),
                            ) + 78
                          }
                          y={
                            Math.max(12, draftPolygonPoints[0][1] * viewH - 32) +
                            16
                          }
                          textAnchor="middle"
                          fill="#ffffff"
                          fontSize="11"
                          fontWeight="600"
                        >
                          Nhấp để khép vùng ({draftPolygonPoints.length} góc)
                        </text>
                      </g>
                    )}

                    {/* Placed vertices */}
                    {draftPolygonPoints.map((pt, i) => {
                      const isFirst = i === 0;
                      return (
                        <circle
                          key={`draft-${i}`}
                          cx={pt[0] * viewW}
                          cy={pt[1] * viewH}
                          r={isFirst ? '7' : '5.5'}
                          fill={
                            isFirst && draftPolygonPoints.length >= 3
                              ? '#156245'
                              : '#0d7480'
                          }
                          stroke="#ffffff"
                          strokeWidth="2.25"
                        />
                      );
                    })}
                  </g>
                )}

                {/* Live Smooth Rectangle Draft with Dimension Readout */}
                {toolMode === 'DRAW_RECT' &&
                  isDrawingRect &&
                  rectStartPoint &&
                  rectCurrentPoint && (() => {
                    const rx =
                      Math.min(rectStartPoint[0], rectCurrentPoint[0]) * viewW;
                    const ry =
                      Math.min(rectStartPoint[1], rectCurrentPoint[1]) * viewH;
                    const rw =
                      Math.abs(rectCurrentPoint[0] - rectStartPoint[0]) * viewW;
                    const rh =
                      Math.abs(rectCurrentPoint[1] - rectStartPoint[1]) * viewH;
                    const pctW = (
                      Math.abs(rectCurrentPoint[0] - rectStartPoint[0]) * 100
                    ).toFixed(1);
                    const pctH = (
                      Math.abs(rectCurrentPoint[1] - rectStartPoint[1]) * 100
                    ).toFixed(1);

                    return (
                      <g style={{ pointerEvents: 'none' }}>
                        <rect
                          x={rx}
                          y={ry}
                          width={rw}
                          height={rh}
                          fill="rgba(13, 116, 128, 0.22)"
                          stroke="#0d7480"
                          strokeWidth="2.5"
                          strokeDasharray="7 5"
                          rx="3"
                        />
                        <rect
                          x={Math.min(viewW - 134, Math.max(8, rx + rw / 2 - 64))}
                          y={Math.max(10, ry - 28)}
                          width="128"
                          height="22"
                          rx="6"
                          fill="rgba(19, 32, 38, 0.9)"
                        />
                        <text
                          x={
                            Math.min(
                              viewW - 134,
                              Math.max(8, rx + rw / 2 - 64),
                            ) + 64
                          }
                          y={Math.max(10, ry - 28) + 15}
                          textAnchor="middle"
                          fill="#ffffff"
                          fontSize="11"
                          fontWeight="600"
                        >
                          {pctW}% × {pctH}%
                        </text>
                      </g>
                    );
                  })()}
              </svg>
            </div>
          </div>

          <div
            style={{
              marginTop: 10,
              fontSize: 12.5,
              color: 'var(--muted)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
              flexWrap: 'wrap',
            }}
          >
            <span>
              {toolMode === 'DRAW_POLYGON'
                ? `Đang vẽ (${draftPolygonPoints.length} đỉnh) · Nhấp điểm đầu, nhấp đúp hoặc Enter để khép · Esc hủy`
                : toolMode === 'DRAW_RECT'
                ? 'Nhấn giữ và kéo trên khung hình để tạo khung chữ nhật · Esc hủy'
                : 'Kéo góc để chỉnh · Kéo dấu + để tách cạnh · Nhấp đúp góc để xóa'}
            </span>
          </div>
        </section>

        {/* Right Panel: Streamlined Per-Zone Attributes Inspector */}
        <section className="panel inspector" style={{ padding: 18 }}>
          <div className="panelhead" style={{ marginBottom: 12 }}>
            <h2>Thuộc tính vùng</h2>
            <div className="flex items-center gap-1.5">
              {zones.length > 0 && (
                <span className="tag good">
                  {selectedZoneIndex + 1}/{zones.length}
                </span>
              )}
              <span
                className={`tag ${zoneSaveState === 'Đã lưu' ? 'good' : 'warn'}`}
                id="zone-state"
              >
                {zoneSaveState}
              </span>
            </div>
          </div>

          {zones.length > 1 && (
            <div className="su-zone-chip-row" style={{ marginBottom: 12 }}>
              {zones.map((z, idx) => (
                <button
                  key={z.id || z._id || idx}
                  type="button"
                  className={`su-zone-chip ${idx === selectedZoneIndex ? 'active' : ''}`}
                  onClick={() => {
                    setSelectedZoneIndex(idx);
                    if (toolMode === 'DRAW_POLYGON' || toolMode === 'DRAW_RECT') {
                      setDraftPolygonPoints([]);
                      setToolMode('SELECT');
                    }
                  }}
                >
                  <i
                    className="su-zone-dot"
                    style={{ background: sanitizeZoneColor(z.color) }}
                  />
                  <span>{z.name}</span>
                </button>
              ))}
            </div>
          )}

          {!currentZone ? (
            <div className="alert">
              <p>
                Chưa có vùng quan sát. Chọn <strong>□ Chữ nhật</strong> hoặc{' '}
                <strong>◇ Đa giác</strong> ở thanh trên để vẽ trực tiếp lên khung hình.
              </p>
            </div>
          ) : (
            <>
              <div className="field">
                <label>
                  Tên vùng
                  <input
                    id="zone-name"
                    type="text"
                    value={currentZone.name}
                    onChange={(e) => updateSelectedZone({ name: e.target.value })}
                  />
                </label>
              </div>

              <div className="su-form-grid-2">
                <div className="field">
                  <label>
                    Nhóm hoạt động
                    <select
                      aria-label="Nhóm hoạt động"
                      value={currentActivityGroup}
                      onChange={(e) =>
                        updateSelectedZone({ activity_group: e.target.value })
                      }
                    >
                      <option value="Tạ & sức mạnh">Tạ &amp; sức mạnh</option>
                      <option value="Tim mạch">Tim mạch</option>
                      <option value="Chức năng">Chức năng</option>
                      <option value="Phục hồi">Phục hồi</option>
                    </select>
                  </label>
                </div>

                <div className="field">
                  <label>Màu khung</label>
                  <div className="su-swatch-row" style={{ height: 36 }}>
                    {ZONE_COLOR_SWATCHES.map((swatch) => (
                      <button
                        key={swatch}
                        type="button"
                        aria-label={`Chọn màu vùng ${swatch}`}
                        className={`su-swatch ${
                          currentZoneColor.toLowerCase() === swatch.toLowerCase()
                            ? 'active'
                            : ''
                        }`}
                        style={{ backgroundColor: swatch }}
                        onClick={() => updateSelectedZone({ color: swatch })}
                      />
                    ))}
                  </div>
                </div>
              </div>

              <div className="su-form-grid-3">
                <div className="field">
                  <label>
                    Sức chứa
                    <input
                      id="zone-capacity"
                      type="number"
                      value={currentCapacity}
                      min={1}
                      onChange={(e) =>
                        updateSelectedZone({
                          zone_capacity: Math.max(1, Number(e.target.value) || 1),
                        })
                      }
                    />
                  </label>
                </div>
                <div className="field">
                  <label>
                    Cảnh báo (%)
                    <input
                      id="zone-threshold"
                      type="number"
                      value={currentThreshold}
                      min={1}
                      max={100}
                      onChange={(e) =>
                        updateSelectedZone({
                          zone_threshold: Math.max(
                            1,
                            Math.min(100, Number(e.target.value) || 1),
                          ),
                        })
                      }
                    />
                  </label>
                </div>
                <div className="field">
                  <label>
                    Lưu lại (phút)
                    <input
                      id="zone-dwell-min"
                      type="number"
                      value={currentDwellMin}
                      min={1}
                      onChange={(e) =>
                        updateSelectedZone({
                          dwell_threshold_min: Math.max(
                            1,
                            Number(e.target.value) || 1,
                          ),
                        })
                      }
                    />
                  </label>
                </div>
              </div>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  paddingTop: 10,
                  marginTop: 6,
                  borderTop: '1px solid var(--line)',
                  gap: 8,
                }}
              >
                <button
                  type="button"
                  className="su-btn sm danger"
                  disabled={zones.length === 0}
                  onClick={() => handleDeleteZone(selectedZoneIndex)}
                >
                  <Trash2 size={13} /> Xóa vùng
                </button>
                <span style={{ fontSize: 12.5, color: 'var(--muted)' }}>
                  Cảnh báo từ <b id="zone-count">{computedThresholdCount}</b> người
                </span>
              </div>
            </>
          )}

          {/* Collapsible Live AI Monitoring & Zone Events */}
          <details className="su-zone-details">
            <summary>
              <span>
                Giám sát AI &amp; Nhật ký ({aiTrackingData?.count || 0} hiện diện ·{' '}
                {eventLogs.length} sự kiện)
              </span>
              <ChevronDown size={15} />
            </summary>

            <div style={{ marginTop: 10 }}>
              {personProfiles.slice(0, 4).map((p) => (
                <div
                  key={p.person_id}
                  onClick={() => handleOpenPersonDossier(p.person_id)}
                  className="minirow cursor-pointer hover:text-[var(--accent)]"
                >
                  <span className="flex items-center gap-1.5 font-medium text-[var(--ink)]">
                    <User size={12} />
                    {p.name} ({p.person_id})
                    {p.is_locked && <Lock size={10} />}
                  </span>
                  <span>
                    {p.current_zone} · {Math.floor((p.total_dwell_seconds || 0) / 60)}p{' '}
                    {(p.total_dwell_seconds || 0) % 60}s ↗
                  </span>
                </div>
              ))}

              <div className="flex flex-col gap-1.5 max-h-[160px] overflow-y-auto pr-1 mt-2">
                {eventLogs.length === 0 ? (
                  <div className="text-[12px] text-[var(--muted)] py-1">
                    Chưa có sự kiện ra/vào vùng nào được ghi nhận.
                  </div>
                ) : (
                  eventLogs.slice(0, 12).map((log) => (
                    <div
                      key={log.id}
                      className="minirow"
                      style={{ alignItems: 'flex-start', flexDirection: 'column', gap: 2 }}
                    >
                      <div className="flex items-center justify-between w-full text-[11px]">
                        <span
                          className={`tag ${
                            log.event_type === 'ENTRY'
                              ? 'good'
                              : log.event_type === 'DWELL_ALERT'
                              ? 'bad'
                              : 'warn'
                          }`}
                        >
                          {log.event_type}
                        </span>
                        <span className="text-[var(--muted)]">{log.timestamp}</span>
                      </div>
                      <div className="text-[12px] text-[var(--ink)]">{log.message}</div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </details>
        </section>
      </div>

      {/* Person Detail & Identity Dossier Modal */}
      <PersonDetailModal
        isOpen={isPersonModalOpen}
        person={selectedPersonForModal}
        onClose={() => setIsPersonModalOpen(false)}
        onNotify={notify}
        onPersonUpdated={(updated) => {
          setSelectedPersonForModal(updated);
          setPersonProfiles((prev) =>
            prev.map((p) => (p.person_id === updated.person_id ? updated : p)),
          );
        }}
      />
    </div>
  );
}
