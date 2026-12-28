export const fail = (status: number, message: string, code?: string) => Response.json({ message, code }, { status });

/** Vercel sets x-real-ip itself, so visitors can't choose their own. */
export const visitorIp = (request: Request) => request.headers.get('x-real-ip') ?? 'local';

export async function readJson(request: Request): Promise<unknown> {
  const text = await request.text();
  if (text.length > 8_000) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
