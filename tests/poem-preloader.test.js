import test from "node:test";
import assert from "node:assert/strict";
import { PoemPreloader } from "../src/core/audio/PoemPreloader.js";
import { CafeLounge } from "../src/core/world/CafeLounge.js";
import { HUE_POEMS, pickHuePoemIndex } from "../src/data/world/hue-poems.js";

function createMemoryCaches() {
  const stores = new Map();
  return {
    async open(name) {
      if (!stores.has(name)) stores.set(name, new Map());
      const store = stores.get(name);
      return {
        async match(url) {
          const buf = store.get(url);
          if (!buf) return undefined;
          return { arrayBuffer: async () => buf.slice(0) };
        },
        async put(url, res) {
          const buf = await res.arrayBuffer();
          store.set(url, buf);
        },
      };
    },
    stores,
  };
}

test("PoemPreloader loads verse audio sequentially in background and reuses CacheStorage on repeat", async () => {
  const fetchLog = [];
  let inFlight = 0;
  let maxConcurrent = 0;
  const caches = createMemoryCaches();

  const preloader = new PoemPreloader({
    interFileGapMs: 10,
    getCaches: () => caches,
    getContext: () => ({
      state: "running",
      decodeAudioData: async (buf) => ({ duration: buf.byteLength / 1000 }),
    }),
    fetchImpl: async (url, opts) => {
      fetchLog.push({ url, priority: opts?.priority });
      inFlight++;
      maxConcurrent = Math.max(maxConcurrent, inFlight);
      await new Promise((r) => setTimeout(r, 15));
      inFlight--;
      const bytes = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]).buffer;
      return {
        ok: true,
        clone() {
          return { arrayBuffer: async () => bytes.slice(0) };
        },
        arrayBuffer: async () => bytes.slice(0),
      };
    },
  });

  const poems = [
    { audioUrl: "/verse/1.wav" },
    { audioUrl: "/verse/2.wav" },
    { audioUrl: "/verse/3.wav" },
  ];

  assert.equal(preloader.scheduleBackground(poems, { delayMs: 20 }), true);
  // Zero network requests before delayMs elapses
  assert.equal(fetchLog.length, 0);

  const deadline = Date.now() + 1200;
  while (
    (!preloader.decodedBuffers.has("/verse/3.wav") || fetchLog.length < 3) &&
    Date.now() < deadline
  ) {
    await new Promise((r) => setTimeout(r, 25));
  }
  assert.equal(fetchLog.length, 3);
  assert.equal(maxConcurrent, 1, "Background queue must fetch 1 file at a time");
  assert.ok(fetchLog.every((entry) => entry.priority === "low"));
  assert.ok(preloader.decodedBuffers.has("/verse/1.wav"));
  assert.ok(preloader.decodedBuffers.has("/verse/3.wav"));

  // Second preloader instance using the same CacheStorage serves from disk cache with 0 network fetches
  const secondFetches = [];
  const second = new PoemPreloader({
    getCaches: () => caches,
    getContext: () => ({
      state: "running",
      decodeAudioData: async (buf) => ({ duration: buf.byteLength / 1000 }),
    }),
    fetchImpl: async (url) => {
      secondFetches.push(url);
      throw new Error("Should not hit network when CacheStorage has hit");
    },
  });

  const cachedAudio = await second.loadAudioBuffer("/verse/2.wav", { priority: "high" });
  assert.ok(cachedAudio.duration > 0);
  assert.equal(secondFetches.length, 0);

  preloader.dispose();
  second.dispose();
});

test("PoemPreloader deduplicates concurrent requests and skips eager background queue under Save-Data", async () => {
  const prevNav = globalThis.navigator;
  Object.defineProperty(globalThis, "navigator", {
    configurable: true,
    value: { connection: { saveData: true } },
  });

  try {
    let networkCalls = 0;
    const preloader = new PoemPreloader({
      getCaches: () => null,
      getContext: () => ({
        state: "running",
        decodeAudioData: async () => ({ duration: 24.5 }),
      }),
      fetchImpl: async () => {
        networkCalls++;
        await new Promise((r) => setTimeout(r, 20));
        const bytes = new Uint8Array([9, 8, 7, 6]).buffer;
        return {
          ok: true,
          arrayBuffer: async () => bytes.slice(0),
        };
      },
    });

    assert.equal(preloader.scheduleBackground([{ audioUrl: "/verse/a.wav" }], { delayMs: 0 }), false);

    // Concurrent prefetch + active load share a single network fetch
    const [p1, p2] = await Promise.all([
      preloader.prefetch("/verse/a.wav", { decodeIfReady: true }),
      preloader.loadAudioBuffer("/verse/a.wav", { priority: "high" }),
    ]);
    assert.equal(networkCalls, 1);
    assert.equal(p1.duration, 24.5);
    assert.equal(p2.duration, 24.5);
    preloader.dispose();
  } finally {
    if (prevNav === undefined) delete globalThis.navigator;
    else Object.defineProperty(globalThis, "navigator", { configurable: true, value: prevNav });
  }
});

test("CafeLounge prefetches predicted poem when player approaches within 24m of a cafe", () => {
  const prefetched = [];
  const lounge = Object.create(CafeLounge.prototype);
  lounge.activeSeat = null;
  lounge.poemIndex = 0;
  lounge.ui = null;
  lounge.game = {
    elapsed: 10,
    bike: { position: { x: 20, y: 0.3, z: 0 } },
    world: {
      cafeSpots: [
        { id: "cafe-1", venueId: "cafe-bo-song", title: "Cà Phê Bờ Sông", x: 0, y: 0.3, z: 0 },
      ],
    },
    audio: {
      prefetchPoem(poem) {
        prefetched.push(poem.id);
      },
    },
  };

  lounge.update(0.016);
  const expectedIdx = pickHuePoemIndex("cafe-bo-song", 0);
  assert.deepEqual(prefetched, [HUE_POEMS[expectedIdx].id]);

  // Repeated frames near the same seat do not spam prefetchPoem
  lounge.update(0.016);
  assert.equal(prefetched.length, 1);
});
