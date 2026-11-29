export const POEM_CACHE_NAME = "hue-verse-audio-v1";

function scheduleIdle(cb, timeout = 3000) {
  if (typeof requestIdleCallback === "function") {
    let cancelled = false;
    const id = requestIdleCallback(
      (deadline) => {
        if (!cancelled) cb(deadline);
      },
      { timeout },
    );
    return () => {
      cancelled = true;
      if (typeof cancelIdleCallback === "function") cancelIdleCallback(id);
    };
  }
  const timer = setTimeout(() => cb({ didTimeout: true, timeRemaining: () => 16 }), 120);
  return () => clearTimeout(timer);
}

export class PoemPreloader {
  constructor({
    getContext = () => null,
    cacheName = POEM_CACHE_NAME,
    interFileGapMs = 600,
    fetchImpl = (...args) => fetch(...args),
    getCaches = () =>
      typeof globalThis.caches !== "undefined" ? globalThis.caches : null,
  } = {}) {
    this.getContext = getContext;
    this.cacheName = cacheName;
    this.interFileGapMs = interFileGapMs;
    this.fetchImpl = fetchImpl;
    this.getCaches = getCaches;

    this.rawBuffers = new Map();
    this.decodedBuffers = new Map();
    this.inFlightFetches = new Map();
    this.inFlightDecodes = new Map();
    this.completedUrls = new Set();

    this.queue = [];
    this.scheduled = false;
    this.pumping = false;
    this.activePriorityLoads = 0;
    this.disposed = false;
    this.cancelDelayTimer = null;
    this.cancelIdleTask = null;
  }

  isSaveDataEnabled() {
    return Boolean(globalThis.navigator?.connection?.saveData);
  }

  isReady(url) {
    return (
      this.decodedBuffers.has(url) ||
      this.rawBuffers.has(url) ||
      this.completedUrls.has(url)
    );
  }

  scheduleBackground(poems = [], { delayMs = 2500 } = {}) {
    if (this.disposed || this.isSaveDataEnabled()) return false;
    const urls = [];
    for (const poem of poems) {
      const url = typeof poem === "string" ? poem : poem?.audioUrl;
      if (url && !this.isReady(url) && !this.queue.includes(url)) {
        urls.push(url);
      }
    }
    if (!urls.length) return false;
    this.queue.push(...urls);
    if (this.scheduled || this.pumping) return true;

    this.scheduled = true;
    const timer = setTimeout(() => {
      this.cancelDelayTimer = null;
      this.scheduled = false;
      this.pumpNext();
    }, Math.max(0, delayMs));
    this.cancelDelayTimer = () => clearTimeout(timer);
    return true;
  }

  pumpNext() {
    if (
      this.disposed ||
      this.pumping ||
      this.activePriorityLoads > 0 ||
      !this.queue.length
    ) {
      return;
    }
    this.cancelIdleTask?.();
    this.cancelIdleTask = scheduleIdle(async () => {
      this.cancelIdleTask = null;
      if (this.disposed || this.activePriorityLoads > 0 || !this.queue.length) {
        return;
      }
      const nextUrl = this.queue.shift();
      if (!nextUrl || this.isReady(nextUrl)) {
        this.pumpNext();
        return;
      }
      this.pumping = true;
      try {
        await this.fetchBytes(nextUrl, { priority: "low" });
        const ctx = this.getContext?.();
        if (!this.disposed && ctx?.state === "running" && this.activePriorityLoads === 0) {
          await this.loadAudioBuffer(nextUrl, { priority: "low" }).catch(() => {});
        }
      } catch {
        // Ignore background prefetch errors; active playback will retry on demand.
      } finally {
        this.pumping = false;
        if (!this.disposed && this.queue.length && this.activePriorityLoads === 0) {
          const timer = setTimeout(() => {
            this.cancelDelayTimer = null;
            this.pumpNext();
          }, this.interFileGapMs);
          this.cancelDelayTimer = () => clearTimeout(timer);
        }
      }
    }, 3500);
  }

  async readFromCache(url) {
    try {
      const cacheStorage = this.getCaches?.();
      if (!cacheStorage) return null;
      const cache = await cacheStorage.open(this.cacheName);
      const match = await cache.match(url);
      if (!match) return null;
      return await match.arrayBuffer();
    } catch {
      return null;
    }
  }

  async writeToCache(url, response) {
    try {
      const cacheStorage = this.getCaches?.();
      if (!cacheStorage || !response) return;
      const cache = await cacheStorage.open(this.cacheName);
      await cache.put(url, response);
    } catch {
      // CacheStorage quota/privacy mode failures should not break playback.
    }
  }

  async fetchBytes(url, { priority = "low" } = {}) {
    if (this.disposed) throw new Error("Preloader disposed");
    if (this.rawBuffers.has(url)) return this.rawBuffers.get(url);
    if (this.inFlightFetches.has(url)) return this.inFlightFetches.get(url);

    const job = (async () => {
      const cachedBytes = await this.readFromCache(url);
      if (cachedBytes && cachedBytes.byteLength > 0) {
        this.rawBuffers.set(url, cachedBytes);
        this.completedUrls.add(url);
        return cachedBytes;
      }

      const response = await this.fetchImpl(url, {
        cache: "force-cache",
        priority,
      });
      if (!response?.ok) {
        throw new Error("Không tải được bản thu bài thơ.");
      }
      let clonedResponse = null;
      try {
        clonedResponse = response.clone?.() || null;
      } catch {}
      const bytes = await response.arrayBuffer();
      if (clonedResponse) {
        void this.writeToCache(url, clonedResponse);
      }
      if (!this.disposed) {
        this.rawBuffers.set(url, bytes);
        this.completedUrls.add(url);
      }
      return bytes;
    })().finally(() => {
      this.inFlightFetches.delete(url);
    });

    this.inFlightFetches.set(url, job);
    return job;
  }

  async loadAudioBuffer(url, { priority = "high" } = {}) {
    if (this.disposed) throw new Error("Preloader disposed");
    if (this.decodedBuffers.has(url)) return this.decodedBuffers.get(url);
    if (this.inFlightDecodes.has(url)) return this.inFlightDecodes.get(url);

    const ctx = this.getContext?.();
    if (!ctx) throw new Error("AudioContext chưa sẵn sàng.");

    const isHigh = priority === "high";
    if (isHigh) {
      this.activePriorityLoads++;
      const qIdx = this.queue.indexOf(url);
      if (qIdx >= 0) this.queue.splice(qIdx, 1);
    }

    const decodeJob = (async () => {
      const bytes = await this.fetchBytes(url, { priority });
      if (this.disposed) throw new Error("Preloader disposed");
      const copy = typeof bytes.slice === "function" ? bytes.slice(0) : bytes;
      const audioBuffer = await ctx.decodeAudioData(copy);
      if (!this.disposed) {
        this.decodedBuffers.set(url, audioBuffer);
        this.rawBuffers.delete(url);
      }
      return audioBuffer;
    })().finally(() => {
      this.inFlightDecodes.delete(url);
      if (isHigh) {
        this.activePriorityLoads = Math.max(0, this.activePriorityLoads - 1);
        if (!this.disposed && this.activePriorityLoads === 0 && this.queue.length) {
          this.pumpNext();
        }
      }
    });

    this.inFlightDecodes.set(url, decodeJob);
    return decodeJob;
  }

  prefetch(url, { decodeIfReady = false } = {}) {
    if (this.disposed || !url) return Promise.resolve(null);
    if (this.decodedBuffers.has(url)) return Promise.resolve(this.decodedBuffers.get(url));

    const qIdx = this.queue.indexOf(url);
    if (qIdx >= 0) this.queue.splice(qIdx, 1);

    const ctx = this.getContext?.();
    if (decodeIfReady && ctx?.state === "running") {
      return this.loadAudioBuffer(url, { priority: "low" }).catch(() => null);
    }
    return this.fetchBytes(url, { priority: "low" }).catch(() => null);
  }

  dispose() {
    this.disposed = true;
    this.cancelDelayTimer?.();
    this.cancelDelayTimer = null;
    this.cancelIdleTask?.();
    this.cancelIdleTask = null;
    this.queue.length = 0;
    this.rawBuffers.clear();
    this.decodedBuffers.clear();
    this.inFlightFetches.clear();
    this.inFlightDecodes.clear();
    this.completedUrls.clear();
  }
}
