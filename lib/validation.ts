import { z } from "zod";
const code = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{2,6}$/, "Use a 2–6 letter station code.");
const iso = z.string().datetime({ offset: true });
const leg = z.object({
  number: z.string().regex(/^\d{5}$/, "Enter a five-digit train number."),
  name: z.string().trim().min(2).max(80),
  from: z.string().trim().min(2).max(80),
  fromCode: code,
  to: z.string().trim().min(2).max(80),
  toCode: code,
  departureAt: iso,
  arrivalAt: iso,
});
export const journeySchema = z
  .object({
    leg1: leg,
    leg2: leg,
    transferMinutes: z.number().int().min(1).max(60),
    extraBuffer: z.number().int().min(0).max(30),
    alertsEnabled: z.boolean(),
  })
  .superRefine((v, ctx) => {
    if (v.leg1.toCode !== v.leg2.fromCode)
      ctx.addIssue({
        code: "custom",
        message:
          "The first arrival and second departure must use the same interchange station.",
        path: ["leg2"],
      });
    for (const [key, l] of [
      ["leg1", v.leg1],
      ["leg2", v.leg2],
    ] as const)
      if (Date.parse(l.arrivalAt) <= Date.parse(l.departureAt))
        ctx.addIssue({
          code: "custom",
          message:
            "Arrival must be after departure, including overnight journeys.",
          path: [key],
        });
    if (Date.parse(v.leg2.departureAt) <= Date.parse(v.leg1.arrivalAt))
      ctx.addIssue({
        code: "custom",
        message:
          "The connecting train must depart after your scheduled first arrival.",
        path: ["leg2"],
      });
    if (
      Date.parse(v.leg2.arrivalAt) > Date.now() + 7 * 86400000 ||
      Date.parse(v.leg1.departureAt) < Date.now() - 5 * 86400000 ||
      Date.parse(v.leg2.departureAt) < Date.now()
    )
      ctx.addIssue({
        code: "custom",
        message: "Choose an upcoming connection within the next seven days.",
        path: ["leg2"],
      });
    if (v.leg1.fromCode === v.leg1.toCode || v.leg2.fromCode === v.leg2.toCode)
      ctx.addIssue({
        code: "custom",
        message: "Each leg must connect different stations.",
        path: ["leg1"],
      });
  });
export const preferencesSchema = z.object({
  transferMinutes: z.number().int().min(1).max(60),
  extraBuffer: z.number().int().min(0).max(30),
  alertsEnabled: z.boolean(),
});
