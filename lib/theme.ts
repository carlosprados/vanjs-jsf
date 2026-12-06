export interface JsfTheme {
  // Structure
  container?: string;
  label?: string;
  description?: string;
  error?: string;

  // Inputs
  input?: string;
  textarea?: string;
  select?: string;
  option?: string;

  // Range
  rangeOutput?: string;

  // Radio
  radioGroup?: string;
  radioLabel?: string;
  radioInput?: string;

  // Checkbox, switch and multi-select checkbox group
  checkboxLabel?: string;
  checkboxInput?: string;
  checkboxGroup?: string;

  // Fieldset
  fieldset?: string;
  legend?: string;

  // Array (repeatable list of scalar items or of objects)
  arrayItems?: string;
  arrayRow?: string;
  arrayGroupItem?: string;
  arrayAddButton?: string;
  arrayRemoveButton?: string;

  // File upload
  dropZone?: string;
  dropZoneActive?: string;
  dropZoneText?: string;
  fileInfoBar?: string;
  fileName?: string;
  fileSize?: string;
  fileClearButton?: string;
  fileReading?: string;

  // Required
  requiredIndicator?: string;
}

/** Maps field names (or dotted paths) to extra CSS classes for their container div */
export type JsfLayout = Record<string, string>;

/** User-facing strings the library renders itself. `{accept}` and `{max}` are replaced. */
export interface JsfTexts {
  add: string;
  remove: string;
  selectPlaceholder: string;
  dropFile: string;
  dropFileAccept: string;
  clearFile: string;
  readingFile: string;
  fileTooLarge: string;
  fileReadError: string;
  optionsLoading: string;
  optionsError: string;
  invalidJson: string;
  validationFailed: string;
}

export const defaultTexts: JsfTexts = {
  add: "+ Add",
  remove: "✕",
  selectPlaceholder: "",
  dropFile: "Drop a file here or click to browse",
  dropFileAccept: "Drop a file here or click to browse ({accept})",
  clearFile: "Clear",
  readingFile: "Reading file...",
  fileTooLarge: "File exceeds maximum size of {max} MB",
  fileReadError: "Error reading file",
  optionsLoading: "Loading...",
  optionsError: "Could not load the options",
  invalidJson: "Invalid JSON: {message}",
  validationFailed: "Could not check this value",
};

/** Resolve a class: field class > theme class > empty string */
export const resolve = (fieldClass: unknown, themeClass: string | undefined): string =>
  (typeof fieldClass === "string" && fieldClass) || themeClass || "";
