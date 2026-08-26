import { z } from "zod";
import { SOURCE_META } from "@/lib/source-meta";
import { SOURCE_IDS } from "@/types/ioc";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const MAX_CUSTOM_RANGE_MS = 366 * 24 * 60 * 60 * 1000;

function isValidCalendarDate(s: string): boolean {
  const y = parseInt(s.slice(0, 4), 10);
  const m = parseInt(s.slice(5, 7), 10);
  const d = parseInt(s.slice(8, 10), 10);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

const dateStr = z
  .string()
  .regex(DATE_RE, "Date must be YYYY-MM-DD")
  .refine(isValidCalendarDate, "Invalid calendar date");

const customSpanCheck = (
  v: { startDate: string; endDate: string },
  ctx: z.RefinementCtx
): void => {
  if (!isValidCalendarDate(v.startDate) || !isValidCalendarDate(v.endDate)) {
    return;
  }
  if (v.startDate > v.endDate) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["endDate"],
      message: "startDate must be on or before endDate",
    });
    return;
  }
  const span =
    Date.parse(`${v.endDate}T00:00:00Z`) -
    Date.parse(`${v.startDate}T00:00:00Z`);
  if (span > MAX_CUSTOM_RANGE_MS) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["endDate"],
      message: "Custom range exceeds the maximum of 366 days",
    });
  }
};

export const dateRangeSchema = z
  .discriminatedUnion("mode", [
    z.object({
      mode: z.literal("days"),
      days: z.number().int().min(1).max(365),
    }),
    z.object({
      mode: z.literal("custom"),
      startDate: dateStr,
      endDate: dateStr,
    }),
    z.object({
      mode: z.literal("all"),
    }),
  ])
  .superRefine((v, ctx) => {
    if (v.mode === "custom") customSpanCheck(v, ctx);
  });

export const credentialsSchema = z.object({
  otxApiKey: z
    .string()
    .trim()
    .min(16)
    .max(128)
    .regex(/^[\w.-]+$/, "Invalid key format")
    .optional(),
  abuseAuthKey: z
    .string()
    .trim()
    .min(16)
    .max(128)
    .regex(/^[a-f0-9]+$/i, "Abuse.ch auth keys are hexadecimal")
    .optional(),
});

export const collectRequestSchema = z
  .object({
    sources: z.array(z.enum(SOURCE_IDS)).min(1).max(SOURCE_IDS.length),
    dateRange: dateRangeSchema,
    credentials: credentialsSchema.default({}),
  })
  .superRefine((val, ctx) => {
    for (const id of val.sources) {
      const meta = SOURCE_META[id];
      if (!meta.requiresKey || !meta.keyProvider) continue;
      const has =
        meta.keyProvider === "otx"
          ? Boolean(val.credentials.otxApiKey)
          : Boolean(val.credentials.abuseAuthKey);
      if (!has) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: [
            "credentials",
            meta.keyProvider === "otx" ? "otxApiKey" : "abuseAuthKey",
          ],
          message: `${meta.label} requires ${meta.keyLabel}`,
        });
      }
    }
  });

export const testKeySchema = z.object({
  provider: z.enum(["otx", "abuse"]),
  key: z.string().trim().min(16).max(128),
});

export interface CollectRequest {
  sources: (typeof SOURCE_IDS)[number][];
  dateRange: z.infer<typeof dateRangeSchema>;
  credentials: {
    otxApiKey?: string;
    abuseAuthKey?: string;
  };
}

export type TestKeyRequest = z.infer<typeof testKeySchema>;
