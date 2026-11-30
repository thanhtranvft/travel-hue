import * as THREE from "three";
import { box, mat } from "../shared/architecture/shared.js";

export const PEDAL_BOAT_SPECS = [
  { index: 0, dx: 10.0, yaw: -0.25, color: "#f5f7fa", label: "Thiên Nga Trắng 01" },
  { index: 1, dx: 12.6, yaw: -0.18, color: "#6ab8dc", label: "Vịt Xanh Biển 02" },
  { index: 2, dx: 15.2, yaw: -0.28, color: "#f5f7fa", label: "Thiên Nga Trắng 03" },
  { index: 3, dx: 18.0, yaw: -0.2, color: "#eb846c", label: "Vịt Hồng San Hô 04" },
  { index: 4, dx: 20.6, yaw: -0.24, color: "#5fb3d8", label: "Vịt Lam Ngọc 05" },
  { index: 5, dx: 23.2, yaw: -0.15, color: "#f5f7fa", label: "Thiên Nga Trắng 06" },
];

export function createPedalBoat(x, y, z, yaw, bodyColor = "#f5f7fa") {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = yaw;

  const hull = box([1.45, 0.42, 2.75], bodyColor, [0, 0.22, 0]);
  const seatL = box([0.46, 0.14, 0.56], "#2c3d48", [-0.3, 0.46, -0.15]);
  const seatR = box([0.46, 0.14, 0.56], "#2c3d48", [0.3, 0.46, -0.15]);
  const canopyPoleL = box([0.06, 1.1, 0.06], "#dce2e6", [-0.58, 0.9, -0.3]);
  const canopyPoleR = box([0.06, 1.1, 0.06], "#dce2e6", [0.58, 0.9, -0.3]);
  const canopy = box([1.35, 0.12, 1.55], "#f7f5ee", [0, 1.46, -0.25]);
  const neck = box([0.24, 0.85, 0.24], "#ffffff", [0, 0.72, 1.08]);
  neck.rotation.x = 0.22;
  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 8, 6),
    mat("#ffffff", 0.4),
  );
  head.position.set(0, 1.18, 1.24);
  const beak = box([0.1, 0.08, 0.18], "#eb7b28", [0, 1.14, 1.38]);

  g.add(hull, seatL, seatR, canopyPoleL, canopyPoleR, canopy, neck, head, beak);
  return g;
}
