/** File types offered for download by default (task 5.1). Anything else needs a per-item override. */
export const OFFERED_FILE_TYPES = new Set(["pdf", "epub", "cbz", "cbr", "mp3", "flac", "mp4", "mkv"]);

export function isOfferedByDefault(fileType: string): boolean {
  return OFFERED_FILE_TYPES.has(fileType.toLowerCase());
}

export type FolderName = "Games" | "Audio" | "Video" | "Comics" | "Other";

/** Maps a file type to its download subfolder (task 5.3 path rule). PDF and EPUB go to Comics as the book bucket. */
export function folderFor(fileType: string): FolderName {
  switch (fileType.toLowerCase()) {
    case "mp3": case "flac": return "Audio";
    case "mp4": case "mkv": return "Video";
    case "pdf": case "epub": case "cbz": case "cbr": return "Comics";
    case "exe": case "msi": case "dmg": case "pkg": return "Games";
    default: return "Other";
  }
}
