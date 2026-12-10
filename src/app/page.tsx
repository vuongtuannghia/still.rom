"use client";

import {
  Check,
  ChevronDown,
  ChevronUp,
  Clock3,
  CloudRain,
  Headphones,
  Leaf,
  MapPin,
  MessageCircle,
  Moon,
  Music2,
  Pause,
  Play,
  Plus,
  Send,
  Settings2,
  Sparkles,
  Sun,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  connectToRoom,
  publishMessage,
  publishPlayer,
  registerPlayerDisconnect,
  removePlayer,
  subscribeToMessages,
  subscribeToPlayers,
} from "./services/firebase";
import {
  STUDY_SEATS,
  type MapId,
  type RoomMessage,
  type WeatherId,
  type WorldPlayer,
} from "./world-types";

const StudyWorld = dynamic(() => import("./scenes/StudyWorld"), { ssr: false });

const DEFAULT_TASKS = ["Đọc 10 trang sách", "Ôn lại ghi chú hôm qua", "Uống một cốc nước"];
const COLORS = ["#d99b69", "#78a88a", "#7f8dcc", "#d47f83", "#cbab62", "#8d72ae"];
const HAIR_COLORS = ["#3c2c28", "#6a4733", "#e7b66e", "#c56e55", "#343342"];
const ROOM_ID = "still-room-lounge";

const createPlayer = (id: string, name: string, x: number, z: number, shirt: string, seatId?: string): WorldPlayer => {
  const seat = STUDY_SEATS.find((item) => item.id === seatId);
  return {
    id,
    name,
    x: seat?.x ?? x,
    z: seat?.z ?? z,
    rotation: seat?.yaw ?? 0,
    pose: seat ? "studying" : "idle",
    shirt,
    hair: "#49332d",
    headphones: false,
    seatId,
    studyStartedAt: seat ? Date.now() : undefined,
    timerLabel: seat ? "đang học" : undefined,
  };
};

function demoPlayersForMap(map: MapId) {
  const seats = STUDY_SEATS.filter((seat) => seat.map === map);
  return [
    { id: "npc-lan", name: "Lan", shirt: "#87a9a0" },
    { id: "npc-khoa", name: "Khoa", shirt: "#d68e73" },
    { id: "npc-anh", name: "Anh", shirt: "#a18cc1" },
  ].map((npc, index) => createPlayer(npc.id, npc.name, 0, 0, npc.shirt, seats[index]?.id));
}

function formatTime(seconds: number) {
  return `${Math.floor(seconds / 60).toString().padStart(2, "0")}:${(seconds % 60).toString().padStart(2, "0")}`;
}

function isYouTubeLink(value: string) {
  const match = value.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([\w-]{11})/);
  return match?.[1] ?? null;
}

function useLocalPlayer() {
  const [player, setPlayer] = useState<WorldPlayer>(() => createPlayer("you", "Minh", 0, 7, COLORS[0]));
  const playerRef = useRef(player);

  const updatePlayer = useCallback((update: WorldPlayer | ((current: WorldPlayer) => WorldPlayer)) => {
    const next = typeof update === "function" ? update(playerRef.current) : update;
    playerRef.current = next;
    setPlayer(next);
  }, []);

  useEffect(() => {
    const id = sessionStorage.getItem("still-room-player-id") || crypto.randomUUID();
    sessionStorage.setItem("still-room-player-id", id);
    const savedName = localStorage.getItem("still-room-player-name");
    updatePlayer((current) => ({ ...current, id, name: savedName || current.name }));
  }, [updatePlayer]);

  return { player, playerRef, updatePlayer };
}

function useAmbientAudio() {
  const [enabled, setEnabled] = useState(false);
  const [windVolume, setWindVolume] = useState(0.18);
  const [rainVolume, setRainVolume] = useState(0.12);
  const graph = useRef<{ context: AudioContext; wind: GainNode; rain: GainNode } | null>(null);

  const toggle = useCallback(async () => {
    if (graph.current) {
      await graph.current.context.close();
      graph.current = null;
      setEnabled(false);
      return;
    }

    const context = new AudioContext();
    const createLayer = (frequency: number, gain: number) => {
      const buffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
      const data = buffer.getChannelData(0);
      for (let index = 0; index < data.length; index += 1) data[index] = (Math.random() * 2 - 1) * 0.22;
      const source = context.createBufferSource();
      const filter = context.createBiquadFilter();
      const volume = context.createGain();
      source.buffer = buffer;
      source.loop = true;
      filter.type = frequency < 1000 ? "lowpass" : "highpass";
      filter.frequency.value = frequency;
      volume.gain.value = gain;
      source.connect(filter).connect(volume).connect(context.destination);
      source.start();
      return volume;
    };

    graph.current = {
      context,
      wind: createLayer(620, windVolume),
      rain: createLayer(1200, rainVolume),
    };
    setEnabled(true);
  }, [rainVolume, windVolume]);

  useEffect(() => {
    if (!graph.current) return;
    graph.current.wind.gain.setTargetAtTime(windVolume, graph.current.context.currentTime, 0.12);
    graph.current.rain.gain.setTargetAtTime(rainVolume, graph.current.context.currentTime, 0.12);
  }, [rainVolume, windVolume]);

  useEffect(() => () => {
    void graph.current?.context.close();
  }, []);

  return { enabled, toggle, windVolume, rainVolume, setWindVolume, setRainVolume };
}

export default function Home() {
  const { player, playerRef, updatePlayer } = useLocalPlayer();
  const [worldMap, setWorldMap] = useState<MapId>("rooftop");
  const [weather, setWeather] = useState<WeatherId>("sunset");
  const [npcPlayers, setNpcPlayersState] = useState<WorldPlayer[]>(() => demoPlayersForMap("rooftop"));
  const [remotePlayers, setRemotePlayers] = useState<WorldPlayer[]>([]);
  const [realtimeEnabled, setRealtimeEnabled] = useState(false);
  const [connectionError, setConnectionError] = useState("");
  const [chatMessages, setChatMessages] = useState<RoomMessage[]>([]);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatDraft, setChatDraft] = useState("");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [zenMode, setZenMode] = useState(false);
  const [soundOpen, setSoundOpen] = useState(false);
  const [tasks, setTasks] = useState(DEFAULT_TASKS);
  const [tasksLoaded, setTasksLoaded] = useState(false);
  const [taskDraft, setTaskDraft] = useState("");
  const [youtubeUrl, setYoutubeUrl] = useState("");
  const [timerDuration, setTimerDuration] = useState(25);
  const [isBreak, setIsBreak] = useState(false);
  const [timeLeft, setTimeLeft] = useState(25 * 60);
  const [timerRunning, setTimerRunning] = useState(false);
  const [completedSessions, setCompletedSessions] = useState(0);
  const [messageVisible, setMessageVisible] = useState(true);
  const [showControls, setShowControls] = useState(false);
  const audio = useAmbientAudio();
  const chatEndRef = useRef<HTMLDivElement>(null);
  const npcPlayersRef = useRef(npcPlayers);
  const updateNpcPlayers = useCallback((
    update: WorldPlayer[] | ((current: WorldPlayer[]) => WorldPlayer[]),
  ) => {
    const next = typeof update === "function" ? update(npcPlayersRef.current) : update;
    npcPlayersRef.current = next;
    setNpcPlayersState(next);
  }, []);
  const movementKeys = useRef(new Set<string>());
  const walkTarget = useRef<{ x: number; z: number } | null>(null);
  const lastPublishedAt = useRef(0);
  const emojiTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const nearestSeat = useMemo(() => {
    const allPlayers = [...npcPlayers, ...remotePlayers, player];
    return STUDY_SEATS.filter((seat) => seat.map === worldMap)
      .map((seat) => ({
        seat,
        distance: Math.hypot(player.x - seat.x, player.z - seat.z),
        occupied: allPlayers.some((person) => person.id !== player.id && person.seatId === seat.id),
      }))
      .filter((entry) => entry.distance < 2.2 && !entry.occupied)
      .sort((a, b) => a.distance - b.distance)[0]?.seat ?? null;
  }, [npcPlayers, player, remotePlayers, worldMap]);

  const activePlayers = useMemo(
    () => [...npcPlayers, ...remotePlayers].filter((person) => person.id !== player.id),
    [npcPlayers, player.id, remotePlayers],
  );
  const occupiedSeatIds = useMemo(
    () => [...activePlayers, player].flatMap((person) => person.seatId ? [person.seatId] : []),
    [activePlayers, player],
  );
  const youtubeId = isYouTubeLink(youtubeUrl);
  const timeLabel = `${formatTime(timeLeft)} ${isBreak ? "nghỉ" : "học"}`;
  const roomLabel = realtimeEnabled ? `${remotePlayers.length + 1} người trong phòng` : "phòng demo · 4 người";

  useEffect(() => {
    const loading = window.setTimeout(() => {
      try {
        const savedTasks = localStorage.getItem("still-room-tasks");
        if (savedTasks) {
          const parsed: unknown = JSON.parse(savedTasks);
          if (Array.isArray(parsed) && parsed.every((task) => typeof task === "string")) {
            setTasks(parsed);
          }
        }
      } catch (error) {
        console.error("Không thể đọc danh sách việc cần làm đã lưu.", error);
      }
      setTasksLoaded(true);
    }, 0);
    return () => window.clearTimeout(loading);
  }, []);

  useEffect(() => {
    if (!tasksLoaded) return;
    localStorage.setItem("still-room-tasks", JSON.stringify(tasks));
  }, [tasks, tasksLoaded]);

  useEffect(() => {
    if (realtimeEnabled) return;
    let settleTimeout: ReturnType<typeof setTimeout> | null = null;
    const wander = setInterval(() => {
      const current = npcPlayersRef.current;
      if (current.length < 2) return;
      const seats = STUDY_SEATS.filter((seat) => seat.map === worldMap);
      const selected = current[Math.floor(Date.now() / 17000) % current.length];
      const nextSeat = seats.find((seat) => (
        seat.id !== selected.seatId
        && !current.some((other) => other.id !== selected.id && other.seatId === seat.id)
        && playerRef.current.seatId !== seat.id
      ));
      if (!nextSeat) return;
      if (settleTimeout) clearTimeout(settleTimeout);
      updateNpcPlayers((players) => players.map((npc) => npc.id === selected.id
        ? {
          ...npc,
          x: nextSeat.x,
          z: nextSeat.z,
          rotation: nextSeat.yaw,
          pose: "walking",
          seatId: undefined,
          timerLabel: undefined,
        }
        : npc));
      settleTimeout = setTimeout(() => {
        updateNpcPlayers((players) => players.map((npc) => (
          npc.id === selected.id
            ? { ...npc, pose: "studying", seatId: nextSeat.id, timerLabel: "đang học" }
            : npc
        )));
      }, 2400);
    }, 17000);
    return () => {
      clearInterval(wander);
      if (settleTimeout) clearTimeout(settleTimeout);
    };
  }, [realtimeEnabled, worldMap, playerRef, updateNpcPlayers]);

  useEffect(() => {
    if (!player.id || player.id === "you") return;
    let active = true;
    let stopPlayers: () => void = () => {};
    let stopMessages: () => void = () => {};
    let heartbeat: ReturnType<typeof setInterval> | null = null;
    void connectToRoom().then((connected) => {
      if (!active || !connected) return;
      if (connected !== player.id) {
        updatePlayer((current) => ({ ...current, id: connected }));
        return;
      }
      setRealtimeEnabled(true);
      setConnectionError("");
      updateNpcPlayers([]);
      stopPlayers = subscribeToPlayers(ROOM_ID, player.id, setRemotePlayers, (error) => setConnectionError(error.message));
      stopMessages = subscribeToMessages(ROOM_ID, setChatMessages, (error) => setConnectionError(error.message));
      void registerPlayerDisconnect(ROOM_ID, player.id).catch((error: unknown) => {
        setConnectionError(error instanceof Error ? error.message : "Không thể kết nối với phòng.");
      });
      heartbeat = setInterval(() => {
        const now = Date.now();
        if (now - lastPublishedAt.current < 700) return;
        lastPublishedAt.current = now;
        void publishPlayer(ROOM_ID, playerRef.current).catch((error: unknown) => {
          if (!active) return;
          setConnectionError(error instanceof Error ? error.message : "Không thể đồng bộ vị trí.");
        });
      }, 300);
    }).catch((error: unknown) => {
      if (!active) return;
      setRealtimeEnabled(false);
      setConnectionError(error instanceof Error ? error.message : "Không thể kết nối với phòng realtime.");
    });
    return () => {
      active = false;
      if (heartbeat) clearInterval(heartbeat);
      stopPlayers();
      stopMessages();
      void removePlayer(ROOM_ID, player.id).catch((error: unknown) => {
        console.error("Không thể dọn trạng thái người chơi.", error);
      });
    };
  }, [player.id, playerRef, updateNpcPlayers, updatePlayer]);

  useEffect(() => {
    if (!timerRunning) return;
    const ticker = setInterval(() => {
      setTimeLeft((remaining) => {
        if (remaining > 1) return remaining - 1;
        if (!isBreak) setCompletedSessions((count) => count + 1);
        setIsBreak((breakTime) => !breakTime);
        return (isBreak ? timerDuration : timerDuration === 50 ? 10 : 5) * 60;
      });
    }, 1000);
    return () => clearInterval(ticker);
  }, [isBreak, timerDuration, timerRunning]);

  useEffect(() => {
    if (player.pose !== "studying") return;
    updatePlayer((current) => ({ ...current, timerLabel: timerRunning ? timeLabel : "đang học" }));
  }, [player.pose, timeLabel, timerRunning, updatePlayer]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatMessages, chatOpen]);

  const collides = useCallback((x: number, z: number) => {
    if (Math.abs(x) > 11.6 || Math.abs(z) > 11.6) return true;
    if (worldMap === "forest" && Math.hypot(x, z + 5.8) < 3.2) return true;
    if (worldMap === "forest") {
      for (let index = 0; index < 46; index += 1) {
        const angle = index * 2.399;
        const radius = 8.5 + (index % 4) * 1.2;
        if (Math.hypot(x - Math.cos(angle) * radius, z - (Math.sin(angle) * radius - 1)) < 0.62) return true;
      }
    } else {
      const planters: [number, number][] = [[-9.5, -4], [9.5, 1], [-9, 8], [9, -8]];
      if (planters.some(([px, pz]) => Math.hypot(x - px, z - pz) < 0.72)) return true;
    }
    return STUDY_SEATS.filter((seat) => seat.map === worldMap).some((seat) => (
      Math.hypot(x - seat.x, z - (seat.z - 0.8)) < (seat.kind === "desk" ? 0.65 : 0.3)
    ));
  }, [worldMap]);

  const walkTo = useCallback((x: number, z: number) => {
    walkTarget.current = {
      x: THREEClamp(x, -11.2, 11.2),
      z: THREEClamp(z, -11.2, 11.2),
    };
    movementKeys.current.clear();
    updatePlayer((current) => ({ ...current, pose: "walking", seatId: undefined, timerLabel: undefined }));
  }, [updatePlayer]);

  const standUp = useCallback(() => {
    const current = playerRef.current;
    if (current.seatId) {
      const seat = STUDY_SEATS.find((item) => item.id === current.seatId);
      if (seat) {
        const exitZ = seat.z + 0.85;
        const exitX = seat.x + (seat.kind === "bench" ? -0.85 : 0);
        updatePlayer({ ...current, x: exitX, z: exitZ, pose: "idle", seatId: undefined, timerLabel: undefined });
      }
    } else {
      updatePlayer({ ...current, pose: "idle", timerLabel: undefined });
    }
    walkTarget.current = null;
    movementKeys.current.clear();
  }, [playerRef, updatePlayer]);

  const sitDown = useCallback(() => {
    if (!nearestSeat) return;
    walkTarget.current = null;
    movementKeys.current.clear();
    updatePlayer((current) => ({
      ...current,
      x: nearestSeat.x,
      z: nearestSeat.z,
      rotation: nearestSeat.yaw,
      pose: "studying",
      seatId: nearestSeat.id,
      studyStartedAt: Date.now(),
      timerLabel: timerRunning ? timeLabel : "đang học",
    }));
  }, [nearestSeat, timerRunning, timeLabel, updatePlayer]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLElement && ["INPUT", "TEXTAREA", "SELECT"].includes(event.target.tagName)) return;
      const key = event.key.toLowerCase();
      if (["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(key)) {
        event.preventDefault();
        if (playerRef.current.pose === "studying") standUp();
        walkTarget.current = null;
        movementKeys.current.add(key);
      }
      if (key === "e") {
        event.preventDefault();
        sitDown();
      }
      if (key === "escape" && playerRef.current.pose === "studying") standUp();
    };
    const onKeyUp = (event: KeyboardEvent) => movementKeys.current.delete(event.key.toLowerCase());
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [playerRef, sitDown, standUp]);

  useEffect(() => {
    const motion = setInterval(() => {
      const current = playerRef.current;
      const keys = movementKeys.current;
      const keyX = Number(keys.has("d") || keys.has("arrowright")) - Number(keys.has("a") || keys.has("arrowleft"));
      const keyZ = Number(keys.has("s") || keys.has("arrowdown")) - Number(keys.has("w") || keys.has("arrowup"));
      let dx = keyX;
      let dz = keyZ;

      if (!keyX && !keyZ && walkTarget.current) {
        dx = walkTarget.current.x - current.x;
        dz = walkTarget.current.z - current.z;
        if (Math.hypot(dx, dz) < 0.16) {
          walkTarget.current = null;
          updatePlayer((value) => ({ ...value, pose: "idle" }));
          return;
        }
      }
      if (!dx && !dz) return;
      const length = Math.hypot(dx, dz) || 1;
      dx /= length;
      dz /= length;
      const step = 0.12;
      const nextX = current.x + dx * step;
      const nextZ = current.z + dz * step;
      if (collides(nextX, current.z) && collides(current.x, nextZ)) {
        walkTarget.current = null;
        movementKeys.current.clear();
        updatePlayer((value) => ({ ...value, pose: "idle" }));
        return;
      }
      const x = collides(nextX, current.z) ? current.x : nextX;
      const z = collides(x, nextZ) ? current.z : nextZ;
      const remaining = walkTarget.current
        ? Math.hypot(walkTarget.current.x - x, walkTarget.current.z - z)
        : 10;
      if (remaining < 0.16) walkTarget.current = null;
      updatePlayer({
        ...current,
        x,
        z,
        rotation: Math.atan2(dx, -dz),
        pose: remaining < 0.16 && !keyX && !keyZ ? "idle" : "walking",
        seatId: undefined,
        timerLabel: undefined,
      });
    }, 34);
    return () => clearInterval(motion);
  }, [collides, playerRef, updatePlayer]);

  const chooseMap = (map: MapId) => {
    setWorldMap(map);
    setWeather("sunset");
    if (!realtimeEnabled) updateNpcPlayers(demoPlayersForMap(map));
    walkTarget.current = null;
    updatePlayer((current) => ({ ...current, x: 0, z: 7, pose: "idle", seatId: undefined }));
  };

  const updateName = (name: string) => {
    updatePlayer((current) => ({ ...current, name: name.trim() || "Minh" }));
    localStorage.setItem("still-room-player-name", name);
  };

  const sendChat = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const text = chatDraft.trim();
    if (!text) return;
    const message = { uid: player.id, name: player.name, text: text.slice(0, 140), createdAt: Date.now() };
    setChatDraft("");
    if (!realtimeEnabled) {
      setChatMessages((current) => [...current.slice(-29), { ...message, id: crypto.randomUUID() }]);
      return;
    }
    try {
      await publishMessage(ROOM_ID, message);
      setConnectionError("");
    } catch (error) {
      setConnectionError(error instanceof Error ? error.message : "Không thể gửi tin nhắn.");
    }
  };

  const addTask = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const task = taskDraft.trim();
    if (!task) return;
    setTasks((current) => [...current, task]);
    setTaskDraft("");
  };

  const sendEmoji = (emoji: string) => {
    if (emojiTimeout.current) clearTimeout(emojiTimeout.current);
    updatePlayer((current) => ({ ...current, emoji }));
    emojiTimeout.current = setTimeout(() => {
      updatePlayer((current) => ({ ...current, emoji: undefined }));
    }, 3800);
  };

  const selectTimer = (minutes: number) => {
    setTimerDuration(minutes);
    setIsBreak(false);
    setTimeLeft(minutes * 60);
    setTimerRunning(false);
  };

  const closeRoomSettings = () => {
    setSettingsOpen(false);
    setMessageVisible(true);
  };

  return (
    <main className={`study-app ${zenMode ? "study-app--zen" : ""}`}>
      <div className="world-canvas">
        <StudyWorld
          map={worldMap}
          weather={weather}
          players={activePlayers}
          me={player}
          occupiedSeatIds={occupiedSeatIds}
          onWalkTo={walkTo}
          showLabels={!zenMode}
        />
      </div>

      {!zenMode && (
        <>
          <header className="topbar">
            <Link className="brand" href="/" aria-label="still room trang chủ">
              <span className="brand-mark"><span /></span>
              <span>still<span className="brand-dot">.</span>room</span>
            </Link>
            <div className="topbar-center">
              <span className="room-pill"><span className={`online-dot ${realtimeEnabled ? "online-dot--live" : ""}`} />{roomLabel}</span>
              <span className="room-code"><MapPin size={13} /> {worldMap === "rooftop" ? "Tầng thượng · 08" : "Rừng thông · 03"}</span>
            </div>
            <div className="topbar-actions">
              <button className="icon-button" aria-label="Cài đặt nhân vật" onClick={() => setSettingsOpen(true)}><Settings2 size={17} /></button>
              <button className="zen-button" onClick={() => setZenMode(true)}><Sparkles size={15} /> Zen mode</button>
            </div>
          </header>

          <section className="scene-title" aria-label="Bối cảnh hiện tại">
            <span className="eyebrow">{worldMap === "rooftop" ? "STILL ROOM · SKYLINE" : "STILL ROOM · PINE GROVE"}</span>
            <h1>{worldMap === "rooftop" ? <>Một khoảng trời<br />chỉ để tập trung.</> : <>Chậm lại một nhịp,<br />giữa rừng thông.</>}</h1>
            <p>{worldMap === "rooftop" ? "Ánh đèn thành phố ở xa. Bình yên ngay trước mắt." : "Bên hồ nhỏ, dưới tán thông. Bạn không học một mình."}</p>
            <div className="scene-caption"><span className="caption-line" /> {weather === "sunset" ? "HOÀNG HÔN · 18:42" : weather === "starlight" ? "ĐÊM SAO · 23:18" : "ĐÊM MƯA · 21:06"}</div>
          </section>

          <section className="world-switcher glass-panel" aria-label="Chọn bản đồ">
            <button className={`world-option ${worldMap === "rooftop" ? "world-option--active" : ""}`} onClick={() => chooseMap("rooftop")}>
              <span className="world-thumb world-thumb--city">⌁</span><span><strong>Skyline</strong><small>Sân thượng</small></span>
            </button>
            <button className={`world-option ${worldMap === "forest" ? "world-option--active" : ""}`} onClick={() => chooseMap("forest")}>
              <span className="world-thumb world-thumb--forest">♧</span><span><strong>Pine forest</strong><small>Giữa rừng thông</small></span>
            </button>
          </section>

          <section className="weather-switcher glass-panel" aria-label="Thời tiết">
            <span className="panel-caption">BẦU TRỜI</span>
            <div>
              <button className={weather === "sunset" ? "weather-active" : ""} onClick={() => setWeather("sunset")} aria-label="Hoàng hôn ấm"><Sun size={16} /><span>Ấm</span></button>
              <button className={weather === "starlight" ? "weather-active" : ""} onClick={() => setWeather("starlight")} aria-label="Đêm sao"><Moon size={16} /><span>Đêm</span></button>
              <button className={weather === "rain" ? "weather-active" : ""} onClick={() => setWeather("rain")} aria-label="Đêm mưa"><CloudRain size={16} /><span>Mưa</span></button>
            </div>
          </section>

          {messageVisible && (
            <div className="soft-note"><span className="note-spark">✳</span> Một chút tập trung cũng là một khởi đầu đẹp.</div>
          )}

          <section className="study-dock" aria-label="Tiện ích học tập">
            <div className="dock-card timer-card">
              <div className="dock-card-header"><span className="dock-icon timer-icon"><Clock3 size={15} /></span><span>{isBreak ? "NGHỈ NGẮN" : "PHIÊN TẬP TRUNG"}</span><button className="quiet-icon" title="Cài đặt Pomodoro" onClick={() => setTimerRunning(false)}><Settings2 size={13} /></button></div>
              <div className="timer-readout">{formatTime(timeLeft)}<small>{isBreak ? "phút nghỉ" : "phút học"}</small></div>
              <div className="timer-actions">
                <button className="timer-play" onClick={() => setTimerRunning((running) => !running)}>{timerRunning ? <Pause size={15} fill="currentColor" /> : <Play size={15} fill="currentColor" />} {timerRunning ? "Tạm dừng" : "Bắt đầu"}</button>
                <div className="duration-switch"><button className={timerDuration === 25 ? "duration-active" : ""} onClick={() => selectTimer(25)}>25/5</button><button className={timerDuration === 50 ? "duration-active" : ""} onClick={() => selectTimer(50)}>50/10</button></div>
              </div>
              <div className="session-count">{completedSessions} phiên hoàn thành hôm nay</div>
            </div>

            <div className="dock-card tasks-card">
              <div className="dock-card-header"><span className="dock-icon task-icon"><Check size={15} /></span><span>GÓC VIỆC NHỎ</span><span className="task-count">{tasks.length}</span></div>
              <div className="task-list">
                {tasks.map((task, index) => (
                  <label key={`${task}-${index}`} className="task-item">
                    <input type="checkbox" onChange={(event) => {
                      if (event.target.checked) setTasks((current) => current.filter((_, itemIndex) => itemIndex !== index));
                    }} />
                    <span className="task-check"><Check size={11} /></span><span>{task}</span>
                  </label>
                ))}
                {!tasks.length && <span className="empty-task">Mọi việc đã xong. Hít thở một chút nhé.</span>}
              </div>
              <form className="task-input-row" onSubmit={addTask}>
                <Plus size={14} /><input value={taskDraft} onChange={(event) => setTaskDraft(event.target.value)} placeholder="Thêm việc cần làm..." aria-label="Thêm việc cần làm" />
              </form>
            </div>
          </section>

          <aside className="right-tools">
            <div className="emoji-panel glass-panel" aria-label="Gửi biểu cảm">
              {["☕", "✨", "📖", "🔥"].map((emoji) => <button key={emoji} onClick={() => sendEmoji(emoji)} aria-label={`Gửi biểu cảm ${emoji}`}>{emoji}</button>)}
            </div>
            <button className="chat-fab" onClick={() => setChatOpen((open) => !open)} aria-label={chatOpen ? "Đóng trò chuyện" : "Mở trò chuyện"}>
              {chatOpen ? <X size={19} /> : <MessageCircle size={19} />}
              {!chatOpen && chatMessages.length > 0 && <span className="chat-badge">{chatMessages.length}</span>}
            </button>
          </aside>

          {chatOpen && (
            <section className="chat-panel glass-panel">
              <div className="chat-heading"><div><strong>Góc trò chuyện</strong><small>Khẽ thôi, mọi người đang tập trung</small></div><button className="quiet-icon" onClick={() => setChatOpen(false)} aria-label="Đóng trò chuyện"><X size={16} /></button></div>
              <div className="chat-messages">
                {chatMessages.length === 0 && <div className="chat-empty"><span>☕</span><p>Chưa có lời nhắn nào.<br />Gửi một lời chào nhỏ nhé.</p></div>}
                {chatMessages.map((message) => <div key={message.id} className={`chat-message ${message.name === player.name ? "chat-message--me" : ""}`}><strong>{message.name}</strong><p>{message.text}</p></div>)}
                <div ref={chatEndRef} />
              </div>
              <form className="chat-form" onSubmit={sendChat}><input value={chatDraft} onChange={(event) => setChatDraft(event.target.value)} placeholder="Viết điều gì đó nhẹ nhàng..." maxLength={140} aria-label="Tin nhắn" /><button type="submit" aria-label="Gửi tin nhắn"><Send size={15} /></button></form>
              {connectionError && <p className="connection-error">{connectionError}</p>}
            </section>
          )}

          <footer className="bottom-bar">
            <div className="movement-hint">
              <span className="key-cluster"><span className="keycap">W</span><span><span className="keycap">A</span><span className="keycap">S</span><span className="keycap">D</span></span></span>
              <span className="hint-copy">đi dạo <span>·</span> rê chuột để ngắm</span>
              <button className="hint-toggle" onClick={() => setShowControls((visible) => !visible)} aria-label="Xem thêm phím điều khiển">{showControls ? <ChevronDown size={14} /> : <ChevronUp size={14} />}</button>
              {showControls && <div className="controls-popover"><strong>Điều khiển</strong><span>WASD / phím mũi tên — di chuyển</span><span>Click mặt đất — tự đi tới</span><span>E — ngồi học tại chỗ trống</span><span>Esc — đứng dậy</span></div>}
            </div>
            <div className="nearby-action">
              {player.pose === "studying" ? (
                <button className="sit-prompt stand-prompt" onClick={standUp}><span className="action-key">↵</span><span><strong>Đứng dậy</strong><small>Tiếp tục đi dạo</small></span></button>
              ) : nearestSeat ? (
                <button className="sit-prompt" onClick={sitDown}><span className="action-key">E</span><span><strong>Ngồi xuống học</strong><small>{nearestSeat.label} · chỗ còn trống</small></span></button>
              ) : <span className="seat-nudge">Tìm một chỗ ngồi để bắt đầu ✦</span>}
            </div>
            <div className="ambient-actions">
              <button className={`ambient-button ${audio.enabled ? "ambient-button--on" : ""}`} onClick={() => setSoundOpen((open) => !open)}><Volume2 size={15} /><span>Âm thanh</span></button>
              <button className="ambient-button" onClick={() => { setMessageVisible(false); setTimeout(() => setMessageVisible(true), 500); }}><Leaf size={15} /><span>Hít thở</span></button>
            </div>
          </footer>
        </>
      )}

      {zenMode && (
        <button className="zen-exit" onClick={() => setZenMode(false)}><X size={16} /> Rời Zen mode</button>
      )}

      {soundOpen && !zenMode && (
        <section className="sound-panel glass-panel">
          <div className="chat-heading"><div><strong>Âm thanh dịu nhẹ</strong><small>Một lớp nền cho khoảng lặng</small></div><button className="quiet-icon" onClick={() => setSoundOpen(false)} aria-label="Đóng cài đặt âm thanh"><X size={16} /></button></div>
          <button className="sound-toggle" onClick={() => void audio.toggle()}>{audio.enabled ? <VolumeX size={16} /> : <Volume2 size={16} />}{audio.enabled ? "Tắt âm thanh" : "Bật gió & mưa"}</button>
          <label className="volume-row"><span>Gió nhẹ</span><input type="range" min="0" max="0.35" step="0.01" value={audio.windVolume} onChange={(event) => audio.setWindVolume(Number(event.target.value))} /></label>
          <label className="volume-row"><span>Mưa xa</span><input type="range" min="0" max="0.3" step="0.01" value={audio.rainVolume} onChange={(event) => audio.setRainVolume(Number(event.target.value))} /></label>
          <label className="youtube-field"><span><Music2 size={13} /> Nhạc lofi YouTube</span><input value={youtubeUrl} onChange={(event) => setYoutubeUrl(event.target.value)} placeholder="Dán link YouTube..." /></label>
          {youtubeId && <iframe className="lofi-player" src={`https://www.youtube-nocookie.com/embed/${youtubeId}?autoplay=0&controls=1`} title="Lofi YouTube player" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen />}
        </section>
      )}

      {settingsOpen && !zenMode && (
        <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) closeRoomSettings(); }}>
          <section className="settings-modal glass-panel">
            <div className="settings-header"><div><span className="eyebrow">GÓC NHỎ CỦA BẠN</span><h2>Chọn nhân vật</h2><p>Một người bạn nhỏ cùng ngồi vào bàn.</p></div><button className="quiet-icon" onClick={closeRoomSettings} aria-label="Đóng cài đặt"><X size={18} /></button></div>
            <label className="setting-label">Tên hiển thị<input value={player.name} maxLength={20} onChange={(event) => updateName(event.target.value)} placeholder="Tên bạn" /></label>
            <div className="setting-label">Màu áo<div className="color-row">{COLORS.map((value) => <button key={value} className={`color-dot ${player.shirt === value ? "color-dot--selected" : ""}`} style={{ backgroundColor: value }} onClick={() => updatePlayer((current) => ({ ...current, shirt: value }))} aria-label={`Chọn áo màu ${value}`} />)}</div></div>
            <div className="setting-label">Màu tóc<div className="color-row">{HAIR_COLORS.map((value) => <button key={value} className={`color-dot ${player.hair === value ? "color-dot--selected" : ""}`} style={{ backgroundColor: value }} onClick={() => updatePlayer((current) => ({ ...current, hair: value }))} aria-label={`Chọn tóc màu ${value}`} />)}</div></div>
            <button className={`headphone-choice ${player.headphones ? "headphone-choice--active" : ""}`} onClick={() => updatePlayer((current) => ({ ...current, headphones: !current.headphones }))}><Headphones size={17} /> Tai nghe nhỏ <span>{player.headphones ? "Đang đeo" : "Thử một chiếc"}</span></button>
            <div className="settings-room"><span className={`online-dot ${realtimeEnabled ? "online-dot--live" : ""}`} /><span>{realtimeEnabled ? "Đang đồng bộ realtime với Firebase" : "Chế độ demo · dữ liệu ở trên thiết bị này"}</span></div>
            {connectionError && <p className="connection-error">{connectionError}</p>}
            {!realtimeEnabled && <p className="firebase-hint">Bật phòng realtime bằng cách thêm cấu hình Firebase vào <code>.env.local</code>. Hướng dẫn nằm trong README.</p>}
            <button className="settings-done" onClick={closeRoomSettings}>Xong rồi <Check size={16} /></button>
          </section>
        </div>
      )}

      <div className="map-vignette" aria-hidden="true" />
      {connectionError && !chatOpen && !settingsOpen && <div className="connection-toast">{connectionError}</div>}
      <span className="sr-only" aria-live="polite">{player.pose === "studying" ? `Bạn đang học, ${timeLabel}` : "Bạn đang đi dạo"}</span>
    </main>
  );
}

function THREEClamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}
