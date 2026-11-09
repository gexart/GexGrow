import { DurableObject } from 'cloudflare:workers';
import type { Env } from './types';

export class BusinessDO extends DurableObject {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
  }

  /**
   * Health and connectivity RPC check
   */
  async ping(): Promise<{ status: 'ok'; timestamp: string }> {
    return {
      status: 'ok',
      timestamp: new Date().toISOString(),
    };
  }
}

