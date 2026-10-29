import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  Layers,
  Maximize2,
  Minimize2,
  Plus,
  Trash2,
  Save,
  RefreshCw,
  Play,
  Square,
  AlertTriangle,
  Users,
  CheckCircle2,
  Radio,
  Eye,
  Sliders,
  Sparkles,
  Camera as CameraIcon,
  HelpCircle,
  Bot,
  User,
  Shield,
  Lock,
  ExternalLink,
  Footprints,
  TrendingUp,
  MapPin,
  Activity,
} from 'lucide-react';
import { useAppDispatch, useAppSelector } from '@/store';
import { fetchCameras, updateCamera } from '@/store/thunks/camera.thunk';
import { optimisticUpdateCamera } from '@/store/slices/cameraSlice';
import { Camera } from '@/types/camera.types';
import { Zone, ZonePoint, LiveTrackingData, ZoneOccupancyState, ZoneEventLog } from '@/types/zone.types';
import { PersonProfile } from '@/types/person.types';
import { fetchZonesByCamera, saveBatchZones, fetchLiveTracking } from '@/services/zoneService';
import { fetchPersons, upsertPerson } from '@/services/personService';
import { isTrackInZone, getPolygonCenter, ZONE_PRESETS } from '@/utils/geometry';
import { ENV_CONFIG } from '@/configs/env.config';
import PersonDetailModal from '@/components/person/PersonDetailModal';

type ToolMode = 'SELECT' | 'DRAW_POLYGON' | 'DRAW_RECT' | 'EDIT_VERTEX';

interface ZoneMonitoringStudioProps {
  initialCameraId?: string;
  onBackToDevices?: () => void;
}

export default function ZoneMonitoringStudio({
  initialCameraId,
  onBackToDevices,
}: ZoneMonitoringStudioProps): React.JSX.Element {
  const dispatch = useAppDispatch();
  const { items: cameras = [], loading: camerasLoading } = useAppSelector((state) => state.camera);

  // Automatically fetch cameras if not already populated in store
  useEffect(() => {
    if (cameras.length === 0) {
      dispatch(fetchCameras());
    }
  }, [dispatch, cameras.length]);

  // Selected camera
  const [selectedCameraId, setSelectedCameraId] = useState<string>(initialCameraId || '');
  const activeCamera: Camera | undefined = useMemo(() => {
    if (!cameras || cameras.length === 0) return undefined;
    return (
      cameras.find((c) => c._id === selectedCameraId || c.camera_code === selectedCameraId) ||
      cameras[0]
    );
  }, [cameras, selectedCameraId]);

  // Mode and Tools
  const [toolMode, setToolMode] = useState<ToolMode>('SELECT');
  const [zones, setZones] = useState<Zone[]>([]);
  const [selectedZoneIndex, setSelectedZoneIndex] = useState<number | null>(null);
  // High-precision smooth drag session
  interface DragSession {
    type: 'VERTEX' | 'ZONE';
    zoneIdx: number;
    vertexIdx?: number;
    startX: number;
    startY: number;
    origPoints: ZonePoint[];
  }
  const dragRef = useRef<DragSession | null>(null);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [draftPolygonPoints, setDraftPolygonPoints] = useState<ZonePoint[]>([]);
  const [isDrawingRect, setIsDrawingRect] = useState(false);
  const [rectStartPoint, setRectStartPoint] = useState<ZonePoint | null>(null);
  const [rectCurrentPoint, setRectCurrentPoint] = useState<ZonePoint | null>(null);

  // Stream & AI Display
  const [isLiveStream, setIsLiveStream] = useState<boolean>(true);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [snapshotTimestamp, setSnapshotTimestamp] = useState<number>(Date.now());
  const [aiTrackingData, setAiTrackingData] = useState<LiveTrackingData | null>(null);
  const [isAiToggling, setIsAiToggling] = useState<boolean>(false);
  const [saveSuccess, setSaveSuccess] = useState<boolean>(false);
  const [eventLogs, setEventLogs] = useState<ZoneEventLog[]>([]);

  // Dwell timer tracker: zoneId -> seconds occupied
  const [dwellTimers, setDwellTimers] = useState<Record<string, number>>({});

  // Person Dossiers & Identity ReID Tracking
  const [personProfiles, setPersonProfiles] = useState<PersonProfile[]>([]);
  const [selectedPersonForModal, setSelectedPersonForModal] = useState<PersonProfile | null>(null);
  const [isPersonModalOpen, setIsPersonModalOpen] = useState<boolean>(false);
  const [sidebarTab, setSidebarTab] = useState<'ZONES' | 'PERSONS'>('ZONES');

  // Customer Trajectory breadcrumb tracking & trail display
  const [trajectories, setTrajectories] = useState<Record<string, { x: number; y: number; time: string }[]>>({});
  const [showTrajectories, setShowTrajectories] = useState<boolean>(true);

  // Simulation test mode for immediate demonstration & verification
  const [isSimulating, setIsSimulating] = useState<boolean>(false);
  const [simStep, setSimStep] = useState<number>(0);

  const studioContainerRef = useRef<HTMLDivElement>(null);
  const videoBoxRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  // Load registered persons of the day
  const loadPersons = useCallback(() => {
    if (!activeCamera) return;
    const camCode = activeCamera.camera_code || activeCamera._id;
    fetchPersons(camCode)
      .then((data) => {
        setPersonProfiles(data || []);
      })
      .catch((err) => console.debug('Failed to load persons:', err));
  }, [activeCamera]);

  useEffect(() => {
    loadPersons();
  }, [loadPersons]);

  // Handler to open Person Dossier Modal
  const handleOpenPersonDossier = async (personId: string) => {
    let found = personProfiles.find((p) => p.person_id === personId);
    if (!found) {
      const currentTrack = (aiTrackingData?.tracks || []).find((t) => t.id === personId);
      const newDossier: PersonProfile = {
        person_id: personId,
        name: `Người #${personId.replace('PERSON-', '')}`,
        camera_id: activeCamera?.camera_code || 'CAM-01',
        avatar_url: currentTrack?.avatar || activeCamera?.snapshot_url || '',
        dominant_color: currentTrack?.dominant_color || '#38bdf8',
        confidence: currentTrack?.confidence || 98.4,
        first_seen_at: new Date().toISOString(),
        last_seen_at: new Date().toISOString(),
        current_zone: 'Khu vực Cửa chính',
        is_present: true,
        is_locked: false,
        total_dwell_seconds: 18,
        timeline: [
          {
            timestamp: new Date().toISOString(),
            event: 'ENTRY',
            zone_name: 'Khu vực Cửa chính',
            camera_code: activeCamera?.camera_code || 'CAM-01',
            description: 'Phát hiện lần đầu trong ngày',
          },
        ],
      };
      try {
        found = await upsertPerson(newDossier);
        setPersonProfiles((prev) => [found!, ...prev.filter((p) => p.person_id !== personId)]);
      } catch {
        found = newDossier;
      }
    }
    setSelectedPersonForModal(found);
    setIsPersonModalOpen(true);
  };

  // Sync selected camera on initial load
  useEffect(() => {
    if (cameras.length > 0 && !selectedCameraId) {
      const match = initialCameraId
        ? cameras.find((c) => c._id === initialCameraId || c.camera_code === initialCameraId)
        : cameras[0];
      setSelectedCameraId(match?._id || cameras[0]._id);
    }
  }, [cameras, initialCameraId, selectedCameraId]);

  // 1. Fetch zones for selected camera
  useEffect(() => {
    if (!activeCamera) return;
    const camCode = activeCamera.camera_code || activeCamera._id;
    fetchZonesByCamera(camCode)
      .then((data) => {
        if (data && data.length > 0) {
          setZones(data);
        } else {
          // If no zones in database, load template presets for instant usability
          setZones(
            ZONE_PRESETS.slice(0, 2).map((p, i) => ({
              id: `zone-default-${i}`,
              zone_id: `zone-default-${i}`,
              name: p.name,
              camera_id: camCode,
              type: p.type,
              points: p.points,
              color: p.color,
              is_active: true,
            }))
          );
        }
      })
      .catch((err) => {
        console.error('Failed to load zones:', err);
      });
  }, [activeCamera]);

  // 2. Real-Time AI Tracking Poller (fetches Bounding Boxes every 600ms)
  useEffect(() => {
    if (!activeCamera) return;
    const camCode = activeCamera.camera_code || activeCamera._id;

    const interval = setInterval(async () => {
      if (isSimulating) return; // In simulation mode, simulation timer manages tracks
      try {
        const liveData = await fetchLiveTracking(camCode);
        setAiTrackingData(liveData);

        // Auto-sync recognized tracks to MongoDB Person Registry
        if (liveData?.tracks && liveData.tracks.length > 0) {
          liveData.tracks.forEach((t) => {
            upsertPerson({
              person_id: t.id,
              camera_id: camCode,
              confidence: t.confidence || 98.5,
              dominant_color: t.dominant_color || '#38bdf8',
              avatar_url: t.avatar || '',
              is_present: true,
            }).then(loadPersons).catch(() => { });
          });
        }
      } catch (err) {
        // Silently tolerate temporary polling errors
      }
    }, 600);

    return () => clearInterval(interval);
  }, [activeCamera, isSimulating, loadPersons]);

  // Record trajectory points for moving persons
  useEffect(() => {
    if (!aiTrackingData?.tracks || aiTrackingData.tracks.length === 0) return;
    const fw = aiTrackingData.frame_width || 640;
    const fh = aiTrackingData.frame_height || 352;
    const nowStr = new Date().toLocaleTimeString('vi-VN', { hour12: false });

    setTrajectories((prev) => {
      const next = { ...prev };
      aiTrackingData.tracks.forEach((t) => {
        const [x1, , x2, y2] = t.bbox;
        const footX = (((x1 + x2) / 2) / fw) * 1000;
        const footY = (y2 / fh) * 1000;
        const currentPath = next[t.id] || [];
        const last = currentPath[currentPath.length - 1];
        if (!last || Math.hypot(last.x - footX, last.y - footY) > 8) {
          next[t.id] = [...currentPath.slice(-30), { x: footX, y: footY, time: nowStr }];
        }
      });
      return next;
    });
  }, [aiTrackingData]);

  // 3. Simulation Test Mode Effect (Moves PERSON-001 through zones and tests ReID persistence)
  useEffect(() => {
    if (!isSimulating) return;

    const simTimer = setInterval(() => {
      setSimStep((prev) => {
        const next = (prev + 1) % 6;
        let trackBbox: [number, number, number, number] = [120, 160, 220, 310];
        let zoneName = 'Khu vuc Cua chinh';
        let isPresent = true;

        if (next === 0) {
          trackBbox = [130, 170, 230, 320];
          zoneName = 'Khu vuc Cua chinh';
        } else if (next === 1) {
          trackBbox = [280, 200, 380, 360];
          zoneName = 'Khu vực Cầu thang';
        } else if (next === 2) {
          trackBbox = [420, 240, 520, 410];
          zoneName = 'Khu vực Để xe';
        } else if (next === 3) {
          trackBbox = [460, 260, 560, 430];
          zoneName = 'Khu vực Để xe';
        } else if (next === 4) {
          // Out of frame
          isPresent = false;
        } else if (next === 5) {
          // Re-entry with SAME ID
          trackBbox = [140, 170, 240, 320];
          zoneName = 'Khu vuc Cua chinh';
        }

        const simulatedTracks = isPresent
          ? [
            {
              id: 'PERSON-001',
              person_id: 'PERSON-001',
              bbox: trackBbox,
              confidence: 98.7,
              dominant_color: '#38bdf8',
              avatar: activeCamera?.snapshot_url || '',
            },
          ]
          : [];

        setAiTrackingData({
          camera_id: activeCamera?.camera_code || 'CAM-01',
          timestamp: Date.now() / 1000,
          frame_width: 640,
          frame_height: 352,
          tracks: simulatedTracks,
          count: simulatedTracks.length,
          status: 'simulating',
        });

        // Sync to backend dossier
        if (isPresent) {
          upsertPerson({
            person_id: 'PERSON-001',
            name: 'Hồ Dương Quốc Huy (VIP)',
            camera_id: activeCamera?.camera_code || 'CAM-01',
            current_zone: zoneName,
            is_present: true,
            is_locked: true,
            confidence: 98.7,
            dominant_color: '#38bdf8',
            avatar_url: activeCamera?.snapshot_url || '',
          }).then(loadPersons).catch(() => { });
        }

        return next;
      });
    }, 2500);

    return () => clearInterval(simTimer);
  }, [isSimulating, activeCamera, loadPersons]);

  // 3. Calculate Real-Time Zone Occupancy (Point-in-Polygon check)
  const zoneOccupancyStates: ZoneOccupancyState[] = useMemo(() => {
    if (!aiTrackingData) {
      return zones.map((z) => ({
        zone: z,
        status: 'VACANT',
        occupied_count: 0,
        occupant_ids: [],
        dwell_time_sec: dwellTimers[z.id || z.name] || 0,
      }));
    }

    const { tracks, frame_width, frame_height } = aiTrackingData;

    return zones.map((zone) => {
      const occupants: string[] = [];
      if (zone.is_active !== false && tracks && tracks.length > 0) {
        for (const track of tracks) {
          if (isTrackInZone(track.bbox, frame_width, frame_height, zone.points)) {
            occupants.push(track.id);
          }
        }
      }

      const isOccupied = occupants.length > 0;
      const zoneKey = zone.id || zone.name;

      return {
        zone,
        status: isOccupied ? 'OCCUPIED' : 'VACANT',
        occupied_count: occupants.length,
        occupant_ids: occupants,
        dwell_time_sec: dwellTimers[zoneKey] || 0,
      };
    });
  }, [zones, aiTrackingData, dwellTimers]);

  // 4. Update dwell timers & event logs
  useEffect(() => {
    const timer = setInterval(() => {
      setDwellTimers((prev) => {
        const next = { ...prev };
        zoneOccupancyStates.forEach((os) => {
          const key = os.zone.id || os.zone.name;
          if (os.status === 'OCCUPIED') {
            next[key] = (next[key] || 0) + 1;
          } else {
            next[key] = 0;
          }
        });
        return next;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [zoneOccupancyStates]);

  // 5. Track state changes for Event Log stream
  const prevOccupancyMap = useRef<Record<string, boolean>>({});
  useEffect(() => {
    zoneOccupancyStates.forEach((os) => {
      const key = os.zone.id || os.zone.name;
      const wasOccupied = prevOccupancyMap.current[key];
      const isOccupied = os.status === 'OCCUPIED';

      if (wasOccupied === false && isOccupied) {
        // ENTRY Event
        const newLog: ZoneEventLog = {
          id: `${Date.now()}-${Math.random()}`,
          timestamp: new Date().toLocaleTimeString('vi-VN'),
          zone_id: key,
          zone_name: os.zone.name,
          camera_code: activeCamera?.camera_code || 'CAM',
          event_type: 'ENTRY',
          message: `Phát hiện ${os.occupied_count} người trong ${os.zone.name}`,
          person_id: os.occupant_ids.join(', '),
        };
        setEventLogs((logs) => [newLog, ...logs.slice(0, 19)]);
      } else if (wasOccupied === true && !isOccupied) {
        // EXIT Event
        const newLog: ZoneEventLog = {
          id: `${Date.now()}-${Math.random()}`,
          timestamp: new Date().toLocaleTimeString('vi-VN'),
          zone_id: key,
          zone_name: os.zone.name,
          camera_code: activeCamera?.camera_code || 'CAM',
          event_type: 'EXIT',
          message: `${os.zone.name} hiện đang trống`,
          person_id: 'All left',
        };
        setEventLogs((logs) => [newLog, ...logs.slice(0, 19)]);
      }

      prevOccupancyMap.current[key] = isOccupied;
    });
  }, [zoneOccupancyStates, activeCamera]);

  // Overall KPI metrics
  const totalZones = zones.length;
  const occupiedZonesCount = zoneOccupancyStates.filter((s) => s.status === 'OCCUPIED').length;
  const vacantZonesCount = totalZones - occupiedZonesCount;
  const totalPersonsDetected = aiTrackingData?.count || 0;
  const isAiActive = Boolean(activeCamera?.ai_process_info?.process_id);

  // --- Handlers: Zone Creation & Editing ---

  const handleApplyPreset = (preset: (typeof ZONE_PRESETS)[0]) => {
    if (!activeCamera) return;
    const newZone: Zone = {
      id: `zone-${Date.now()}`,
      name: `${preset.name} (${zones.length + 1})`,
      camera_id: activeCamera.camera_code || activeCamera._id,
      type: preset.type,
      points: JSON.parse(JSON.stringify(preset.points)),
      color: preset.color,
      is_active: true,
    };
    setZones((prev) => [...prev, newZone]);
    setSelectedZoneIndex(zones.length);
  };

  const handleSaveZones = async () => {
    if (!activeCamera) return;
    try {
      const camCode = activeCamera.camera_code || activeCamera._id;
      await saveBatchZones(camCode, zones);
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 2500);
    } catch (err) {
      console.error('Failed to save zones:', err);
      alert('Không thể lưu cấu hình vùng vào máy chủ.');
    }
  };

  const handleDeleteZone = (index: number) => {
    setZones((prev) => prev.filter((_, i) => i !== index));
    if (selectedZoneIndex === index) setSelectedZoneIndex(null);
  };

  const handleToggleZoneActive = (index: number) => {
    setZones((prev) =>
      prev.map((z, i) => (i === index ? { ...z, is_active: !z.is_active } : z))
    );
  };

  const handleUpdateZoneName = (index: number, newName: string) => {
    setZones((prev) =>
      prev.map((z, i) => (i === index ? { ...z, name: newName } : z))
    );
  };

  const handleUpdateZoneColor = (index: number, newColor: string) => {
    setZones((prev) =>
      prev.map((z, i) => (i === index ? { ...z, color: newColor } : z))
    );
  };

  // Insert vertex between edgeIdx and edgeIdx + 1 (Rectangle -> Pentagon -> Hexagon)
  const handleInsertVertex = (zoneIdx: number, edgeIdx: number, point: ZonePoint) => {
    setZones((prev) =>
      prev.map((z, i) => {
        if (i !== zoneIdx) return z;
        const next = [...z.points];
        next.splice(edgeIdx + 1, 0, point);
        return {
          ...z,
          type: 'POLYGON',
          points: next,
        };
      })
    );
  };

  // Add 1 vertex automatically on the longest edge of selected zone
  const handleAddVertexToSelectedZone = (zoneIdx: number) => {
    const target = zones[zoneIdx];
    if (!target || target.points.length < 3) return;

    let longestEdgeIdx = 0;
    let maxLen = 0;
    for (let i = 0; i < target.points.length; i++) {
      const p1 = target.points[i];
      const p2 = target.points[(i + 1) % target.points.length];
      const dist = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
      if (dist > maxLen) {
        maxLen = dist;
        longestEdgeIdx = i;
      }
    }

    const p1 = target.points[longestEdgeIdx];
    const p2 = target.points[(longestEdgeIdx + 1) % target.points.length];
    const midPoint: ZonePoint = [
      Math.round(((p1[0] + p2[0]) / 2) * 1000) / 1000,
      Math.round(((p1[1] + p2[1]) / 2) * 1000) / 1000,
    ];
    handleInsertVertex(zoneIdx, longestEdgeIdx, midPoint);
  };

  // Delete last vertex from selected zone (must keep >= 3 points)
  const handleDeleteVertexFromSelectedZone = (zoneIdx: number) => {
    setZones((prev) =>
      prev.map((z, i) => {
        if (i !== zoneIdx || z.points.length <= 3) return z;
        const next = z.points.slice(0, -1);
        return { ...z, points: next };
      })
    );
  };

  // High-precision coordinate converter relative to SVG canvas
  const getNormalizedCoords = useCallback((clientX: number, clientY: number): [number, number] => {
    if (!svgRef.current) return [0, 0];
    const rect = svgRef.current.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return [0, 0];
    const x = Math.max(0.002, Math.min(0.998, (clientX - rect.left) / rect.width));
    const y = Math.max(0.002, Math.min(0.998, (clientY - rect.top) / rect.height));
    return [x, y];
  }, []);

  // Convert mouse event coordinates to normalized ZonePoint [0..1]
  const getNormalizedPoint = (e: React.MouseEvent<SVGSVGElement>): ZonePoint => {
    const [x, y] = getNormalizedCoords(e.clientX, e.clientY);
    return [Math.round(x * 1000) / 1000, Math.round(y * 1000) / 1000];
  };

  const handleSvgClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (isDragging) return;
    if (toolMode === 'DRAW_POLYGON') {
      const point = getNormalizedPoint(e);
      // If clicking near first point, close polygon
      if (draftPolygonPoints.length >= 3) {
        const first = draftPolygonPoints[0];
        const dist = Math.hypot(first[0] - point[0], first[1] - point[1]);
        if (dist < 0.04) {
          // Close polygon
          if (!activeCamera) return;
          const newZone: Zone = {
            id: `zone-${Date.now()}`,
            name: `Khu vực mới ${zones.length + 1}`,
            camera_id: activeCamera.camera_code || activeCamera._id,
            type: 'POLYGON',
            points: draftPolygonPoints,
            color: '#00f0ff',
            is_active: true,
          };
          setZones((prev) => [...prev, newZone]);
          setDraftPolygonPoints([]);
          setToolMode('SELECT');
          setSelectedZoneIndex(zones.length);
          return;
        }
      }
      setDraftPolygonPoints((prev) => [...prev, point]);
    }
  };

  const handleSvgMouseDown = (e: React.MouseEvent<SVGSVGElement>) => {
    if (toolMode === 'DRAW_RECT') {
      setIsDrawingRect(true);
      const start = getNormalizedPoint(e);
      setRectStartPoint(start);
      setRectCurrentPoint(start);
    }
  };

  const handleSvgMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (toolMode === 'DRAW_RECT' && isDrawingRect) {
      const current = getNormalizedPoint(e);
      setRectCurrentPoint(current);
    }
  };

  const handleSvgMouseUp = (e: React.MouseEvent<SVGSVGElement>) => {
    if (toolMode === 'DRAW_RECT' && isDrawingRect && rectStartPoint && activeCamera) {
      const end = getNormalizedPoint(e);
      const minX = Math.min(rectStartPoint[0], end[0]);
      const maxX = Math.max(rectStartPoint[0], end[0]);
      const minY = Math.min(rectStartPoint[1], end[1]);
      const maxY = Math.max(rectStartPoint[1], end[1]);

      // Only create if rectangle has area
      if (maxX - minX > 0.04 && maxY - minY > 0.04) {
        const rectPoints: ZonePoint[] = [
          [minX, minY],
          [maxX, minY],
          [maxX, maxY],
          [minX, maxY],
        ];
        const newZone: Zone = {
          id: `zone-${Date.now()}`,
          name: `Khu vực hình chữ nhật ${zones.length + 1}`,
          camera_id: activeCamera.camera_code || activeCamera._id,
          type: 'RECTANGLE',
          points: rectPoints,
          color: '#10b981',
          is_active: true,
        };
        setZones((prev) => [...prev, newZone]);
        setSelectedZoneIndex(zones.length);
      }
      setIsDrawingRect(false);
      setRectStartPoint(null);
      setRectCurrentPoint(null);
      setToolMode('SELECT');
    }
  };

  // Start dragging a specific vertex with zero jumping
  const handleVertexPointerDown = (
    e: React.PointerEvent<SVGCircleElement>,
    zoneIdx: number,
    vertexIdx: number
  ) => {
    e.stopPropagation();
    e.preventDefault();
    setSelectedZoneIndex(zoneIdx);
    setToolMode('EDIT_VERTEX');

    const targetZone = zones[zoneIdx];
    if (!targetZone) return;

    const [curX, curY] = getNormalizedCoords(e.clientX, e.clientY);
    dragRef.current = {
      type: 'VERTEX',
      zoneIdx,
      vertexIdx,
      startX: curX,
      startY: curY,
      origPoints: targetZone.points.map((p) => [p[0], p[1]]),
    };
    setIsDragging(true);
  };

  // Start dragging the entire zone polygon (move whole zone)
  const handleZonePointerDown = (
    e: React.PointerEvent<SVGPolygonElement>,
    zoneIdx: number
  ) => {
    if (toolMode === 'DRAW_POLYGON' || toolMode === 'DRAW_RECT') return;
    e.stopPropagation();
    e.preventDefault();
    setSelectedZoneIndex(zoneIdx);
    setToolMode('EDIT_VERTEX');

    const targetZone = zones[zoneIdx];
    if (!targetZone) return;

    const [curX, curY] = getNormalizedCoords(e.clientX, e.clientY);
    dragRef.current = {
      type: 'ZONE',
      zoneIdx,
      startX: curX,
      startY: curY,
      origPoints: targetZone.points.map((p) => [p[0], p[1]]),
    };
    setIsDragging(true);
  };

  // Global PointerMove and PointerUp handlers on window for buttery smooth 60fps tracking
  useEffect(() => {
    if (!isDragging) return;

    const handleGlobalPointerMove = (e: PointerEvent) => {
      if (!dragRef.current || !svgRef.current) return;
      const [curX, curY] = getNormalizedCoords(e.clientX, e.clientY);
      const { type, zoneIdx, vertexIdx, startX, startY, origPoints } = dragRef.current;
      const dx = curX - startX;
      const dy = curY - startY;

      if (type === 'VERTEX' && typeof vertexIdx === 'number') {
        const orig = origPoints[vertexIdx];
        if (!orig) return;
        const targetX = Math.max(0.005, Math.min(0.995, orig[0] + dx));
        const targetY = Math.max(0.005, Math.min(0.995, orig[1] + dy));

        setZones((prev) =>
          prev.map((z, idx) => {
            if (idx !== zoneIdx) return z;
            const nextPts = [...z.points];
            nextPts[vertexIdx] = [
              Math.round(targetX * 1000) / 1000,
              Math.round(targetY * 1000) / 1000,
            ];
            return { ...z, points: nextPts };
          })
        );
      } else if (type === 'ZONE') {
        // Move whole zone with boundary clamping
        let clampedDx = dx;
        let clampedDy = dy;
        for (const [ox, oy] of origPoints) {
          if (ox + clampedDx < 0.005) clampedDx = 0.005 - ox;
          if (ox + clampedDx > 0.995) clampedDx = 0.995 - ox;
          if (oy + clampedDy < 0.005) clampedDy = 0.005 - oy;
          if (oy + clampedDy > 0.995) clampedDy = 0.995 - oy;
        }

        setZones((prev) =>
          prev.map((z, idx) => {
            if (idx !== zoneIdx) return z;
            const nextPts: ZonePoint[] = origPoints.map(([ox, oy]) => [
              Math.round((ox + clampedDx) * 1000) / 1000,
              Math.round((oy + clampedDy) * 1000) / 1000,
            ]);
            return { ...z, points: nextPts };
          })
        );
      }
    };

    const handleGlobalPointerUp = () => {
      dragRef.current = null;
      setIsDragging(false);
      document.body.style.userSelect = '';
      document.body.style.cursor = '';
    };

    document.body.style.userSelect = 'none';
    document.body.style.cursor = dragRef.current?.type === 'ZONE' ? 'move' : 'grabbing';

    window.addEventListener('pointermove', handleGlobalPointerMove, { passive: true });
    window.addEventListener('pointerup', handleGlobalPointerUp);
    window.addEventListener('pointercancel', handleGlobalPointerUp);

    return () => {
      window.removeEventListener('pointermove', handleGlobalPointerMove);
      window.removeEventListener('pointerup', handleGlobalPointerUp);
      window.removeEventListener('pointercancel', handleGlobalPointerUp);
      document.body.style.userSelect = '';
      document.body.style.cursor = '';
    };
  }, [isDragging, getNormalizedCoords]);

  // Toggle AI Pipeline for camera
  const handleToggleAi = async () => {
    if (!activeCamera || isAiToggling) return;
    setIsAiToggling(true);
    const currentlyActive = Boolean(activeCamera.ai_process_info?.process_id);
    const optimistic: Camera = {
      ...activeCamera,
      ai_process_info: currentlyActive
        ? undefined
        : { process_id: Math.floor(Math.random() * 900 + 100), started_at: new Date().toISOString() },
    };

    dispatch(optimisticUpdateCamera(optimistic));

    try {
      if (!currentlyActive && activeCamera.url_rtsp) {
        await fetch(`${ENV_CONFIG.AI_BASE_URL}/tracking/process`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            url_rtsp: activeCamera.url_rtsp,
            camera_id: activeCamera.camera_code || activeCamera._id,
            location_id: activeCamera.location_id || 'Zone A',
            list_zone: [],
          }),
        });
      } else if (currentlyActive && activeCamera.url_rtsp) {
        await fetch(
          `${ENV_CONFIG.AI_BASE_URL}/tracking/stopped?url_rtsp=${encodeURIComponent(activeCamera.url_rtsp)}`
        );
      }

      await dispatch(
        updateCamera({
          id: activeCamera._id,
          payload: { ai_process_info: optimistic.ai_process_info } as any,
        })
      ).unwrap();
    } catch (err) {
      console.error('Failed to toggle AI:', err);
      dispatch(optimisticUpdateCamera(activeCamera));
    } finally {
      setIsAiToggling(false);
    }
  };

  // Video feed URL
  const videoFeedUrl = useMemo(() => {
    if (!activeCamera?.url_rtsp) return '';
    if (isLiveStream) {
      return `${ENV_CONFIG.AI_BASE_URL}/tracking/live?url_rtsp=${encodeURIComponent(activeCamera.url_rtsp)}`;
    }
    return `${ENV_CONFIG.AI_BASE_URL}/tracking/snapshot?url_rtsp=${encodeURIComponent(
      activeCamera.url_rtsp
    )}&t=${snapshotTimestamp}`;
  }, [activeCamera, isLiveStream, snapshotTimestamp]);

  return (
    <div
      ref={studioContainerRef}
      className={`zone-studio flex flex-col gap-5 ${isFullscreen ? 'fixed inset-0 z-50 bg-[#080A0D] p-6 overflow-y-auto' : ''
        }`}
    >
      {/* 1. Header Toolbar */}
      <div className="card-panel flex flex-wrap items-center justify-between gap-4 py-3.5 px-5">
        <div className="flex items-center gap-4">
          <div className="w-10 h-10 rounded-xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-400 shrink-0">
            <Sliders size={20} />
          </div>
          <div>
            <div className="flex items-center gap-2.5">
              <h2 className="text-base font-bold text-[var(--color-primary)] tracking-wide">
                STUDIO THIẾT LẬP VÙNG & NHẬN DIỆN KHU VỰC
              </h2>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">
                REAL-TIME OCCUPANCY
              </span>
            </div>
            <p className="text-xs text-[var(--color-secondary)]">
              Phóng to màn hình camera, vẽ vùng giám sát đa giác và nhận diện trạng thái CÓ NGƯỜI / ĐANG TRỐNG thời gian thực.
            </p>
          </div>
        </div>

        {/* Camera Selector & Actions */}
        <div className="flex items-center flex-wrap gap-2.5">
          {/* Camera Dropdown */}
          <div className="flex items-center gap-2 bg-[var(--color-neutral)] px-3 py-1.5 rounded-lg border border-[var(--color-border)]">
            <CameraIcon size={14} className="text-cyan-400" />
            <select
              value={selectedCameraId}
              onChange={(e) => setSelectedCameraId(e.target.value)}
              className="bg-transparent text-xs text-[var(--color-primary)] font-medium outline-none cursor-pointer"
            >
              {cameras.map((c) => (
                <option key={c._id} value={c._id} className="bg-[#12161F]">
                  {c.name} ({c.camera_code})
                </option>
              ))}
            </select>
          </div>

          {/* Toggle AI Pipeline */}
          <button
            type="button"
            onClick={handleToggleAi}
            disabled={isAiToggling}
            className={`btn btn-sm flex items-center gap-2 ${isAiActive
              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 hover:bg-emerald-500/30'
              : 'btn-secondary'
              }`}
            title="Bật/Tắt tiến trình AI YOLOv8 + ByteTrack"
          >
            <div
              className={`w-2 h-2 rounded-full ${isAiActive ? 'bg-emerald-400 animate-pulse' : 'bg-slate-500'
                }`}
            />
            {isAiActive ? 'AI Đang Chạy' : 'Bật AI Tracking'}
          </button>

          {/* Test & Simulation Mode */}
          <button
            type="button"
            onClick={() => setIsSimulating(!isSimulating)}
            className={`btn btn-sm flex items-center gap-1.5 transition-all ${isSimulating
              ? 'bg-amber-500/25 text-amber-300 border border-amber-500/50 hover:bg-amber-500/35 shadow-lg shadow-amber-500/10'
              : 'btn-secondary text-amber-400 hover:border-amber-400/60'
              }`}
            title="Kích hoạt mô phỏng nhận diện người AI để kiểm tra ReID, Bounding Box và khu vực"
          >
            <Bot size={14} className={isSimulating ? 'animate-bounce text-amber-300' : ''} />
            {isSimulating ? 'Đang Test ReID (Dừng)' : 'Test Nhận Diện Người'}
          </button>

          {/* Save Zones */}
          <button
            type="button"
            onClick={handleSaveZones}
            className={`btn btn-sm flex items-center gap-1.5 ${saveSuccess
              ? 'bg-emerald-600 text-white'
              : 'btn-primary'
              }`}
          >
            {saveSuccess ? <CheckCircle2 size={14} /> : <Save size={14} />}
            {saveSuccess ? 'Đã Lưu!' : 'Lưu Cấu Hình'}
          </button>

          {/* Fullscreen Toggle */}
          <button
            type="button"
            onClick={() => setIsFullscreen(!isFullscreen)}
            className="btn btn-secondary btn-sm"
            title={isFullscreen ? 'Thu nhỏ cửa sổ' : 'Phóng to toàn màn hình'}
          >
            {isFullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
          </button>
        </div>
      </div>

      {/* 2. Top Telemetry KPI Bar */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
        <div className="card-panel py-3.5 px-4 flex items-center justify-between border-l-2 border-l-cyan-400">
          <div>
            <span className="text-[11px] font-mono uppercase text-[var(--color-secondary)]">Tổng Số Khu Vực</span>
            <div className="text-xl font-bold font-mono text-[var(--color-primary)] mt-0.5">
              {String(totalZones).padStart(2, '0')}
            </div>
          </div>
          <Layers size={22} className="text-cyan-400/80" />
        </div>

        <div className="card-panel py-3.5 px-4 flex items-center justify-between border-l-2 border-l-rose-500 bg-rose-500/5">
          <div>
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-mono uppercase text-rose-300">Khu Vực Có Người</span>
              <span className="w-2 h-2 rounded-full bg-rose-500 animate-ping" />
            </div>
            <div className="text-xl font-bold font-mono text-rose-400 mt-0.5">
              {String(occupiedZonesCount).padStart(2, '0')}
            </div>
          </div>
          <AlertTriangle size={22} className="text-rose-400" />
        </div>

        <div className="card-panel py-3.5 px-4 flex items-center justify-between border-l-2 border-l-emerald-500 bg-emerald-500/5">
          <div>
            <span className="text-[11px] font-mono uppercase text-emerald-300">Khu Vực Đang Trống</span>
            <div className="text-xl font-bold font-mono text-emerald-400 mt-0.5">
              {String(vacantZonesCount).padStart(2, '0')}
            </div>
          </div>
          <CheckCircle2 size={22} className="text-emerald-400" />
        </div>

        <div className="card-panel py-3.5 px-4 flex items-center justify-between border-l-2 border-l-amber-400">
          <div>
            <span className="text-[11px] font-mono uppercase text-[var(--color-secondary)]">Người Phát Hiện (AI)</span>
            <div className="text-xl font-bold font-mono text-amber-400 mt-0.5">
              {String(totalPersonsDetected).padStart(2, '0')}
            </div>
          </div>
          <Users size={22} className="text-amber-400/80" />
        </div>
      </div>

      {/* 3. Main Workspace: Video Canvas & Setup Studio */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Column: Enlarged Camera Monitor & Drawing Surface (8 cols) */}
        <div className="lg:col-span-8 flex flex-col gap-3">
          {/* Video Control Bar */}
          <div className="flex items-center justify-between bg-[var(--color-card)] px-4 py-2 rounded-t-xl border border-[var(--color-border)] text-xs">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-[var(--color-primary)]">
                {activeCamera?.name || 'Camera Preview'}
              </span>
              <span className="font-mono text-[11px] text-cyan-400 bg-cyan-500/10 px-2 py-0.5 rounded border border-cyan-500/20">
                {activeCamera?.camera_code}
              </span>
              <span className="text-slate-500 font-mono">
                {activeCamera?.resolution?.width}x{activeCamera?.resolution?.height}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsLiveStream(!isLiveStream)}
                className={`px-2.5 py-1 rounded text-xs font-mono transition-colors ${isLiveStream
                  ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                  : 'text-slate-400 hover:text-white'
                  }`}
              >
                {isLiveStream ? '● MJPEG LIVE' : '○ SNAPSHOT'}
              </button>
              <button
                type="button"
                onClick={() => setSnapshotTimestamp(Date.now())}
                className="p-1 text-slate-400 hover:text-white transition-colors"
                title="Làm mới khung hình"
              >
                <RefreshCw size={13} />
              </button>
            </div>
          </div>

          {/* Interactive Screen Frame */}
          <div
            ref={videoBoxRef}
            className="relative w-full aspect-[16/9] bg-[#05070A] rounded-b-xl overflow-hidden border border-t-0 border-[var(--color-border)] shadow-2xl select-none"
          >
            {/* Background Grid Pattern */}
            <div
              className="absolute inset-0 opacity-10 pointer-events-none"
              style={{
                backgroundImage:
                  'linear-gradient(to right, #00f0ff 1px, transparent 1px), linear-gradient(to bottom, #00f0ff 1px, transparent 1px)',
                backgroundSize: '40px 40px',
              }}
            />

            {/* Base Snapshot Layer (Always loaded immediately) */}
            {activeCamera?.snapshot_url ? (
              <img
                src={activeCamera.snapshot_url}
                alt="Base Snapshot"
                className="absolute inset-0 w-full h-full object-fill pointer-events-none"
              />
            ) : null}

            {/* Dynamic Live Camera Stream / Fresh Snapshot */}
            {videoFeedUrl ? (
              <img
                key={`${videoFeedUrl}-${snapshotTimestamp}`}
                src={videoFeedUrl}
                alt="Live Camera Feed"
                className="absolute inset-0 w-full h-full object-fill pointer-events-none"
                onError={(e) => {
                  // If live stream is still connecting, hide this img so base snapshot remains visible
                  (e.target as HTMLElement).style.display = 'none';
                }}
              />
            ) : null}

            {/* SVG OVERLAY: Zones, Vertex Handles & AI Bounding Boxes */}
            <svg
              ref={svgRef}
              className={`absolute inset-0 w-full h-full ${isDragging
                ? 'cursor-grabbing select-none'
                : toolMode === 'DRAW_POLYGON' || toolMode === 'DRAW_RECT'
                  ? 'cursor-crosshair'
                  : 'cursor-default'
                }`}
              viewBox="0 0 1000 1000"
              preserveAspectRatio="none"
              onClick={handleSvgClick}
              onMouseDown={handleSvgMouseDown}
              onMouseUp={handleSvgMouseUp}
              onMouseMove={handleSvgMouseMove}
            >
              <defs>
                <filter id="glow-rose" x="-20%" y="-20%" width="140%" height="140%">
                  <feGaussianBlur stdDeviation="6" result="blur" />
                  <feComposite in="SourceGraphic" in2="blur" operator="over" />
                </filter>
                <filter id="glow-cyan" x="-20%" y="-20%" width="140%" height="140%">
                  <feGaussianBlur stdDeviation="4" result="blur" />
                  <feComposite in="SourceGraphic" in2="blur" operator="over" />
                </filter>
              </defs>

              {/* 1. Render Defined Monitoring Zones */}
              {zoneOccupancyStates.map((os, zoneIdx) => {
                const { zone, status, occupied_count } = os;
                if (!zone.points || zone.points.length < 3) return null;

                const isSelected = selectedZoneIndex === zoneIdx;
                const isOccupied = status === 'OCCUPIED';

                // Points string for SVG polygon
                const pointsStr = zone.points
                  .map((p) => `${p[0] * 1000},${p[1] * 1000}`)
                  .join(' ');

                const center = getPolygonCenter(zone.points);

                // Dynamic thermal density color based on occupied_count
                let strokeColor = zone.color || '#10b981';
                let fillColor = `${zone.color || '#10b981'}15`;
                let statusLabel = 'ĐANG TRỐNG';

                if (occupied_count === 1) {
                  strokeColor = '#06b6d4'; // Cyan
                  fillColor = 'rgba(6, 182, 212, 0.22)';
                  statusLabel = '1 NGƯỜI (ÍT)';
                } else if (occupied_count === 2) {
                  strokeColor = '#f59e0b'; // Amber
                  fillColor = 'rgba(245, 158, 11, 0.32)';
                  statusLabel = '2 NGƯỜI (VỪA)';
                } else if (occupied_count >= 3 && occupied_count <= 4) {
                  strokeColor = '#f97316'; // Orange
                  fillColor = 'rgba(249, 115, 22, 0.42)';
                  statusLabel = `${occupied_count} NGƯỜI (ĐÔNG)`;
                } else if (occupied_count >= 5) {
                  strokeColor = '#ef4444'; // Red
                  fillColor = 'rgba(239, 68, 68, 0.55)';
                  statusLabel = `${occupied_count} NGƯỜI (RẤT ĐÔNG)`;
                }

                if (isSelected) {
                  strokeColor = '#00f0ff';
                }

                return (
                  <g key={zone.id || zoneIdx}>
                    {/* Zone Polygon Surface (Move whole zone on drag) */}
                    <polygon
                      points={pointsStr}
                      fill={fillColor}
                      stroke={strokeColor}
                      strokeWidth={isOccupied ? 4 : isSelected ? 3 : 2}
                      strokeDasharray={isOccupied ? '8 4' : 'none'}
                      filter={occupied_count >= 3 ? 'url(#glow-rose)' : 'none'}
                      className={`cursor-pointer ${isDragging ? '' : 'hover:opacity-90'}`}
                      onPointerDown={(e) => handleZonePointerDown(e, zoneIdx)}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedZoneIndex(zoneIdx);
                        setToolMode('EDIT_VERTEX');
                      }}
                    />

                    {/* Zone Center Status Badge */}
                    <g transform={`translate(${center[0] * 1000}, ${center[1] * 1000})`} className="pointer-events-none">
                      <rect
                        x="-75"
                        y="-18"
                        width="150"
                        height="36"
                        rx="18"
                        fill="#0A0E17"
                        stroke={strokeColor}
                        strokeWidth="2"
                        className="shadow-lg"
                      />
                      <circle
                        cx="-52"
                        cy="0"
                        r="5"
                        fill={strokeColor}
                        className={isOccupied ? 'animate-pulse' : ''}
                      />
                      <text
                        x="-38"
                        y="4"
                        fill={strokeColor}
                        fontSize="12"
                        fontFamily="monospace"
                        fontWeight="bold"
                      >
                        {statusLabel}
                      </text>
                    </g>

                    {/* Zone Name Label Above */}
                    <text
                      x={center[0] * 1000}
                      y={center[1] * 1000 - 24}
                      textAnchor="middle"
                      fill="#FFFFFF"
                      fontSize="14"
                      fontWeight="bold"
                      stroke="#000000"
                      strokeWidth="3"
                      paintOrder="stroke"
                      className="pointer-events-none select-none"
                    >
                      {zone.name}
                    </text>

                    {/* Draggable Vertex Handles (shown strictly on the selected zone) */}
                    {isSelected &&
                      zone.points.map((pt, vIdx) => {
                        const isThisVertexDragging =
                          isDragging &&
                          dragRef.current?.type === 'VERTEX' &&
                          dragRef.current.zoneIdx === zoneIdx &&
                          dragRef.current.vertexIdx === vIdx;

                        return (
                          <g
                            key={`vertex-${zoneIdx}-${vIdx}`}
                            className="cursor-grab active:cursor-grabbing"
                          >
                            {/* Large invisible hit circle (r=22) so clicks never miss */}
                            <circle
                              cx={pt[0] * 1000}
                              cy={pt[1] * 1000}
                              r="22"
                              fill="transparent"
                              onPointerDown={(e) => handleVertexPointerDown(e, zoneIdx, vIdx)}
                            />
                            {/* Visible vertex handle */}
                            <circle
                              cx={pt[0] * 1000}
                              cy={pt[1] * 1000}
                              r={isThisVertexDragging ? '11' : '8'}
                              fill={isThisVertexDragging ? '#00f0ff' : strokeColor}
                              stroke="#FFFFFF"
                              strokeWidth={isThisVertexDragging ? '3' : '2.5'}
                              className="pointer-events-none"
                              filter={isThisVertexDragging ? 'url(#glow-cyan)' : 'none'}
                            />
                            {/* Corner index badge */}
                            <text
                              x={pt[0] * 1000}
                              y={pt[1] * 1000 - 13}
                              textAnchor="middle"
                              fill="#00f0ff"
                              fontSize="10"
                              fontFamily="monospace"
                              fontWeight="bold"
                              stroke="#000000"
                              strokeWidth="2.5"
                              paintOrder="stroke"
                              className="pointer-events-none select-none"
                            >
                              {vIdx + 1}
                            </text>
                          </g>
                        );
                      })}

                    {/* Interactive Midpoint Handles '+' (Click to insert extra corner / vertex) */}
                    {/* CRITICAL: Shown only on selected zone and hidden completely while dragging */}
                    {!isDragging && isSelected &&
                      zone.points.map((pt, vIdx) => {
                        const nextPt = zone.points[(vIdx + 1) % zone.points.length];
                        const midX = (pt[0] + nextPt[0]) / 2;
                        const midY = (pt[1] + nextPt[1]) / 2;
                        return (
                          <g
                            key={`midpoint-${zoneIdx}-${vIdx}`}
                            className="cursor-pointer group"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleInsertVertex(zoneIdx, vIdx, [midX, midY]);
                            }}
                          >
                            {/* Generous hit area for clicking '+' */}
                            <circle
                              cx={midX * 1000}
                              cy={midY * 1000}
                              r="16"
                              fill="transparent"
                            />
                            <circle
                              cx={midX * 1000}
                              cy={midY * 1000}
                              r="8"
                              fill="#090D14"
                              stroke="#00f0ff"
                              strokeWidth="2"
                              className="group-hover:scale-125 transition-transform"
                            />
                            <text
                              x={midX * 1000}
                              y={midY * 1000 + 3.5}
                              textAnchor="middle"
                              fill="#00f0ff"
                              fontSize="11"
                              fontFamily="monospace"
                              fontWeight="bold"
                              className="pointer-events-none select-none"
                            >
                              +
                            </text>
                          </g>
                        );
                      })}
                  </g>
                );
              })}

              {/* 2. Render Draft Polygon during drawing */}
              {draftPolygonPoints.length > 0 && (
                <g>
                  {draftPolygonPoints.map((pt, i) => (
                    <circle
                      key={`draft-pt-${i}`}
                      cx={pt[0] * 1000}
                      cy={pt[1] * 1000}
                      r="6"
                      fill="#00f0ff"
                      stroke="#fff"
                      strokeWidth="2"
                    />
                  ))}
                  {draftPolygonPoints.length >= 2 && (
                    <polyline
                      points={draftPolygonPoints.map((p) => `${p[0] * 1000},${p[1] * 1000}`).join(' ')}
                      fill="none"
                      stroke="#00f0ff"
                      strokeWidth="2.5"
                      strokeDasharray="6 4"
                    />
                  )}
                </g>
              )}

              {/* Draft Rectangle Preview while drawing */}
              {toolMode === 'DRAW_RECT' && isDrawingRect && rectStartPoint && rectCurrentPoint && (
                <rect
                  x={Math.min(rectStartPoint[0], rectCurrentPoint[0]) * 1000}
                  y={Math.min(rectStartPoint[1], rectCurrentPoint[1]) * 1000}
                  width={Math.abs(rectCurrentPoint[0] - rectStartPoint[0]) * 1000}
                  height={Math.abs(rectCurrentPoint[1] - rectStartPoint[1]) * 1000}
                  fill="rgba(0, 240, 255, 0.15)"
                  stroke="#00f0ff"
                  strokeWidth="2.5"
                  strokeDasharray="6 4"
                />
              )}

              {/* 3. Render AI Person Bounding Boxes (Real-Time detections from YOLOv8) */}
              {aiTrackingData &&
                aiTrackingData.tracks &&
                aiTrackingData.tracks.map((track) => {
                  const [x1, y1, x2, y2] = track.bbox;
                  const fw = aiTrackingData.frame_width || 640;
                  const fh = aiTrackingData.frame_height || 352;

                  // Scale to SVG 1000x1000 space
                  const sx = (x1 / fw) * 1000;
                  const sy = (y1 / fh) * 1000;
                  const sw = ((x2 - x1) / fw) * 1000;
                  const sh = ((y2 - y1) / fh) * 1000;

                  // Foot point
                  const footX = sx + sw / 2;
                  const footY = sy + sh;

                  return (
                    <g
                      key={track.id}
                      className="transition-all duration-200 cursor-pointer group"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleOpenPersonDossier(track.id);
                      }}
                    >
                      {/* Bounding Box Corner Brackets */}
                      <rect
                        x={sx}
                        y={sy}
                        width={sw}
                        height={sh}
                        fill="rgba(0, 240, 255, 0.12)"
                        stroke="#00f0ff"
                        strokeWidth="2.5"
                        rx="4"
                      />

                      {/* Top Label Tag */}
                      <rect
                        x={sx}
                        y={Math.max(0, sy - 24)}
                        width={Math.max(130, sw)}
                        height="22"
                        fill="#00f0ff"
                        rx="3"
                      />
                      <text
                        x={sx + 6}
                        y={Math.max(15, sy - 8)}
                        fill="#05070A"
                        fontSize="12"
                        fontFamily="monospace"
                        fontWeight="bold"
                      >
                        👤 {track.id} (Xem hồ sơ)
                      </text>

                      {/* Foot Ground Position Target Indicator */}
                      <ellipse
                        cx={footX}
                        cy={footY}
                        rx="12"
                        ry="5"
                        fill="rgba(0, 240, 255, 0.4)"
                        stroke="#00f0ff"
                        strokeWidth="1.5"
                      />
                      <circle cx={footX} cy={footY} r="3" fill="#fff" />
                    </g>
                  );
                })}

              {/* Customer Trajectory Path Vectors (Vệt hành trình khách di chuyển) */}
              {showTrajectories &&
                Object.entries(trajectories).map(([id, path]) => {
                  if (path.length < 2) return null;
                  const ptsStr = path.map((p) => `${p.x},${p.y}`).join(' ');
                  const color = id === 'PERSON-001' ? '#00f0ff' : '#a855f7';
                  return (
                    <g key={`traj-trail-${id}`}>
                      <polyline
                        points={ptsStr}
                        fill="none"
                        stroke={color}
                        strokeWidth="3"
                        strokeDasharray="6 3"
                        filter="url(#glow-cyan)"
                      />
                      {path.map((node, i) => (
                        <circle
                          key={`traj-dot-${id}-${i}`}
                          cx={node.x}
                          cy={node.y}
                          r={i === path.length - 1 ? 6 : 3}
                          fill={i === path.length - 1 ? '#FFFFFF' : color}
                          stroke={color}
                          strokeWidth="1.5"
                          className={i === path.length - 1 ? 'animate-ping' : ''}
                        />
                      ))}
                    </g>
                  );
                })}
            </svg>

            {/* Bottom HUD Overlay Info */}
            <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between pointer-events-none text-xs">
              <div className="flex items-center gap-2 bg-black/75 backdrop-blur-md px-3 py-1.5 rounded-lg border border-white/10 text-white font-mono">
                <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse" />
                <span>AI MODEL: YOLOv8m + ByteTrack</span>
                <span className="text-slate-500">|</span>
                <span>{aiTrackingData?.count || 0} Người phát hiện</span>
              </div>

              {/* Thermal Density Legend */}
              <div className="bg-black/85 backdrop-blur-md px-3 py-1.5 rounded-lg border border-white/10 text-[10px] font-mono flex items-center gap-2.5 text-slate-300">
                <span className="text-slate-400 font-semibold uppercase text-[9px]">Phổ Nhiệt:</span>
                <span className="text-emerald-400 font-semibold">● Trống</span>
                <span className="text-cyan-400 font-semibold">● 1 khách</span>
                <span className="text-amber-400 font-semibold">● 2 khách</span>
                <span className="text-orange-400 font-semibold">● 3-4 khách</span>
                <span className="text-rose-400 font-bold animate-pulse">● 5+ khách (Hotspot)</span>
              </div>
            </div>
          </div>

          {/* Drawing Tool Palette */}
          <div className="card-panel flex flex-wrap items-center justify-between gap-3 py-3 px-4">
            <div className="flex items-center gap-2">
              <span className="text-xs text-[var(--color-secondary)] uppercase font-mono mr-1">
                Công cụ:
              </span>

              <button
                type="button"
                onClick={() => {
                  setToolMode('SELECT');
                  setDraftPolygonPoints([]);
                }}
                className={`btn btn-sm ${toolMode === 'SELECT' ? 'btn-primary' : 'btn-secondary'}`}
              >
                <Eye size={14} /> Chọn vùng
              </button>

              <button
                type="button"
                onClick={() => {
                  setToolMode('DRAW_POLYGON');
                  setDraftPolygonPoints([]);
                  setSelectedZoneIndex(null);
                }}
                className={`btn btn-sm ${toolMode === 'DRAW_POLYGON' ? 'btn-primary' : 'btn-secondary'
                  }`}
              >
                <Plus size={14} /> Vẽ đa giác (Polygon)
              </button>

              <button
                type="button"
                onClick={() => {
                  setToolMode('DRAW_RECT');
                  setDraftPolygonPoints([]);
                  setSelectedZoneIndex(null);
                }}
                className={`btn btn-sm ${toolMode === 'DRAW_RECT' ? 'btn-primary' : 'btn-secondary'}`}
              >
                <Square size={14} /> Kéo hình chữ nhật
              </button>

              {/* Tool to add or remove vertex from selected zone */}
              {selectedZoneIndex !== null && zones[selectedZoneIndex] && (
                <div className="flex items-center gap-1.5 bg-black/40 px-2 py-1 rounded-lg border border-cyan-500/30">
                  <span className="text-[11px] font-mono text-cyan-400 font-semibold">
                    {zones[selectedZoneIndex].points.length === 3
                      ? 'Tam giác'
                      : zones[selectedZoneIndex].points.length === 4
                        ? 'Tứ giác (Hình chữ nhật)'
                        : zones[selectedZoneIndex].points.length === 5
                          ? 'Ngũ giác (5 góc)'
                          : zones[selectedZoneIndex].points.length === 6
                            ? 'Lục giác (6 góc)'
                            : `${zones[selectedZoneIndex].points.length} góc`}
                  </span>

                  <button
                    type="button"
                    onClick={() => handleAddVertexToSelectedZone(selectedZoneIndex)}
                    className="btn btn-sm btn-primary text-xs py-1 px-2 flex items-center gap-1"
                    title="Thêm 1 góc (đỉnh) mới vào vùng đang chọn để tạo ngũ giác, lục giác, v.v."
                  >
                    <Plus size={12} /> Thêm góc
                  </button>

                  {zones[selectedZoneIndex].points.length > 3 && (
                    <button
                      type="button"
                      onClick={() => handleDeleteVertexFromSelectedZone(selectedZoneIndex)}
                      className="btn btn-sm btn-danger text-xs py-1 px-2"
                      title="Bớt 1 góc khỏi vùng"
                    >
                      Bớt góc
                    </button>
                  )}
                </div>
              )}

              {/* Trajectory Trail toggle */}
              <button
                type="button"
                onClick={() => setShowTrajectories(!showTrajectories)}
                className={`btn btn-sm flex items-center gap-1.5 ${showTrajectories ? 'btn-primary' : 'btn-secondary text-slate-400'
                  }`}
                title="Bật/Tắt đường vệt hành trình di chuyển của khách hàng"
              >
                <Footprints size={14} />
                <span>{showTrajectories ? 'Vệt Hành Trình: BẬT' : 'Vệt Hành Trình: TẮT'}</span>
              </button>
            </div>

            {/* Quick Template Presets */}
            <div className="flex items-center gap-2">
              <span className="text-xs text-[var(--color-secondary)] uppercase font-mono mr-1 flex items-center gap-1">
                <Sparkles size={12} className="text-amber-400" /> Vùng mẫu:
              </span>
              {ZONE_PRESETS.map((preset) => (
                <button
                  key={preset.name}
                  type="button"
                  onClick={() => handleApplyPreset(preset)}
                  className="btn btn-secondary btn-sm text-xs py-1 px-2.5 hover:border-cyan-400/50"
                  title={`Thêm mẫu ${preset.name}`}
                >
                  + {preset.name}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Right Column: Zone Occupancy HUD & Real-Time Status Cards (4 cols) */}
        <div className="lg:col-span-4 flex flex-col gap-4">
          {/* Card: Danh sách Khu vực & Hồ sơ Người trong ngày */}
          <div className="card-panel p-4 flex flex-col gap-3">
            {/* Header Tab Switcher */}
            <div className="flex items-center justify-between border-b border-[var(--color-border)] pb-2.5">
              <div className="flex items-center gap-1.5 p-1 rounded-lg bg-[var(--color-neutral)] border border-[var(--color-border)]">
                <button
                  type="button"
                  onClick={() => setSidebarTab('ZONES')}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-semibold transition-all ${sidebarTab === 'ZONES'
                    ? 'bg-cyan-500 text-black shadow-md'
                    : 'text-slate-400 hover:text-white'
                    }`}
                >
                  <Layers size={13} />
                  Khu Vực ({zones.length})
                </button>
                <button
                  type="button"
                  onClick={() => setSidebarTab('PERSONS')}
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-semibold transition-all ${sidebarTab === 'PERSONS'
                    ? 'bg-cyan-500 text-black shadow-md'
                    : 'text-slate-400 hover:text-white'
                    }`}
                >
                  <Users size={13} />
                  Hồ Sơ Người ({personProfiles.length})
                </button>
              </div>

              <span className="text-[11px] font-mono text-[var(--color-secondary)]">
                {sidebarTab === 'ZONES'
                  ? `${occupiedZonesCount} Có người`
                  : `${aiTrackingData?.count || 0} Hiện diện`}
              </span>
            </div>

            {/* View 1: Zone Cards List */}
            {sidebarTab === 'ZONES' && (
              <div className="flex flex-col gap-2.5 max-h-[360px] overflow-y-auto pr-1">
                {zoneOccupancyStates.length === 0 ? (
                  <div className="text-center py-8 text-slate-500 text-xs">
                    Chưa có khu vực nào. Hãy nhấn <strong>Vẽ đa giác</strong> hoặc chọn <strong>Vùng mẫu</strong> để bắt đầu.
                  </div>
                ) : (
                  zoneOccupancyStates.map((os, idx) => {
                    const { zone, status, occupied_count, occupant_ids, dwell_time_sec } = os;
                    const isSelected = selectedZoneIndex === idx;
                    const isOccupied = status === 'OCCUPIED';

                    return (
                      <div
                        key={zone.id || idx}
                        onClick={() => {
                          setSelectedZoneIndex(idx);
                          setToolMode('EDIT_VERTEX');
                        }}
                        className={`p-3 rounded-xl border transition-all cursor-pointer ${isSelected
                          ? 'border-cyan-500 bg-cyan-950/20'
                          : isOccupied
                            ? 'border-rose-500/50 bg-rose-950/15'
                            : 'border-[var(--color-border)] bg-[var(--color-neutral)] hover:border-slate-600'
                          }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          {/* Zone Name Input / Display */}
                          <div className="flex items-center gap-2 flex-1 min-w-0">
                            <span
                              className="w-3 h-3 rounded-full shrink-0"
                              style={{ backgroundColor: isOccupied ? '#ef4444' : zone.color || '#10b981' }}
                            />
                            <input
                              type="text"
                              value={zone.name}
                              onChange={(e) => handleUpdateZoneName(idx, e.target.value)}
                              onClick={(e) => e.stopPropagation()}
                              className="bg-transparent text-xs font-semibold text-[var(--color-primary)] outline-none border-b border-transparent focus:border-cyan-400 truncate w-full"
                            />
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {/* Corner count badge */}
                            <span className="text-[9px] font-mono text-cyan-400 bg-cyan-500/10 px-1.5 py-0.5 rounded border border-cyan-500/20">
                              {zone.points.length} góc ({zone.points.length === 4 ? 'Chữ nhật' : zone.points.length === 5 ? 'Ngũ giác' : zone.points.length === 6 ? 'Lục giác' : `${zone.points.length} cạnh`})
                            </span>

                            {/* Occupancy Status Badge */}
                            <span
                              className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full shrink-0 flex items-center gap-1 ${isOccupied
                                ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                                : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                                }`}
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${isOccupied ? 'bg-rose-400 animate-ping' : 'bg-emerald-400'
                                  }`}
                              />
                              {isOccupied ? `CÓ NGƯỜI (${occupied_count})` : 'ĐANG TRỐNG'}
                            </span>
                          </div>
                        </div>

                        {/* Quick actions for selected zone: Add corner button */}
                        {isSelected && (
                          <div className="flex items-center justify-between bg-black/30 px-2 py-1.5 rounded-lg border border-cyan-500/20 mt-2 text-xs">
                            <span className="text-[10px] text-slate-400">Hình dạng vùng:</span>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleAddVertexToSelectedZone(idx);
                                }}
                                className="px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-300 hover:bg-cyan-500/30 text-[10px] font-semibold border border-cyan-500/30 flex items-center gap-1"
                                title="Thêm 1 góc (đỉnh) vào vùng này"
                              >
                                <Plus size={10} /> Thêm góc
                              </button>
                              {zone.points.length > 3 && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleDeleteVertexFromSelectedZone(idx);
                                  }}
                                  className="px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 hover:bg-rose-500/30 text-[10px] font-semibold border border-rose-500/30"
                                  title="Bớt 1 góc"
                                >
                                  Bớt góc
                                </button>
                              )}
                            </div>
                          </div>
                        )}

                        {/* Details row: Occupants & Dwell time */}
                        <div className="flex items-center justify-between text-[11px] text-[var(--color-secondary)] font-mono mt-2 pt-2 border-t border-[var(--color-border)]/60">
                          <div>
                            {isOccupied ? (
                              <span className="text-rose-300">
                                Người: {occupant_ids.join(', ')}
                              </span>
                            ) : (
                              <span className="text-slate-500">Không có người</span>
                            )}
                          </div>

                          {isOccupied && dwell_time_sec > 0 && (
                            <div className="text-amber-300">
                              Thời gian: {dwell_time_sec}s
                            </div>
                          )}

                          <div className="flex items-center gap-1">
                            {/* Color picker */}
                            <input
                              type="color"
                              value={zone.color || '#00f0ff'}
                              onChange={(e) => handleUpdateZoneColor(idx, e.target.value)}
                              onClick={(e) => e.stopPropagation()}
                              className="w-4 h-4 rounded cursor-pointer bg-transparent border-0"
                              title="Đổi màu vùng"
                            />

                            {/* Delete Zone */}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteZone(idx);
                              }}
                              className="p-1 text-slate-500 hover:text-rose-400 transition-colors"
                              title="Xóa vùng"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}

            {/* View 2: Person Dossier Cards List */}
            {sidebarTab === 'PERSONS' && (
              <div className="flex flex-col gap-2.5 max-h-[360px] overflow-y-auto pr-1">
                {personProfiles.length === 0 ? (
                  <div className="text-center py-8 text-slate-500 text-xs">
                    Chưa có hồ sơ người nào được ghi nhận hôm nay.
                    <br />
                    <button
                      type="button"
                      onClick={() => setIsSimulating(true)}
                      className="mt-2 text-cyan-400 underline font-mono text-[11px]"
                    >
                      Nhấn vào đây để Test Nhận Diện Người & ReID!
                    </button>
                  </div>
                ) : (
                  personProfiles.map((p) => (
                    <div
                      key={p.person_id}
                      onClick={() => handleOpenPersonDossier(p.person_id)}
                      className="p-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-neutral)] hover:border-cyan-500/50 cursor-pointer transition-all flex items-center justify-between gap-3 group"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className="w-10 h-10 rounded-lg overflow-hidden bg-black/40 border flex items-center justify-center shrink-0"
                          style={{ borderColor: p.dominant_color || '#38bdf8' }}
                        >
                          {p.avatar_url ? (
                            <img src={p.avatar_url} alt={p.name} className="w-full h-full object-cover" />
                          ) : (
                            <User size={18} style={{ color: p.dominant_color || '#38bdf8' }} />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-bold text-[var(--color-primary)] truncate group-hover:text-cyan-400 transition-colors">
                              {p.name}
                            </span>
                            {p.is_locked && <Lock size={10} className="text-amber-400 shrink-0" />}
                          </div>
                          <div className="text-[10px] font-mono text-slate-400 flex items-center gap-1.5 mt-0.5">
                            <span className="text-cyan-400 font-semibold">{p.person_id}</span>
                            <span>•</span>
                            <span className="truncate">{p.current_zone || 'Khu vực camera'}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-col items-end gap-1 shrink-0">
                        <span
                          className={`text-[9px] font-mono font-bold px-2 py-0.5 rounded-full ${p.is_present
                            ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                            : 'bg-slate-700/50 text-slate-400'
                            }`}
                        >
                          {p.is_present ? 'HIỆN DIỆN' : 'ĐÃ RỜI'}
                        </span>
                        <span className="text-[10px] font-mono text-amber-300">
                          {Math.floor((p.total_dwell_seconds || 0) / 60)}p {(p.total_dwell_seconds || 0) % 60}s
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>

          {/* Card: Nhật Ký Sự Kiện Real-Time (Real-Time Audit Log) */}
          <div className="card-panel p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between border-b border-[var(--color-border)] pb-2.5">
              <div className="flex items-center gap-2">
                <Radio size={16} className="text-amber-400 animate-pulse" />
                <h3 className="font-bold text-sm text-[var(--color-primary)]">
                  NHẬT KÝ SỰ KIỆN KHU VỰC
                </h3>
              </div>
              <span className="text-[10px] font-mono text-cyan-400 bg-cyan-500/10 px-2 py-0.5 rounded">
                TRỰC TIẾP
              </span>
            </div>

            <div className="flex flex-col gap-2 max-h-[200px] overflow-y-auto font-mono text-xs pr-1">
              {eventLogs.length === 0 ? (
                <div className="text-center py-6 text-slate-500 text-xs">
                  Đang giám sát luồng AI... Chưa có sự kiện mới.
                </div>
              ) : (
                eventLogs.map((log) => (
                  <div
                    key={log.id}
                    className="p-2 rounded-lg bg-[var(--color-neutral)] border border-[var(--color-border)] flex items-start gap-2 text-[11px]"
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full mt-1 shrink-0 ${log.event_type === 'ENTRY' ? 'bg-rose-400 animate-pulse' : 'bg-emerald-400'
                        }`}
                    />
                    <div className="flex-1">
                      <div className="flex items-center justify-between text-slate-400 text-[10px]">
                        <span>{log.timestamp}</span>
                        <span className={log.event_type === 'ENTRY' ? 'text-rose-300 font-bold' : 'text-emerald-300'}>
                          {log.event_type}
                        </span>
                      </div>
                      <div className="text-[var(--color-primary)] mt-0.5 font-sans text-xs">
                        {log.message}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Person Detail & Identity Dossier Modal */}
      <PersonDetailModal
        isOpen={isPersonModalOpen}
        person={selectedPersonForModal}
        onClose={() => setIsPersonModalOpen(false)}
        onPersonUpdated={(updated) => {
          setSelectedPersonForModal(updated);
          setPersonProfiles((prev) =>
            prev.map((p) => (p.person_id === updated.person_id ? updated : p))
          );
        }}
      />
    </div>
  );
}
