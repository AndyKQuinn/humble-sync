/**
 * Humble's item pages embed the file list and signed download links in their page data
 * (Next.js "flight" chunks). Reading them is read-only. Signed links expire, so they are fetched at
 * download time and never stored.
 */

export interface ContentFile {
  /** The file's real name, e.g. hammerwatch_ost_mp3_1409965139.zip */
  filename: string;
  /** Humble's label for the file: ZIP, PDF, EPUB, ... */
  label: string;
  size: number;
  md5: string;
  /** Present only when the page carried a signed link for it. Expires. */
  url?: string;
}

/** Joins the page's embedded data chunks back into one string. */
export function flightText(html: string): string {
  const out: string[] = [];
  for (const m of html.matchAll(/self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g)) {
    try {
      out.push(JSON.parse(m[1]) as string);
    } catch {
      // skip a chunk we cannot decode
    }
  }
  return out.join("");
}

/** Returns the balanced {...} or [...] that starts at index i, or null. */
function balanced(s: string, i: number): string | null {
  const open = s[i];
  const close = open === "{" ? "}" : "]";
  let depth = 0;
  let inStr = false;
  for (let k = i; k < s.length; k++) {
    const c = s[k];
    if (inStr) {
      if (c === "\\") k++;
      else if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') inStr = true;
    else if (c === open) depth++;
    else if (c === close && --depth === 0) return s.slice(i, k + 1);
  }
  return null;
}

function jsonAfter(text: string, marker: string, from = 0): { value: any; end: number } | null {
  const at = text.indexOf(marker, from);
  if (at === -1) return null;
  const start = at + marker.length;
  const raw = balanced(text, start);
  if (!raw) return null;
  try {
    return { value: JSON.parse(raw), end: start + raw.length };
  } catch {
    return null;
  }
}

/** Reads the file list (and signed links, when present) from an item page's HTML. */
export function parseContentPage(html: string): ContentFile[] {
  const text = flightText(html);
  const signedRoot = (() => {
    const at = text.indexOf('"signedUrls":{"subproductMachineName"');
    if (at === -1) return null;
    return jsonAfter(text, '"signedUrls":', at)?.value ?? null;
  })();

  const files = new Map<string, ContentFile>();
  let from = 0;
  for (;;) {
    const at = text.indexOf('"downloads":', from);
    if (at === -1) break;
    from = at + 1; // some occurrences are null or a reference; skip those
    if (text[at + '"downloads":'.length] !== "[") continue;
    const found = jsonAfter(text, '"downloads":', at);
    if (!found || !Array.isArray(found.value)) continue;
    for (const dl of found.value) {
      const key = typeof dl?.key === "string" ? dl.key : "";
      for (const f of Array.isArray(dl?.downloadStruct) ? dl.downloadStruct : []) {
        const filename = typeof f?.url?.web === "string" ? f.url.web : "";
        if (!filename || files.has(filename)) continue;
        let url: string | undefined;
        for (const sub of Object.values<any>(signedRoot?.signedUrls ?? {})) {
          const candidate = sub?.[key]?.[filename];
          if (typeof candidate === "string") url = candidate;
        }
        files.set(filename, {
          filename, label: typeof f?.name === "string" ? f.name : "", size: Number(f?.fileSize) || 0,
          md5: typeof f?.md5 === "string" ? f.md5 : "", url,
        });
      }
    }
  }
  return [...files.values()];
}

/** Downloads one item page with the saved login cookies and returns its files. Throws on a bad session or page. */
export async function fetchContentFiles(entryId: string, cookie: string): Promise<ContentFile[]> {
  const res = await fetch("https://www.humblebundle.com/home/library/content/" + encodeURIComponent(entryId), {
    headers: { cookie, accept: "text/html" },
    redirect: "manual",
  });
  if (res.status >= 300 && res.status < 400) throw new Error("Humble did not accept the saved login. Click Connect Humble and log in again.");
  if (!res.ok) throw new Error("Humble returned HTTP " + res.status + " for an item page");
  return parseContentPage(await res.text());
}
