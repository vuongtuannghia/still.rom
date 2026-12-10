export type MapId = "rooftop" | "forest";
export type WeatherId = "sunset" | "starlight" | "rain";
export type AvatarPose = "idle" | "walking" | "studying";

export type StudySeat = {
  id: string;
  map: MapId;
  x: number;
  z: number;
  yaw: number;
  label: string;
  kind: "desk" | "bench" | "picnic";
};

export const STUDY_SEATS: StudySeat[] = [
  { id: "roof-window", map: "rooftop", x: -3.1, z: 2.8, yaw: 0, label: "Bàn cạnh skyline", kind: "desk" },
  { id: "roof-rail", map: "rooftop", x: 2.8, z: 2.8, yaw: 0, label: "Bàn sát lan can", kind: "desk" },
  { id: "roof-bench", map: "rooftop", x: 7.3, z: -0.5, yaw: -Math.PI / 2, label: "Ghế băng", kind: "bench" },
  { id: "roof-lounge", map: "rooftop", x: -7.2, z: 2.8, yaw: 0, label: "Ghế đọc sách", kind: "bench" },
  { id: "roof-nook", map: "rooftop", x: -7.2, z: -0.5, yaw: 0, label: "Góc học yên tĩnh", kind: "bench" },
  { id: "forest-table", map: "forest", x: -3.3, z: 2.6, yaw: 0, label: "Bàn dưới thông", kind: "desk" },
  { id: "forest-picnic", map: "forest", x: 3.3, z: 3.4, yaw: 0, label: "Thảm picnic", kind: "picnic" },
  { id: "forest-bench", map: "forest", x: 7.2, z: -0.3, yaw: -Math.PI / 2, label: "Ghế bên hồ", kind: "bench" },
  { id: "forest-lounge", map: "forest", x: -7, z: 3.2, yaw: 0, label: "Thảm dưới tán cây", kind: "picnic" },
  { id: "forest-nook", map: "forest", x: -7, z: -0.2, yaw: 0, label: "Góc học cạnh rừng", kind: "picnic" },
];

export type WorldPlayer = {
  id: string;
  name: string;
  x: number;
  z: number;
  rotation: number;
  pose: AvatarPose;
  shirt: string;
  hair: string;
  headphones: boolean;
  emoji?: string;
  seatId?: string;
  timerLabel?: string;
  studyStartedAt?: number;
};

export type RoomMessage = {
  id: string;
  uid?: string;
  name: string;
  text: string;
  createdAt: number;
};
