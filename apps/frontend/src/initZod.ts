import { z } from "zod";

// Must execute before any module that defines or compiles Zod schemas at import time,
// so Zod v4 skips its `new Function("")` probe under strict CSP (`script-src 'self'`).
z.config({ jitless: true });
