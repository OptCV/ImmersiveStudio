import { z } from "zod";

// Disable the code-generation probe before any browser schemas initialize.
z.config({ jitless: true });
