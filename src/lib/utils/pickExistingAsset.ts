import type { PickedAsset } from "../components/stackoptions";

/** Map the widget's detected file type to the type sent to the host picker. */
export const toPickFileType = (
  fileType: string,
): "image" | "video" | "audio" | "file" =>
  fileType === "image" || fileType === "video" || fileType === "audio"
    ? fileType
    : "file";

/** Last path segment of a URL, without query/hash, URI-decoded. */
export const fileNameFromUrl = (url: string): string => {
  const path = String(url || "").split(/[?#]/)[0];
  const last = path.split("/").filter(Boolean).pop() || "";
  try {
    return decodeURIComponent(last);
  } catch {
    return last;
  }
};

/**
 * Apply an asset picked from the host gallery the same way a finished upload
 * is applied. Returns false (and changes nothing) when the picker was closed.
 */
export const applyPickedAsset = (
  picked: PickedAsset | null | undefined,
  handlers: {
    setCurrentValue?: (url: string) => void;
    setSelectedFileName?: (name: string) => void;
    onChange: (url: string) => void;
    onUploadComplete?: (info: {
      fileName: string;
      fileUrl: string;
      mimeType?: string;
    }) => void;
  },
): boolean => {
  if (!picked || !picked.url) return false;
  const fileUrl = picked.url;
  const fileName = picked.fileName || fileNameFromUrl(fileUrl);
  handlers.setSelectedFileName?.(fileName);
  handlers.setCurrentValue?.(fileUrl);
  handlers.onChange(fileUrl);
  handlers.onUploadComplete?.({
    fileName,
    fileUrl,
    mimeType: picked.mimeType,
  });
  return true;
};
