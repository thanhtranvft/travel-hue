const viewCache = new Map();
const enclosureCache = new Map();
const pendingLoads = new Map();

function buildEmptyMods() {
  return {
    landmarks: [],
    BridgeView: null,
    addPhuXuanBridge: null,
    BoardwalkView: null,
    TruongTienSurroundings: null,
    createSchoolGate: null,
    YouthPlayground: null,
    UbndHuePalace: null,
    HoChiMinhMuseum: null,
    BenTrangCafe: null,
    MuseumParkingAndCaySiCafe: null,
    HueCITBuilding: null,
    HueCentralHospital: null,
    HueStation: null,
    CITParking: null,
    parkingGate: null,
    createBiaQuocHocPark: null,
    createFireflyTreePark: null,
    createFountainPark: null,
    createPhuXuanParkWalk: null,
    createNorthBankVista: null,
    createBenMeVista: null,
    QuocHocSchoolCampus: null,
    HaiBaTrungSchoolCampus: null,
    NguyenChiDieuCampus: null,
    CaoThangCampus: null,
    VincomPlazaHue: null,
    DongDaCorridor: null,
    QuangTrungCampus: null,
    BenhVienRhmHue: null,
    DongChuaCuuTheChurch: null,
    QuangTrungEastPrecinct: null,
    quangTrungCampuses: null,
  };
}

async function loadEnclosureJson(regionId) {
  if (enclosureCache.has(regionId)) return enclosureCache.get(regionId);
  let mod;
  switch (regionId) {
    case "quoc-hoc":
      mod = await import("../../data/world/enclosures/quoc-hoc.js");
      break;
    case "truong-tien":
      mod = await import("../../data/world/enclosures/truong-tien.js");
      break;
    case "nguyen-chi-dieu":
      mod = await import("../../data/world/enclosures/nguyen-chi-dieu.js");
      break;
    case "quang-trung":
      mod = await import("../../data/world/enclosures/quang-trung.js");
      break;
    case "south-bank":
      mod = await import("../../data/world/enclosures/south-bank.js");
      break;
    case "north-bank":
      mod = await import("../../data/world/enclosures/north-bank.js");
      break;
    case "imperial-city":
      mod = await import("../../data/world/enclosures/imperial-city.js");
      break;
    default:
      mod = { default: { properties: [] } };
  }
  const list = mod?.default?.properties || [];
  enclosureCache.set(regionId, list);
  return list;
}

async function loadRegionViewModules(regionId) {
  const mods = buildEmptyMods();
  if (regionId === "quoc-hoc") {
    const [
      biaLm,
      ttLm,
      biaPark,
      firefly,
      fountain,
      phuXuanWalk,
      northVista,
      benMeVista,
      phuXuanBridge,
      quocHocCampus,
      hbtCampus,
      youth,
      ubnd,
      museum,
      benTrang,
      parkingCafe,
      hueCit,
      hueHosp,
      station,
      citParking,
      schoolGates,
      boardwalk,
      bridgeView,
      ttSurroundings,
    ] = await Promise.all([
      import("./quoc-hoc/view/BiaQuocHoc.js"),
      import("./truong-tien/view/TruongTien.js"),
      import("./quoc-hoc/view/BiaQuocHocPark.js"),
      import("./quoc-hoc/view/FireflyTreePark.js"),
      import("./quoc-hoc/view/FountainPark.js"),
      import("./quoc-hoc/view/PhuXuanParkWalk.js"),
      import("./quoc-hoc/view/NorthBankVista.js"),
      import("./quoc-hoc/view/BenMeVista.js"),
      import("./quoc-hoc/view/PhuXuanBridgeView.js"),
      import("./quoc-hoc/view/QuocHocSchoolCampus.js"),
      import("./quoc-hoc/view/HaiBaTrungSchoolCampus.js"),
      import("./quoc-hoc/view/YouthPlayground.js"),
      import("./quoc-hoc/view/UbndHuePalace.js"),
      import("./quoc-hoc/view/HoChiMinhMuseum.js"),
      import("./quoc-hoc/view/BenTrangCafe.js"),
      import("./quoc-hoc/view/MuseumParkingAndCaySiCafe.js"),
      import("./quoc-hoc/view/HueCITBuilding.js"),
      import("./quoc-hoc/view/HueCentralHospital.js"),
      import("./quoc-hoc/view/HueStation.js"),
      import("./quoc-hoc/view/CITParking.js"),
      import("./quoc-hoc/view/SchoolGates.js"),
      import("./south-bank/view/BoardwalkView.js"),
      import("./truong-tien/view/BridgeView.js"),
      import("./truong-tien/view/TruongTienSurroundings.js"),
    ]);
    mods.landmarks = [biaLm.quocHoc, ttLm.truongTien];
    mods.createBiaQuocHocPark = biaPark.createBiaQuocHocPark;
    mods.createFireflyTreePark = firefly.createFireflyTreePark;
    mods.createFountainPark = fountain.createFountainPark;
    mods.createPhuXuanParkWalk = phuXuanWalk.createPhuXuanParkWalk;
    mods.createNorthBankVista = northVista.createNorthBankVista;
    mods.createBenMeVista = benMeVista.createBenMeVista;
    mods.addPhuXuanBridge = phuXuanBridge.addPhuXuanBridge;
    mods.QuocHocSchoolCampus = quocHocCampus.QuocHocSchoolCampus;
    mods.HaiBaTrungSchoolCampus = hbtCampus.HaiBaTrungSchoolCampus;
    mods.YouthPlayground = youth.YouthPlayground;
    mods.UbndHuePalace = ubnd.UbndHuePalace;
    mods.HoChiMinhMuseum = museum.HoChiMinhMuseum;
    mods.BenTrangCafe = benTrang.BenTrangCafe;
    mods.MuseumParkingAndCaySiCafe = parkingCafe.MuseumParkingAndCaySiCafe;
    mods.HueCITBuilding = hueCit.HueCITBuilding;
    mods.HueCentralHospital = hueHosp.HueCentralHospital;
    mods.HueStation = station.HueStation;
    mods.CITParking = citParking.CITParking;
    mods.parkingGate = citParking.parkingGate;
    mods.createSchoolGate = schoolGates.createSchoolGate;
    mods.BoardwalkView = boardwalk;
    mods.BridgeView = bridgeView;
    mods.TruongTienSurroundings = ttSurroundings.TruongTienSurroundings;
  } else if (regionId === "truong-tien") {
    const [
      ttLm,
      bridgeView,
      ttSurroundings,
      phuXuanBridge,
      boardwalk,
      schoolGates,
    ] = await Promise.all([
      import("./truong-tien/view/TruongTien.js"),
      import("./truong-tien/view/BridgeView.js"),
      import("./truong-tien/view/TruongTienSurroundings.js"),
      import("./quoc-hoc/view/PhuXuanBridgeView.js"),
      import("./south-bank/view/BoardwalkView.js"),
      import("./quoc-hoc/view/SchoolGates.js"),
    ]);
    mods.landmarks = [ttLm.truongTien];
    mods.BridgeView = bridgeView;
    mods.TruongTienSurroundings = ttSurroundings.TruongTienSurroundings;
    mods.addPhuXuanBridge = phuXuanBridge.addPhuXuanBridge;
    mods.BoardwalkView = boardwalk;
    mods.createSchoolGate = schoolGates.createSchoolGate;
  } else if (regionId === "nguyen-chi-dieu") {
    const [ncdCampus, ctCampus, vincom, dongDa, schoolGates] =
      await Promise.all([
        import("./nguyen-chi-dieu/view/NguyenChiDieuCampus.js"),
        import("./nguyen-chi-dieu/view/CaoThangCampus.js"),
        import("./nguyen-chi-dieu/view/VincomPlazaHue.js"),
        import("./nguyen-chi-dieu/view/DongDaCorridor.js"),
        import("./quoc-hoc/view/SchoolGates.js"),
      ]);
    mods.NguyenChiDieuCampus = ncdCampus.NguyenChiDieuCampus;
    mods.CaoThangCampus = ctCampus.CaoThangCampus;
    mods.VincomPlazaHue = vincom.VincomPlazaHue;
    mods.DongDaCorridor = dongDa;
    mods.createSchoolGate = schoolGates.createSchoolGate;
  } else if (regionId === "quang-trung") {
    const [qtCampus, rhm, church, eastPrecinct, qtCampusesJson, schoolGates] =
      await Promise.all([
        import("./quang-trung/view/QuangTrungCampus.js"),
        import("./quang-trung/view/BenhVienRhmHue.js"),
        import("./quang-trung/view/DongChuaCuuTheChurch.js"),
        import("./quang-trung/view/QuangTrungEastPrecinct.js"),
        import("./quang-trung/data/campuses.js"),
        import("./quoc-hoc/view/SchoolGates.js"),
      ]);
    mods.QuangTrungCampus = qtCampus.QuangTrungCampus;
    mods.BenhVienRhmHue = rhm.BenhVienRhmHue;
    mods.DongChuaCuuTheChurch = church.DongChuaCuuTheChurch;
    mods.QuangTrungEastPrecinct = eastPrecinct.QuangTrungEastPrecinct;
    mods.quangTrungCampuses = qtCampusesJson.default;
    mods.createSchoolGate = schoolGates.createSchoolGate;
  } else if (regionId === "south-bank") {
    const [boardwalk, bridgeView, ttSurroundings, phuXuanBridge] =
      await Promise.all([
        import("./south-bank/view/BoardwalkView.js"),
        import("./truong-tien/view/BridgeView.js"),
        import("./truong-tien/view/TruongTienSurroundings.js"),
        import("./quoc-hoc/view/PhuXuanBridgeView.js"),
      ]);
    mods.BoardwalkView = boardwalk;
    mods.BridgeView = bridgeView;
    mods.TruongTienSurroundings = ttSurroundings.TruongTienSurroundings;
    mods.addPhuXuanBridge = phuXuanBridge.addPhuXuanBridge;
  } else if (regionId === "imperial-city" || regionId === "north-bank") {
    const [kyDaiLm, ngoMonLm] = await Promise.all([
      import("./imperial-city/view/KyDai.js"),
      import("./imperial-city/view/NgoMon.js"),
    ]);
    mods.landmarks = [kyDaiLm.kyDai, ngoMonLm.ngoMon];
  }
  return mods;
}

export async function ensureAreaViewModules(regionId = "quoc-hoc") {
  if (viewCache.has(regionId) && enclosureCache.has(regionId)) {
    return viewCache.get(regionId);
  }
  if (!pendingLoads.has(regionId)) {
    pendingLoads.set(
      regionId,
      Promise.all([
        loadRegionViewModules(regionId),
        loadEnclosureJson(regionId),
      ])
        .then(([mods]) => {
          viewCache.set(regionId, mods);
          pendingLoads.delete(regionId);
          return mods;
        })
        .catch((err) => {
          pendingLoads.delete(regionId);
          throw err;
        }),
    );
  }
  return pendingLoads.get(regionId);
}

function syncNodeFallbackMods(regionId) {
  const builtinModule = globalThis.process?.getBuiltinModule?.("node:module");
  if (!builtinModule) return null;
  const req = builtinModule.createRequire(import.meta.url);
  const mods = buildEmptyMods();
  const loadSafe = (p) => {
    try {
      return req(p);
    } catch {
      return null;
    }
  };
  if (regionId === "quoc-hoc") {
    const biaLm = loadSafe("./quoc-hoc/view/BiaQuocHoc.js");
    const ttLm = loadSafe("./truong-tien/view/TruongTien.js");
    if (biaLm?.quocHoc) mods.landmarks.push(biaLm.quocHoc);
    if (ttLm?.truongTien) mods.landmarks.push(ttLm.truongTien);
    mods.createBiaQuocHocPark = loadSafe("./quoc-hoc/view/BiaQuocHocPark.js")?.createBiaQuocHocPark;
    mods.createFireflyTreePark = loadSafe("./quoc-hoc/view/FireflyTreePark.js")?.createFireflyTreePark;
    mods.createFountainPark = loadSafe("./quoc-hoc/view/FountainPark.js")?.createFountainPark;
    mods.createPhuXuanParkWalk = loadSafe("./quoc-hoc/view/PhuXuanParkWalk.js")?.createPhuXuanParkWalk;
    mods.createNorthBankVista = loadSafe("./quoc-hoc/view/NorthBankVista.js")?.createNorthBankVista;
    mods.createBenMeVista = loadSafe("./quoc-hoc/view/BenMeVista.js")?.createBenMeVista;
    mods.addPhuXuanBridge = loadSafe("./quoc-hoc/view/PhuXuanBridgeView.js")?.addPhuXuanBridge;
    mods.QuocHocSchoolCampus = loadSafe("./quoc-hoc/view/QuocHocSchoolCampus.js")?.QuocHocSchoolCampus;
    mods.HaiBaTrungSchoolCampus = loadSafe("./quoc-hoc/view/HaiBaTrungSchoolCampus.js")?.HaiBaTrungSchoolCampus;
    mods.YouthPlayground = loadSafe("./quoc-hoc/view/YouthPlayground.js")?.YouthPlayground;
    mods.UbndHuePalace = loadSafe("./quoc-hoc/view/UbndHuePalace.js")?.UbndHuePalace;
    mods.HoChiMinhMuseum = loadSafe("./quoc-hoc/view/HoChiMinhMuseum.js")?.HoChiMinhMuseum;
    mods.BenTrangCafe = loadSafe("./quoc-hoc/view/BenTrangCafe.js")?.BenTrangCafe;
    mods.MuseumParkingAndCaySiCafe = loadSafe("./quoc-hoc/view/MuseumParkingAndCaySiCafe.js")?.MuseumParkingAndCaySiCafe;
    mods.HueCITBuilding = loadSafe("./quoc-hoc/view/HueCITBuilding.js")?.HueCITBuilding;
    mods.HueCentralHospital = loadSafe("./quoc-hoc/view/HueCentralHospital.js")?.HueCentralHospital;
    mods.HueStation = loadSafe("./quoc-hoc/view/HueStation.js")?.HueStation;
    const citP = loadSafe("./quoc-hoc/view/CITParking.js");
    mods.CITParking = citP?.CITParking;
    mods.parkingGate = citP?.parkingGate;
    mods.createSchoolGate = loadSafe("./quoc-hoc/view/SchoolGates.js")?.createSchoolGate;
    mods.BoardwalkView = loadSafe("./south-bank/view/BoardwalkView.js");
    mods.BridgeView = loadSafe("./truong-tien/view/BridgeView.js");
    mods.TruongTienSurroundings = loadSafe("./truong-tien/view/TruongTienSurroundings.js")?.TruongTienSurroundings;
  } else if (regionId === "truong-tien") {
    const ttLm = loadSafe("./truong-tien/view/TruongTien.js");
    if (ttLm?.truongTien) mods.landmarks.push(ttLm.truongTien);
    mods.BridgeView = loadSafe("./truong-tien/view/BridgeView.js");
    mods.TruongTienSurroundings = loadSafe("./truong-tien/view/TruongTienSurroundings.js")?.TruongTienSurroundings;
    mods.addPhuXuanBridge = loadSafe("./quoc-hoc/view/PhuXuanBridgeView.js")?.addPhuXuanBridge;
    mods.BoardwalkView = loadSafe("./south-bank/view/BoardwalkView.js");
    mods.createSchoolGate = loadSafe("./quoc-hoc/view/SchoolGates.js")?.createSchoolGate;
  } else if (regionId === "nguyen-chi-dieu") {
    mods.NguyenChiDieuCampus = loadSafe("./nguyen-chi-dieu/view/NguyenChiDieuCampus.js")?.NguyenChiDieuCampus;
    mods.CaoThangCampus = loadSafe("./nguyen-chi-dieu/view/CaoThangCampus.js")?.CaoThangCampus;
    mods.VincomPlazaHue = loadSafe("./nguyen-chi-dieu/view/VincomPlazaHue.js")?.VincomPlazaHue;
    mods.DongDaCorridor = loadSafe("./nguyen-chi-dieu/view/DongDaCorridor.js");
    mods.createSchoolGate = loadSafe("./quoc-hoc/view/SchoolGates.js")?.createSchoolGate;
  } else if (regionId === "quang-trung") {
    mods.QuangTrungCampus = loadSafe("./quang-trung/view/QuangTrungCampus.js")?.QuangTrungCampus;
    mods.BenhVienRhmHue = loadSafe("./quang-trung/view/BenhVienRhmHue.js")?.BenhVienRhmHue;
    mods.DongChuaCuuTheChurch = loadSafe("./quang-trung/view/DongChuaCuuTheChurch.js")?.DongChuaCuuTheChurch;
    mods.QuangTrungEastPrecinct = loadSafe("./quang-trung/view/QuangTrungEastPrecinct.js")?.QuangTrungEastPrecinct;
    mods.quangTrungCampuses = loadSafe("./quang-trung/data/campuses.json");
    mods.createSchoolGate = loadSafe("./quoc-hoc/view/SchoolGates.js")?.createSchoolGate;
  } else if (regionId === "south-bank") {
    mods.BoardwalkView = loadSafe("./south-bank/view/BoardwalkView.js");
    mods.BridgeView = loadSafe("./truong-tien/view/BridgeView.js");
    mods.TruongTienSurroundings = loadSafe("./truong-tien/view/TruongTienSurroundings.js")?.TruongTienSurroundings;
    mods.addPhuXuanBridge = loadSafe("./quoc-hoc/view/PhuXuanBridgeView.js")?.addPhuXuanBridge;
  } else if (regionId === "imperial-city" || regionId === "north-bank") {
    const kyDaiLm = loadSafe("./imperial-city/view/KyDai.js");
    const ngoMonLm = loadSafe("./imperial-city/view/NgoMon.js");
    if (kyDaiLm?.kyDai) mods.landmarks.push(kyDaiLm.kyDai);
    if (ngoMonLm?.ngoMon) mods.landmarks.push(ngoMonLm.ngoMon);
  }
  viewCache.set(regionId, mods);
  return mods;
}

export function getAreaViewModules(regionId = "quoc-hoc") {
  if (viewCache.has(regionId)) return viewCache.get(regionId);
  return syncNodeFallbackMods(regionId) || buildEmptyMods();
}

export function getRegionEnclosures(regionId = "quoc-hoc") {
  if (enclosureCache.has(regionId)) return enclosureCache.get(regionId);
  const builtinFs = globalThis.process?.getBuiltinModule?.("node:fs");
  const builtinPath = globalThis.process?.getBuiltinModule?.("node:path");
  const builtinUrl = globalThis.process?.getBuiltinModule?.("node:url");
  if (builtinFs && builtinPath && builtinUrl) {
    const here = builtinPath.dirname(
      builtinUrl.fileURLToPath(import.meta.url),
    );
    const dataWorldDir = builtinPath.resolve(here, "..", "..", "data", "world");
    try {
      const slicePath = builtinPath.resolve(
        dataWorldDir,
        "enclosures",
        `${regionId}.json`,
      );
      const parsed = JSON.parse(builtinFs.readFileSync(slicePath, "utf8"));
      const list = parsed?.properties || [];
      enclosureCache.set(regionId, list);
      return list;
    } catch {
      try {
        const fullPath = builtinPath.resolve(
          dataWorldDir,
          "property-enclosures.json",
        );
        const parsed = JSON.parse(builtinFs.readFileSync(fullPath, "utf8"));
        const list = parsed?.properties || [];
        enclosureCache.set(regionId, list);
        return list;
      } catch {
        return [];
      }
    }
  }
  return [];
}
