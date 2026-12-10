// Path pieces for display and for naming new scripts. Paths are absolute OS paths ('/' or '\').
const cut = (p: string) => Math.max(p.lastIndexOf('/'), p.lastIndexOf('\\'));
export const folderOf = (p: string): string => p.slice(0, Math.max(cut(p), 0)) || p.slice(0, 1);
export const fileName = (p: string): string => p.slice(cut(p) + 1);
/** File name without its final extension. */
export const stemOf = (p: string): string => fileName(p).replace(/\.[^.]*$/, '') || fileName(p);
