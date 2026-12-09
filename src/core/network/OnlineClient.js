import config from "../../data/online-config.json" with { type: "json" };
import { cleanAvatarId, DEFAULT_AVATAR_ID, PROTOCOL_VERSION } from "./protocol.js";
import { cleanGameModeId, DEFAULT_GAME_MODE_ID } from "../../modules/game-modes/registry.js";
import {
  probeOnlineAvailability,
  resolveOnlineEndpoints,
} from "./endpoint.js";

export class OnlineClient extends EventTarget {
  constructor(
    name,
    region,
    avatar = DEFAULT_AVATAR_ID,
    token = null,
    gameMode = DEFAULT_GAME_MODE_ID,
    { sessionToken = null, freshSpawn = false } = {},
  ) {
    super();
    this.name = name;
    this.region = region;
    this.avatar = cleanAvatarId(avatar);
    this.token = typeof token === "string" && token ? token : undefined;
    this.sessionToken =
      typeof sessionToken === "string" && sessionToken
        ? sessionToken
        : undefined;
    this.freshSpawn = Boolean(freshSpawn);
    this.hasJoined = false;
    this.gameMode = cleanGameModeId(gameMode, region);
    this.status = "idle";
    this.stopped = false;
    this.attempt = 0;
  }
  emit(type, detail) {
    this.dispatchEvent(new CustomEvent(type, { detail }));
  }
  setStatus(value) {
    this.status = value;
    this.emit("status", value);
  }
  send(message) {
    if (this.socket?.readyState === WebSocket.OPEN)
      this.socket.send(JSON.stringify(message));
  }
  async connect() {
    this.stopped = false;
    this.setStatus(this.token ? "reconnecting" : "connecting");
    const { wsUrl: endpoint, healthUrl } = resolveOnlineEndpoints({
      envUrl: import.meta.env?.VITE_ONLINE_URL,
      configEndpoint: config.endpoint,
      configPath: config.path,
    });
    if (!endpoint) {
      this.stopped = true;
      this.setStatus("error");
      this.emit("error", {
        type: "error",
        code: "UNAVAILABLE",
        message: "Không kết nối được máy chủ Online.",
      });
      return;
    }
    const probe = await probeOnlineAvailability(healthUrl, {
      useCache: false,
      timeoutMs: 2500,
    });
    if (this.stopped) return;
    if (probe && probe.available === false) {
      const maxProbeRetries = probe.transient ? 3 : 1;
      if (this.attempt < maxProbeRetries) {
        this.setStatus("reconnecting");
        clearTimeout(this.retry);
        this.retry = setTimeout(
          () => this.connect(),
          Math.min(2500, 450 * 2 ** this.attempt++),
        );
        return;
      }
      this.stopped = true;
      this.setStatus("error");
      this.emit("error", {
        type: "error",
        code: "UNAVAILABLE",
        message: probe.transient
          ? "Máy chủ Online đang khởi động (chơi một mình)."
          : "Máy chủ hiện chạy bản tĩnh (chơi một mình).",
      });
      return;
    }
    let socket;
    try {
      socket = this.socket = new WebSocket(endpoint);
    } catch {
      this.stopped = true;
      this.setStatus("error");
      this.emit("error", {
        type: "error",
        code: "UNAVAILABLE",
        message: "Không kết nối được máy chủ Online.",
      });
      return;
    }
    let timeout = setTimeout(() => socket.close(), 6000);
    socket.onopen = () => {
      clearTimeout(timeout);
      if (socket !== this.socket || this.stopped) return;
      timeout = setTimeout(() => socket.close(), 6000);
      this.send({
        type: "join",
        version: PROTOCOL_VERSION,
        name: this.name,
        avatar: this.avatar,
        region: this.region,
        gameMode: this.gameMode,
        token: this.token,
        freshSpawn: Boolean(this.freshSpawn && !this.hasJoined),
        ...(this.sessionToken ? { sessionToken: this.sessionToken } : {}),
      });
    };
    socket.onmessage = (event) => {
      if (socket !== this.socket) return;
      let message;
      try {
        message = JSON.parse(event.data);
      } catch {
        return;
      }
      if (message.type === "welcome") {
        clearTimeout(timeout);
        this.id = message.id;
        this.token = message.token;
        this.hasJoined = true;
        this.freshSpawn = false;
        this.attempt = 0;
        this.setStatus("connected");
      }
      if (message.type === "error") {
        const fatalAfterJoin =
          message.code === "SESSION_REPLACED" ||
          message.code === "SESSION" ||
          message.code === "ACCOUNT";
        if (!this.hasJoined || fatalAfterJoin) {
          this.stopped = true;
          this.setStatus("error");
        }
      }
      this.emit(message.type, message);
    };
    socket.onerror = () => {};
    socket.onclose = (event) => {
      clearTimeout(timeout);
      if (socket !== this.socket || this.stopped) return;
      if (event?.code === 4009) {
        this.stopped = true;
        clearTimeout(this.retry);
        this.setStatus("error");
        this.emit("error", {
          type: "error",
          code: "SESSION_REPLACED",
          message:
            "Nhân vật này vừa đăng nhập ở trình duyệt hoặc thiết bị khác. Phiên này đã được lưu tiến trình và đăng xuất.",
        });
        return;
      }
      if (this.attempt >= 3) {
        this.stopped = true;
        this.setStatus("error");
        this.emit("error", {
          type: "error",
          code: "UNAVAILABLE",
          message: "Không kết nối được máy chủ Online.",
        });
        return;
      }
      this.setStatus("reconnecting");
      this.retry = setTimeout(
        () => this.connect(),
        Math.min(2000, 350 * 2 ** Math.min(this.attempt++, 3)),
      );
    };
  }
  disconnectForReload() {
    this.stopped = true;
    clearTimeout(this.retry);
    this.send({ type: "pause", reason: "background" });
    this.socket?.close(3001, "Reloading");
  }
  leave() {
    this.stopped = true;
    clearTimeout(this.retry);
    this.send({ type: "leave" });
    this.socket?.close(1000, "Leaving");
    this.setStatus("closed");
  }
}
