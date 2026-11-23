import { z } from "zod";

export const inquiryTypes = ["Just saying hi", "Order help", "Custom commission", "Collaboration", "Business inquiry"] as const;

export const contactSchema = z.object({
  name: z.string().trim().min(1, "Please tell me your name").max(80),
  email: z.string().trim().email("That email doesn't look quite right").max(160),
  inquiry: z.enum(inquiryTypes, { message: "Pick what this is about" }),
  message: z.string().trim().min(10, "A few more words, please (10+ characters)").max(4000),
  // spam traps
  website: z.string().max(0).optional().or(z.literal("")),
  startedAt: z.number(),
});

export const newsletterSchema = z.object({
  email: z.string().trim().email("That email doesn't look quite right").max(160),
  consent: z.literal(true, { message: "Please tick the box so I know it's okay to email you" }),
  source: z.string().max(40).optional(),
  website: z.string().max(0).optional().or(z.literal("")),
});
