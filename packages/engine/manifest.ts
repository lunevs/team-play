import {z} from 'zod'
const text=z.string().trim().min(1)
const artwork=text.regex(/^[\w-]+\.(webp|svg)$/)
const integer = z.number().int().positive()
const range=z.object({min:integer,max:integer})
export const manifest = z.object({
  id:text.regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),version:text,order:integer.default(100),
  teams:integer,rounds:integer,minutes:integer,age:integer,
  scenarios:text.regex(/^[\w-]+\.json$/).nullable(),rules:text.regex(/^[\w-]+\.mjs$/),limits:z.object({teams:range,rounds:range}),
  modes:z.array(z.enum(['shared-screen'])).nonempty(),difficulty:z.enum(['easy','medium','hard']),category:text,
  cover:artwork,banner:artwork.optional(),entry:text.regex(/^[\w-]+\.html$/)
}).refine(m=>m.limits.teams.min<=m.teams && m.teams<=m.limits.teams.max &&
  m.limits.rounds.min<=m.rounds && m.rounds<=m.limits.rounds.max,'Defaults outside supported limits')
export type Manifest=z.infer<typeof manifest>
