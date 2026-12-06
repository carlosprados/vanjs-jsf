import van from "vanjs-core";
import type { Widget } from "../types.js";
import { template } from "../util.js";

const { button, div, input, p, small, strong } = van.tags;

const TEXT_EXTENSIONS = new Set([
  "json", "csv", "tsv", "txt", "xml", "yaml", "yml",
  "log", "md", "html", "css", "js", "ts", "sql", "env",
]);

const formatSize = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

/** Base64 of a buffer, in chunks: one char at a time is quadratic on large files. */
const toBase64 = (buf: ArrayBuffer): string => {
  const bytes = new Uint8Array(buf);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
};

/**
 * Drag & drop zone that reads the file in the browser. The content becomes the value; name,
 * size and MIME type go next to it as `<name>__fileName`, `__fileSize` and `__fileType`.
 */
export const fileWidget: Widget = (ctx) => {
  const f = ctx.field;
  const { theme, texts } = ctx;
  const accept = typeof f.accept === "string" ? f.accept : "";
  const maxSizeMB = typeof f.maxSizeMB === "number" ? f.maxSizeMB : undefined;
  const readAs = typeof f.readAs === "string" ? f.readAs : "auto";
  const locked = Boolean(f.readOnly || f.disabled);

  const fileName = van.state("");
  const fileSize = van.state("");
  const dragOver = van.state(false);
  const reading = van.state(false);

  const setMeta = (name?: string, size?: number, type?: string) => {
    ctx.setMeta("fileName", name);
    ctx.setMeta("fileSize", size === undefined ? undefined : String(size));
    ctx.setMeta("fileType", type);
  };

  const readFile = (file: File) => {
    if (maxSizeMB && file.size > maxSizeMB * 1024 * 1024) {
      ctx.setWidgetError(template(texts.fileTooLarge, { max: maxSizeMB }));
      return;
    }
    ctx.setWidgetError("");
    fileName.val = file.name;
    fileSize.val = formatSize(file.size);
    reading.val = true;

    const reader = new FileReader();
    reader.onload = () => {
      reading.val = false;
      const result = reader.result instanceof ArrayBuffer ? toBase64(reader.result) : String(reader.result ?? "");
      setMeta(file.name, file.size, file.type);
      ctx.setValue(result);
    };
    reader.onerror = () => {
      reading.val = false;
      ctx.setWidgetError(texts.fileReadError);
    };

    const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
    if (readAs === "dataURL") reader.readAsDataURL(file);
    else if (readAs === "arrayBuffer" || (readAs === "auto" && !TEXT_EXTENSIONS.has(ext))) reader.readAsArrayBuffer(file);
    else reader.readAsText(file);
  };

  const fileInput = input({
    type: "file",
    id: ctx.id,
    name: ctx.path.join("."),
    accept,
    disabled: locked,
    style: "display: none;",
    onchange: (e: Event) => {
      const files = (e.target as HTMLInputElement).files;
      if (files?.[0]) readFile(files[0]);
    },
  }) as HTMLInputElement;

  const clear = (e: Event) => {
    e.stopPropagation();
    fileName.val = "";
    fileSize.val = "";
    reading.val = false;
    fileInput.value = "";
    ctx.setWidgetError("");
    setMeta();
    ctx.setValue(undefined);
  };

  const dzBase = theme.dropZone || "jsf-dropzone";
  const dzActive = theme.dropZoneActive || "jsf-dropzone-active";
  const browse = () => { if (!locked) fileInput.click(); };

  const dropZone = div(
    {
      class: () => (dragOver.val ? `${dzBase} ${dzActive}` : dzBase),
      role: "button",
      tabindex: locked ? "-1" : "0",
      "aria-labelledby": `${ctx.id}-label`,
      "aria-describedby": ctx.attrs()["aria-describedby"] as string,
      ondragover: (e: DragEvent) => { e.preventDefault(); dragOver.val = !locked; },
      ondragleave: () => { dragOver.val = false; },
      ondrop: (e: DragEvent) => {
        e.preventDefault();
        dragOver.val = false;
        const files = e.dataTransfer?.files;
        if (!locked && files?.[0]) readFile(files[0]);
      },
      onclick: browse,
      onkeydown: (e: KeyboardEvent) => {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); browse(); }
      },
    },
    p(
      { class: theme.dropZoneText || "jsf-dropzone-text" },
      accept ? template(texts.dropFileAccept, { accept }) : texts.dropFile,
    ),
  );

  const infoBar = () => fileName.val
    ? div(
      { class: theme.fileInfoBar || "jsf-file-info" },
      strong({ class: theme.fileName || "" }, fileName.val),
      small({ class: theme.fileSize || "jsf-file-size" }, `(${fileSize.val})`),
      button({ type: "button", class: theme.fileClearButton || "jsf-file-clear", onclick: clear }, texts.clearFile),
    )
    : div();

  const readingIndicator = () => reading.val
    ? div({ class: theme.fileReading || "jsf-file-reading" }, texts.readingFile)
    : div();

  return [ctx.label(), ctx.description(), fileInput, dropZone, infoBar, readingIndicator, ctx.errorMessage()];
};
