import type { JsfTexts } from "../theme.js";
import type { JsfErrorMessages } from "../messages.js";

/** Spanish texts: `jsform({ texts: textsEs })`. */
export const textsEs: JsfTexts = {
  add: "+ Añadir",
  remove: "✕",
  selectPlaceholder: "",
  dropFile: "Arrastra un fichero aquí o haz clic para elegirlo",
  dropFileAccept: "Arrastra un fichero aquí o haz clic para elegirlo ({accept})",
  clearFile: "Quitar",
  readingFile: "Leyendo el fichero...",
  fileTooLarge: "El fichero supera el máximo de {max} MB",
  fileReadError: "No se ha podido leer el fichero",
  optionsLoading: "Cargando...",
  optionsError: "No se han podido cargar las opciones",
  invalidJson: "JSON no válido: {message}",
  validationFailed: "No se ha podido comprobar este valor",
};

const FORMATS: Record<string, string> = {
  email: "Introduce un email válido",
  uri: "Introduce una URL válida",
  url: "Introduce una URL válida",
  date: "Introduce una fecha válida",
  "date-time": "Introduce una fecha y hora válidas",
  time: "Introduce una hora válida",
};

/** Spanish validation messages: `jsform({ errorMessages: errorMessagesEs })`. */
export const errorMessagesEs: JsfErrorMessages = {
  required: "Campo obligatorio",
  type: (s) => (s.type === "number" || s.type === "integer" ? "Introduce un número" : "Valor no válido"),
  minLength: "Escribe al menos {minLength} caracteres",
  maxLength: "Escribe como máximo {maxLength} caracteres",
  minimum: "Debe ser mayor o igual que {minimum}",
  maximum: "Debe ser menor o igual que {maximum}",
  exclusiveMinimum: "Debe ser mayor que {exclusiveMinimum}",
  exclusiveMaximum: "Debe ser menor que {exclusiveMaximum}",
  multipleOf: "Debe ser múltiplo de {multipleOf}",
  pattern: "El formato no es válido",
  format: (s) => FORMATS[String(s.format)] ?? "El formato no es válido",
  const: (s) => (s.const === true ? "Tienes que marcar esta casilla" : "Valor no permitido"),
  enum: "Elige una de las opciones",
  minItems: "Añade al menos {minItems} elementos",
  maxItems: "Añade como máximo {maxItems} elementos",
  uniqueItems: "No se admiten elementos repetidos",
};
