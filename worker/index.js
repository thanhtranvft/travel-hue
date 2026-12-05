import { DurableObject } from "cloudflare:workers";
import {
  HueOnlineRoomController,
  handleWorkerRequest,
} from "./roomController.js";

export class HueOnlineRoom extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.controller = new HueOnlineRoomController({
      env,
      sql: ctx?.storage?.sql || null,
    });
  }

  async fetch(request) {
    return this.controller.fetch(request);
  }
}

export default {
  async fetch(request, env) {
    return handleWorkerRequest(request, env);
  },
};
