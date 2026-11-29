import * as THREE from "three";
import { box, mat } from "../shared/architecture/shared.js";
import { addNpcFace } from "./NpcFace.js";

export const SNACK_ITEMS = {
  yogurt: {
    id: "yogurt",
    title: "Sữa chua Huế",
    stallTitle: "Quầy Sữa Chua Cố Đô",
    signLine1: "SỮA CHUA CỐ ĐÔ",
    signLine2: "MÁT LẠNH · [E / G]",
    icon: "🥛",
    actionVerb: "Ăn & uống sữa chua",
    biteActionLabel: "Xúc thêm muỗng [Space]",
    tagline: "Sữa chua sánh mịn, nếp cẩm & trái cây mát lạnh bên sông Hương.",
    accent: "#38a9d6",
    bodyColor: "#eef8fc",
    trimColor: "#3096c2",
    canopyA: "#38a9d6",
    canopyB: "#f9fcff",
  },
  drink: {
    id: "drink",
    title: "Nước uống giải khát",
    stallTitle: "Quầy Nước Uống Sông Hương",
    signLine1: "NƯỚC UỐNG SÔNG HƯƠNG",
    signLine2: "TRÀ TẮC · NƯỚC MÍA [E / G]",
    icon: "🥤",
    actionVerb: "Uống nước giải khát",
    biteActionLabel: "Uống thêm ngụm [Space]",
    tagline: "Trà tắc mật ong, nước mía & chanh muối đá mát rượi.",
    accent: "#1ca371",
    bodyColor: "#f7fbf6",
    trimColor: "#1b8e64",
    canopyA: "#22a773",
    canopyB: "#fff8e8",
  },
  candy: {
    id: "candy",
    title: "Kẹo kéo tuổi thơ",
    stallTitle: "Xe Kẹo Kéo Sông Hương",
    signLine1: "KẸO KÉO TUỔI THƠ",
    signLine2: "MẠCH NHA ĐẬU PHỘNG [E / G]",
    icon: "🍬",
    actionVerb: "Ăn kẹo kéo",
    biteActionLabel: "Cắn thêm miếng [Space]",
    tagline: "Kẹo kéo mạch nha giòn rụm, thơm lừng đậu phộng rang & dừa.",
    accent: "#d9822b",
    bodyColor: "#fdf3de",
    trimColor: "#c86d1f",
    canopyA: "#dd7428",
    canopyB: "#fff4d6",
  },
};

function createSignTexture(spec) {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    if (typeof ctx.createLinearGradient === "function") {
      const grad = ctx.createLinearGradient(0, 0, 512, 160);
      grad.addColorStop(0, spec.trimColor);
      grad.addColorStop(1, spec.accent);
      ctx.fillStyle = grad;
    } else {
      ctx.fillStyle = spec.trimColor;
    }
    ctx.fillRect?.(0, 0, 512, 160);

    ctx.strokeStyle = "#fff5d6";
    ctx.lineWidth = 6;
    ctx.strokeRect?.(8, 8, 496, 144);

    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 34px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText?.(spec.signLine1, 256, 62);

    ctx.fillStyle = "#fff1b8";
    ctx.font = "bold 20px sans-serif";
    ctx.fillText?.(spec.signLine2, 256, 112);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createPlasticStool(x, y, z, color = "#d64545") {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const stoolMat = mat(color, 0.55);
  const seat = new THREE.Mesh(
    new THREE.CylinderGeometry(0.17, 0.16, 0.05, 12),
    stoolMat,
  );
  seat.position.y = 0.34;
  seat.castShadow = seat.receiveShadow = true;
  g.add(seat);
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    const leg = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.018, 0.34, 6),
      stoolMat,
    );
    leg.position.set(Math.cos(a) * 0.11, 0.17, Math.sin(a) * 0.11);
    leg.rotation.z = -Math.cos(a) * 0.12;
    leg.rotation.x = Math.sin(a) * 0.12;
    leg.castShadow = true;
    g.add(leg);
  }
  return g;
}

function createStallVendorNpc({ x, y, z, yaw, shirt, apron, hat = "non-la" }) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = yaw;
  g.userData.dynamicAnimated = true;
  g.userData.noLeafMerge = true;

  g.add(
    box([0.16, 0.52, 0.16], "#26323d", [-0.1, 0.26, 0]),
    box([0.16, 0.52, 0.16], "#26323d", [0.1, 0.26, 0]),
    box([0.4, 0.56, 0.24], shirt, [0, 0.81, 0]),
    box([0.34, 0.44, 0.03], apron, [0, 0.72, 0.125]),
  );

  const armL = box([0.11, 0.4, 0.11], shirt, [-0.26, 0.82, 0.04]);
  const armR = box([0.11, 0.4, 0.11], shirt, [0.26, 0.82, 0.04]);
  g.add(armL, armR);

  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.175, 10, 8),
    mat("#f3ceb0", 0.74),
  );
  head.position.set(0, 1.27, 0);
  addNpcFace(head, 0.175);
  g.add(head);

  if (hat === "non-la") {
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(0.31, 0.19, 14),
      mat("#e5cf95", 0.82),
    );
    cone.position.set(0, 1.48, 0);
    g.add(cone);
  } else {
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.5),
      mat(apron, 0.7),
    );
    cap.position.set(0, 1.31, 0);
    g.add(cap);
  }

  return { group: g, armL, armR, head };
}

export function createSnackStall({
  id,
  kind = "yogurt",
  lx,
  lz,
  baseY = 0.21,
  yaw = 0,
  localToWorld,
  phase = 0,
}) {
  const spec = SNACK_ITEMS[kind] || SNACK_ITEMS.yogurt;
  const group = new THREE.Group();
  group.name = `snack-stall-${id}`;
  group.position.set(lx, baseY, lz);
  group.rotation.y = yaw;

  // Stone-granite level vendor terrace pad (flush beneath cart & customer standing zone)
  const padMesh = box([4.8, 0.24, 3.8], "#d4cfc4", [0, -0.12, 0.7]);
  padMesh.receiveShadow = true;
  const padTrim = box([5.0, 0.06, 4.0], "#aba59a", [0, -0.16, 0.7]);
  group.add(padTrim, padMesh);

  // Main cart body
  const cart = new THREE.Group();
  cart.position.set(0, 0, -0.15);
  group.add(cart);

  const counterBody = box([2.15, 0.88, 0.96], spec.bodyColor, [0, 0.56, 0]);
  counterBody.castShadow = counterBody.receiveShadow = true;
  const lowerTrim = box([2.22, 0.14, 1.02], spec.trimColor, [0, 0.18, 0]);
  const counterTop = box([2.3, 0.08, 1.08], "#faf6ee", [0, 1.04, 0]);
  counterTop.castShadow = counterTop.receiveShadow = true;
  cart.add(lowerTrim, counterBody, counterTop);

  // Corner canopy poles & alternating striped awning roof
  for (const px of [-1.02, 1.02]) {
    for (const pz of [-0.44, 0.44]) {
      const pole = new THREE.Mesh(
        new THREE.CylinderGeometry(0.032, 0.036, 1.25, 8),
        mat("#4e3e30", 0.72),
      );
      pole.position.set(px, 1.66, pz);
      pole.castShadow = true;
      cart.add(pole);
    }
  }
  const stripeCount = 8;
  const stripeW = 2.64 / stripeCount;
  for (let i = 0; i < stripeCount; i++) {
    const sx = -1.32 + stripeW * (i + 0.5);
    const roofTile = box(
      [stripeW + 0.01, 0.08, 1.56],
      i % 2 === 0 ? spec.canopyA : spec.canopyB,
      [sx, 2.34, 0.08],
    );
    roofTile.rotation.x = 0.14;
    roofTile.castShadow = true;
    cart.add(roofTile);
  }
  const roofPeak = box([2.68, 0.1, 0.16], spec.trimColor, [0, 2.44, -0.45]);
  cart.add(roofPeak);

  // Painted Signboard on upper front header (front + back readable)
  const signTex = createSignTexture(spec);
  if (signTex) {
    const signMat = new THREE.MeshStandardMaterial({
      map: signTex,
      roughness: 0.52,
      side: THREE.DoubleSide,
    });
    const signFront = new THREE.Mesh(new THREE.PlaneGeometry(2.15, 0.56), signMat);
    signFront.position.set(0, 1.98, 0.54);
    const signFrontBack = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.5), signMat);
    signFrontBack.position.set(0, 0.62, 0.49);
    cart.add(signFront, signFrontBack);
  } else {
    cart.add(box([2.15, 0.56, 0.04], spec.trimColor, [0, 1.98, 0.52]));
  }

  // Warm hanging vendor lantern
  const lanternMat = new THREE.MeshStandardMaterial({
    color: "#fff1c2",
    emissive: "#ffb748",
    emissiveIntensity: 0.9,
    roughness: 0.3,
  });
  const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), lanternMat);
  lantern.position.set(-0.92, 2.02, 0.52);
  cart.add(lantern);

  // Kind-specific countertop props
  let bellMesh = null;
  if (kind === "candy") {
    // Bicycle-style cart wheels on sides + push handle
    for (const wx of [-1.14, 1.14]) {
      const wheel = new THREE.Mesh(
        new THREE.TorusGeometry(0.32, 0.036, 8, 18),
        mat("#2a3038", 0.72),
      );
      wheel.rotation.y = Math.PI / 2;
      wheel.position.set(wx, 0.34, 0);
      const hub = new THREE.Mesh(
        new THREE.CylinderGeometry(0.05, 0.05, 0.08, 8),
        mat("#c89b52", 0.4, 0.6),
      );
      hub.rotation.z = Math.PI / 2;
      hub.position.set(wx, 0.34, 0);
      cart.add(wheel, hub);
    }
    // Glass display showcase with coiled ivory-amber kẹo kéo & peanut jars
    const glassCase = new THREE.Mesh(
      new THREE.BoxGeometry(1.05, 0.42, 0.52),
      new THREE.MeshPhysicalMaterial({
        color: "#eaf9ff",
        transparent: true,
        opacity: 0.42,
        roughness: 0.12,
      }),
    );
    glassCase.position.set(-0.35, 1.29, 0.05);
    cart.add(glassCase);
    for (let i = 0; i < 4; i++) {
      const roll = new THREE.Mesh(
        new THREE.CylinderGeometry(0.055, 0.055, 0.32, 10),
        mat(i % 2 ? "#f6dfb1" : "#e8b566", 0.38),
      );
      roll.rotation.z = Math.PI / 2;
      roll.position.set(-0.52 + i * 0.12, 1.2, 0.05);
      cart.add(roll);
    }
    for (const jx of [0.38, 0.66]) {
      const jar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.11, 0.24, 10),
        mat("#b66f2a", 0.45),
      );
      jar.position.set(jx, 1.2, 0.04);
      const lid = new THREE.Mesh(
        new THREE.CylinderGeometry(0.115, 0.115, 0.04, 10),
        mat("#d83b32", 0.5),
      );
      lid.position.set(jx, 1.33, 0.04);
      cart.add(jar, lid);
    }
    bellMesh = new THREE.Mesh(
      new THREE.ConeGeometry(0.075, 0.12, 10),
      mat("#f5c84b", 0.28, 0.72),
    );
    bellMesh.position.set(0.92, 1.24, 0.36);
    cart.add(bellMesh);
  } else if (kind === "drink") {
    // Two chilled drink dispensers + ice bucket + stack of cups & straws
    const dispenserColors = ["#f39b26", "#e0465c"];
    dispenserColors.forEach((col, i) => {
      const dx = -0.58 + i * 0.46;
      const tank = new THREE.Mesh(
        new THREE.CylinderGeometry(0.16, 0.15, 0.42, 12),
        mat(col, 0.25),
      );
      tank.position.set(dx, 1.3, 0.04);
      const top = new THREE.Mesh(
        new THREE.CylinderGeometry(0.17, 0.17, 0.04, 12),
        mat("#ffffff", 0.4),
      );
      top.position.set(dx, 1.52, 0.04);
      cart.add(tank, top);
    });
    const iceBucket = new THREE.Mesh(
      new THREE.CylinderGeometry(0.17, 0.14, 0.24, 10),
      mat("#3ab1d8", 0.35),
    );
    iceBucket.position.set(0.32, 1.2, 0.06);
    const cupStack = new THREE.Mesh(
      new THREE.CylinderGeometry(0.07, 0.055, 0.28, 10),
      mat("#effbff", 0.3),
    );
    cupStack.position.set(0.74, 1.22, 0.1);
    const strawCup = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.05, 0.14, 8),
      mat("#f97d3c", 0.45),
    );
    strawCup.position.set(0.74, 1.15, -0.15);
    cart.add(iceBucket, cupStack, strawCup);
  } else {
    // Yogurt: chilled white showcase filled with jars of sữa chua + berry topping bowls
    const showcase = new THREE.Mesh(
      new THREE.BoxGeometry(1.16, 0.44, 0.56),
      new THREE.MeshPhysicalMaterial({
        color: "#eef9ff",
        transparent: true,
        opacity: 0.45,
        roughness: 0.12,
      }),
    );
    showcase.position.set(-0.32, 1.3, 0.04);
    cart.add(showcase);
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 4; c++) {
        const jar = new THREE.Mesh(
          new THREE.CylinderGeometry(0.06, 0.055, 0.13, 10),
          mat("#fffcf4", 0.35),
        );
        jar.position.set(-0.7 + c * 0.22, 1.15 + r * 0.16, 0.06);
        const cap = new THREE.Mesh(
          new THREE.CylinderGeometry(0.062, 0.062, 0.025, 10),
          mat(c % 2 === 0 ? "#4ab7dc" : "#c85b8e", 0.4),
        );
        cap.position.set(-0.7 + c * 0.22, 1.22 + r * 0.16, 0.06);
        cart.add(jar, cap);
      }
    }
    for (const [bx, col] of [
      [0.48, "#8c2f66"],
      [0.76, "#e8982c"],
    ]) {
      const bowl = new THREE.Mesh(
        new THREE.CylinderGeometry(0.11, 0.08, 0.11, 10),
        mat("#f7f4ec", 0.4),
      );
      bowl.position.set(bx, 1.14, 0.08);
      const topping = new THREE.Mesh(
        new THREE.SphereGeometry(0.09, 8, 6),
        mat(col, 0.35),
      );
      topping.position.set(bx, 1.19, 0.08);
      topping.scale.y = 0.45;
      cart.add(bowl, topping);
    }
  }

  // Plastic sidewalk stools next to cart
  group.add(
    createPlasticStool(-1.42, 0, 0.45, spec.trimColor),
    createPlasticStool(1.44, 0, 0.52, "#e89d32"),
  );

  // Friendly Vendor NPC standing behind the counter facing customer
  const vendorNpc = createStallVendorNpc({
    x: 0.12,
    y: 0,
    z: -0.92,
    yaw: 0,
    shirt: spec.canopyA,
    apron: "#fff8ec",
    hat: kind === "drink" ? "cap" : "non-la",
  });
  group.add(vendorNpc.group);

  const cosA = Math.cos(yaw);
  const sinA = Math.sin(yaw);
  const offsetToLocal = (ox, oz) => ({
    lx: lx + ox * cosA + oz * sinA,
    lz: lz - ox * sinA + oz * cosA,
  });

  const cartCenterLocal = offsetToLocal(0, -0.15);
  const standLocal = offsetToLocal(0.45, 1.32);
  const cartWorld = localToWorld(cartCenterLocal.lx, cartCenterLocal.lz);
  const standWorld = localToWorld(standLocal.lx, standLocal.lz);

  // Face outward 3/4 toward the promenade so front-side camera frames face, mouth, held treat, and stall behind
  const toParkDx = standWorld.x - cartWorld.x;
  const toParkDz = standWorld.z - cartWorld.z;
  const standHeading = Math.atan2(toParkDx, toParkDz) - 0.42;

  const spot = {
    id,
    kind: spec.id,
    title: spec.title,
    stallTitle: spec.stallTitle,
    icon: spec.icon,
    actionVerb: spec.actionVerb,
    biteActionLabel: spec.biteActionLabel,
    tagline: spec.tagline,
    x: cartWorld.x,
    y: baseY,
    z: cartWorld.z,
    standX: standWorld.x,
    standY: baseY,
    standZ: standWorld.z,
    heading: standHeading,
    localBounds: {
      lx,
      lz,
      padHalfW: 2.5,
      padHalfD: 2.0,
      padCenterZ: 0.7,
    },
  };

  const update = (time) => {
    const t = time + phase;
    vendorNpc.armR.rotation.x = -0.35 + Math.sin(t * 2.2) * 0.25;
    vendorNpc.armL.rotation.x = -0.15 + Math.cos(t * 1.8) * 0.12;
    vendorNpc.head.rotation.y = Math.sin(t * 1.1) * 0.16;
    if (bellMesh) {
      bellMesh.rotation.z = Math.sin(t * 5.2) * 0.14;
    }
  };

  const hitsStall = (testLx, testLz) => {
    const dx = testLx - lx;
    const dz = testLz - lz;
    const localX = dx * cosA - dz * sinA;
    const localZ = dx * sinA + dz * cosA;
    // Block cart + vendor footprint while leaving customer terrace pad rideable
    return Math.abs(localX) < 1.38 && localZ > -1.35 && localZ < 0.45;
  };

  const isPad = (testLx, testLz) => {
    const dx = testLx - lx;
    const dz = testLz - lz;
    const localX = dx * cosA - dz * sinA;
    const localZ = dx * sinA + dz * cosA;
    return Math.abs(localX) <= 2.48 && localZ >= -1.3 && localZ <= 2.7;
  };

  return { group, spot, update, hitsStall, isPad };
}
