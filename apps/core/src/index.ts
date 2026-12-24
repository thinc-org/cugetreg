import { app } from "@/app.js";

import { serve } from "@hono/node-server";

export type { AppType } from "@/app.js";

serve(
  {
    fetch: app.fetch,
    port: 3000,
  },
  (info) => {
    console.log(`Server is running on http://localhost:${info.port}`);
  },
);
