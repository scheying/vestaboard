import type { Env } from './types';
import { handleApi } from './api';
import { runScheduled } from './scheduler';

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname.startsWith('/api/')) {
      try {
        return await handleApi(request, env);
      } catch (err) {
        console.error('unhandled API error', err);
        return new Response(JSON.stringify({ error: 'Internal error' }), {
          status: 500,
          headers: { 'Content-Type': 'application/json' },
        });
      }
    }

    // Everything else is the PWA, served straight from the assets binding.
    return env.ASSETS.fetch(request);
  },

  async scheduled(
    _controller: ScheduledController,
    env: Env,
    ctx: ExecutionContext,
  ): Promise<void> {
    ctx.waitUntil(
      runScheduled(env).catch((err) => {
        console.error('scheduled run failed', err);
      }),
    );
  },
} satisfies ExportedHandler<Env>;
